begin;
create table public.notification_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  paused boolean not null default false,
  interval_minutes integer not null default 60 check (interval_minutes in (30,60,90,120,180)),
  starts time not null default '09:00',
  ends time not null default '18:00',
  weekdays integer[] not null default array[1,2,3,4,5]
    check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[0,1,2,3,4,5,6]),
  timezone text not null default 'Asia/Tokyo',
  category text not null default 'stretch' check (category in ('yoga','ballet','stretch','breath','walk')),
  personalized boolean not null default true,
  next_at timestamptz,
  revision uuid not null default gen_random_uuid(),
  updated_at timestamptz not null default now(),
  check (starts < ends)
);
create index notification_settings_due on public.notification_settings(next_at) where enabled and not paused;

create table public.push_subscriptions (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  label text not null check (length(label) between 1 and 60),
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  permission text not null default 'granted' check (permission = 'granted'),
  last_test_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id,device_id)
);

create table public.notification_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  revision uuid not null,
  kind text not null default 'scheduled' check (kind in ('scheduled','test')),
  scheduled_at timestamptz not null,
  available_at timestamptz not null,
  expires_at timestamptz not null,
  state text not null default 'pending' check (state in ('pending','sending','accepted','failed','expired','cancelled')),
  attempts integer not null default 0,
  result_code integer,
  updated_at timestamptz not null default now()
);
create unique index push_jobs_occurrence on public.notification_jobs(user_id,device_id,revision,scheduled_at) where kind='scheduled';
create index push_jobs_ready on public.notification_jobs(available_at) where state='pending';
create index push_jobs_user on public.notification_jobs(user_id,scheduled_at desc);
create index push_jobs_retention on public.notification_jobs(expires_at);
create table public.notification_worker_status (id boolean primary key default true check (id), checked_at timestamptz not null);

alter table public.notification_settings enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_jobs enable row level security;
alter table public.notification_worker_status enable row level security;
revoke all on public.notification_settings, public.push_subscriptions, public.notification_jobs, public.notification_worker_status from public,anon,authenticated;
grant select on public.notification_settings, public.notification_jobs to authenticated;
grant select,insert,update,delete on public.notification_settings, public.push_subscriptions, public.notification_jobs, public.notification_worker_status to service_role;
create policy notification_settings_own on public.notification_settings for select to authenticated using ((select auth.uid())=user_id);
create policy notification_jobs_own on public.notification_jobs for select to authenticated using ((select auth.uid())=user_id);

-- Compare wall times within the chosen IANA zone, including across DST changes.
create function public.bijoux_push_next(zone text, days integer[], starts time, ends time, earliest timestamptz)
returns timestamptz language plpgsql stable set search_path = '' as $$
declare day date := (earliest at time zone zone)::date;
declare opening timestamptz;
declare closing timestamptz;
declare candidate timestamptz;
begin
  for i in 0..7 loop
    if extract(dow from day)::integer = any(days) then
      opening := (day + starts) at time zone zone;
      closing := (day + ends) at time zone zone;
      candidate := greatest(earliest, opening);
      if candidate < closing and (candidate at time zone zone)::date = day
        and (candidate at time zone zone)::time >= starts and (candidate at time zone zone)::time < ends then
        return candidate;
      end if;
    end if;
    day := day + 1;
  end loop;
  return null;
end $$;

create function public.bijoux_push_configure(actor uuid, config jsonb)
returns void language plpgsql set search_path = '' as $$
declare days integer[] := array(select jsonb_array_elements_text(config->'weekdays')::integer);
declare zone text := config->>'timezone';
declare beginning time := (config->>'starts')::time;
declare ending time := (config->>'ends')::time;
declare duration integer := (config->>'interval_minutes')::integer;
declare active boolean := (config->>'enabled')::boolean;
declare suspended boolean := (config->>'paused')::boolean;
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name=zone) then raise invalid_parameter_value; end if;
  insert into public.notification_settings(user_id,enabled,paused,interval_minutes,starts,ends,weekdays,timezone,category,personalized,next_at)
  values(actor,active,suspended,duration,beginning,ending,days,zone,config->>'category',(config->>'personalized')::boolean,
    case when active and not suspended then public.bijoux_push_next(zone,days,beginning,ending,now()+make_interval(mins=>duration)) end)
  on conflict(user_id) do update set enabled=excluded.enabled, paused=excluded.paused, interval_minutes=excluded.interval_minutes,
    starts=excluded.starts, ends=excluded.ends, weekdays=excluded.weekdays, timezone=excluded.timezone,
    category=excluded.category, personalized=excluded.personalized, next_at=excluded.next_at,
    revision=gen_random_uuid(), updated_at=now();
end $$;

