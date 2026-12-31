'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import ProtectedRoute from '@/components/ProtectedRoute';
import { recallDestination } from '@/lib/authRedirect';
import { normalizePhone } from '@/lib/validation';
import { AuthPage, Field, Notice } from '@/components/auth/AuthForm';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Role = 'sender' | 'carrier';
const roles: { value: Role; title: string; text: string }[] = [
  { value: 'sender', title: 'Send parcels', text: 'Post a parcel, pay securely and follow it until your receiver has it.' },
  { value: 'carrier', title: 'Carry parcels', text: 'Add your train journeys and earn by carrying parcels along the way.' },
];

function SelectRole() {
  const router = useRouter();
  const { user, session, updateProfile } = useSimpleAuth();
  // Google gives one full name and no phone number. Email sign-ups already filled these in.
  const [askDetails] = useState(!user?.phone || !user.firstName);
  const [given = '', ...family] = String(session?.user.user_metadata?.full_name ?? '').trim().split(/\s+/);
  const [firstName, setFirstName] = useState(user?.firstName || given);
  const [lastName, setLastName] = useState(user?.lastName || family.join(' '));
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [role, setRole] = useState<Role | undefined>(user?.role);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!role) return;
    const phone_number = normalizePhone(phone);
    if (askDetails && !firstName.trim()) return setError('Enter your first name.');
    if (askDetails && !phone_number) return setError('Enter a valid 10-digit mobile number.');
    setBusy(true);
    setError('');
    const result = await updateProfile({ role, ...(askDetails && { first_name: firstName.trim(), last_name: lastName.trim(), phone_number: phone_number! }) });
    if (!result.error) return router.replace(recallDestination() ?? '/dashboard');
    setError(result.error);
    setBusy(false);
  };

  return (
    <AuthPage title="How will you use Parcel Bridge?" subtitle="You can switch at any time from your profile.">
      <form className="space-y-6" onSubmit={save}>
      <fieldset className="space-y-4">
        <legend className="sr-only">Role</legend>
        {roles.map(r => (
          <label key={r.value} className={cn('flex cursor-pointer items-start gap-4 rounded-lg border-2 p-5 transition-colors', role === r.value ? 'border-blue-600 bg-blue-50 dark:bg-blue-950' : 'border-input hover:border-gray-400')}>
            <input type="radio" name="role" value={r.value} checked={role === r.value} onChange={() => setRole(r.value)} className="mt-1 h-4 w-4" />
            <span><span className="block text-lg font-medium">{r.title}</span><span className="text-sm text-muted-foreground">{r.text}</span></span>
          </label>
        ))}
      </fieldset>
      {askDetails && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="First name" name="firstName" autoComplete="given-name" required value={firstName} onChange={e => setFirstName(e.target.value)} />
            <Field label="Last name" name="lastName" autoComplete="family-name" value={lastName} onChange={e => setLastName(e.target.value)} />
          </div>
          <Field label="Mobile number" name="phone" type="tel" autoComplete="tel" required hint="Shared only with the person carrying or sending your parcel" value={phone} onChange={e => setPhone(e.target.value)} />
        </div>
      )}
      {error && <Notice>{error}</Notice>}
      <Button type="submit" disabled={!role || busy} className="w-full" size="lg">{busy ? 'Saving...' : 'Continue'}</Button>
      </form>
    </AuthPage>
  );
}

export default function SelectRolePage() {
  return <ProtectedRoute><SelectRole /></ProtectedRoute>;
}
