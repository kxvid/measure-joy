# Event rental booking, phase 2 (sandbox, not in force)

The /events calculator and availability email continue to work. There was no
existing event date availability or payment flow. This branch adds an opt-in
synthetic booking pathway, not a production activation. The owner must approve
a quote, rather than taking a deposit for an unverified event or travel fee.

## Test path

- Use a separate disposable Supabase project (not the storefront project), apply
  `20261230234000_event_booking_foundation.sql` and `20261230234500_event_booking_dispatch.sql` there, and set the
  EVENT_BOOKING_TEST_* variables in .env.example. Never use live Stripe credentials.
  Explicitly set EVENT_BOOKING_SANDBOX=true in local/preview only. Production
  refuses the route even if the flag is true.
- Open /admin/event-booking-test as a verified site admin. Create an invented
  event at least 17 calendar days away, with explicitly approved travel pricing.
  The database conservatively permits one active quote per date. The token is
  shown privately and stored only as its digest. Use /events/booking-test with
  the token, synthetic printed name, typed signature and LA calendar date.
- Confirm the agreement and separately authorize future balance and hold before
  entering test Checkout. The quote prices, date, agreement version and terms
  are generated server-side. Checkout is test-only and creates a test customer
  with future-use consent; the signed agreement is immutable.
- Configure a separate Stripe test webhook at /api/event-booking-test/webhook.
  Only authenticated, matching test deposit payments record a paid booking. The
  product webhook excludes event deposits. The database stores the paid state,
  one confirmation intent (including the exact agreement) and one D-17 balance
  reminder intent, except if the reminder date already passed. No customer mail is sent. By default the worker records explicitly simulated notice receipts. Optionally set EVENT_BOOKING_TEST_EMAIL_TRANSPORT=resend with a separate EVENT_BOOKING_TEST_RESEND_KEY to use Resend’s documented test receiver delivered@resend.dev only (https://resend.com/docs/dashboard/emails/send-test-emails). The provider test copy uses synthetic signed names; no actual client signature or address is transmitted. These sends count against the test account quota; not run here.
- The owner can call POST /api/admin/event-booking-test/dispatch with
  {"bookingId":"<test quote UUID>","execute":false} for a dry-run of due intents.
  Explicit sandbox flag EVENT_BOOKING_TEST_DISPATCH=true and execute:true allow
  a manual test-only dispatcher invocation (never schedule it). It verifies the
  original test deposit/customer/payment method, generates a separate test
  PaymentIntent for the exact due balance, or a manual-capture test authorization
  for the refundable hold. It uses stable per-booking/purpose idempotency keys,
  checks authorization amount, status and capture_before, and records a hold
  notice only after verified authorization. No capture, release or client email.
  Dates are exact LA calendar dates; canceled/rescheduled or short-notice cases
  require manual review, no late automatic charges. Reminder/balance claims are
  prerequisites for later operations. In-flight claims, provider declines and
  indeterminate outcomes are intentionally never retried automatically. Inspect
  exact test provider records before any recovery. Test payment adapters have
  not been used against real test keys; mocked adapters and database tests only.
- A successful browser redirect is not payment proof. Check the webhook state.
  Expired/signed quotes require manual reconciliation. Never reuse an ambiguous
  checkout, and no unverified automatic retries.

## Before launch (explicit decisions and verification)

1. Confirm final agreement wording with Christian. The attached pack was draft:
   short-notice/full payment, 7-business-day refunds, post-event charge/inspection,
   photo promotion, liability and multi-camera/fallback hold terms need explicit
   agreement. Clarify whether late gallery compensation is money back or credit.
   Provide event start/end, venue/address and client/contact details on actual
   quote; approve travel and verified calendar availability, including capacity,
   short-notice and changed/cancelled dates.
2. Run a real test-key checkout on a separate project with a synthetic booking,
   inspect customer/PaymentMethod and original signed copy; prove payment and
   outbox retries and expiration/release paths. This branch uses mocks plus an
   isolated PostgreSQL for automated tests, not actual Stripe sandbox credentials.
3. Balance: exercise the distinct off-session test PaymentIntent and durable booking/purpose identity with real test credentials; check actual payment intent status.
   SCA or failure requires explicit client recovery, not blind retries.
4. Hold: separate manual-capture PaymentIntent, $250, check actual authorization
   expiry/capture_before (network limits can be shorter than business-day terms).
   No hold notice until verified authorized. Release unused hold promptly after
   camera count and before expiry; card issuer controls release visibility. No
   automatic capture/fallback charge or multi-camera deduction; review separately.
5. Exercise the test receiver adapter, then add separately approved production-recipient delivery and retry/reconciliation against a dedicated test inbox.
   Send confirmation copy only after paid deposit and include signed agreement;
   schedule D-17 reminder with amount/date, and hold notice after authorization.
   Use synthetic inbox only until explicit production approval. Prove duplicate
   webhook and retry sends exactly once, expiry and day-boundary behavior.
6. Test cancellation, date moves, gallery delivery and refund mechanics; enable
   only after explicit final authorization and operational review. Do not enable
   actual customer charge/hold/email schedules or release a public payment CTA
   from this sandbox. Confirm the public privacy/terms text first.