create function public.bijoux_push_adjust(actor uuid, occurrence uuid, delay integer)
returns boolean language plpgsql set search_path = '' as $$
declare s public.notification_settings%rowtype;
declare base timestamptz;
begin
  if delay not in (0,5,15,30) then raise invalid_parameter_value; end if;
  select * into s from public.notification_settings where user_id=actor for update;
  if not found or not s.enabled or s.paused or s.next_at is null then return false; end if;
  if occurrence is not null then
    if not exists (select 1 from public.notification_jobs where id=occurrence and user_id=actor and revision=s.revision
      and kind='scheduled' and state in ('sending','accepted') and scheduled_at>=now()-interval '15 minutes') then return false; end if;
    base := now();
  else
    base := greatest(now(),s.next_at);
  end if;
  update public.notification_settings set revision=gen_random_uuid(),updated_at=now(),
    next_at=public.bijoux_push_next(s.timezone,s.weekdays,s.starts,s.ends,base+make_interval(mins=>case when delay=0 then s.interval_minutes else delay end))
    where user_id=actor;
  return true;
end $$;

create function public.bijoux_push_register(actor uuid, device uuid, title text, destination text, public_key text, secret text)
returns boolean language plpgsql set search_path = '' as $$
begin
  -- Serialize the device limit per account, including new simultaneous subscriptions.
  perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
  if not exists (select 1 from public.push_subscriptions where user_id=actor and device_id=device)
    and (select count(*) from public.push_subscriptions where user_id=actor)>=8 then return false; end if;
  insert into public.push_subscriptions(user_id,device_id,label,endpoint,p256dh,auth_key)
    values(actor,device,title,destination,public_key,secret)
    on conflict(user_id,device_id) do update set label=excluded.label, endpoint=excluded.endpoint,
      p256dh=excluded.p256dh,auth_key=excluded.auth_key,updated_at=now();
  return true;
end $$;

create function public.bijoux_push_claim()
returns setof public.notification_jobs language plpgsql set search_path = '' as $$
declare s public.notification_settings%rowtype;
begin
  insert into public.notification_worker_status(id,checked_at) values(true,now())
    on conflict(id) do update set checked_at=excluded.checked_at;
  delete from public.notification_jobs where expires_at < now()-interval '30 days';
  update public.notification_jobs set state='expired',updated_at=now()
    where state in ('pending','sending') and expires_at<=now();
  for s in select * from public.notification_settings
    where enabled and not paused and next_at<=now() order by next_at limit 30 for update skip locked
  loop
    if s.next_at >= now()-interval '90 seconds'
      and public.bijoux_push_next(s.timezone,s.weekdays,s.starts,s.ends,now()) = now() then
      insert into public.notification_jobs(user_id,device_id,revision,scheduled_at,available_at,expires_at)
        select user_id,device_id,s.revision,s.next_at,now(),s.next_at+interval '150 seconds'
          from public.push_subscriptions where user_id=s.user_id
        on conflict do nothing;
    end if;
    update public.notification_settings set next_at=public.bijoux_push_next(
      s.timezone,s.weekdays,s.starts,s.ends,now()+make_interval(mins=>s.interval_minutes)) where user_id=s.user_id;
  end loop;
  return query
    update public.notification_jobs j set state='sending',attempts=j.attempts+1,updated_at=now()
    where j.id in (select candidate.id from public.notification_jobs candidate
      where candidate.state='pending' and candidate.available_at<=now() and candidate.expires_at>now()
      order by candidate.available_at limit 12 for update skip locked)
    returning j.*;
end $$;

create function public.bijoux_push_test(actor uuid, device uuid)
returns setof public.notification_jobs language plpgsql set search_path = '' as $$
begin
  update public.push_subscriptions set last_test_at=now() where user_id=actor and device_id=device
    and (last_test_at is null or last_test_at<=now()-interval '90 seconds');
  if not found then return; end if;
  return query insert into public.notification_jobs(user_id,device_id,revision,kind,scheduled_at,available_at,expires_at,state,attempts)
    values(actor,device,gen_random_uuid(),'test',now(),now(),now()+interval '90 seconds','sending',1) returning *;
end $$;

revoke all on function public.bijoux_push_next(text,integer[],time,time,timestamptz),
  public.bijoux_push_configure(uuid,jsonb), public.bijoux_push_adjust(uuid,uuid,integer),
  public.bijoux_push_register(uuid,uuid,text,text,text,text), public.bijoux_push_claim(), public.bijoux_push_test(uuid,uuid)
  from public, anon, authenticated;
grant execute on function public.bijoux_push_next(text,integer[],time,time,timestamptz),
  public.bijoux_push_configure(uuid,jsonb), public.bijoux_push_adjust(uuid,uuid,integer),
  public.bijoux_push_register(uuid,uuid,text,text,text,text), public.bijoux_push_claim(), public.bijoux_push_test(uuid,uuid)
  to service_role;
commit;
