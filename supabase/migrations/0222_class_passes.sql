-- 30 Dec 2026 (Tate): the class pass page (site/class-pass/, _shared/webpass.ts): 2 classes and an AMA t-shirt, paid through Stripe Checkout.
-- One row per try. The classes are booked once Stripe says it is paid. No card details are ever here.
create table if not exists ama_os.class_passes (
  id text primary key,
  at timestamptz not null default now(),
  key text not null unique,               -- the page's own key for this booking, so a double tap is one payment
  status text not null default 'pending', -- pending | expired | booking | booked | problem
  ask jsonb not null,                     -- who, which classes and shirt sizes
  cents int not null,
  session_id text not null default '',
  payment text not null default '',       -- Stripe's payment id
  paid_at timestamptz,
  missed jsonb not null default '[]',     -- first names whose classes didn't all save (staff are asked to call)
  checked_at timestamptz
);
create index if not exists class_passes_open on ama_os.class_passes (status, at desc);
