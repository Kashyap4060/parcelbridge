'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { changePassword } from '@/lib/simpleAuth';
import { AuthPage, Field, Notice } from '@/components/auth/AuthForm';
import { Button } from '@/components/ui/button';
import { PageSpinner } from '@/components/ui/spinner';

/** The emailed link signs the user in, so having a session means the link was valid. */
export default function ResetPasswordPage() {
  const router = useRouter();
  const { session, loading } = useSimpleAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError('Use at least 8 characters.');
    if (password !== confirm) return setError('Passwords do not match.');
    setBusy(true);
    const result = await changePassword(password);
    setBusy(false);
    if (result.error) setError(result.error);
    else router.replace('/dashboard');
  };

  if (loading) return <PageSpinner />;
  if (!session) {
    return (
      <AuthPage title="This link has expired" subtitle="Reset links work once and only for a short time.">
        <Button asChild className="w-full"><Link href="/auth/forgot-password">Request a new link</Link></Button>
      </AuthPage>
    );
  }
  return (
    <AuthPage title="Choose a new password">
      <form className="space-y-5" onSubmit={submit}>
        <Field label="New password" name="password" type="password" autoComplete="new-password" required value={password} onChange={e => setPassword(e.target.value)} hint="At least 8 characters" />
        <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} />
        {error && <Notice>{error}</Notice>}
        <Button type="submit" disabled={busy} className="w-full">{busy ? 'Saving...' : 'Save password'}</Button>
      </form>
    </AuthPage>
  );
}
