-- 1 Jan 2027 (Tate): the Christmas roster follows Deputy: every 10 minutes Matside is brought in line with Deputy's shifts to come
-- (replacements and added shifts; _shared/xmasroster.ts xrSync). Stops by itself after 10 Jan 2027.
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosxmassync', '7-59/10 * * * *', $c$select ama_os.refresh_call('xmassync')$c$);
  end if;
exception when others then raise notice 'christmas roster sync timer not scheduled: %', sqlerrm;
end $$;
