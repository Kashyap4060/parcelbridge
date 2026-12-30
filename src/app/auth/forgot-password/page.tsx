'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { requestPasswordReset } from '@/lib/simpleAuth';
import { AuthPage, Field, Notice } from '@/components/auth/AuthForm';
import { Button } from '@/components/ui/button';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const result = await requestPasswordReset(email);
    setBusy(false);
    setError(result.error ?? '');
    setSent(!result.error);
  };

  return (
    <AuthPage title="Reset your password" subtitle="We will email you a link to choose a new one.">
      <form className="space-y-5" onSubmit={submit}>
        <Field label="Email address" name="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
        {error && <Notice>{error}</Notice>}
        {sent && <Notice tone="success">If an account exists for that email, a reset link is on its way.</Notice>}
        <Button type="submit" disabled={busy} className="w-full">{busy ? 'Sending...' : 'Send reset link'}</Button>
        <p className="text-center text-sm"><Link href="/auth/login" className="font-medium text-blue-600 hover:underline">Back to sign in</Link></p>
      </form>
    </AuthPage>
  );
}
