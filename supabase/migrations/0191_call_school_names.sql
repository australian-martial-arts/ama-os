-- 26 Dec 2026 (Tate: "marrickville *", "sydenham* and Auburn*"): call summaries saved with AMA's schools spelt by ear. Same fixes as callai.ts schoolNames.
create or replace function pg_temp.fixs(v text) returns text language sql immutable as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(v, ''),
    '\m(m[ae]r+[iy]+c?k+[ -]?v[iy]l+e?|mar+[iy]ck+ville|merrick ?ville|mary ?k?ville)\M', 'Marrickville', 'gi'),
    '\mconcorde?\M', 'Concord', 'gi'),
    '\m(s[iy]d+[ae]?n+h?[ae]m|sydnam|sidenham|sydenam)\M', 'Sydenham', 'gi'),
    '\m(s[iy]l+v[ae]n+[iy]a|silvania|sylvannia)\M', 'Sylvania', 'gi'),
    '\m(au?b[ou]rne?|aubern|orbern)\M', 'Auburn', 'gi'),
    '\maustralian\s+mart(\s+stocks?|ial\s+arts?)\M', 'Australian Martial Arts', 'gi') $$;
update ama_os.call_ai set summary = pg_temp.fixs(summary) where summary is not null and summary <> pg_temp.fixs(summary);
update ama_os.call_ai set why = pg_temp.fixs(why) where why is not null and why <> pg_temp.fixs(why);
update ama_os.call_ai set outcome = pg_temp.fixs(outcome) where outcome is not null and outcome <> pg_temp.fixs(outcome);
