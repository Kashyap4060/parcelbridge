// Loads the stations and timetable into Supabase. Safe to run again.
//   node --env-file=.env.local scripts/seed.mjs
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import Papa from 'papaparse';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.');
const db = createClient(url, key, { auth: { persistSession: false } });

for (const [table, conflict] of [['railway_stations', 'code'], ['train_stops', 'train_no,sequence']]) {
  const { data } = Papa.parse(readFileSync(new URL(`../supabase/seed/${table}.csv`, import.meta.url), 'utf8'), { header: true, skipEmptyLines: true, transform: v => (v === '' ? null : v) });
  for (let i = 0; i < data.length; i += 2000) {
    const { error } = await db.from(table).upsert(data.slice(i, i + 2000), { onConflict: conflict });
    if (error) throw new Error(`${table} row ${i}: ${error.message}`);
  }
  console.log(`${table}: ${data.length} rows`);
}
