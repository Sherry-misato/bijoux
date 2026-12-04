-- Personalization is optional and uses the existing Pause health-sync consent.
-- Execution and satisfaction are stored on the source pause_sessions record.
do $$
declare name text;
begin
  foreach name in array array['user_preferences','recommendations'] loop
    execute format('create table public.%I (
      user_id uuid not null references auth.users(id) on delete cascade,
      id text not null check (length(id) between 1 and 200),
      payload jsonb check (payload is null or jsonb_typeof(payload) = ''object''),
      version uuid not null default gen_random_uuid(),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      primary key (user_id, id)
    )', name);
    execute format('create index on public.%I (user_id, updated_at desc)', name);
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from public, anon, authenticated', name);
    execute format('grant select, insert, update on public.%I to authenticated', name);
    execute format('create policy own_rows on public.%I for all to authenticated
      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', name);
  end loop;
end $$;

create function public.bijoux_write_personalization_record(
  target text, record_id text, previous uuid, mutation uuid, value jsonb
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare actor uuid := auth.uid();
declare actual uuid;
begin
  if actor is null or target is null or target not in ('user_preferences','recommendations') then
    raise insufficient_privilege;
  end if;
  if previous is null then
    execute format('insert into public.%I (user_id,id,payload,version) values ($1,$2,$3,$4)
      on conflict (user_id,id) do nothing returning version', target)
      into actual using actor,record_id,value,mutation;
  else
    execute format('update public.%I set payload=$3, version=$4, updated_at=now()
      where user_id=$1 and id=$2 and version=$5 returning version', target)
      into actual using actor,record_id,value,mutation,previous;
  end if;
  if actual is null then
    execute format('select version from public.%I where user_id=$1 and id=$2 and version=$3', target)
      into actual using actor,record_id,mutation;
  end if;
  return actual;
end $$;
revoke all on function public.bijoux_write_personalization_record(text,text,uuid,uuid,jsonb) from public, anon;
grant execute on function public.bijoux_write_personalization_record(text,text,uuid,uuid,jsonb) to authenticated;
