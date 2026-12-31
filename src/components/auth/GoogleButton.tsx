'use client';

import { useEffect, useState } from 'react';
import { googleEnabled, signInWithGoogle } from '@/lib/simpleAuth';
import { Notice } from '@/components/auth/AuthForm';
import { Button } from '@/components/ui/button';

/** Shows nothing until Google is turned on in Supabase > Authentication > Providers. */
export function GoogleButton() {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    googleEnabled().then(on => current && setEnabled(on));
    // Coming back from Google with the Back button can restore this page mid-click.
    const reset = () => setBusy(false);
    window.addEventListener('pageshow', reset);
    return () => { current = false; window.removeEventListener('pageshow', reset); };
  }, []);

  if (!enabled) return null;
  const start = async () => {
    setBusy(true);
    setError('');
    const result = await signInWithGoogle();
    if (!result.error) return; // the browser is leaving for Google
    setError(result.error);
    setBusy(false);
  };
  return (
    <div className="space-y-5">
      <Button type="button" variant="outline" className="w-full gap-3" disabled={busy} onClick={start}>
        <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24 24 0 0 0 0 21.56l7.98-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        {busy ? 'Opening Google...' : 'Continue with Google'}
      </Button>
      {error && <Notice>{error}</Notice>}
      <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or use your email<span className="h-px flex-1 bg-border" /></div>
    </div>
  );
}
