'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { AuthPage } from '@/components/auth/AuthForm';
import { Button } from '@/components/ui/button';
import { PageSpinner } from '@/components/ui/spinner';

/** Landing page for the email confirmation link. The Supabase client reads the session from the URL. */
export default function AuthCallback() {
  const router = useRouter();
  const { user, session, loading } = useSimpleAuth();
  const [linkFailed, setLinkFailed] = useState(false);

  useEffect(() => {
    if (/[#?&]error(_code|_description)?=/.test(window.location.hash + window.location.search)) setLinkFailed(true);
  }, []);
  useEffect(() => {
    if (!loading && session) router.replace(user && !user.role ? '/auth/select-role' : '/dashboard');
  }, [loading, session, user, router]);

  if (!loading && !session) {
    return (
      <AuthPage
        title={linkFailed ? 'This link has expired' : 'Email confirmed'}
        subtitle={linkFailed ? 'Sign in to get a new confirmation link.' : 'You can sign in now.'}
      >
        <Button asChild className="w-full"><Link href="/auth/login">Go to sign in</Link></Button>
      </AuthPage>
    );
  }
  return <PageSpinner label="Signing you in..." />;
}
