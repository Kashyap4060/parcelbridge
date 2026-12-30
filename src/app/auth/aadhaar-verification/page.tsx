'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import { AuthPage, Field, Notice } from '@/components/auth/AuthForm';
import { Button } from '@/components/ui/button';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { api, messageOf } from '@/lib/api';

function Verify() {
  const { user, refreshUser } = useSimpleAuth();
  const [number, setNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [requestId, setRequestId] = useState<number | string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (requestId === null) {
        setRequestId((await api<{ requestId: number }>('/api/aadhaar/generate-otp', { body: { aadhaarNumber: number.replace(/\s/g, '') } })).requestId);
      } else {
        await api('/api/aadhaar/verify-otp', { body: { requestId, otp } });
        await refreshUser();
      }
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  if (user?.isAadhaarVerified) {
    return <AuthPage title="You are verified" subtitle="Senders will see that your identity has been checked."><Button asChild className="w-full"><Link href="/dashboard">Go to dashboard</Link></Button></AuthPage>;
  }
  const sent = requestId !== null;
  return (
    <AuthPage title="Verify your Aadhaar" subtitle="Carriers are verified before they can accept parcels. We keep your name and the last four digits only.">
      <form onSubmit={submit} className="space-y-5">
        <Field label="Aadhaar number" name="aadhaar" inputMode="numeric" autoComplete="off" required disabled={sent} placeholder="1234 5678 9012" value={number}
          onChange={e => setNumber(e.target.value.replace(/\D/g, '').slice(0, 12).replace(/(\d{4})(?=\d)/g, '$1 '))} hint="An OTP goes to the mobile number linked to your Aadhaar" />
        {sent && <Field label="OTP" name="otp" inputMode="numeric" autoComplete="one-time-code" required pattern="\d{6}" maxLength={6} value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, ''))} />}
        {error && <Notice>{error}</Notice>}
        <Button type="submit" className="w-full" disabled={busy || (sent ? otp.length !== 6 : number.replace(/\s/g, '').length !== 12)}>{busy ? 'Please wait...' : sent ? 'Verify' : 'Send OTP'}</Button>
        {sent && <Button type="button" variant="link" className="w-full" onClick={() => { setRequestId(null); setOtp(''); setError(''); }}>Start again</Button>}
      </form>
    </AuthPage>
  );
}

export default function AadhaarVerificationPage() {
  return <ProtectedRoute><Verify /></ProtectedRoute>;
}
