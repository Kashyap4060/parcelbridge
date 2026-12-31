/** Sign-in with email and password, or Google, on Supabase. */
import type { AuthError, Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './supabase';
import { rememberDestination } from './authRedirect';
import { normalizePhone } from './validation';

export interface UserProfile {
  id: string;
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
  role?: 'sender' | 'carrier';
  isAdmin: boolean;
  isEmailVerified: boolean;
  isAadhaarVerified: boolean;
  /** Has told us where to send earnings. */
  payoutReady: boolean;
  dateOfBirth: string;
  address: string;
  createdAt: string;
}

/** False for new Google accounts, which arrive without a role or phone number. */
export const isSetUp = (user: UserProfile | null | undefined) => !!user?.role && !!user.phone;

export interface SignupData {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone: string;
}

export interface AuthResponse {
  user?: UserProfile;
  session?: Session;
  error?: string;
  /** Account created, but the email link has to be opened before signing in. */
  needsEmailConfirmation?: boolean;
  /** Sign-in refused because the email link has not been opened. */
  emailNotConfirmed?: boolean;
}

export const cleanEmail = (email: string) => email.trim().toLowerCase();

const NOT_CONFIGURED = 'Sign-in is not set up on this site yet. Please contact support.';

export function authMessage(error: Pick<AuthError, 'message' | 'code' | 'status'>): string {
  switch (error.code) {
    case 'invalid_credentials': return 'Wrong email or password.';
    case 'email_not_confirmed': return 'Please confirm your email first. Check your inbox for the link.';
    case 'user_already_exists':
    case 'email_exists': return 'An account with this email already exists. Please sign in.';
    case 'weak_password': return 'Please choose a stronger password.';
    case 'same_password': return 'Choose a password you have not used before.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Too many attempts. Please wait a few minutes and try again.';
    case 'signup_disabled': return 'New sign-ups are closed at the moment.';
  }
  if (/fetch|network|load failed/i.test(error.message)) return 'Could not reach the sign-in service. Check your connection and try again.';
  return error.message || 'Something went wrong. Please try again.';
}

/** Loads the signed-in user's profile, creating it if it is missing. */
export async function loadProfile(): Promise<UserProfile> {
  const { data, error } = await supabase.rpc('ensure_profile');
  if (error) throw new Error(/fetch/i.test(error.message) ? 'Could not reach the server.' : 'Could not load your profile.');
  if (!data?.id) throw new Error('This account no longer exists.');
  return {
    id: data.id, email: data.email ?? '', phone: data.phone_number ?? '',
    firstName: data.first_name, lastName: data.last_name, role: data.role ?? undefined,
    isAdmin: data.is_admin, isEmailVerified: data.is_email_verified, isAadhaarVerified: data.is_aadhaar_verified,
    payoutReady: data.payout_ready,
    dateOfBirth: data.date_of_birth ?? '', address: data.address ?? '', createdAt: data.created_at,
  };
}

export async function signUp(form: SignupData): Promise<AuthResponse> {
  if (!isSupabaseConfigured) return { error: NOT_CONFIGURED };
  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail(form.email),
    password: form.password,
    options: {
      emailRedirectTo: `${window.location.origin}/auth/callback`,
      data: { first_name: form.firstName.trim(), last_name: form.lastName.trim(), phone: normalizePhone(form.phone) ?? '' },
    },
  });
  if (error) return { error: authMessage(error) };
  // Supabase hides duplicates by returning a user with no identities.
  if (data.user && !data.user.identities?.length) return { error: 'An account with this email already exists. Please sign in.' };
  if (!data.session) return { needsEmailConfirmation: true };
  return { session: data.session, user: await loadProfile() };
}

export async function signIn(email: string, password: string): Promise<AuthResponse> {
  if (!isSupabaseConfigured) return { error: NOT_CONFIGURED };
  const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail(email), password });
  if (error) return { error: authMessage(error), emailNotConfirmed: error.code === 'email_not_confirmed' };
  return { session: data.session, user: await loadProfile() };
}

let google: Promise<boolean> | undefined;
/** Asks Supabase whether Google sign-in is turned on, once per visit. */
export function googleEnabled(): Promise<boolean> {
  return google ??= !isSupabaseConfigured ? Promise.resolve(false) : fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
  }).then(async r => r.ok && (await r.json()).external?.google === true).catch(() => false);
}

/** Leaves for Google, which returns to /auth/callback. */
export async function signInWithGoogle(): Promise<{ error?: string }> {
  rememberDestination(window.location.search);
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google', options: { redirectTo: `${window.location.origin}/auth/callback`, queryParams: { prompt: 'select_account' } },
  });
  return error ? { error: authMessage(error) } : {};
}

export async function resendConfirmation(email: string): Promise<{ error?: string }> {
  const { error } = await supabase.auth.resend({
    type: 'signup', email: cleanEmail(email), options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
  });
  return error ? { error: authMessage(error) } : {};
}

export async function requestPasswordReset(email: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured) return { error: NOT_CONFIGURED };
  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail(email), { redirectTo: `${window.location.origin}/auth/reset-password` });
  return error ? { error: authMessage(error) } : {};
}

export async function changePassword(password: string): Promise<{ error?: string }> {
  const { error } = await supabase.auth.updateUser({ password });
  return error ? { error: authMessage(error) } : {};
}

export type ProfileChanges = Partial<{
  first_name: string; last_name: string; phone_number: string; role: 'sender' | 'carrier'; date_of_birth: string | null; address: string;
}>;

export async function updateProfile(userId: string, changes: ProfileChanges): Promise<{ error?: string }> {
  const { error } = await supabase.from('user_profiles').update(changes).eq('id', userId);
  if (error) console.error('Profile update failed:', error.message);
  return error ? { error: 'Could not save your changes. Please try again.' } : {};
}
