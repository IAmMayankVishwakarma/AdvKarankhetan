# Code history

### 2026-12-06 - Upgrade Next.js Security Release

**Summary:**
Upgraded Next.js from 16.4.3 to 16.5.0 after the installed version triggered a production-build security warning. Updated the matching Next.js ESLint configuration and enabled the framework's `experimental.agentUpgrade: "security"` setting.

**Files Created:**
- None.

**Files Modified:**
- `next.config.mjs`
- `package.json`
- `package-lock.json`
- `src/Codehistory/code.md`

**Functionality Added:**
- Enabled Next.js-managed security upgrade guidance.

**Existing Functionality Modified:**
- Next.js and `eslint-config-next` are pinned to 16.5.0. No application routes or business logic were changed for this upgrade.

**Dependencies:**
- Updated `next` and `eslint-config-next` from 16.4.3 to 16.5.0.
- `npm audit` reports 11 total dependency advisories; neither `next` nor `eslint-config-next` has a remaining npm audit advisory.
- npm reported a Windows cleanup `EPERM` warning for an old SWC binary held by the already-running development server. Installation completed successfully.

**Database Changes:**
- None.

**Security:**
- Updated the framework version that triggered the build's published security warning.
- No other advisories were automatically fixed.

**Testing:**
- `npx next --version` - reported Next.js v16.5.0.
- `npm test` - passed (17 tests).
- `npx prisma validate` - passed.
- `npm run build` - passed with Next.js 16.5.0.
- `npm run lint` - remains blocked by four existing `react-hooks/set-state-in-effect` errors in the pre-existing untracked `src/Components/Booking/AppointmentCalendar.jsx`; one unrelated layout warning remains.

**Pending Tasks / Limitations:**
- Review and address remaining dependency advisories separately.
- Resolve the existing appointment-calendar lint errors before relying on lint as a clean gate.

### 2026-12-06 - Configure Razorpay Meeting Payments

**Summary:**
Connected the confirmed Razorpay test credentials in the local environment to the existing meeting-payment flow. The application already contained Razorpay order creation, Checkout, server-side payment verification, and webhook handlers; this task did not duplicate or replace that implementation.

**Files Created:**
- None.

**Files Modified:**
- `.env` (ignored local configuration; renamed the confirmed key ID and API secret variables without displaying their values)
- `README.md`
- `src/Codehistory/code.md`

**Functionality Added:**
- Enabled the existing payment integration to read `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` from the local environment.
- Documented test-mode rollout and the separate webhook secret requirement.

**Existing Functionality Modified:**
- Existing meeting booking already creates server-priced Razorpay orders, opens Checkout, verifies the checkout signature and captured payment with Razorpay before confirming the booking, and processes signed/idempotent webhooks when configured.
- The first eligible booking remains free; subsequent bookings require payment verification.

**Dependencies:**
- None.

**Database Changes:**
- None. Existing `Payment` and `PaymentWebhookEvent` tables are used.

**Security:**
- Credential values were not printed or added to source control. The local Key ID was checked for the Razorpay test-mode prefix without displaying it.
- The API secret remains server-side; only the Key ID is returned for Checkout.
- No real payment was initiated. A webhook secret was not present and was not guessed or substituted for the API secret.

**Testing:**
- Confirmed the local `.env` now contains the expected Key ID and API secret variable names and that the Key ID uses the test-mode prefix; checked presence only.
- `npm test` - passed (17 tests).
- `npx prisma validate` - passed.
- Local unauthenticated endpoint smoke checks returned 401 for booking order creation, 401 for payment verification, and 503 for webhooks because the webhook secret is not configured.
- `npm run lint` - failed on four existing `react-hooks/set-state-in-effect` errors in the pre-existing untracked `src/Components/Booking/AppointmentCalendar.jsx`; one unrelated layout warning also remains.
- Initial `npm run build` stopped with a `SecurityFatalError` recommending a Next.js security upgrade. After the approved update to Next.js 16.5.0, `npm run build` passed.
- Did not call Razorpay using the credentials and did not run a real/test checkout transaction.

