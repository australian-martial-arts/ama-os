# Class pass page (2 classes and a free AMA t-shirt)

30 Dec 2026, asked for by Tate. Page: `/class-pass/` (`?school=Marrickville&class=dragons` picks for people). $29.95 a person, the New Member
Offer on the website. The price and t-shirt sizes are in `_shared/webtrialck.ts` (`PASS_CENTS`, `SIZES`).
  Little Dragons and Mini Dragons get the purple shirt (Kids 2-4, 4-6, 6-8); every other class starts at Kids 4-6 (`sizesFor`).

- **Page:** the trial page's code (`site/trial/book.js`, `book.css`), with `data-page="pass"` on `<html>`. A change to one is a change to both.
- **Server:** the `amaos-trial` function, `_shared/webpass.ts`; one row per try in `ama_os.class_passes` (migration 0222).
- **Preview** until `ama_os.settings` has `class_pass` = `on`: no Stripe page, nothing booked. The trial page then links to it too.
- **Paying:** Stripe Checkout (`STRIPE_SECRET_KEY`). Nothing is booked until Stripe says it is paid. The page checks on return; the usual
  timer (`passTick`) finishes anyone who closed it. Booked once only. AMA OS never refunds.
- **Booking:** both classes go in the "Book a Trial" calendars, titled "(2 classes + shirt 1 of 2)", and show on My Day as online bookings to
  confirm. Shirt sizes and "PAID" are in the GHL note. A class left for later shows as one left in Book a trial.
- **If a paid booking doesn't save,** it goes on Calls to return with what they paid and wanted.
- **Messages:** one text and one email for the pass (`passSms`, `passEmail` in `trialmsg.ts`), then the usual reminders. The "free trial
  waiting" rebook texts skip these families.

Before switching on: Mark's OK on the page and messages, one real paid booking, t-shirts in every size at every school (Stock counts are 0),
then move the website's "2 Classes & Shirt" button.

Checks: `tests/back/class-pass-page.test.mjs`, `supabase/tests/security/tabwebpass.test.ts`.
