# Care Circle: Product Requirements Document

**Event:** Supabase Builder Day, Singapore (10 December 2026)
**Format:** Solo build, 90 minutes
**Status:** Draft v1.0
**One-line pitch:** Care Circle helps families look after their elderly parents together, turning confusing medical documents into simple reminders everyone can follow, in the language Mum understands.

---

## 1. Overview

Care Circle is a web app (mobile-first) where a family forms a shared "care circle" around an elderly relative. A caregiver uploads a photo of a medication label, hospital letter, or appointment slip. AI extracts the structured details, explains them in plain language in the elder's preferred language, and creates shared medication and appointment reminders. Every family member and the domestic helper see the same live schedule and can tick off tasks in real time.

## 2. Problem Statement

Singapore is ageing fast, with roughly one in four citizens projected to be 65 or older by around 2030. Many working adults sit in the "sandwich generation", caring for children and elderly parents at once. Care today is coordinated informally:

- **Fragmented coordination.** Siblings, parents, domestic helpers, and clinics sync over WhatsApp groups, handwritten notes, and memory. Nobody has a single source of truth.
- **Confusing documents.** Medication labels, discharge summaries, and appointment slips are dense, in English medical jargon, and hard for elders (who may be more comfortable in Mandarin, Malay, Tamil, or dialects) to understand.
- **Missed doses and appointments.** With multiple medications and caregivers, it is hard to know whether a dose was given or who is bringing Dad to his appointment. Mistakes have real health consequences.
- **Caregiver exhaustion.** The primary caregiver carries the mental load of tracking everything and has no lightweight tool built for the way Singapore families actually care (multi-generational, multilingual, helper-supported).

Existing tools only partly address this. HealthHub is patient-centric and does not support family coordination or translation. Generic reminder apps are English-first and single-user.

## 3. Goals and Non-Goals

### 3.1 Goals

1. Let a caregiver go from **photo of a document to a saved, shared reminder in under 60 seconds**.
2. Give every member of a care circle a **real-time shared view** of today's medications and upcoming appointments.
3. Provide a **plain-language explanation in the elder's preferred language** (English, Mandarin, Malay, Tamil).
4. Offer a **dead-simple helper view** with large buttons and a daily checklist.
5. Demonstrate Supabase visibly: Auth, Postgres, Storage, Realtime, Edge Functions.
6. Ship a deployed, demo-ready app by the end of the 90-minute window.

### 3.2 Non-Goals (for this build)

- Not a medical record system and not a competitor to HealthHub.
- No medical advice, diagnosis, or drug-interaction checking.
- No native mobile apps (a responsive web app or PWA only).
- No integration with clinic or government systems.
- No billing, insurance, or telehealth.
- No elder-facing login (the elder receives content via shared text or audio, not an account).

## 4. Target Users and Personas

| Persona | Role | Needs | Tech comfort |
|---|---|---|---|
| **Mei (primary)** | Adult child, 30s to 50s, working, organizes care | Upload documents, set up schedules, see status at a glance, be alerted to missed doses | High |
| **Rina (secondary)** | Domestic helper, gives daily care | Simple checklist, big buttons, clear instructions | Medium |
| **Daniel (secondary)** | Sibling or relative, contributes occasionally | Know what is happening, claim appointment duties | High |
| **Mdm Tan (beneficiary)** | Elderly parent, 70s to 80s | Understand her medication in her language, be reminded gently | Low (not a direct app user) |

## 5. User Stories

**Care circle and access**

- As a caregiver, I can sign up, create a care circle for my parent, and invite family or a helper by link.
- As a circle member, I can only see circles I belong to.

**Document intake**

- As a caregiver, I can photograph or upload a medication label or hospital letter.
- As a caregiver, I can review and edit what the AI extracted before saving, so I stay in control.

**Explanation**

- As a caregiver, I can get a simple explanation of the document in the elder's preferred language and share it by copy or text.

**Schedule and tracking**

