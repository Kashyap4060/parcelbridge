import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ApiError } from './errors';

let client: SupabaseClient | undefined;

/** Service-role client. Bypasses row security, so only import it from API routes. */
export function getAdmin(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set');
    throw new ApiError(503, 'The service is not configured yet.');
  }
  client = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    // Next.js caches fetch by default; database reads must always be fresh.
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  });
  return client;
}
