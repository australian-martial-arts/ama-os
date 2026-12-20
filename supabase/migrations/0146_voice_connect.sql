-- 20 Dec 2026 (Tate): the missed call AI can try the phones again while the family is on the line. connect_at: when it last offered, so nobody is sent round twice.
alter table ama_os.callbacks add column if not exists connect_at timestamptz;
