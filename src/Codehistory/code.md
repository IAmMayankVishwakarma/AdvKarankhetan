# Code history

- 2026-10-14: Resolved the main/themeChange package script conflict by retaining Webpack for both development and production builds.
- 2026-10-13: Removed all visible phone numbers and phone links from the site footer, contact page, and legacy static pages while keeping email and LinkedIn contact options intact.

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
