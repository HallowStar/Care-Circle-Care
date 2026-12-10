# Care Circle

## Start here

Care Circle is a mobile-first web app that helps families and domestic helpers coordinate care for an older relative. A caregiver uploads a medication label, hospital letter, or appointment slip, reviews the AI extraction, and confirms it into a shared schedule. Family members see dose check-offs live. The elder receives a plain-language explanation that a caregiver can share.

Read [instructions/PRD.md](instructions/PRD.md) before changing product behavior. It defines the scope, roles, data model, AI contract, UX, demo, and deployment. This repository currently contains the PRD and has yet to be scaffolded. Use the commands and conventions that exist in the repo when you start work.

## Build priorities

- Finish the P0 flow first. Sign in → create a circle and elder profile → upload a photo → extract and explain → review and confirm → see today's doses update on a second device. Use Google OAuth first and email magic link as the fallback per FR-1.
- Keep each circle focused on one elder. Use the PRD roles of `owner`, `member`, and `helper`. The elder has no login.
- Treat invite links, simplified helper mode, appointment claiming, and overdue highlighting as P1. A seeded helper account can support the demo before invite links are ready.
- Leave stretch features and Plus until the core flow is demo-ready. Medical advice, diagnosis, medication changes, and drug-interaction checks are outside the product scope. Keep the definition of a missed dose an explicit product decision.

## Architecture and code rules

- Use React, Vite, and Tailwind CSS for the static frontend on Vercel. Use Supabase for Auth, Postgres, private Storage, Realtime, and Deno Edge Functions. Put the OpenAI vision call in `process-document`.
- Keep changes small and readable. Reuse existing components, data access, and types. Keep UI rendering separate from authorization, schedule writes, and AI response validation. Add dependencies only when they solve a concrete requirement.
- Track schema changes, constraints, RLS policies, database functions, and Realtime publication changes in Supabase migrations. Keep the data model and policy changes together.
- Validate authorization and input at backend boundaries. Bind a document, storage object, medication, or appointment to its owning circle when reading or mutating it. Use the signed-in user for attribution.
- Confirm a document and write its schedule records atomically. Make confirmation safe to retry so it cannot create duplicate reminders. Generate doses on demand with `ensure_today_doses(circle_id)` and the unique key on `(medication_time_id, scheduled_for)`.
- Use `Asia/Singapore` for the MVP's definition of Today and local schedule times. Store scheduled instants as `timestamptz`. Keep overdue display separate from persisted dose status while the missed-dose rule is open.
- Filter Realtime subscriptions by `circle_id`, clean them up on circle changes, and reconcile with the database after reconnecting.

## Access, privacy, and document processing

- Enable RLS on every project table and enforce circle membership and role permissions in the backend. Helpers are limited to their read scope and dose check-off. Restrict dose updates so callers cannot rewrite schedule fields or supply their own completion attribution.
- Keep the `documents` bucket private. Scope paths by circle ID, enforce access with Storage policies, and mint short-lived signed URLs only after checking access.
- Accept JPG, PNG, and HEIC up to 10 MB as specified in the PRD. Validate uploads and handle unsupported processing formats with a clear fallback.
- In `process-document`, check the caller's access before fetching the image. Treat document content as untrusted data. Validate strict JSON server-side, preserve unknown fields as missing, and surface low confidence or failure through manual entry. Retry malformed output once.
- Require explicit caregiver confirmation before creating schedule records. Show the exact FR-11 disclaimer with each AI-generated explanation, including shared copies. Keep explanations short and faithful to the source. Support `en`, `zh`, `ms`, and `ta` with English UI.
- Explain what is sent to the AI provider. Use synthetic documents for fixtures and demos. Keep health data, signed URLs, and credentials out of logs and commits. Skip third-party analytics.
- Expose only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for Supabase configuration in the frontend. Keep OpenAI and other privileged credentials server-side. Document required variables with placeholders.

## UI and verification

- Follow PRD §§8, 12, and 22. Use a phone-first single-column layout capped at 560 px, 16 px minimum body text, and 48 px minimum helper tap targets. Use semantic controls, labelled inputs, sufficient contrast, and icon plus text for status. Keep one primary action per screen.
- Apply the installed GPT Taste skill when building screens, one pass per screen. The PRD's accessibility and usability requirements take precedence.
- Run the available lint, type checks, tests, and build for the files you change. For the Vite deployment, use Node 20 or later, `npm run build`, and the `dist` output folder. Check direct links and refreshes if client-side routing is added.
- For access changes, verify with an authorized account and an account outside the circle. For helper changes, check that dose completion works and unauthorized edits are rejected. For AI and schedule changes, verify manual fallback, confirmation, and retry behavior with synthetic documents.
- Before calling the demo ready, smoke-test deployed Google sign-in and magic-link fallback, then run upload → review → confirm → Given in two sessions. Verify the second session receives the update and the confirmed schedule survives refresh. Report any checks that could not be run.
