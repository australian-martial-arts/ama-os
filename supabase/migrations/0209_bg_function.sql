-- 27 Dec 2026 (CPU limit): the heavy background jobs go to their own edge function, amaos-bg, so they no longer share a worker's CPU time with the
-- staff screens and the other timers. Same function as in 0016 apart from the address. The list matches isBgJob in _shared/hubcall.ts.
create or replace function ama_os.refresh_call(what text) returns bigint
language plpgsql security definer set search_path = ama_os, public as $$
declare k text;
begin
  select value into k from ama_os.connections where name = 'REFRESH_KEY';
  if k is null then return null; end if;
  return net.http_post(
    url := 'https://ptdrcxngaptcgswfbjhg.supabase.co/functions/v1/' ||
      case when what in ('bgjobs', 'staffnums', 'w3check') or what like 'w3check:%' then 'amaos-bg' else 'amaos-dash' end,
    body := jsonb_build_object('what', what, 'from', 'db'),
    headers := jsonb_build_object('content-type', 'application/json', 'x-amaos-refresh', k, 'x-region', 'ap-southeast-2',
      'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0ZHJjeG5nYXB0Y2dzd2ZiamhnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE1NDEzNTUsImV4cCI6MjEwNzExNzM1NX0.yVMEXjiRRsAd08jle7LhR9vw910qp_OF0h4hXfcSuPU', 'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0ZHJjeG5nYXB0Y2dzd2ZiamhnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE1NDEzNTUsImV4cCI6MjEwNzExNzM1NX0.yVMEXjiRRsAd08jle7LhR9vw910qp_OF0h4hXfcSuPU'),
    timeout_milliseconds := 10000);
end $$;
revoke all on function ama_os.refresh_call(text) from public;
