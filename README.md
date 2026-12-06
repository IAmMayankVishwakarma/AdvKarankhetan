This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Backend setup

The API uses Next.js Node.js Route Handlers and Prisma ORM with Supabase
PostgreSQL. Database access is server-side; the browser talks only to the
application API. Do not expose `SUPABASE_DB_URL` to client code.

1. Create a Supabase project and copy the server-side PostgreSQL connection
   string from Project Settings > Database into `.env` as `SUPABASE_DB_URL`.
   Keep the password secret. Use the connection mode recommended for the
   deployment host; a transaction pooler may be needed on serverless hosts.
2. Copy `.env.example` to `.env` and set the required variables.
3. Install the Supabase CLI if needed, authenticate, and link this repository to
   the intended project:

   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   ```

4. Review the migration, then apply it to the linked project:

   ```bash
   npx supabase db push
   ```

5. Run `npm run dev`.

The active database schema is versioned under `supabase/migrations`. The
`prisma/migrations` and `prisma/migrations-mysql` directories are retained as
historical SQLite/MySQL records only; do not apply them to Supabase. Prisma
remains the application ORM, while Supabase PostgreSQL is the only persistent
database.

The migration creates an empty schema; it does not copy records from the former
SQLite or MySQL databases. Before moving existing data, make a verified backup
of each source database, import into a separate Supabase project or staging
schema, preserve the current string IDs, and reconcile row counts and key
relationships for every table before switching production traffic. Test booking
capacity and payment state after import. Do not delete or modify source data
during this process. No production database credentials or data dump were
provided, so a data transfer has not been run.

RLS is enabled and forced for all application tables. `anon` and `authenticated`
Supabase API roles have no table privileges and receive explicit deny policies;
the existing application uses its server-side custom sessions and user/admin
authorization checks. The privileged database connection must therefore remain
server-only. No Supabase Auth, browser database client, storage bucket, or
service-role key is configured by this migration. Requests to expose database
tables directly to Supabase clients require a separate RLS design and security
review.

The Next.js server adds `nosniff`, frame denial, referrer, and permissions
headers. Configure HSTS at the HTTPS deployment edge.

## Hostinger Node.js deployment

For Hostinger's Linux build environment, install dependencies on the server
from the lockfile with optional platform packages included:

```text
npm ci --include=optional
npm run build
```

Do not upload a Windows `node_modules` directory to the Linux host. The lockfile
includes the Linux GNU and musl SWC packages; installing on the target host lets
npm select the matching native binary.

If a build log reports that the SWC native-binding cache is not owned by the
build user or is not mode `0700`, repair that exact cache directory in the
Hostinger build environment/terminal as the Node.js app user. It must be a real
directory, not a symlink. The app code cannot change ownership of a directory
belonging to another system user.

## Accounts and appointments

Visitors can register and log in at `/en/signup` and `/en/login`. New users always
receive the `USER` role. Users can book at `/en/book` and view their own bookings
at `/en/account`; account ownership is checked on the server. The first booking
is made free and consumes eligibility immediately; cancellation does not restore
it. Bookings use the configured business timezone, daily limits, operating hours,
and holidays. New appointments are restricted to India Standard Time, 09:00–17:00,
with a hard maximum of 12 per day. Administrators may set a lower daily limit or
close a date.

To create the first administrator safely:

1. Register the account that should be the administrator.
2. Set `ADMIN_BOOTSTRAP_EMAIL` in `.env` to that account's exact email.
3. Run `npm run admin:promote -- admin@example.com`, replacing the argument with
   that same email.
4. Remove `ADMIN_BOOTSTRAP_EMAIL` from the environment after promotion.

The account can then access `/en/admin`. Admin APIs independently enforce the
`ADMIN` role. The dashboard manages service/pricing, business defaults, daily
availability, holidays, and appointment status/rescheduling. The appointment
calendar combines booked appointments, daily capacity, and holidays; select a
date to adjust its limit, close it, or add/update a holiday without entering a
date manually. Apply pending Supabase migrations with `npx supabase db push`
before deploying scheduling changes.

The admin appointment calendar shows bookings created on this site. Google
Calendar synchronization is available after the admin completes a one-time
Calendar connection described below. Keep all Calendar credentials on the
server; customers receive event invitations, not access to the organizer's
calendar.

## Google sign-in

Google sign-in uses the server-side OpenID Connect Authorization Code flow.
In Google Cloud Console, configure an OAuth consent screen and create an OAuth
client ID of type **Web application**. Add the exact local callback
`http://localhost:3000/api/auth/google/callback` and your production callback
`https://your-domain.example/api/auth/google/callback` as authorized redirect
URIs. Set these server-only variables for each environment:

```env
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
GOOGLE_REDIRECT_URI="http://localhost:3000/api/auth/google/callback"
```

