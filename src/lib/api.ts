import { supabase } from './supabase';

/** Calls our API as the signed-in user. Throws an Error with a message fit to show. */
export async function api<T = Record<string, unknown>>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
      headers: {
        ...(data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}),
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error ?? 'Something went wrong. Please try again.');
  return result as T;
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong. Please try again.');
