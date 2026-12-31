'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { isSetUp } from '@/lib/simpleAuth';
import { recallDestination } from '@/lib/authRedirect';
import { AuthPage } from '@/components/auth/AuthForm';
import { Button } from '@/components/ui/button';
import { PageSpinner } from '@/components/ui/spinner';

const TEXT = {
  confirmed: ['Email confirmed', 'You can sign in now.'],
  expired: ['This link has expired', 'Sign in to get a new confirmation link.'],
  stopped: ['Sign-in was not finished', 'Nothing was changed. You can try again.'],
};

/** Where email links and Google send people back to. The Supabase client reads the session from the URL. */
export default function AuthCallback() {
  const router = useRouter();
  const { user, session, loading, profileError } = useSimpleAuth();
  const [outcome, setOutcome] = useState<keyof typeof TEXT>('confirmed');

  useEffect(() => {
    const params = new URLSearchParams(`${window.location.search.slice(1)}&${window.location.hash.slice(1)}`);
    if (params.get('error_code')?.startsWith('otp_')) setOutcome('expired');
    else if (params.has('error') || params.has('error_code')) setOutcome('stopped');
  }, []);
  useEffect(() => {
    if (loading || !session) return;
    if (user) router.replace(isSetUp(user) ? recallDestination() ?? '/dashboard' : '/auth/select-role');
    else if (profileError) router.replace('/dashboard'); // offers a retry
  }, [loading, session, user, profileError, router]);

  if (!loading && !session) {
    return (
      <AuthPage title={TEXT[outcome][0]} subtitle={TEXT[outcome][1]}>
        <Button asChild className="w-full"><Link href="/auth/login">Go to sign in</Link></Button>
      </AuthPage>
    );
  }
  return <PageSpinner label="Signing you in..." />;
}
