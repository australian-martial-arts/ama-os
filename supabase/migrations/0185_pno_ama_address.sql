-- 23 Dec 2026 (Tate: "can we use ama-os.australianmartialarts.com.au?"): the Valentine's night's links (friend link, Square return page,
-- texts and email) use AMA's own address. The same site answers at both addresses.
update ama_os.pno_nights set page_url = 'https://ama-os.australianmartialarts.com.au/pno/valentines-2027.html', updated_at = now(), updated_by = 'Tate (23 Dec 2026)'
  where id = 'val2027' and page_url like 'https://ama-os.train-ama.com/%';
