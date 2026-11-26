# OneClick backend (Render)

Render settings:
- Root Directory: backend
- Runtime: Node
- Build Command: npm install
- Start Command: npm start

Environment variables (set in Render dashboard; never commit secrets):
- SUPABASE_URL: Supabase project URL
- SUPABASE_ANON_KEY: Supabase Publishable key
- SUPABASE_SERVICE_ROLE_KEY: Supabase Secret key (server only)
- ALLOWED_ORIGINS: Vercel frontend origin

The API validates Supabase access tokens. The frontend must sign users in with Supabase Auth and send Authorization: Bearer <access_token>.
