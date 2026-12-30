import { NextResponse } from 'next/server';
import { getAdmin } from '@/lib/server/admin';

export const dynamic = 'force-dynamic';

/** Shows at a glance which parts of the deployment are set up. Never includes values. */
export async function GET() {
  const has = (...names: string[]) => names.every(n => !!process.env[n]);
  let database = false;
  let stations = false;
  try {
    const { data, error } = await getAdmin().from('railway_stations').select('code').limit(1);
    database = !error;
    stations = !!data?.length;
  } catch {
    // reported below as database: false
  }
  return NextResponse.json({
    ok: database && stations, database, stations,
    payments: has('RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'),
    paymentWebhook: has('RAZORPAY_WEBHOOK_SECRET'),
    pnrLookup: has('RAPIDAPI_KEY'),
    aadhaar: has(process.env.NODE_ENV === 'production' ? 'QUICKEKYC_API_KEY_PRODUCTION' : 'QUICKEKYC_API_KEY_SANDBOX'),
  }, { status: database ? 200 : 503 });
}
