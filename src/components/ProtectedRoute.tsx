'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { loginUrl } from '@/lib/authRedirect';
import { isSetUp } from '@/lib/simpleAuth';
import RoleMismatchHandler from '@/components/auth/RoleMismatchHandler';
import { Button } from '@/components/ui/button';
import { PageSpinner } from '@/components/ui/spinner';

/** Shows its children only to signed-in users, optionally only in one role. */
export default function ProtectedRoute({ children, requireRole }: { children: ReactNode; requireRole?: 'sender' | 'carrier' }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, session, loading, profileError, refreshUser, signOut } = useSimpleAuth();
  const wasSignedIn = useRef(false);
  // New Google accounts still have to choose a role and give a phone number.
  const unfinished = !!user && !isSetUp(user) && pathname !== '/auth/select-role';

  useEffect(() => {
    if (session) wasSignedIn.current = true;
    if (loading) return;
    // After signing out on purpose the page goes home; do not remember where they were.
    if (!session) router.replace(wasSignedIn.current ? '/auth/login' : loginUrl(pathname + window.location.search));
    else if (unfinished) router.replace('/auth/select-role');
  }, [loading, session, unfinished, pathname, router]);

  if (session && !user && profileError) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center p-6">
        <div className="max-w-sm space-y-4 text-center">
          <p>{profileError}</p>
          <div className="flex justify-center gap-3">
            <Button onClick={() => refreshUser()}>Try again</Button>
            <Button variant="outline" onClick={() => signOut()}>Sign out</Button>
          </div>
        </div>
      </div>
    );
  }
  if (loading || !session || !user || unfinished) return <PageSpinner label="Checking your account..." />;
  if (requireRole && user.role !== requireRole) return <RoleMismatchHandler currentRole={user.role!} requiredRole={requireRole} />;
  return <>{children}</>;
}
