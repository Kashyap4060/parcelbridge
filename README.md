# Parcel Bridge

Sends parcels across India with verified train passengers. A sender posts and pays for a parcel, a carrier already travelling that way accepts it, and the receiver's 6-digit code releases the payment.

Next.js 14, Supabase (auth and Postgres), Razorpay, QuickeKYC (Aadhaar), RapidAPI (PNR).

## Set up

1. Create a Supabase project. Copy `.env.example` to `.env.local` and fill it in.
2. `npm install`
3. Create the tables: `npx supabase link`, then `npx supabase db push` (or paste `supabase/migrations/*.sql` into the SQL editor). Use an empty project.
4. Load stations and timetable: `node --env-file=.env.local scripts/seed.mjs`
5. In Supabase > Authentication > URL Configuration, set the Site URL to your domain and allow `https://<domain>/auth/callback` and `https://<domain>/auth/reset-password`. Set up custom SMTP too: the built-in mail sender is only for testing.
6. In Razorpay, add the webhook `https://<domain>/api/payments/webhook` for `payment.authorized`, `payment.captured` and `payment.failed`.
7. Set the same variables in Vercel and deploy. `/api/health` shows which services are configured.

Make yourself an admin in the SQL editor: `update user_profiles set is_admin = true where email = 'you@example.com';`

## Rules

| | |
|---|---|
| Fee | ₹50 + ₹2/kg + ₹1/cm (length + breadth + height) + ₹0.50/km (`src/lib/pricing.ts`) |
| Carrier's share | 70%, paid to the wallet on delivery (`src/lib/rules.ts`) |
| Collateral | ₹300 held while carrying; lost if the carrier cancels within 24 hours of departure |
| Matching | Pickup and drop lie on the carrier's route in the right order, within 7 days of the preferred date |
| Cancelling | Free with a full wallet refund until a carrier accepts |

## How it fits together

- The browser signs in with Supabase and can read only its own rows (row security).
- Money, status changes and other people's details go through `src/app/api`. `userRoute` checks the access token; user ids are never taken from the request.
- Each money operation is one database function in the migration, so it either happens completely or not at all, and only once.

## Check

`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. Tests use in-process Postgres and stand-ins for outside services, so they need no keys.

`legacy/` holds the previous version's retired code, SQL and notes. Nothing uses it.