For production, set `GOOGLE_REDIRECT_URI` to the registered HTTPS callback.
The application requests only `openid email profile`, uses state, nonce, and
PKCE, and validates Google's signed ID token before using its identity. Google
accounts are stored in the `OAuthAccount` table; new accounts always receive the
`USER` role and use the application's existing server-side sessions. Existing
email/password accounts are not automatically linked: sign-in with a matching
email is rejected until a secure account-linking workflow is explicitly added.
Apply the additive Supabase migration with the existing reviewed
`npx supabase db push` procedure before deploying the OAuth code. Do not apply
the historical Prisma SQLite/MySQL migrations.

## Google Calendar booking synchronization

The admin connects the organizer calendar once; customers do not authorize the
site or receive access to the organizer's calendar. After connection, confirmed
free bookings and successfully paid bookings create a private event and send an
invitation to the customer's booking email. Rescheduling updates the event and
cancellation deletes it. A failed provider sync does not undo a confirmed
booking; the admin can retry pending synchronization from Business settings.

1. In Google Cloud Console, enable the **Google Calendar API** for the OAuth
   project used for sign-in and add
   `https://www.googleapis.com/auth/calendar.events` under the OAuth consent
   screen's Data Access scopes. Publish the consent screen and complete Google's
   verification if required for the chosen app audience; refresh tokens for
   external apps left in Testing can expire after seven days.
2. Keep the existing login callback registered and add the Calendar callback as
   an authorized redirect URI:

   ```text
   http://localhost:3000/api/admin/calendar/google/callback
   https://your-domain.example/api/admin/calendar/google/callback
   ```

   `GOOGLE_REDIRECT_URI` remains the login callback and must not be changed to
   the Calendar callback.
3. Configure these server-only variables. `GOOGLE_CALENDAR_ID` should be the
   primary calendar email of the Google account that will authorize access.

   ```env
   GOOGLE_CALENDAR_ID="owner@example.com"
   GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY=""
   ```

   Generate a separate 32-byte encryption key locally with
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`.
   Store the result only in the server environment and back it up securely.
   Never paste it into source control, browser code, logs, or chat. The app
   encrypts the OAuth refresh token using AES-256-GCM before storing it in
   `BusinessSetting`. All app instances using the same database must use the
   same encryption key; losing or changing it requires reconnecting the
   organizer calendar.
4. Review and apply the additive Supabase migration before deploying:

   ```text
   supabase/migrations/20261206200000_google_calendar_sync.sql
   ```

   Use the existing reviewed `npx supabase db push` procedure. Do not apply
   historical Prisma SQLite/MySQL migrations.
5. Sign in as an admin, open `/en/admin`, choose **Business settings**, and
   select **Connect Google Calendar**. Authorize the same account as
   `GOOGLE_CALENDAR_ID`. The consent is one-time; the app stores the refresh
   token encrypted server-side and uses it to sync future bookings without
   per-booking approval.

The OAuth flow uses state, nonce, PKCE, verified Google identity claims, and
the existing admin session. It requests the Calendar events scope only for this
admin connection. Events are private, the site does not list calendars or share
calendar access, and attendee invitations are sent with Google Calendar
`sendUpdates=all`. Whether an invitation immediately appears on a guest's
calendar can also depend on that guest's Google Calendar invitation settings.
No Google Meet conference link is created.

## Razorpay

Paid appointments stay pending until Razorpay confirms a captured payment. Set
these server-only variables in `.env` (never expose them in client code):

```env
RAZORPAY_KEY_ID=""
RAZORPAY_KEY_SECRET=""
RAZORPAY_WEBHOOK_SECRET=""
```

Configure a Razorpay webhook to
`https://your-domain.example/api/payments/webhook`, using the same webhook secret.
Subscribe to `payment.captured`, `payment.failed`, `refund.processed`, and
`order.paid`. Browser checkout signatures are checked on the server and payment
details are fetched from Razorpay before confirming a booking. Webhook event IDs
are stored uniquely to make deliveries idempotent.

Use Razorpay test-mode API keys for staging and verify the full checkout before
switching to live-mode keys. Keep `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`
server-side; the application sends only the public Key ID to Checkout. Set
`RAZORPAY_WEBHOOK_SECRET` to the webhook secret configured in the Razorpay
Dashboard (it is separate from the API Key Secret). The webhook URL must be
reachable by Razorpay; localhost is not sufficient for webhook delivery.

The 15-minute pending reservation expires; a late captured payment is not allowed
to confirm an expired booking and requires support to arrange any refund. Cancelling
a paid appointment does not automatically issue a refund. Email notifications,
automated refunds, password recovery, and built-in login rate limiting are not
implemented; configure rate limiting at the hosting/WAF layer before production.
Set the production `SUPABASE_DB_URL` and Razorpay variables in the hosting
provider's secret store. Apply reviewed schema changes with `npx supabase db
push` before deploying application code. Keep a database backup before every
production migration; rollback should use a reviewed forward migration or
restore into a separate project, not an unreviewed destructive reset.

## Validation

Run `npm test`, `npm run lint`, `npx prisma validate`, and `npm run build`.
The build generates the ignored Prisma client before compiling; Prisma
generation and production builds do not need a reachable database. Database
migrations and CRUD/RLS integration tests do.
The automated tests cover the date/timezone helpers; payment-provider behavior
still requires Razorpay test credentials and webhook testing in the provider
dashboard.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