- As any member, I can see today's medications and appointments, grouped by time.
- As a helper, I can tap "Given" on a dose, and everyone sees it update live.
- As a caregiver, I can see which doses were missed or are overdue.

**Appointments**

- As a member, I can see upcoming appointments and claim "I'll bring her".

## 6. Scope and Prioritization

### 6.1 MVP (must ship in 90 minutes)

| ID | Feature | Priority |
|---|---|---|
| F1 | Email or magic-link auth | P0 |
| F2 | Create care circle, add elder profile with preferred language | P0 |
| F3 | Upload document photo to storage | P0 |
| F4 | AI extraction and explanation (Edge Function) | P0 |
| F5 | Review and confirm extracted medications/appointments | P0 |
| F6 | Today view with realtime dose check-off | P0 |
| F7 | Invite link for circle members | P1 |
| F8 | Helper simplified view (large buttons) | P1 |
| F9 | Appointment list with "I'll bring her" claim | P1 |
| F10 | Overdue/missed dose highlighting | P1 |

### 6.2 Stretch (only if time remains)

- Text-to-speech playback of the explanation.
- WhatsApp or SMS reminders.
- Weekly summary for the family.
- PWA install and push notifications.

### 6.3 Out of scope

Drug interaction checks, refill tracking, caregiver burnout analytics, multi-elder dashboards.

## 7. Functional Requirements

### 7.1 Authentication and Membership

- FR-1: Users can sign up and log in using Supabase Auth with Google OAuth as the primary option ("Continue with Google") and email magic link as the fallback, which helpers without a Google account can use.
- FR-2: A user can create one or more care circles; the creator becomes the **owner**.
- FR-3: Owners can generate an invite link containing a single-use or time-limited token; invitees join as **member** or **helper**.
- FR-4: Roles: `owner` (full control), `member` (view, edit, upload), `helper` (view today, mark doses, no deletion).

### 7.2 Elder Profile

- FR-5: Each circle has one elder profile: name, date of birth (optional), preferred language (`en`, `zh`, `ms`, `ta`), notes.

### 7.3 Document Upload and AI Processing

- FR-6: Users can upload JPG, PNG, or HEIC images (up to 10 MB) from camera or gallery.
- FR-7: Files are stored in a private Supabase Storage bucket under a path scoped to the circle ID.
- FR-8: On upload, the client calls an Edge Function that sends the image to a vision-capable LLM and requests **strict JSON** containing: document type, medications (name, dose, frequency, timing, instructions), appointments (date, time, location, purpose), and a plain-language summary.
- FR-9: The function also generates the summary in the elder's preferred language.
- FR-10: AI output is shown in an editable review screen; nothing is saved to the schedule until the user confirms.
- FR-11: Every AI-generated explanation displays the disclaimer: *"This is a simple explanation, not medical advice. Please confirm with your doctor or pharmacist."*
- FR-12: If extraction fails or confidence is low, the user is prompted to enter details manually.

### 7.4 Medication Schedule and Dose Tracking

- FR-13: Confirmed medications create one or more **schedule times** per day (e.g., 08:00, 20:00).
- FR-14: The Today view lists each dose due today with status: `pending`, `given`, `missed`.
- FR-15: Any member or helper can mark a dose `given`; the system records who and when.
- FR-16: Doses past their time window without being given show as **overdue** and are highlighted.
- FR-17: Status changes propagate to all connected clients in real time via Supabase Realtime.

### 7.5 Appointments

- FR-18: Confirmed appointments appear on an Upcoming list sorted by date.
- FR-19: A member can claim an appointment ("I'll bring her"); the claimant's name is shown to all.

### 7.6 Helper View

- FR-20: Helpers see a simplified screen with large tap targets, today's doses only, and clear "Given" buttons.

### 7.7 Sharing

- FR-21: Users can copy the translated explanation to the clipboard or open a share sheet to send it via WhatsApp.

## 8. Non-Functional Requirements

