import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getAdmin } from './admin';
import { ApiError } from './errors';

export { ApiError };

export interface Caller {
  id: string;
  email: string;
  role: 'sender' | 'carrier' | null;
  isAdmin: boolean;
  firstName: string;
  lastName: string;
  phone: string | null;
}

export interface Context {
  request: NextRequest;
  db: SupabaseClient;
  user: Caller;
  params: Record<string, string>;
}

function toResponse(error: unknown) {
  if (error instanceof ApiError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof ZodError) {
    return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid request' }, { status: 400 });
  }
  if (error instanceof SyntaxError) return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  // Details stay in the server log; callers get nothing they could probe with.
  console.error('Unhandled API error:', error);
  return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
}

/** Wraps a handler that needs no signed-in user (webhooks, health). */
export function publicRoute(handler: (request: NextRequest) => Promise<unknown>) {
  return async (request: NextRequest) => {
    try {
      return NextResponse.json(await handler(request));
    } catch (error) {
      return toResponse(error);
    }
  };
}

/** Wraps a handler that needs a signed-in user. Identity comes only from the verified token. */
export function userRoute(handler: (ctx: Context) => Promise<unknown>) {
  return async (request: NextRequest, segment: { params: Record<string, string> }) => {
    try {
      const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
      if (!token) throw new ApiError(401, 'Please sign in to continue.');
      const db = getAdmin();
      const { data, error } = await db.auth.getUser(token);
      if (error && (error.status ?? 0) >= 500) throw error;
      if (!data.user) throw new ApiError(401, 'Your session has expired. Please sign in again.');
      const { data: p, error: profileError } = await db
        .from('user_profiles')
        .select('id, email, role, is_admin, first_name, last_name, phone_number')
        .eq('id', data.user.id)
        .maybeSingle();
      if (profileError) throw profileError;
      if (!p) throw new ApiError(403, 'Your profile is not set up yet. Please sign in again.');
      const user: Caller = {
        id: p.id, email: p.email ?? data.user.email ?? '', role: p.role, isAdmin: p.is_admin,
        firstName: p.first_name, lastName: p.last_name, phone: p.phone_number,
      };
      return NextResponse.json(await handler({ request, db, user, params: segment?.params ?? {} }));
    } catch (error) {
      return toResponse(error);
    }
  };
}

export function requireAdmin(user: Caller) {
  if (!user.isAdmin) throw new ApiError(403, 'Admins only.');
}

export function requireRole(user: Caller, role: 'sender' | 'carrier') {
  if (user.role !== role) throw new ApiError(403, `Switch to your ${role} account to do this.`);
}

/** Unwraps a Supabase result, throwing on error. */
export function must<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  return result.data as NonNullable<T>;
}

const MESSAGES: Record<string, [number, string]> = {
  parcel_not_found: [404, 'Parcel not found.'],
  payment_not_found: [404, 'Payment not found.'],
  amount_mismatch: [409, 'The amount paid does not match this order.'],
  not_payable: [409, 'This parcel has already been paid for or closed.'],
  not_a_carrier: [403, 'Only carriers can accept parcels.'],
  already_carrying: [409, 'Finish your current delivery before accepting another parcel.'],
  parcel_unavailable: [409, 'This parcel is no longer available.'],
  parcel_reserved: [409, 'Another carrier is accepting this parcel. Try again in 10 minutes.'],
  being_accepted: [409, 'A carrier is accepting this parcel right now. Try again in 10 minutes.'],
  payout_closed: [409, 'This payout has already been marked as paid.'],
  own_parcel: [409, 'You cannot carry your own parcel.'],
  journey_mismatch: [409, 'This journey does not cover the parcel route.'],
  wrong_status: [409, 'This parcel cannot be updated right now. Please refresh.'],
  wrong_otp: [400, 'That delivery code is not correct.'],
  otp_locked: [429, 'Too many wrong codes. Try again in 15 minutes.'],
  too_many_messages: [429, 'Too many messages just now. Please try again in an hour.'],
  not_cancellable: [409, 'A carrier already has this parcel, so it cannot be cancelled.'],
};

/** Runs one of the {ok, error} database operations. */
export async function operate(db: SupabaseClient, fn: string, args: Record<string, unknown>) {
  const result = must(await db.rpc(fn, args)) as { ok: boolean; error?: string; [key: string]: unknown };
  if (!result.ok) {
    const [status, message] = MESSAGES[result.error ?? ''] ?? [409, 'This action is not possible right now.'];
    throw new ApiError(status, message);
  }
  return result;
}

export async function limit(db: SupabaseClient, userId: string, kind: string, max: number, window: string) {
  const allowed = must(await db.rpc('consume_quota', { p_user: userId, p_kind: kind, p_limit: max, p_window: window }));
  if (!allowed) throw new ApiError(429, 'You have reached the limit for now. Please try again later.');
}
