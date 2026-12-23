-- 23 Dec 2026 (Tate: "this call was just me not anyone else"): calls a staff member answered (named on the call, e.g. Mitake) where Kate never
-- introduced herself were sorted as Kate's, so they showed "Kate, then Mitake". They were staff calls (9 calls). voiceweek.ts now checks this.
update ama_os.call_ai a set sorted = jsonb_set(jsonb_set(a.sorted, '{by}', '"staff"'), '{gaps}', '[]'::jsonb)
where a.sorted->>'by' = 'kate' and coalesce(a.staff_name, '') <> '' and a.staff_name !~* '^(kate|jess)$'
  and not exists (select 1 from jsonb_array_elements(coalesce(a.transcript, '[]'::jsonb)) l
    where l->>'w' <> 'c' and l->>'text' ~* '\m(i''?m|i am|this is|it''?s) (kate|jess)\M|\mai (assistant|receptionist)\M');
