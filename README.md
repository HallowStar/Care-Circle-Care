# Care Circle

A mobile-first React, Vite and Tailwind frontend for family care coordination. The product scope and backend architecture are in the [PRD](instructions/PRD.md).

## Run locally

Use Node 20.19+ or 22.12+.

```sh
npm ci
npm run dev
```

Use the URL Vite prints. Without Supabase configuration, the app opens a synthetic care circle.

1. Open **Today → Add document → Try a sample label**.
2. Check the source and the preferred-language explanation. Edit the fields if needed, then check the confirmation box and save.
3. Open **Circle → Try helper view** in a second tab. Mark the sample dose **Given** and watch Today update in the first tab.
4. Open **Documents** to revisit a confirmed explanation or **Appointments** to claim a visit.

Camera and gallery files stay in memory during review and open the manual-entry path. The sample label has a canned extraction in English, Mandarin, Malay and Tamil. Use synthetic data only. Schedule and profile changes persist in browser storage and sync across tabs on the same origin and browser profile.

## Supabase backend

Use `supabase start` to run the local backend and apply its migrations. Point the frontend’s `.env.local` at the local API URL and its publishable or anon key. The local Auth stack delivers magic-link emails to Mailpit. [Supabase local development](https://supabase.com/docs/guides/local-development)

On a hosted project, apply the migrations and deploy `process-document`. Set `OPENAI_API_KEY` in the Edge Function’s secrets. Set `APP_ALLOWED_ORIGINS` to the comma-separated frontend origins and optionally set `OPENAI_MODEL`. With no OpenAI key, or when extraction fails, review offers manual entry.

Enable Google and email in Supabase Auth and allowlist the local and deployed URLs with the `/sign-in` callback path. Configure Google’s OAuth redirect as the Supabase callback in PRD §21. [Deploy Supabase Edge Functions](https://supabase.com/docs/guides/functions/deploy)

Circle owners can create a Family member or Helper invite in **Circle**. Each link expires after 48 hours and grants one new membership. Open the invite link in a separate browser profile to test a helper account. The app highlights pending doses after the scheduled time without persisting a missed status.

Run the Edge Function extraction tests with Deno.

```sh
deno test --config supabase/functions/process-document/deno.json --no-lock --allow-env=OPENAI_MODEL supabase/functions/process-document/extract_test.ts
```

## Frontend checks and Vercel

```sh
npm run lint
npm run typecheck
npm run build
```

Vercel serves `dist/` from `npm run build`. The included rewrite supports direct links and refreshes. Set only the two public Supabase values in frontend environments. Keep OpenAI and privileged Supabase credentials on the backend.