**Pending Tasks / Limitations:**
- Set `RAZORPAY_WEBHOOK_SECRET` to the separately configured webhook secret and register `https://your-domain.example/api/payments/webhook` in Razorpay with `payment.captured`, `payment.failed`, `refund.processed`, and `order.paid`.
- Apply required database migrations to the intended Supabase environment before deploying.
- Perform a controlled test-mode checkout and webhook delivery in staging before enabling live credentials.
- Resolve the existing lint errors before deployment.

### 2026-12-06 - Apply Google OAuth Database Migration

**Summary:**
Applied the existing Google OAuth migration to the Supabase database configured for this workspace after confirming the OAuth callback failure was caused by the missing schema.

**Files Created:**
- None.

**Files Modified:**
- `src/Codehistory/code.md`

**Functionality Added:**
- Enabled Google OAuth account lookup and creation on the configured database.

**Existing Functionality Modified:**
- No application code or existing authentication workflows were changed.

**Dependencies:**
- None.

**Database Changes:**
- Applied and recorded `supabase/migrations/20261115164500_google_oauth.sql`.
- Made `User.passwordHash` nullable and created `OAuthAccount` with its unique constraints and user relationship.

**Security:**
- Confirmed `OAuthAccount` has forced row-level security and the API-role deny policy.

**Testing:**
- `npm test` - passed (16 tests).
- Read-only database verification confirmed the OAuth table, nullable password hash, forced RLS, deny policy, and migration history record.

**Pending Tasks / Limitations:**
- Full interactive Google sign-in was not performed. For production, configure `GOOGLE_REDIRECT_URI` and Google Console authorized redirect URIs to the exact production HTTPS callback.

### 2026-11-15 - Secure Google OAuth Sign-In

**Summary:**
Added Google OpenID Connect Authorization Code sign-in alongside the existing email/password authentication and custom server-side session system.

**Files Created:**
- `src/app/api/auth/google/route.js`
- `src/app/api/auth/google/callback/route.js`
- `src/lib/google-oauth.js`
- `src/lib/password.js`
- `src/lib/session-store.js`
- `supabase/migrations/20261115164500_google_oauth.sql`
- `tests/auth-regression.test.mjs`
- `tests/google-oauth.test.mjs`

**Files Modified:**
- `.env.example`
- `README.md`
- `messages/en.json`
- `messages/es.json`
- `messages/hi.json`
- `messages/hi-Latn.json`
- `messages/ja.json`
- `messages/ro.json`
- `package.json`
- `package-lock.json`
- `prisma/schema.prisma`
- `src/Components/Auth/AuthForm.jsx`
- `src/Components/Auth/AuthForm.module.css`
- `src/app/[locale]/login/page.jsx`
- `src/app/[locale]/signup/page.jsx`
- `src/app/api/auth/login/route.js`
- `src/lib/auth.js`
- `src/Codehistory/code.md`

**Functionality Added:**
- Added localized Google sign-in buttons and OAuth failure messages to existing login and signup pages.
- Added server-side Google authorization and callback endpoints using `openid-client` 6.9.0, with `openid email profile` scopes, PKCE S256, state, nonce, and validated ID-token claims.
- Added case-insensitive existing-email conflict handling without automatic account linking; newly created OAuth accounts are assigned `USER`.
- Added unique OAuth provider/account mappings and support for OAuth-only users without password hashes.
- Rotated existing session records during authentication and retained the established session cookie and logout behavior.

**Existing Functionality Modified:**
- Existing password hashing and email/password signup/login remain supported. Password verification now safely rejects accounts without password hashes.
- Login and session checks now reject users with either a non-`ACTIVE` status or a `blockedAt` timestamp.

