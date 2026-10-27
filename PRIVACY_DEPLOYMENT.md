# N5 CLUB privacy implementation

Policy: the founder-supplied text, version 1.0, effective 26 October 2026.

## Deployment order

1. Keep the previous Git revision (`a2898e2`) available. Do not delete the existing database or bucket.
2. Configure the private Hostinger variables described in `.env.example`. `SUPABASE_SECRET_KEY` must be an existing Supabase secret key, never a `NEXT_PUBLIC_` variable. Keep all secrets out of Git and browser code.
3. Run `supabase-privacy-setup.sql`. This is an additive transaction. Existing submissions remain usable until the access switch.
4. Deploy the application and verify authentication and a controlled registration. Do not switch access before the server is healthy.
5. Run `supabase-privacy-activate.sql` to close legacy direct table and storage access.
6. Verify that anonymous direct reads/inserts are denied, Operations receives no DOB/nationality/cultural-background fields, and Founder/Admin retains full access.
7. Configure Hostinger SMTP for `contact@n5club.ae`. Verify delivery with an approved test recipient before enabling automatic reminders.

   In `/admin`, Founder/Admin can open **Email delivery**, check the presence of private settings, and send a fixed-content test email to an explicitly chosen recipient. Each attempt is logged and a one-minute cooldown applies. An SMTP acceptance does not prove inbox delivery: the recipient must check the inbox/spam. This test does not contact members or activate maintenance.
8. Generate a random `PRIVACY_CRON_SECRET` of at least 32 characters, set `PRIVACY_CRON_ENABLED=true`, and add a daily Hostinger cron request:

   `POST https://n5club.ae/api/privacy-maintenance`

   Headers: `Authorization: Bearer <private-cron-secret>`, `Content-Type: application/json`.

   Body: `{"execute":true}`. Use `{"execute":false}` for a read-only preview.

Do not put real secrets into this document, shell history, or screenshots. Store the scheduler secret using the hosting provider's private configuration.

## Behavior and decisions

- Required registration consent: privacy for both forms, plus age confirmation for creators. Contact consent is separately optional for creators. Every box starts unchecked.
- Cultural background is optional, with an exclusive "Prefer not to say" choice. Recording an actual background requires a separate explicit cultural-background consent.
- Permit number and expiry are optional because the brief does not state that every creator must hold a permit.
- Existing profiles are not backfilled with accepted consent. Version-1 confirmation links are sent only through the configured account email channel or prepared for an administrator to send.
- A membership review link is a one-time 256-bit capability, hashed in the database, valid for 45 days. It reveals no personal profile data. The token is in the URL fragment, not the URL query sent to hosting logs.
- Member activity means registration or the member's explicit renewal/confirmation. An admin viewing or correcting a profile does not reset inactivity.
- A retention reminder is due after 23 months. A complete creator profile is eligible only after 24 months of inactivity AND at least 30 days after an email reminder was actually sent. A failed reminder prevents automatic deletion.
- Incomplete stored registrations and unreferenced upload objects are removed after six months. This application keeps unsent form answers only in browser memory and uploads files only during final submission; abandoned partial forms are not persisted to the database.
- An atomic database claim protects a renewed profile from being deleted by a concurrent maintenance job. File failures are retried and recorded.
- Contact withdrawal immediately removes internal invitation-list entries. A pending external-removal task must be completed by staff for the WhatsApp community; the shared community link does not provide an external membership-removal API.
- Individual export is a ZIP containing profile JSON, consent records, and the actual uploaded files. Bulk CSV uses selected fields, excludes contact/sensitive fields by default, and escapes spreadsheet formulas.
- File links are generated for five minutes when opened and each opening is logged. Private table rows and files are not returned to unauthenticated callers.
- Operations permissions are checked on the server, not by hiding HTML. API keys are present only in server modules/environment variables.
- Admins can enroll an authenticator; verified factors require an AAL2 session. Operations/founder access is independent from sales-team roles.
- OpenAI extraction remains disabled, even if an API key is present. Activation additionally requires an approved policy version in `RATE_CARD_AI_APPROVED_POLICY_VERSION` and the founders' approval. No analytics or new data-receiving service is enabled.

## Provider checks

- Supabase primary data region: Ireland (`eu-west-1`). Supabase documents encryption at rest: https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq
- Hostinger server: India; website backups: Singapore, as displayed in hPanel.
- HTTPS is used for the public site and Supabase. The app adds HSTS, MIME-sniffing protection, frame protection, and a restrictive referrer policy.
- The Supabase Free project can still pause for inactivity; this privacy change does not alter that subscription.

## Validation

- Production build and TypeScript checks.
- HTTP integration tests against synthetic local Supabase fixtures.
- Migration/runtime-trigger tests on local PostgreSQL using PGlite, including RLS, consent, withdrawal, retention claims, and deletion queues.
- Browser review of the public policy, creator profile fields, Business final consent, and Operations/Founder administrative permissions. The export field picker leaves contact and sensitive fields unchecked by default.
- Creator upload and final submission were verified by HTTP integration tests. A complete creator browser walkthrough remains to be repeated on deployment: the local Chrome test extension does not have file-URL upload permission. Do not claim that final-screen browser walkthrough as completed.

Do not mark production complete until both SQL phases, private server variables, email delivery, and the scheduler have been verified.
