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