**Dependencies:**
- Added `openid-client` 6.9.0.
- `npm install` reported 8 moderate dependency advisories; no unrelated dependency updates were made.

**Database Changes:**
- Added the Supabase PostgreSQL migration `supabase/migrations/20261115164500_google_oauth.sql`. It makes `User.passwordHash` nullable and adds an `OAuthAccount` table with provider/account and provider/user uniqueness, a cascading user foreign key, and forced RLS with API-role access denied.
- The migration was not applied to a live Supabase project.

**Security:**
- OAuth state, PKCE verifier, nonce, and locale are short-lived HTTP-only, SameSite=Lax cookies; state is checked before code exchange and OAuth flow cookies are cleared on callback handling.
- OIDC discovery and `openid-client` Authorization Code validation enforce the provider signature, issuer, audience, expiry, state, nonce, and PKCE checks. Verified email is required before account lookup or creation.
- Redirect URI is fixed by server configuration, must use HTTPS in production, and may use HTTP only for localhost development. Locale redirects are allow-listed.
- Existing accounts with matching verified email are not linked automatically. Google cannot assign or promote the `ADMIN` role; the role is set to `USER` only for newly created accounts.
- Access and refresh tokens are not stored in browser storage or persisted by the application; logs do not include token, code, or provider error contents.

**Testing:**
- `npm test` - passed (16 tests), including OAuth claim/state checks, new-user role, duplicate identity prevention, existing-email conflicts, banned/blocked users, session rotation/logout, and password hashing regression.
- `npm run lint` - passed with one pre-existing warning in `src/app/[locale]/layout.js`.
- `npx prisma validate` - passed.
- `npm run build` - passed, including Prisma client generation and Next.js production build.
- Live Google sign-in and Supabase migration execution were not tested because provider credentials and an authorized database environment were not configured.

**Pending Tasks / Limitations:**
- Configure Google Cloud OAuth consent and web client credentials, set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and per-environment `GOOGLE_REDIRECT_URI`, and apply the reviewed migration before deployment.
- Explicit secure account linking is not implemented. An existing account with the same verified email must continue using password sign-in until that separate workflow exists.
- Run provider callback, production cookie, and migration/RLS integration tests in a configured staging environment.

### 2026-11-14 - Website Functionality Audit and Weekday Booking Enforcement

**Summary:**
Audited the existing authentication, booking, payment, calendar, admin, customer, pricing, and notification implementation. Enforced the stated Monday-Friday business schedule for customer-visible availability, new bookings, and customer/admin rescheduling. The broader audit identified missing or incomplete workflows that need business/provider decisions or setup before implementation.

**Files Created:**
- None.

**Files Modified:**
- `src/lib/booking.js`
- `src/app/api/bookings/options/route.js`
- `src/app/api/bookings/route.js`
- `src/app/api/bookings/[id]/route.js`
- `src/app/api/admin/bookings/[id]/route.js`
- `tests/booking.test.mjs`
- `src/Codehistory/code.md`

**Functionality Added:**
- Added a reusable weekday check and prevented Saturday/Sunday availability and booking/rescheduling.
- Added focused coverage for weekdays, weekends, and invalid date keys.

**Existing Functionality Modified:**
- Weekend dates now appear unavailable and are rejected by booking and rescheduling endpoints, including admin rescheduling.
- Existing free-consultation, cancellation, payment-provider, and service-pricing behavior was not changed.

**Dependencies:**
- None.

**Database Changes:**
- None.

**API Changes:**
- Booking options report weekend dates as unavailable; booking and rescheduling endpoints reject them with the existing unavailable-date response.

**Security:**
- No new security mechanism was introduced. Weekend checks are enforced server-side, not only in the booking UI.

**Testing:**
- `npm test` - passed (7 tests).
- `npm run lint` - passed with one existing warning in `src/app/[locale]/layout.js`.
- `npx prisma validate` - passed.
- `npm run build` - passed, including Prisma generation.
- `git diff --check` reported a trailing blank line in the pre-existing user-edited `src/app/[locale]/services/page.module.css`; that unrelated file was left unchanged.

