'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import ProtectedRoute from '@/components/ProtectedRoute';
import { AuthPage, Notice } from '@/components/auth/AuthForm';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Role = 'sender' | 'carrier';
const roles: { value: Role; title: string; text: string }[] = [
  { value: 'sender', title: 'Send parcels', text: 'Post a parcel, pay securely and follow it until your receiver has it.' },
  { value: 'carrier', title: 'Carry parcels', text: 'Add your train journeys and earn by carrying parcels along the way.' },
];

function SelectRole() {
  const router = useRouter();
  const { user, updateUserRole } = useSimpleAuth();
  const [role, setRole] = useState<Role | undefined>(user?.role);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (!role) return;
    setBusy(true);
    const result = await updateUserRole(role);
    if (!result.error) return router.replace('/dashboard');
    setError(result.error);
    setBusy(false);
  };

  return (
    <AuthPage title="How will you use Parcel Bridge?" subtitle="You can switch at any time from your profile.">
      <fieldset className="space-y-4">
        <legend className="sr-only">Role</legend>
        {roles.map(r => (
          <label key={r.value} className={cn('flex cursor-pointer items-start gap-4 rounded-lg border-2 p-5 transition-colors', role === r.value ? 'border-blue-600 bg-blue-50 dark:bg-blue-950' : 'border-input hover:border-gray-400')}>
            <input type="radio" name="role" value={r.value} checked={role === r.value} onChange={() => setRole(r.value)} className="mt-1 h-4 w-4" />
            <span><span className="block text-lg font-medium">{r.title}</span><span className="text-sm text-muted-foreground">{r.text}</span></span>
          </label>
        ))}
      </fieldset>
      {error && <Notice>{error}</Notice>}
      <Button onClick={save} disabled={!role || busy} className="w-full" size="lg">{busy ? 'Saving...' : 'Continue'}</Button>
    </AuthPage>
  );
}

export default function SelectRolePage() {
  return <ProtectedRoute><SelectRole /></ProtectedRoute>;
}
