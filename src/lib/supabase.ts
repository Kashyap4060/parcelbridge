import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = !!url && !!key;
if (!isSupabaseConfigured) console.error('NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY is not set. Sign-in will not work.');

/** Browser client. Row security limits it to the signed-in user's own rows. */
export const supabase = createClient(url || 'http://localhost:54321', key || 'not-configured');
