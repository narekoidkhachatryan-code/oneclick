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
- TWOGIS_API_KEY: 2GIS API key
- ALLOWED_ORIGINS: Vercel frontend origin

The API validates Supabase access tokens. The frontend signs users in with Supabase Auth and sends `Authorization: Bearer <access_token>`.

The 2GIS search endpoint is `GET /api/search/2gis?q=<query>&city=<optional city>&limit=50`. Searches without a city are restricted to Kazakhstan in the search query.

The Vercel frontend needs these environment variables:
- NEXT_PUBLIC_API_URL: Render backend URL
- NEXT_PUBLIC_SUPABASE_URL: Supabase project URL
- NEXT_PUBLIC_SUPABASE_ANON_KEY: Supabase Publishable key

Enable `items.contact_groups` for the 2GIS API key to receive phone numbers and websites. Those contact fields may require additional access from 2GIS.
