# Setup

## Local development

1. Create a Supabase project named `codestreak-dev`.
2. Copy the project URL, anon key and service-role key into `.env.local` and `.env.test.local` (see `.env.example` for the variable names).
3. In the dev project's Auth settings, turn **off** "Confirm email". Production keeps it on.
4. Install and run:

   ```bash
   npm install
   npm run dev
   ```

Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:integration`, `npm run test:e2e`.

## Production

Owner checklist. Replace `<project>` with your Vercel project name and `<ref>` with the Supabase project ref.

### Supabase

1. Create a Supabase project named `codestreak-prod`. Note the project URL, anon key, service-role key, project ref and database password.
2. Auth -> URL Configuration: set Site URL to `https://<project>.vercel.app` and add `https://<project>.vercel.app/auth/callback**` to the redirect allow-list.
3. Auth -> Providers -> Email: choose the "Confirm email" setting. Without custom SMTP, Supabase's built-in email only reaches team members and is rate-limited, so until the Gmail SMTP section is done keep "Confirm email" **off**, otherwise sign-ups cannot verify. Turn it **on** once SMTP works.

### Vercel

1. Import `dhwani1210/codestreak-test` as a new project (Hobby plan).
2. Add these Production environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL` (`https://<project>.vercel.app`).
3. Deploy.

### GitHub Actions secrets

Repo -> Settings -> Secrets and variables -> Actions. Add:

- `SUPABASE_ACCESS_TOKEN` (Supabase account access token)
- `SUPABASE_DB_PASSWORD` (prod database password)
- `SUPABASE_PROD_REF` (prod project ref)
- `PROD_SUPABASE_URL`
- `PROD_SUPABASE_SERVICE_ROLE_KEY`

The `Deploy content` workflow runs on push to `main` (or manually), applies migrations to prod, then runs `npm run content:sync`.

### Gmail SMTP (optional, later)

1. Create a Gmail account for the app, turn on 2-step verification, create an app password.
2. Prod Supabase -> Auth -> SMTP: host `smtp.gmail.com`, port `465`, the Gmail address and app password, sender name `CodeStreak`.
3. Turn "Confirm email" on.

### Google sign-in (optional, later)

1. Google Cloud: create a project; OAuth consent screen (External, app name CodeStreak, scopes email/profile/openid, publish to production).
2. Create an OAuth client (Web). Add authorized redirect URIs `https://<dev-ref>.supabase.co/auth/v1/callback` and `https://<prod-ref>.supabase.co/auth/v1/callback`.
3. Paste the client ID and secret into Supabase Auth -> Google for both dev and prod projects.
4. Set `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true` in Vercel (Production) and in `.env.local`, then redeploy.

### Final verification

1. Merge to `main`; the `Deploy content` workflow is green.
2. On a phone at the Vercel URL, sign up with email (if confirmation is on, the email arrives and the link works).
3. Complete onboarding.
4. Complete a lesson; streak shows 1 and XP is shown.
5. Password reset email arrives.
6. After Google sign-in is enabled: sign in with Google works.
