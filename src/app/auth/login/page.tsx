'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { isSetUp, resendConfirmation } from '@/lib/simpleAuth';
import { destinationAfterLogin } from '@/lib/authRedirect';
import { AuthPage, Field, Notice } from '@/components/auth/AuthForm';
import { GoogleButton } from '@/components/auth/GoogleButton';
import { Button } from '@/components/ui/button';

export default function LoginPage() {
  const router = useRouter();
  const { signIn, user, isAuthenticated } = useSimpleAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [resent, setResent] = useState(false);

  // Covers both a fresh sign-in and opening this page while already signed in.
  useEffect(() => {
    if (isAuthenticated) router.replace(destinationAfterLogin(window.location.search, isSetUp(user)));
  }, [isAuthenticated, user, router]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setResent(false);
    const result = await signIn(email, password);
    if (result.error) {
      setError(result.error);
      setUnconfirmed(!!result.emailNotConfirmed);
      setBusy(false);
    }
  };

  const resend = async () => {
    const result = await resendConfirmation(email);
    if (result.error) setError(result.error);
    else setResent(true);
  };

  return (
    <AuthPage title="Sign in to your account" subtitle={<>Or <Link href="/auth/signup" className="font-medium text-blue-600 hover:underline">create a new account</Link></>}>
      <GoogleButton />
      <form className="space-y-5" onSubmit={submit}>
        <Field label="Email address" name="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
        <Link href="/auth/forgot-password" className="block text-sm font-medium text-blue-600 hover:underline">Forgot your password?</Link>
        {error && (
          <Notice>
            {error}
            {unconfirmed && !resent && <button type="button" onClick={resend} className="ml-1 font-medium underline">Send the link again</button>}
          </Notice>
        )}
        {resent && <Notice tone="success">We sent a new confirmation link to {email}.</Notice>}
        <Button type="submit" disabled={busy} className="w-full">{busy ? 'Signing in...' : 'Sign in'}</Button>
      </form>
    </AuthPage>
  );
}
