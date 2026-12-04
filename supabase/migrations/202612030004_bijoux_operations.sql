create table public.admin_roles (
  user_id uuid primary key references auth.users on delete cascade
);
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  deletion_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('feedback','bug')),
  answers jsonb not null check (jsonb_typeof(answers) = 'object'),
  message text not null check (length(message) <= 2000)
);
create table public.analytics_events (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  feature text not null check (feature in ('practice','pause','science','growth','journal','dictionary','quiz','pause_completed','pause_notice','pause_notice_completed')),
  event_id uuid not null,
  primary key (user_id,day,feature,event_id)
);
create index analytics_day on public.analytics_events(day);
create table public.analytics_consent (
  user_id uuid primary key references auth.users on delete cascade
);
create table public.pose_catalog (
  id text primary key check (id ~ '^[a-z0-9-]{1,64}$'),
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.admin_roles enable row level security;
alter table public.feedback enable row level security;
alter table public.analytics_events enable row level security;
alter table public.analytics_consent enable row level security;
alter table public.pose_catalog enable row level security;
revoke all on public.admin_roles, public.feedback, public.analytics_events, public.analytics_consent, public.pose_catalog from public, anon, authenticated;
grant select on public.pose_catalog to anon, authenticated;
create policy pose_public_read on public.pose_catalog for select to anon, authenticated using (true);

create function public.bijoux_is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.admin_roles where user_id = auth.uid())
$$;

create function public.bijoux_feedback(kind text, answers jsonb, message text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare token uuid;
begin
  if kind is null or kind not in ('feedback','bug') or answers is null or jsonb_typeof(answers) <> 'object'
    or length(answers::text) > 1500 or message is null or length(message) > 2000
    or (kind = 'bug' and trim(message) = '') then raise invalid_parameter_value; end if;
  if exists(select 1 from jsonb_each_text(answers) a where case
    when a.key in ('overall','design','usability','practice','pause','science','growth','dictionary') then coalesce(a.value !~ '^[1-5]$', true)
    when a.key = 'purpose' then coalesce(a.value not in ('練習・学習','作業中の休憩','研究情報を読む','記録を振り返る','その他'), true)
    when a.key = 'returning' then coalesce(a.value not in ('はい','未定','いいえ'), true)
    else true end) then raise invalid_parameter_value; end if;
  insert into public.feedback(kind,answers,message) values ($1,$2,$3) returning deletion_token into token;
  return token;
end $$;

create function public.bijoux_remove_feedback(token uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.feedback where deletion_token = token
$$;

create function public.bijoux_activity(feature text, event_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.analytics_consent where user_id = auth.uid() for share) then return; end if;
  insert into public.analytics_events(user_id,day,feature,event_id)
    values (auth.uid(), (now() at time zone 'Asia/Tokyo')::date, $1, $2) on conflict do nothing;
end $$;

create function public.bijoux_activity_consent(enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  if enabled then
    insert into public.analytics_consent values (auth.uid()) on conflict do nothing;
  else
    delete from public.analytics_consent where user_id = auth.uid();
    delete from public.analytics_events where user_id = auth.uid();
  end if;
end
$$;
create function public.bijoux_activity_enabled()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.analytics_consent where user_id = auth.uid())
$$;

create function public.bijoux_save_pose(pose_id text, pose_content jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.bijoux_is_admin() then raise insufficient_privilege; end if;
  if length(pose_content::text) > 12000 then raise invalid_parameter_value; end if;
  insert into public.pose_catalog(id, content) values (pose_id, pose_content)
    on conflict(id) do update set content=excluded.content, updated_at=now();
end $$;

create function public.bijoux_operations() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Tokyo')::date;
begin
  if not public.bijoux_is_admin() then raise insufficient_privilege; end if;
  return jsonb_build_object(
    'registered', (select count(*) from auth.users),
    'daily', (select count(distinct user_id) from public.analytics_events where day=today),
    'weekly', (select count(distinct user_id) from public.analytics_events where day between today-6 and today),
    'monthly', (select count(distinct user_id) from public.analytics_events where day between today-29 and today),
    'retentionBase', (select count(distinct user_id) from public.analytics_events where day between today-13 and today-7),
    'retained', (select count(distinct recent.user_id) from public.analytics_events recent
       where recent.day between today-6 and today and exists(select 1 from public.analytics_events older
         where older.user_id=recent.user_id and older.day between today-13 and today-7)),
    'features', (select coalesce(jsonb_object_agg(feature,total),'{}') from
      (select feature,count(*) total from public.analytics_events where day between today-29 and today and feature <> 'pause_notice_completed' group by feature) f)
      || jsonb_build_object('pause_notice_completed', (select count(*) from public.analytics_events notice
        where notice.feature='pause_notice' and notice.day between today-29 and today and exists(
          select 1 from public.analytics_events completed where completed.user_id=notice.user_id
            and completed.event_id=notice.event_id and completed.feature='pause_notice_completed'
            and completed.day between notice.day and notice.day+1))),
    'satisfaction', (select avg((answers->>'overall')::numeric) from public.feedback
      where answers->>'overall' ~ '^[1-5]$'),
    'feedback', (select coalesce(jsonb_agg(to_jsonb(f) order by created_at desc),'[]') from
      (select id,kind,created_at,answers,message from public.feedback order by created_at desc,id limit 500) f)
  );
end $$;

revoke all on function public.bijoux_is_admin(), public.bijoux_feedback(text,jsonb,text), public.bijoux_remove_feedback(uuid),
  public.bijoux_activity(text,uuid), public.bijoux_activity_consent(boolean), public.bijoux_activity_enabled(), public.bijoux_save_pose(text,jsonb), public.bijoux_operations()
  from public, anon, authenticated;
grant execute on function public.bijoux_feedback(text,jsonb,text), public.bijoux_remove_feedback(uuid) to anon, authenticated;
grant execute on function public.bijoux_is_admin(), public.bijoux_activity(text,uuid), public.bijoux_activity_consent(boolean), public.bijoux_activity_enabled(),
  public.bijoux_save_pose(text,jsonb), public.bijoux_operations() to authenticated;