**Pending Tasks / Limitations:**
- Google OAuth, password-reset delivery, and outbound email are not implemented; Resend/Google variables are placeholders only.
- The repository has no Google Calendar/Meet API integration. The current website booking flow does not synchronize with the external appointment link or receive its confirmation.
- Pricing-page packages are not mapped to database-backed bookable services; the bookable service catalog is admin-managed and currently supports INR.
- Admin customer management/ban controls, monthly holiday calendar/import, public-holiday categories, and admin/customer calendar summaries are not implemented.
- International payment currency handling is not configured.
- Approval/configuration is needed before implementing provider-based email/Calendar integrations and before mapping packages or selecting regional holiday coverage.

- 2026-11-14: Fixed clean-build failures from the intentionally ignored generated Prisma client by running `prisma generate` before `next build`, clarified build-time client generation in the README, and verified Prisma generation and the production build.
- 2026-10-29: Switched the Prisma runtime adapter and schema provider from MariaDB/MySQL to Supabase PostgreSQL, deferred client initialization so builds need no database credentials, added a relational schema migration with check constraints and RLS enabled while denying direct API-role table access, translated MySQL-specific locking queries, bounded and tested Razorpay webhook request bodies, added standard HTTP security headers, upgraded Next.js and transitive dependencies to resolve all npm audit advisories, updated database setup documentation, and retained legacy migration histories without applying them. Existing production data and Supabase project access were not available for migration or integration verification.
- 2026-10-28: Aligned the authenticated customer menu in the responsive navbar, closed header dropdowns on selection/outside click/Escape/navigation, and reorganized the admin dashboard into an icon-led responsive sidebar with preserved booking and configuration workflows.
- 2026-10-26: Made first-time booking settings initialization resilient to simultaneous requests by handling the unique-key race; confirmed production health, unauthenticated 401 responses, regular-user admin 403 response, and booking behavior.
- 2026-10-26: Added localized account-aware header navigation, secure user/admin route guards, admin bootstrap tooling, MySQL booking/availability/holiday/audit schema and migrations, authenticated appointment and admin dashboards, capacity-serialized free/paid booking APIs, server-verified Razorpay checkout/webhooks, and setup/limitation documentation; validated schema, migrations, unit tests, lint, and production build.
- 2026-10-26: Switched local Prisma development from SQLite to the XAMPP MySQL/MariaDB database `karankhetan`; added the Prisma MariaDB adapter, isolated MySQL migrations from the original SQLite history, and documented local environment setup and verification.
- 2026-10-26: Documented the project-specific steps for moving Prisma 7 from SQLite to PostgreSQL, including adapter/configuration changes, a separate PostgreSQL migration history, environment setup, and connection verification.
- 2026-10-20: Added the first Node.js API foundation using Next.js Route Handlers and Prisma 7 with local SQLite; created initial user/session, contact, booking, payment, pricing, availability and audit models, database health/contact/auth endpoints, secure password hashing and server-side session cookies, and connected the localized contact and account forms. Documented local setup and provider configuration placeholders; live email, password reset, payment, Google Calendar and admin workflows remain for later phases.
- 2026-10-19: Added responsive, localized login and signup pages that reuse the shared site shell and navy/gold visual language; added client-side validation and password visibility controls, and clearly marked authentication as unconfigured so credentials are not submitted.
- 2026-10-14: Ensured the consultation button stays hidden in the responsive header by scoping its mobile visibility rule to the navigation, and verified the layout across phone and desktop widths.
- 2026-10-14: Switched the development server to Next.js Webpack mode after reproducing recurring full-page reloads caused by Turbopack app-endpoint panics; verified the route stays stable.
- 2026-10-14: Added the supplied Karan Khetan logo to the responsive shared header and browser favicon, with compact spacing for narrow mobile screens.
- 2026-10-13: Added the client’s official LinkedIn profile URL to the footer and contact page, styled the profile button with a navy-and-gold icon treatment to match the brand, and removed the outdated phone-number entries from the site copy and metadata.
- 2026-10-12: Migrated all six localized route layouts and shared header, footer, disclaimer, and recommendations styling to CSS Modules; tightened responsive grids, forms, images, spacing, and mobile navigation while retaining the existing navy/gold design tokens.
- 2026-10-12: Added a localized contact form reset button that clears entered values and restores the form's default selections.
- 2026-10-12: Removed underlines from footer navigation links while preserving the existing link styling for footer contact and social links.
- 2026-10-12: Replaced the browser-native language selector with a keyboard-accessible disclosure menu styled to match the navy-and-gold site theme; preserved locale switching on the current route and added responsive styling.
- 2026-10-08: Added next-intl locale routing and a language selector for English (default), Hindi, Romanized Hindi, Japanese and Spanish. Localized shared navigation, footer, disclaimer, home page and contact form; preserved page routes when switching locales and documented locale configuration in src/i18n.
- 2026-10-08: Added the About page SEO metadata and structured data from the legacy about.html page, including title, description, canonical URL, Open Graph metadata, and Person schema for search visibility.
- 2026-10-08: Added page-specific SEO metadata (title, description, canonical URL, Open Graph data, and relevant keywords) to the home, services, credentials, pricing, and contact routes. Added the Services page LegalService structured data from the legacy HTML.
- 2026-10-08: Added the existing professional portrait to the home page and a relevant education/professional photo gallery to Credentials, using descriptive alt text and responsive Next.js images. Reviewed asset contents and excluded a social-media screenshot and redundant office portraits.
- 2026-10-08: Added a responsive, keyboard-accessible BCI Rule 36 informational disclaimer modal with a blocking overlay, four disclosures, localStorage consent, and a disagree redirect.
- 2026-10-10: Fixed the locale configuration to support the required five-language routing set (English, Hindi, Romanian, Spanish, and Japanese), updated the language selector to the correct options, and added Romanian translations for the site.
- 2026-10-10: Verified the live Google Calendar Primary Consultation booking page is set to 60-minute appointments. The website links to this hosted appointment schedule and does not control its duration; change the schedule duration to 45 minutes in the Google Calendar appointment schedule settings.
- 2026-10-10: Added a multilingual, text-only “Recommended by” section to the home page with five supplied professional profiles, verified institutional roles where available, and clearly labeled placeholders instead of unprovided testimonials.

