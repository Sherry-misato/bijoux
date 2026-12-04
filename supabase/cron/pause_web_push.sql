-- Optional. Install Cron/pg_cron and pg_net first; put both values in Vault
-- using the Dashboard. Never put the actual bearer token in this file.
do $$
begin
  if (select count(distinct name) from vault.decrypted_secrets
      where name in ('bijoux_web_push_url','bijoux_web_push_cron_secret')) <> 2 then
    raise exception 'Create both bijoux Web Push secrets in Vault before scheduling';
  end if;
end $$;

select cron.schedule('bijoux-pause-web-push','* * * * *',$cron$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='bijoux_web_push_url'),
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name='bijoux_web_push_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
$cron$);
