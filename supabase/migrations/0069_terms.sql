-- 11 Dec 2026 (Mark): "AMA T&Cs" in AMA OS Settings. Every membership term in one place, editable by Mark and Sarah, seen by every
-- manager and owner. terms = the working copy (drafts); terms_versions = each published version, kept for ever, so every signed
-- form can show exactly what that family agreed to. Versions are numbered by year: 2026.2, 2026.3 ... then 2027.1.
create table if not exists ama_os.terms (
  id          bigserial primary key,
  section     text not null check (section in ('joining', 'holds', 'cancels', 'changes')),
  ord         int not null default 0,
  title       text not null,
  body        text not null,
  active      boolean not null default true,
  updated_by  text not null default '',
  updated_at  timestamptz not null default now()
);
create table if not exists ama_os.terms_versions (
  version       text primary key,
  published_at  timestamptz not null default now(),
  published_by  text not null default '',
  note          text not null default '',
  snapshot      jsonb not null           -- [{section, title, body}] in order
);
create table if not exists ama_os.terms_suggestions (
  id      bigserial primary key,
  section text not null,
  title   text not null,
  body    text not null,
  why     text not null default '',
  status  text not null default 'new',   -- new | added | dismissed
  at      timestamptz not null default now()
);
revoke all on ama_os.terms, ama_os.terms_versions, ama_os.terms_suggestions from public;

-- Today's terms (version 2026.2), word for word as families see them now.
insert into ama_os.terms (section, ord, title, body, updated_by)
select * from (values
  ('joining', 1, 'Flexible sessions', 'You may change class times and days to make the most of your membership. Missed classes may be made up in subsequent weeks. No refund is given for non-attendance. We expect students to miss up to four weeks over holidays, so the cost of those weeks is not included in your regular amount.', 'AMA OS (from the joining form)'),
  ('joining', 2, 'Annual fee adjustment', 'Your weekly membership rate increases by 3% every 52 weeks from the start of your membership, rounded to the nearest 5 cents. This adjustment is automatic and continues for as long as your membership runs.', 'AMA OS (from the joining form)'),
  ('joining', 3, 'How to cancel', 'Payments come out in advance for your sessions. To cancel, email info@australianmartialarts.com.au giving 30 days'' written notice. If you received a discounted or free uniform or equipment and stop within the first 12 months, the balance of those items is payable on your final payment.', 'AMA OS (from the joining form)'),
  ('joining', 4, 'Medical freeze', 'Payments can be paused with a medical certificate for a maximum of 6 weeks. All relevant medical issues must be disclosed to AMA in writing from your medical professional.', 'AMA OS (from the joining form)'),
  ('joining', 5, 'Payment setup', 'Your direct debit is set up separately through our billing provider, Educational Funding Company. You''ll receive a secure link by text message and email as soon as you submit this form. Your enrolment is confirmed once that step is complete.', 'AMA OS (from the joining form)'),
  ('joining', 6, 'Family discount', 'The third family member onwards receives 25% off standard programs.', 'AMA OS (from the joining form)'),
  ('joining', 7, 'Participation', 'I consent to my and/or my children''s participation in training at Australian Martial Arts Academy. I understand that the school obligates to furnish me with competent instructors and suitable facilities. The school is not responsible for injuries or damages not caused by or resulting from negligence of the owners or employees.', 'AMA OS (from the joining form)'),
  ('holds', 1, 'Medical freeze', 'If a student cannot train because of an injury or illness, payments can be paused for up to 6 weeks with a medical certificate. Billing restarts on the resume date and the membership is not extended. There is no fee for a freeze.', 'AMA OS (from the hold agreement)'),
  ('cancels', 1, 'Cancelling', 'Payments come out in advance for your sessions. To cancel, email info@australianmartialarts.com.au giving 30 days'' written notice. If you received a discounted or free uniform or equipment and stop within the first 12 months, the balance of those items is payable on your final payment.', 'AMA OS (from the cancellation form)'),
  ('changes', 1, 'Membership changes', 'The new membership and price start on the date shown. Payments come out in advance for your sessions. All other AMA membership terms stay the same.', 'AMA OS (from the membership change form)')
) v(section, ord, title, body, updated_by)
where not exists (select 1 from ama_os.terms);

insert into ama_os.terms_versions (version, published_by, note, snapshot)
select '2026.2', 'AMA OS (starting copy)', 'The terms in use on 11 Dec 2026', coalesce(jsonb_agg(jsonb_build_object('section', section, 'title', title, 'body', body) order by section, ord), '[]'::jsonb)
from ama_os.terms
where not exists (select 1 from ama_os.terms_versions);