### 2026-11-12 - Repair Supabase Prisma Client Provider Mismatch

**Summary:**
Regenerated Prisma Client from the current PostgreSQL schema after diagnosing stale MySQL provider metadata. The configured Supabase PostgreSQL connection was reachable before and after the fix.

**Files Created:**

- None.

**Files Modified:**

- `src/generated/prisma/**` (generated client artifacts).
- `src/Codehistory/code.md`.

**Functionality Added:**

- None.

**Existing Functionality Modified:**

- Prisma now initializes with the PostgreSQL provider required by the active schema and `PrismaPg` adapter.

**Dependencies:**

- None.

**Database Changes:**

- None.

**Security:**

- Connectivity checks did not print database credentials or raw connection errors.

**Testing:**

- `npx prisma validate` passed.
- `npx prisma generate` completed successfully.
- Direct PostgreSQL `SELECT 1` passed.
- A live Prisma query against the `User` table passed after regeneration.
- `npm test` passed (6 tests).
- `npm run lint` passed with one existing custom-font warning in `src/app/[locale]/layout.js`.
- `npm run build` passed; Next.js emitted dependency cache warnings from `next-intl`.

**Pending Tasks / Limitations:**

- The unreferenced root `db.js` still uses `SUPABASE_URL` and `SUPABASE_API_KEY`; the application uses Prisma with `SUPABASE_DB_URL`. That legacy file was not changed.

