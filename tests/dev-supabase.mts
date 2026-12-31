// Runs the stand-in Supabase on its own, for trying the app by hand without a real project:
//   npx tsx tests/dev-supabase.ts
import { freshDb } from './db';
import { startSupabase } from './fake-supabase';

const db = await freshDb();
const { url, mail } = await startSupabase(db, { port: 54399, confirmEmail: true, google: true });
let shown = 0;
setInterval(() => { for (; shown < mail.length; shown++) console.log('MAIL', JSON.stringify(mail[shown])); }, 100);
setInterval(() => undefined, 1 << 30);
if (process.env.TEST_ADMIN) {
  // Lets an end-to-end run use the admin pages.
  setInterval(() => db.query('update user_profiles set is_admin = true where email = $1 and not is_admin', [process.env.TEST_ADMIN]), 300);
}
console.log('READY', url);
