# Care Circle

A mobile-first React, Vite and Tailwind web app for family care coordination. Members sign in to manage a shared medication schedule, appointments and care documents. [Open Care Circle](https://care-circle-blond.vercel.app/) · [Product requirements](instructions/PRD.md)

## Run locally

Use Node 20.19+ or 22.12+. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for your Supabase project.

```sh
npm ci
npm run dev
```

Open the URL Vite prints, then sign in with Google or an email magic link. Create a care circle or join one through an invitation.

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