### 2026-12-06 - Automatic Google Calendar Booking Sync

**Summary:**
Added a one-time admin-only Google Calendar authorization and server-side event synchronization for confirmed appointments. Customers receive invitations to individual private events without access to the organizer's calendar.

**Files Created:**
- `src/lib/google-oidc.js`
- `src/lib/google-calendar.js`
- `src/app/api/admin/calendar/google/connect/route.js`
- `src/app/api/admin/calendar/google/callback/route.js`
- `src/app/api/admin/calendar/sync/route.js`
- `supabase/migrations/20261206200000_google_calendar_sync.sql`
- `tests/google-calendar.test.mjs`

**Files Modified:**
- `.env` (ignored local configuration; generated a 32-byte Calendar token encryption key without displaying it)
- `.env.example`
- `README.md`
- `prisma/schema.prisma`
- `src/Codehistory/code.md`
- `src/Components/Booking/AdminDashboard.jsx`
- `src/Components/Booking/AdminDashboard.module.css`
- `src/Components/Booking/BookingFlow.jsx`
- `src/app/[locale]/admin/page.jsx`
- `src/app/api/admin/bookings/[id]/route.js`
- `src/app/api/admin/settings/route.js`
- `src/app/api/bookings/[id]/route.js`
- `src/app/api/bookings/route.js`
- `src/app/api/payments/verify/route.js`
- `src/app/api/payments/webhook/route.js`
- `src/lib/google-oauth.js`

**Files Deleted:**
- None.

**Functionality Added:**
- Added an admin-only Google OAuth Authorization Code flow with `openid`, `email`, and Calendar Events scopes, PKCE, state, nonce, verified identity claims, and a separate callback URI derived from the existing configured OAuth origin.
- Added private event creation after free booking confirmation or verified payment, event updates after rescheduling, event deletion after cancellation, and idempotent retry handling.
- Added a Business settings control to connect/reconnect the organizer calendar and retry up to 100 pending event syncs.
- Added customer-facing confirmation messaging for invitation sent versus sync pending.

**Existing Functionality Modified:**
- Existing Google/password login and custom server-side sessions remain in place. Calendar authorization is a separate admin-only grant; customers do not authorize the app.
- Existing booking/payment confirmation is preserved when Google Calendar is unavailable; failed synchronization is recorded for retry.
- Admin settings responses now explicitly omit encrypted credentials. Customer booking responses omit the internal Google Calendar event ID.

**Dependencies:**
- None added or updated. Reused the existing `openid-client` package.

**Database Changes:**
- Added optional encrypted refresh-token/account fields to `BusinessSetting`, plus sync status/time fields to `Booking`.
- Added the additive Supabase migration `supabase/migrations/20261206200000_google_calendar_sync.sql`; it was not applied to a live database.
- Existing table RLS policies remain unchanged; the refresh token is encrypted with AES-256-GCM before storage.

**API Changes:**
- Added `GET /api/admin/calendar/google/connect`, `GET /api/admin/calendar/google/callback`, and admin-only `POST /api/admin/calendar/sync`.
- Booking creation, payment verification/webhooks, rescheduling, and cancellation now attempt the corresponding server-side calendar sync.

**Security:**
- Calendar OAuth start and callback require an active admin session. Callback validates state, nonce, PKCE, OIDC signature/issuer/audience/expiry, verified email, and a match with `GOOGLE_CALENDAR_ID`.
- Refresh tokens are encrypted at rest using a server-only 32-byte key. Tokens, authorization codes, and calendar credentials are never sent to client code or logged.
- Event payloads are private, invitations use `sendUpdates=all`, and the application does not list calendars or share organizer calendar access.

