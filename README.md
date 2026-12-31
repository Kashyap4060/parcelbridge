# Parcel Bridge

Sends parcels across India with verified train passengers. A sender posts and pays for a parcel, a carrier already travelling that way accepts it, and the receiver's 6-digit code releases the payment.

Next.js 14, Supabase (auth and Postgres), Razorpay, QuickeKYC (Aadhaar), RapidAPI (PNR).

## Set up

1. Create a Supabase project. Copy `.env.example` to `.env.local` and fill it in.
2. `npm install`
3. Create the tables: `npx supabase link`, then `npx supabase db push` (or paste `supabase/migrations/*.sql` into the SQL editor). Use an empty project.
4. Load stations and timetable: `node --env-file=.env.local scripts/seed.mjs`
5. In Supabase > Authentication > URL Configuration, set the Site URL to your domain and allow `https://<domain>/auth/callback` and `https://<domain>/auth/reset-password`. Set up custom SMTP too: the built-in mail sender is only for testing.
   For Google sign-in, turn on Google under Authentication > Providers with an OAuth client whose redirect address is `https://<project-ref>.supabase.co/auth/v1/callback`. The button appears by itself once it is on.
6. In Razorpay, add the webhook `https://<domain>/api/payments/webhook` for `payment.authorized`, `payment.captured`, `payment.failed`, `refund.processed` and `refund.failed`.
7. Set the same variables in Vercel and deploy. `/api/health` shows which services are configured.

Make yourself an admin in the SQL editor: `update user_profiles set is_admin = true where email = 'you@example.com';`

## Rules

| | |
|---|---|
| Fee | ₹50 + ₹2/kg + ₹1/cm (length + breadth + height) + ₹0.50/km (`src/lib/pricing.ts`) |
| Carrier's share | 70%, owed on delivery and paid by an admin to the carrier's bank or UPI (`src/lib/rules.ts`) |
| Deposit | ₹300 per parcel, paid through Razorpay to accept it and refunded after delivery; kept if the carrier cancels within 24 hours of departure, does not turn up, or loses the parcel |
| Matching | Pickup and drop lie on the carrier's route in the right order, within 7 days of the preferred date |
| Cancelling | Free until a carrier accepts, with a full refund to the original payment method |

## How it fits together

- The browser signs in with Supabase and can read only its own rows (row security).
- Money, status changes and other people's details go through `src/app/api`. `userRoute` checks the access token; user ids are never taken from the request.
- Contact form messages are kept in `contact_messages` and read on `/dashboard/admin/messages`.
- There is no wallet. Payouts, refunds that Razorpay refused, and deliveries that went wrong are handled on `/dashboard/admin/payments`. Refunds need enough balance in the Razorpay account.
- Each money operation is one database function in the migration, so it either happens completely or not at all, and only once.

## Check

`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. Tests use in-process Postgres and stand-ins for outside services, so they need no keys.

`legacy/` holds the previous version's retired code, SQL and notes. Nothing uses it.