| Category | Requirement |
|---|---|
| **Performance** | AI document processing returns in under 10 seconds for a typical photo; Today view loads in under 2 seconds on 4G. |
| **Real-time** | Dose status changes appear on other devices within 2 seconds. |
| **Security** | Row Level Security (RLS) on every table; storage bucket is private with signed URLs; API keys for the LLM live only in Edge Function secrets, never in the client. |
| **Privacy** | Health data is sensitive: minimal data collected, no third-party analytics, clear note on what is sent to the AI provider. Aligns with Singapore PDPA principles. |
| **Reliability** | Graceful fallback to manual entry if AI fails; no data saved without user confirmation. |
| **Usability** | Mobile-first, minimum 16 px body text, 48 px tap targets in helper view, high contrast. |
| **Accessibility** | Semantic HTML, labelled inputs, sufficient color contrast, status not conveyed by color alone. |
| **Localization** | UI in English; AI-generated explanations in en, zh, ms, ta. Architecture permits full UI translation later. |
| **Compatibility** | Mobile-first responsive web app with no native app or install required; single-column layout built for phone screens, centered with a 560 px maximum width on tablets and laptops. Latest Safari (iOS) and Chrome (Android and desktop). |
| **Deployability** | Deployable to Vercel from a Git repository with no custom server; environment variables documented; Supabase handles auth, database, storage, realtime, and Edge Functions, so Vercel serves only the frontend (see section 23). |

## 9. System Design and Architecture

### 9.1 Tech Stack