**Testing:**
- `npm test` - passed (24 tests), including token encryption/tamper detection, verified identity checks, event insert/update/delete, provider failure handling, and cancellation-during-creation race handling.
- Targeted ESLint on all changed JavaScript files - passed.
- `npx prisma validate` - passed.
- `npm run build` - passed.
- `git diff --check` - passed.
- `npm run lint` - remains blocked by four existing `react-hooks/set-state-in-effect` errors in `src/Components/Booking/AppointmentCalendar.jsx`; one existing layout warning remains in `src/app/[locale]/layout.js`.
- Live Google consent/API event creation and Supabase migration application were not performed.

**Pending Tasks / Limitations:**
- Review and apply the new Supabase migration before deploying this code. Configure the Google Calendar API, consent-screen scope, both callback URIs, and a durable server encryption key in each environment.
- An admin must complete the one-time authorization using the Google account matching `GOOGLE_CALENDAR_ID`. Google external-app verification may be required; apps left in Testing can have refresh tokens expire after seven days.
- Google sends an invitation, but whether it immediately appears on a guest's calendar depends on that guest's invitation settings. The integration does not create Google Meet links.

### 2026-12-06 - Align Next.js Version for Hostinger Builds

**Summary:**
Corrected the Next.js version mismatch between `package.json` and the existing lockfile, and documented Linux-target dependency installation and SWC cache ownership requirements for Hostinger.

**Files Created:**
- None.

**Files Modified:**
- `package.json`
- `README.md`
- `src/Codehistory/code.md`

**Files Deleted:**
- None.

**Functionality Added:**
- Documented Hostinger Linux install/build commands using `npm ci --include=optional` so platform-native SWC packages are installed on the target host.

**Existing Functionality Modified:**
- `package.json` now pins Next.js to 16.5.0, matching `package-lock.json`, the installed package, and `eslint-config-next`. The lockfile already contained the Linux SWC optional packages and required no change.

**Dependencies:**
- No package added or upgraded; corrected the manifest to match the already locked Next.js 16.5.0 release.

**Database Changes:**
- None.

**API Changes:**
- None.

**Security:**
- No `.env` values or credentials were read or changed. Documented that the SWC cache must be a real directory owned by the build user with mode `0700`.

**Testing:**
- `npm ls next @swc/core --depth=2` - passed; Next.js and SWC dependency tree is consistent.
- `npm run build` - passed locally with Next.js 16.5.0.
- `npm test` - passed (24 tests).
- `git diff --check` - passed.

**Pending Tasks / Limitations:**
- The reported Hostinger cache ownership/mode issue is outside the repository. Hostinger Connector tools were unavailable in this session, so the server cache was not inspected or modified and a remote rebuild was not performed.
- The current checked-in Next.js/SWC packages do not reference `SWC_NATIVE_BINDING_CACHE`; do not rely on that environment variable unless Hostinger confirms its support for the build runtime.

### 2026-12-07 - Register Hostinger MCP in VS Code

**Summary:**
Added workspace-level Hostinger MCP server registrations for the official launcher. VS Code has not loaded the new servers in the current agent session yet.

**Files Created:**
- `.vscode/mcp.json`

**Files Modified:**
- `src/Codehistory/code.md`

**Files Deleted:**
- None.

**Functionality Added:**
- Registered the Hostinger hosting and ecommerce MCP servers in the VS Code workspace configuration.

**Existing Functionality Modified:**
- None.

**Dependencies:**
- None.

**Database Changes:**
- None.

**API Changes:**
- None.

**Security:**
- No credentials or secrets were added to the repository. The server definitions use the official Hostinger launcher and the existing cached OAuth session.

**Testing:**
- Parsed `.vscode/mcp.json` and confirmed both server definitions are present.
- Hostinger tools were not available to the current agent session, so no account/site state could be queried.

**Pending Tasks / Limitations:**
- Reload the VS Code window and resume the same prompt so the MCP tools load; then verify the Hostinger account and check the exact domain state.
