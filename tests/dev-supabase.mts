// Runs the stand-in Supabase on its own, for trying the app by hand without a real project:
//   npx tsx tests/dev-supabase.ts
import { freshDb } from './db';
import { startSupabase } from './fake-supabase';

const db = await freshDb();
const { url, mail } = await startSupabase(db, { port: 54399, confirmEmail: true });
let shown = 0;
setInterval(() => { for (; shown < mail.length; shown++) console.log('MAIL', JSON.stringify(mail[shown])); }, 100);
setInterval(() => undefined, 1 << 30);
if (process.env.TEST_CREDIT) {
  // Give every carrier money, so an end-to-end run can cover collateral without a second checkout.
  setInterval(() => db.query('update user_profiles set wallet_balance = 1000 where role = $1 and wallet_balance = 0 and locked_amount = 0', ['carrier']), 300);
}
console.log('READY', url);
