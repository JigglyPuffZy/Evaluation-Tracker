# Customer Satisfaction Measurement

DOST RO2 training evaluation and customer satisfaction dashboard, built with React, TypeScript, Vite, and Supabase. It supports public feedback forms, CSV/Excel imports, training summaries, charts, and PDF reports.

## Development

1. Install dependencies with `npm ci`.
2. Configure the existing Supabase project in a local `.env` file. Supported variables are `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (or `VITE_SUPABASE_PUBLISHABLE_KEY`), and `VITE_SUPABASE_USE_PROXY`.
3. Run `npm run dev`.

The app validates the Supabase project against its configured project reference. Keep the environment, `src/lib/supabaseEnv.ts`, and the proxy destination in `vercel.json` consistent. Never put a service-role key in a `VITE_*` variable.

The Supabase proxy is enabled by default. Vite proxies `/api/supabase` during development; Vercel supplies the same proxy and client-side routing rewrites in production. `npm run preview` previews the static build but does not provide that API proxy.

## Checks and build

- `npm run lint` checks the code with Oxlint.
- `npm run build` validates the Supabase environment, type-checks the app, and creates the production build in `dist/`.

`npm test` runs the CSF browser and database regression tests. Database tests use an in-memory PostgreSQL instance (PGlite). Browser requests are intercepted and use that test database; no live records are accessed. On Windows the tests use installed Chrome. For CI, run `npx playwright install chromium` and set `PLAYWRIGHT_CHANNEL=chromium`.

## Database maintenance

SQL files are manual maintenance tools, not application runtime imports. Keep the following scripts for setup and support:

- `supabase/setup.sql`: initial schema and setup. This script includes reset operations; review it before using it on an existing database.
- `supabase/feedback-forms.sql`: public feedback form schema and functions.
- `supabase/feedback-forms-csf.sql`: customer satisfaction form support.
- `supabase/csf-rev7.sql`: legacy paper-form reporting support.
- `supabase/csf-iso-survey.sql`: validated CSF survey submissions, consent receipts, active-user access rules, and duplicate retry protection.
- `supabase/csf-iso17025.sql`: separate laboratory responses, validated public submissions, and laboratory title/version/importance-scale configuration.
- `supabase/csf-landing-survey.sql`: dedicated general landing survey and its published metadata RPC.
- `supabase/landing-stats.sql`: aggregate-only public statistics RPC (`get_public_landing_stats`) that powers the live results on the `/welcome` page. Until it is applied, the page shows a static summary instead.
- `supabase/create-admin.sql`: administrator account maintenance.
- `supabase/features-queries.sql`: operational queries.
- `supabase/verify-graphs.sql`: chart data diagnostics.

See `DEMO-CHECKLIST.md` for the application walkthrough and maintenance examples. Files under `output/` and `tmp/` are local documents, review notes, and source records; they are not required by the application build.

## CSF survey setup

For an existing database with CSF support, apply `supabase/csf-iso-survey.sql` in the Supabase SQL Editor before deploying the updated app. For a new installation, run the feedback form scripts in the order listed above after initial setup. Do not rerun the reset script on an existing database. The survey migration adds a nullable submission ID and a unique index, replaces the submission RPC, and preserves historical answers.

Existing CSF links at `/f/:slug` use the six-step survey automatically. The combined Training Evaluation → CSF link, paper printing (`?print=1`), and staff review of historical responses remain available. Existing active-user profile checks authorize response readers; anonymous submissions go through the validated RPC and cannot read individual answers.

In **Forms**, expand **CSF privacy and optional fields** on a link card to configure the agency name, DPO email, retention period, privacy notice, and optional contact/address collection. Set the agency's actual DPO address and retention period before sharing the survey. Contact/address collection is disabled by default. Settings are stored under `feedback_forms.section_config.csfSurvey`.

All eight service ratings, overall satisfaction, recommendation, and consent are required. Explanations for ratings 1–3 are requested separately; explanations and general comments remain optional. The server records the consented notice, its receipt timestamp, and the submission timestamp. An unconfirmed save retains the exact request and disables editing until retry, so a lost confirmation cannot create a second record. A successful restart generates a new submission ID. Answers are held in memory and are not persisted to browser storage.

## ISO 17025 laboratory survey

The application name is **Customer Satisfaction Measurement**. The existing ISO 9001 survey title remains **Customer Satisfaction Feedback**; laboratory survey titles and versions are independently configurable.

Apply `supabase/csf-iso17025.sql` after the ISO 9001 migration above, before deploying this feature. It creates `lab_responses` and the `submit_public_lab_feedback` RPC. It does not move or rewrite existing ISO 9001 responses. Both migrations are safe to reapply.

Published CSF links have an **ISO 9001 / ISO 17025** selector. A direct laboratory link is `/f/:slug?survey=iso17025`; the plain URL still defaults to ISO 9001. Switching survey types starts a new form; Back/Next within either survey preserves all answers. The laboratory survey has four input steps and a separate completion screen. The combined training-evaluation link and ISO 9001 print links retain their behavior.

The ISO selector and **Survey / Admin** navigation also appear on the landing/sign-in page (`/login`, reached from the main URL when signed out). Selecting an ISO standard or Survey displays the actual questionnaire directly; visitors do not enter a link or form code. Admin shows the existing staff sign-in.

Apply `supabase/csf-landing-survey.sql` after both survey migrations to enable the direct landing questionnaires. This creates one dedicated **General Customer Satisfaction** form and a read-only `get_public_landing_form` RPC. Landing responses are attached to that form, with ISO 9001 and ISO 17025 answers still stored separately. Existing training forms and responses are not modified. Configure the general form's privacy and laboratory settings under Forms. The migration is safe to reapply and does not republish a paused general form; the landing questionnaire is unavailable while its dedicated form is unpublished.

Under **Forms**, each CSF card provides a direct laboratory link, separate ISO 17025 results, and **ISO 17025 title, privacy and importance scale** settings. Settings live under `feedback_forms.section_config.labSurvey`. Configure the agency, collection purpose, actual DPO email, retention period, title, version and five importance labels. Satisfaction and importance ratings are stored independently. Importance labels cannot use satisfaction words such as Excellent or Poor; invalid stored labels fall back to importance terms. Each response records the labels and version actually presented.

The privacy notice includes authorized individual access, aggregate reporting, voluntary participation, optional personal details, retention and data-subject rights. The rights wording references the [National Privacy Commission's guidance](https://privacy.gov.ph/data-subject-rights/). The server validates the notice and configuration snapshots and records consent with its own timestamp. If settings change before submission, answers are retained and the respondent is asked to review them and consent again when the notice changed.

Laboratory individual responses use the existing active-user RLS checks; anonymous users can submit through the RPC but cannot read or write the table directly. The staff results page provides separate aggregate satisfaction/importance ratings and expandable individual responses. Link deletion accounts for both response tables: leaving the results checkbox unticked keeps laboratory responses and pauses the link, including when the link has only laboratory responses.

`npm test` covers both surveys, including independent storage, conditional fields, every required rating, configuration changes, failed/missing save receipts, duplicate-safe retries, form resets, access rules and staff configuration/results. All API traffic in browser tests is intercepted and routed to the isolated test database.
