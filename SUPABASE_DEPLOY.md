# Supabase Edge Function Deployment

The Edge Functions (booking platform) are NOT deployed by GitHub Actions — only the static site is. You must deploy the functions to your Supabase project separately.

## Prerequisites

Install the Supabase CLI:

```bash
# macOS
brew install supabase/tap/supabase

# Linux / Termux
npm install -g supabase

# Verify
supabase --version
```

Login and link to your project:

```bash
supabase login
supabase link --project-ref portfolio-booking-platform
```

## Secrets to set in your Supabase project

These must be set in the Supabase project dashboard (or via CLI) — never in VITE/frontend variables.

```bash
# CORS — include production + local dev origins
supabase secrets set ALLOWED_ORIGINS="https://abhiiibabariya-dev.github.io,http://localhost:5173"

# Resend (booking confirmation emails)
supabase secrets set RESEND_API_KEY="re_..."

# Google Calendar / Meet (requires prior OAuth setup)
supabase secrets set GOOGLE_CLIENT_SECRET="..."
supabase secrets set GOOGLE_REFRESH_TOKEN="..."

# Reminder cron (send-reminders is protected by this header)
supabase secrets set REMINDER_CRON_SECRET="strong-random-secret"

# Supabase itself (already present in env)
supabase secrets set SUPABASE_URL="https://<project>.supabase.co"
supabase secrets set SUPABASE_SERVICE_ROLE_KEY="..."
```

## GitHub Pages secrets (static site)

Set these in your GitHub repository Settings → Secrets and variables → Actions:

- `VITE_SUPABASE_URL` = `https://<project>.supabase.co`
- `VITE_SUPABASE_ANON_KEY` = `...` (browser-safe anon key)

These must point to the **same Supabase project** where the Edge Functions are deployed.

## Deploy the Edge Functions

Run from the repo root:

```bash
supabase functions deploy submit-contact
supabase functions deploy get-availability
supabase functions deploy reserve-slot
supabase functions deploy create-booking
supabase functions deploy visitor-booking
supabase functions deploy visitor-booking-action
supabase functions deploy send-reminders
supabase functions deploy admin-dashboard
supabase functions deploy admin-booking-action
supabase functions deploy admin-availability
```

Or deploy all at once:

```bash
supabase functions deploy
```

## Verify deployment

1. Confirm functions appear in Supabase dashboard → Edge Functions.
2. `curl -X OPTIONS https://<project>.functions.supabase.co/get-availability -H "Origin: https://abhiiibabariya-dev.github.io"` should return `Access-Control-Allow-Origin: https://abhiiibabariya-dev.github.io`.
3. Test a booking end-to-end on the live site.

## Note

GitHub Actions (`.github/workflows/deploy.yml`) only builds and deploys the static Vite site to GitHub Pages. It does **not** deploy Edge Functions — run the `supabase functions deploy` commands above whenever you change function code.