| Layer | Choice | Rationale |
|---|---|---|
| Frontend | Mobile-first responsive web app: React with Vite and Tailwind CSS (Next.js is also supported on Vercel) | Fast to scaffold, AI tools generate it well |
| Hosting | Vercel (Netlify as backup) | Git-connected deploys, preview URLs, free tier; see section 23 |
| Auth | Supabase Auth | Built-in; Google OAuth plus email magic link, no custom auth code |
| Database | Supabase Postgres with RLS | Relational data, row-level access control |
| Storage | Supabase Storage (private bucket) | Document photos |
| Realtime | Supabase Realtime (Postgres changes) | Live dose check-off |
| Backend logic | Supabase Edge Functions (Deno) | Keeps API keys server-side |
| AI | OpenAI vision-capable model (using the event's API credits) | Image understanding and multilingual output |

### 9.2 Architecture Diagram (logical)

```
[ Browser / Phone (React app) ]
        |  \
        |   \__ Supabase Auth (login, JWT)
        |
        |-- Storage: upload image  --> [ Bucket: documents (private) ]
        |
        |-- Edge Function: process-document
        |        |-- reads image via signed URL
        |        |-- calls LLM (vision) with JSON schema
        |        `-- returns structured result + translated summary
        |
        |-- Postgres (RLS): circles, members, meds, doses, appts
        |
        `-- Realtime channel: dose_logs, appointments
                 ^ pushes updates to every member's device
```

### 9.3 Core Flow: Document to Reminder

1. User uploads a photo; file saved to `documents/{circle_id}/{uuid}.jpg`.
2. A `documents` row is created with status `processing`.
3. Client calls Edge Function `process-document` with the document ID.
4. Function verifies the caller is a circle member, fetches a signed URL, calls the LLM, validates the JSON, and updates the row with `extracted_json`, `summary_en`, `summary_translated`, status `ready`.
5. Client shows the review screen; user edits and confirms.
6. On confirm, rows are inserted into `medications`, `medication_times`, and `appointments`.
7. A daily job (or on-demand query) generates `dose_logs` entries for today.
8. Members open Today view, subscribe to Realtime on `dose_logs`, and see changes live.

### 9.4 Dose Generation Strategy

To keep the build simple, generate today's dose rows **on demand**: when the Today view loads, a Postgres function `ensure_today_doses(circle_id)` inserts any missing `dose_logs` for active medications for the current date (idempotent via a unique constraint). A scheduled cron job is a stretch goal.

### 9.5 Security Model

- RLS policies check membership through a helper function `is_circle_member(circle_id)` and `circle_role(circle_id)`.
- Helpers can `update` dose status but cannot delete medications or documents.
- Storage policies restrict object access to paths whose first folder matches a circle the user belongs to.
- The LLM key is stored with `supabase secrets set` and is never exposed to the client.

## 10. Database Schema Plan

All tables use `uuid` primary keys (`gen_random_uuid()`) and `timestamptz` timestamps. All have RLS enabled.

### 10.1 Tables

**profiles**

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | references `auth.users(id)` |
| display_name | text | |
| created_at | timestamptz | default now() |

**care_circles**

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text | e.g., "Mum's Care Circle" |
| elder_name | text | |
| elder_language | text | check in (`en`,`zh`,`ms`,`ta`) |
| elder_notes | text | optional |
| created_by | uuid | references profiles |
| created_at | timestamptz | |

**circle_members**

| Column | Type | Notes |
|---|---|---|
| circle_id | uuid | references care_circles |
| user_id | uuid | references profiles |
| role | text | `owner`, `member`, `helper` |
| joined_at | timestamptz | |
| | | PK (circle_id, user_id) |

**circle_invites**

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| circle_id | uuid | |
| token | text unique | random string |
| role | text | role granted on join |
| expires_at | timestamptz | |
| used_at | timestamptz | null until used |

**documents**

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| circle_id | uuid | |
| uploaded_by | uuid | |
| storage_path | text | |
| doc_type | text | `medication_label`, `discharge_letter`, `appointment_slip`, `other` |
| status | text | `processing`, `ready`, `confirmed`, `failed` |
| extracted_json | jsonb | raw AI output |
| summary_en | text | |
| summary_translated | text | in elder's language |
| created_at | timestamptz | |

**medications**

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| circle_id | uuid | |
| document_id | uuid | source document, nullable |
| name | text | |
| dose | text | e.g., "500 mg, 1 tablet" |
| instructions | text | e.g., "after meals" |
| start_date | date | |
| end_date | date | nullable |
| active | boolean | default true |

**medication_times**

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| medication_id | uuid | |
| time_of_day | time | e.g., 08:00 |

**dose_logs**

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| circle_id | uuid | |
| medication_id | uuid | |
| medication_time_id | uuid | |
| scheduled_for | timestamptz | |
| status | text | `pending`, `given`, `missed` |
| completed_by | uuid | nullable |
| completed_at | timestamptz | nullable |
| | | unique (medication_time_id, scheduled_for) |

**appointments**

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| circle_id | uuid | |
| document_id | uuid | nullable |
| title | text | |
| starts_at | timestamptz | |
| location | text | |
| notes | text | |
| escort_user_id | uuid | who claimed "I'll bring her" |

### 10.2 Relationships

```
profiles 1---* circle_members *---1 care_circles
care_circles 1---* documents
care_circles 1---* medications 1---* medication_times
medication_times 1---* dose_logs
care_circles 1---* appointments
care_circles 1---* circle_invites
```

### 10.3 RLS Policy Summary

| Table | Select | Insert/Update | Delete |
|---|---|---|---|
| care_circles | members | owner (update) | owner |
| circle_members | members of same circle | via invite function only | owner |
| documents, medications, appointments | members | owner, member | owner, member |
| dose_logs | members | owner, member, helper (status update only) | none |

### 10.4 Realtime

Enable Realtime publication on `dose_logs` and `appointments`. Clients subscribe with a filter on `circle_id`.

## 11. AI Design

### 11.1 Prompt Contract

The Edge Function sends the image with instructions to return **only** JSON matching a schema:

```json
{
  "doc_type": "medication_label | discharge_letter | appointment_slip | other",
  "medications": [
    { "name": "", "dose": "", "frequency_per_day": 0,
      "times": ["08:00"], "instructions": "" }
  ],
  "appointments": [
    { "title": "", "starts_at": "ISO-8601", "location": "", "notes": "" }
  ],
  "summary_en": "",
  "summary_translated": "",
  "confidence": "high | medium | low"
}
```

### 11.2 Guardrails

- Do not invent values; use `null` or an empty string when unreadable.
- Do not give medical advice, dosage changes, or diagnoses.
- Keep summaries at a primary-school reading level, short sentences.
- Server validates JSON before saving; malformed output triggers a retry once, then a manual-entry fallback.
- Human confirmation is mandatory before data becomes a schedule.

## 12. UX and Screen List

1. **Landing and login:** one-line pitch, sign-in button.
2. **Create or join circle:** elder name, preferred language.
3. **Home / Today:** live list of doses and appointments, overdue badge, floating "Add document" button.
4. **Upload and review:** camera/gallery picker, processing state, editable extracted fields, language summary with copy/share.
5. **Appointments:** upcoming list with claim button.
6. **Circle settings:** members, invite link, elder profile.
7. **Helper mode:** large cards, one tap to mark "Given".

**Design principles:** calm colors, large text, one primary action per screen, status shown with icon plus text (not color alone).

## 13. Success Metrics

**Hackathon success (demo day)**

- End-to-end flow works live: upload, AI extraction, confirm, realtime tick on a second phone.
- Demo completes in under 3 minutes.
- Deployed to a public URL with working auth.

**Product metrics (post-hackathon, if continued)**

- Time from upload to saved schedule: under 60 seconds.
- Percentage of AI extractions accepted with no edits: target above 70%.
- Dose completion rate across circles: target above 90%.
- Weekly active circles and members per circle (target 2 or more).

## 14. 90-Minute Build Plan

| Time | Task |
|---|---|
| 0:00 to 0:10 | Finalize pitch; create Supabase project; scaffold app; set env variables |
| 0:10 to 0:25 | Run schema SQL and RLS policies; auth flow; create/join circle |
| 0:25 to 0:45 | Storage upload; Edge Function `process-document` with LLM call and JSON validation |
| 0:45 to 1:00 | Review/confirm screen; save medications and appointments |
| 1:00 to 1:15 | Today view, `ensure_today_doses`, realtime subscription, helper view |
| 1:15 to 1:25 | Seed demo data, polish UI, add disclaimer, test on two phones |
| 1:25 to 1:30 | Deploy, final smoke test, rehearse demo |

**Tip:** prepare two or three sample photos beforehand (a medication label, a hospital letter) and test them so the demo path is reliable. Use AI coding tools to generate the SQL, components, and Edge Function boilerplate from this PRD.

## 15. Demo Script (about 3 minutes)

1. **Hook (20 s):** "My mum takes six medicines from three clinics. Our family manages it on WhatsApp, and last month a dose was missed."
2. **Upload (40 s):** Photograph a medication label.
3. **AI explanation (40 s):** Show extracted fields and the plain-language Mandarin (or Malay/Tamil) explanation.
4. **Confirm (20 s):** Save to the care circle.
5. **Realtime moment (50 s):** On a second phone logged in as the helper, tap "Given"; the main phone updates instantly.
6. **Close (10 s):** "Care Circle: so the whole family looks after Mum, together."

## 16. Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| AI misreads a label | Wrong schedule | Mandatory review step; confidence flag; disclaimer |
| LLM latency or failure on stage | Demo breaks | Pre-cached sample result; manual-entry fallback; test beforehand |
| Time overrun | Incomplete demo | Strict MVP cut line; skip invite flow and use a seeded second user if needed |
| Health data privacy concerns | Trust and compliance | Minimal data, private bucket, RLS, clear AI-processing notice |
| RLS misconfiguration | Data leak | Test with two accounts; keep policies simple and membership-based |
| Misuse as medical advice | Safety | Explicit disclaimers; no dosing suggestions |
| Language quality in Tamil/Malay/dialects | Poor explanations | Offer Mandarin and English first; label others as beta; allow edit before sharing |

## 17. Assumptions and Dependencies

- Participants receive OpenAI API credits and a Supabase project at the event.
- Stable Wi-Fi at the venue; a phone with a camera is available.
- Sample (non-real) documents are used for the demo; no real patient data.

## 18. Open Questions

- Should the helper join by invite link or share the caregiver's device in the MVP?
- Is text-to-speech worth building as a stretch for elders with limited literacy?
- Which languages should be fully supported on day one versus labelled beta?
- How should "missed" be defined (fixed window, such as 2 hours past due)?

## 19. Future Roadmap

- WhatsApp and SMS reminders for the elder and helper.
- Voice explanations in Mandarin, Malay, Tamil, and dialects.
- Refill reminders and pharmacy pickup tracking.
- Caregiver burnout check-ins and weekly family digest.
- Multi-elder circles and clinician-shareable summaries.
- Native app and offline support.

---

*Disclaimer: Care Circle provides plain-language explanations of documents for coordination purposes only. It does not provide medical advice, diagnosis, or treatment.*

## 20. Monetization and Version 2 (Care Circle Plus)

### 20.1 Principle

**Safety stays free; convenience and scale are paid.** Anything that prevents a missed dose or a missed appointment must never sit behind a paywall. This protects trust, adoption, and the core mission.

### 20.2 Tiers

| | **Free** | **Plus (v2)** |
|---|---|---|
| Care circle with family and helper members | Yes | Yes |
| Shared medication and appointment schedule | Yes | Yes |
| Realtime dose check-off and helper view | Yes | Yes |
| AI document scans | Limited per month | Unlimited |
| Elders per account | 1 | Multiple |
| Plain-language explanation | Text | Text plus audio (text-to-speech) |
| WhatsApp or SMS reminders | No | Yes |
| Weekly family summary and doctor-ready PDF | No | Yes |

Pricing is a placeholder to validate with real families (for example, a low monthly fee per family), not a researched figure.

### 20.3 Why the free tier limits scans

Each scan costs AI usage. A monthly scan limit on Free keeps costs predictable while leaving the full daily care workflow free.

### 20.4 Hackathon scope for Plus

- **Default:** mention Plus in the pitch and show a mock "Upgrade" screen only.
- **Only if the MVP is complete with 15 or more minutes left:** add a `plan` column (`free` or `plus`) to `care_circles`, a Stripe Checkout button in test mode, and a webhook Edge Function that sets `plan = 'plus'`. Gate a single feature (the scan limit).
- **Do not** start Stripe work before the core flow (upload, AI, confirm, realtime tick) is demo-ready.

### 20.5 Risks of monetization

| Risk | Mitigation |
|---|---|
| Paywall distracts from the core demo | Keep it to a mock screen or the last 10 seconds of the pitch |
| Families feel safety is being sold | Keep all reminder and tracking features free |
| Webhook or gating bugs on stage | Use Stripe test mode, test with a test card, keep a fallback mock screen |

## 21. Authentication Setup (Supabase and Google OAuth)

Sign-in uses Supabase Auth with the Google provider, plus email magic link as a fallback. Complete the Google Cloud steps before the buildathon starts.

1. **Google Cloud Console:** create a project, configure the OAuth consent screen, and create an OAuth client ID of type Web application.
2. **Redirect URIs:** add the Supabase callback URL (`https://<project-ref>.supabase.co/auth/v1/callback`) as an authorized redirect URI, and the local dev and deployed URLs as authorized origins.
3. **Supabase dashboard:** under Authentication, Providers, enable Google and paste in the Client ID and Client Secret. Under URL Configuration, set the Site URL and add local and deployed URLs to the redirect allow-list.
4. **Client call:** `supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })`, with `onAuthStateChange` handling the returned session.
5. **Profile creation:** a database trigger inserts a `profiles` row for each new `auth.users` row, copying the display name from the Google metadata.
6. **Fallback:** email magic link stays enabled so helpers and invitees without a Google account can join through the invite link.

| Risk | Mitigation |
|---|---|
| Redirect URL mismatch between Google, Supabase, and the deployed app | Add all URLs to both Google and Supabase before the demo; test the deployed URL once |
| Google consent screen in Testing mode blocks non-listed users | Add demo accounts as test users, or publish the consent screen |
| Google OAuth fails on stage | Use the email magic link fallback |
| Setup time lost at the event | Complete steps 1 to 3 before 7:30pm |

## 22. Build Tooling: GPT Taste Skill

The builder has a GPT taste skill installed in the build environment. It is used when generating frontend screens with Codex, so that the UI output is checked against its guidance before it is accepted.

- **Where it applies:** all screens in section 12 (landing and login, Today view, upload and review, appointments, circle settings, helper mode).
- **How it is used:** include the PRD's design principles (calm colors, large text, one primary action per screen, status shown with icon plus text) in each UI prompt, and run the skill on the generated screens before moving on.
- **Precedence:** the PRD's accessibility and usability requirements (section 8) come first; where the skill's suggestions conflict with a 16 px minimum text size, 48 px helper tap targets, or sufficient contrast, the PRD wins.
- **Time box:** one pass per screen; do not spend build time on visual polish before the core flow works.
- **To confirm:** the exact name, version, and invocation of the skill in the build environment.

## 23. Deployment (Vercel)

The frontend is a static, mobile-first React (Vite) build hosted on Vercel. All backend work stays on Supabase, so there is no server to run on Vercel.

### 23.1 Responsibilities

| Concern | Where it runs |
|---|---|
| Web app (HTML, JS, CSS) | Vercel |
| Auth, database, storage, realtime | Supabase |
| AI calls (OpenAI) and Stripe webhooks | Supabase Edge Functions |
| Secrets for OpenAI and Stripe | Supabase Edge Function secrets only |

### 23.2 Vercel project settings

| Setting | Value |
|---|---|
| Framework preset | Vite |
| Build command | `npm run build` |
| Output directory | `dist` |
| Install command | `npm install` |
| Node version | 20 or later |

For client-side routing, add a `vercel.json` so deep links and page refreshes do not return 404:

```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

If the app is built with Next.js instead, use the Next.js preset and no rewrite file.

### 23.3 Environment variables

Set these in Vercel under Project Settings, Environment Variables, for Production and Preview.

| Variable | Value | Exposed to browser |
|---|---|---|
| `VITE_SUPABASE_URL` | Supabase project URL | Yes (public) |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon (publishable) key | Yes (public, protected by RLS) |

Never place the OpenAI key, Stripe secret key, Stripe webhook secret, or Supabase service role key in Vercel client variables. Set them with `supabase secrets set` for Edge Functions. With Next.js, the public prefix is `NEXT_PUBLIC_` instead of `VITE_`.

### 23.4 Auth and CORS settings to update after the first deploy

1. **Supabase, Authentication, URL Configuration:** set the Site URL to the Vercel production URL and add it, plus `http://localhost:5173`, to the redirect allow-list. For preview deployments, add a wildcard such as `https://*-<team>.vercel.app/**`.
2. **Google Cloud Console:** add the Vercel production URL as an authorized JavaScript origin. The redirect URI stays the Supabase callback URL.
3. **Edge Functions:** allow the Vercel production URL in the CORS headers of `process-document` (and the Stripe functions, if built).
4. **Stripe (if used):** point the webhook at the Supabase Edge Function URL, not at Vercel.

### 23.5 Deploy steps

1. Push the project to a GitHub repository (without any `.env` file).
2. Import the repository in Vercel and confirm the settings in 23.2.
3. Add the two environment variables in 23.3 and deploy.
4. Update the Supabase, Google, and CORS settings in 23.4 with the live URL.
5. Test sign-in, upload, AI extraction, and the realtime dose tick on two phones using the live URL.

### 23.6 Pre-demo checklist

- [ ] The live Vercel URL loads on a phone over mobile data
- [ ] Google sign-in returns to the live URL, not localhost
- [ ] Email magic link works as the fallback
- [ ] A photo upload and AI extraction completes on the live site
- [ ] A dose marked on one phone updates on the other
- [ ] Deep links and page refresh do not 404
- [ ] No secret keys appear in browser developer tools or the repository

### 23.7 Optional after the hackathon

Add a web app manifest and service worker to make the site an installable PWA (Add to Home Screen) without changing the Vercel setup. A custom domain can be attached in Vercel project settings.
