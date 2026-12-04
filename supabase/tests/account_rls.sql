-- Run against a disposable database after applying the accounts migration.
begin;
insert into auth.users (id,email) values
  ('10000000-0000-4000-8000-000000000001','alice@example.test'),
  ('10000000-0000-4000-8000-000000000002','bob@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$
declare v uuid := '20000000-0000-4000-8000-000000000001';
begin
  if public.bijoux_write_record('journal_entries','shared-id',null,v,'{"title":"Alice"}') is distinct from v then
    raise exception 'Alice could not create her record';
  end if;
  if public.bijoux_write_record('journal_entries','shared-id',null,v,'{"title":"Alice"}') is distinct from v then
    raise exception 'retry is not idempotent';
  end if;
  if public.bijoux_write_record('journal_entries','shared-id',null,gen_random_uuid(),'{"title":"repeat"}') is not null then
    raise exception 'a stale insert replaced an existing record';
  end if;
end $$;
insert into storage.objects (bucket_id,name) values ('bijoux-private','10000000-0000-4000-8000-000000000001/sample');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$
begin
  if exists (select 1 from public.journal_entries) then raise exception 'Bob read Alice journal'; end if;
  update public.journal_entries set payload='{}';
  if found then raise exception 'Bob edited Alice journal'; end if;
  if exists (select 1 from storage.objects where bucket_id='bijoux-private') then raise exception 'Bob read Alice video'; end if;
  delete from storage.objects where bucket_id='bijoux-private';
  if found then raise exception 'Bob deleted Alice video'; end if;
  begin
    insert into public.pause_sessions (user_id,id,payload) values ('10000000-0000-4000-8000-000000000001','forged','{}');
    raise exception 'Bob could write with Alice owner id';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id,name) values ('bijoux-private','10000000-0000-4000-8000-000000000001/forged');
    raise exception 'Bob could upload into Alice prefix';
  exception when insufficient_privilege then null;
  end;
  perform public.bijoux_write_record('journal_entries','shared-id',null,gen_random_uuid(),'{"title":"Bob"}');
  if (select payload->>'title' from public.journal_entries where id='shared-id') is distinct from 'Bob' then
    raise exception 'Bob own record unavailable';
  end if;
end $$;

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$
declare v uuid := '20000000-0000-4000-8000-000000000001';
begin
  if (select payload->>'title' from public.journal_entries where id='shared-id') is distinct from 'Alice' then
    raise exception 'Bob mutation changed Alice record';
  end if;
  if public.bijoux_write_record('journal_entries','shared-id',v,gen_random_uuid(),null) is null then
    raise exception 'Alice could not delete her record';
  end if;
  if public.bijoux_write_record('journal_entries','shared-id',v,gen_random_uuid(),'{}') is not null then
    raise exception 'offline change resurrected deleted record';
  end if;
end $$;
reset role;
delete from auth.users where id='10000000-0000-4000-8000-000000000001';
do $$
begin
  if exists (select 1 from public.journal_entries where user_id='10000000-0000-4000-8000-000000000001') then
    raise exception 'account data was not cascaded';
  end if;
end $$;
rollback;
