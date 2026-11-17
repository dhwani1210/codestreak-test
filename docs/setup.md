# Setup

## Local development

1. Create a Supabase project named `codestreak-dev`.
2. Copy the project URL, anon key, service-role key, database password and a Supabase account access token into `.env.local` and `.env.test.local` (see `.env.example` for the variable names; also set `NEXT_PUBLIC_SITE_URL=http://localhost:3000`). Integration tests read **only** `.env.test.local`.
3. In the dev project's Auth settings:
   - Turn **off** "Confirm email" (dev only; production keeps it on).
   - URL Configuration: Site URL `http://localhost:3000`; add `http://localhost:3000/**` to the redirect allow-list.
4. Install dependencies and the e2e browser:

   ```bash
   npm install
   npx playwright install chromium
   ```

5. Link the dev project and apply the migrations (no Docker needed; never run `supabase start`):

   ```bash
   npx supabase@3.2.0 link --project-ref <dev-ref> -p "$SUPABASE_DB_PASSWORD"
   npx supabase@3.2.0 db push --remote --yes -p "$SUPABASE_DB_PASSWORD"
   ```

   Migrations are fix-forward: add a new file in `supabase/migrations/`, never edit one that has been applied.

6. Load the lesson content into the dev database, then run the app:

   ```bash
   npm run content:sync
   npm run dev
   ```

Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run content:validate`, `npm run test:integration`, `npm run test:e2e`.

## Production

Owner checklist. Replace `<project>` with your Vercel project name and `<ref>` with the Supabase project ref. Do the steps **in order**: students must not be invited until "Gmail SMTP", "Email templates" and "Confirm email" are done.

### Supabase

1. Create a Supabase project named `codestreak-prod`. Note its region, project URL, anon key, service-role key, project ref and database password.
2. Auth -> URL Configuration: set Site URL to `https://<project>.vercel.app` and add `https://<project>.vercel.app/**` to the redirect allow-list (covers `/auth/confirm` and `/auth/callback`).

### Gmail SMTP (required before inviting students)

Supabase's built-in email only delivers to members of the Supabase project team and is heavily rate-limited. Without custom SMTP, students cannot confirm their email or reset a forgotten password. Custom SMTP is also required before the email templates below can be edited.

1. Create a Gmail account for the app, turn on 2-step verification, create an app password.
2. Prod Supabase -> Auth -> SMTP: host `smtp.gmail.com`, port `465`, the Gmail address and app password, sender name `CodeStreak`.
3. Send yourself a password reset from the app to confirm mail is delivered.

### Email templates (required)

Email links must go to the app's `/auth/confirm` route with a token hash. The default `{{ .ConfirmationURL }}` links use the PKCE flow, which fails when the email is opened in a different browser or device than the one that asked for it (common on phones).

Prod Supabase -> Auth -> Emails -> Templates:

- **Confirm signup**: link to
  `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup`
- **Reset password**: link to
  `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`

Example body for Reset password:

```html
<h2>Reset your password</h2>
<p>Follow the link below to choose a new one.</p>
<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery">Reset password</a></p>
<p>If you didn't request this, you can safely ignore this email.</p>
```

Note: Supabase does not allow template edits on the free tier until custom SMTP is configured, which is another reason SMTP comes first. The dev project keeps the default templates; `/auth/confirm` also accepts their `?code=` links, which work only in the same browser.

### Confirm email

Auth -> Providers -> Email: turn **"Confirm email" on** once SMTP and the templates work. Verify by signing up with a fresh address on a phone and opening the link in the phone's mail app.

### Vercel

1. Import `dhwani1210/codestreak-test` as a new project (Hobby plan).
2. Settings -> Functions: set the function region to the one closest to the Supabase project's region (for example Supabase `us-east-1` -> Vercel `iad1`). Every request talks to Supabase several times, so a cross-region hop is slow.
3. Add these Production environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL` (`https://<project>.vercel.app`).
4. Deploy.

### GitHub Actions secrets

Repo -> Settings -> Secrets and variables -> Actions. Add:

- `SUPABASE_ACCESS_TOKEN` (Supabase account access token)
- `SUPABASE_DB_PASSWORD` (prod database password)
- `SUPABASE_PROD_REF` (prod project ref)
- `PROD_SUPABASE_URL`
- `PROD_SUPABASE_SERVICE_ROLE_KEY`

### Migration and deploy ordering

- The `Deploy content` workflow runs after the `CI` workflow succeeds for a push to `main` (or manually). It applies migrations to prod, then runs `npm run content:sync`.
- Vercel deploys `main` on its own, in parallel with that workflow. Keep migrations backward compatible with the currently deployed app (add before you use; remove only after the app no longer needs it), so either order is safe.
- When a change needs a new database function or column (for example `complete_lesson_attempt`), confirm the workflow run is green before relying on the Vercel deployment; if the workflow failed, re-run it from the Actions tab before promoting.

### Google sign-in (optional, later)

**Do not enable Google sign-in while "Confirm email" is off.** Supabase links a Google identity to an existing account with the same email. If unconfirmed email sign-ups are allowed, someone can register a victim's address with a password before the victim ever signs in, and keep access after the victim later signs in with Google (account takeover).

1. Google Cloud: create a project; OAuth consent screen (External, app name CodeStreak, scopes email/profile/openid, publish to production).
2. Create an OAuth client (Web). Add authorized redirect URIs `https://<dev-ref>.supabase.co/auth/v1/callback` and `https://<prod-ref>.supabase.co/auth/v1/callback`.
3. Paste the client ID and secret into Supabase Auth -> Google for both dev and prod projects.
4. Set `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true` in Vercel (Production) and in `.env.local`, then redeploy.

### Final verification

1. Merge to `main`; `CI` then `Deploy content` are green.
2. On a phone at the Vercel URL, sign up with a fresh email; the confirmation email arrives and its link works when opened from the mail app.
3. Complete onboarding.
4. Complete a lesson; streak shows 1 and XP is shown.
5. Request a password reset on a laptop, open the email on the phone; the link lands on "Choose a new password" and the new password works.
6. After Google sign-in is enabled: sign in with Google works.
