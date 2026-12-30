'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { Field } from '@/components/auth/AuthForm';
import { Fact, PageTitle } from '@/components/parcels';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import type { UserProfile } from '@/lib/simpleAuth';
import { normalizePhone, todayInIndia } from '@/lib/validation';

function ProfileForm({ user }: { user: UserProfile }) {
  const { updateProfile, updateUserRole, signOut } = useSimpleAuth();
  const [form, setForm] = useState({ firstName: user.firstName, lastName: user.lastName, phone: user.phone, dateOfBirth: user.dateOfBirth, address: user.address });
  const [busy, setBusy] = useState(false);
  const other = user.role === 'carrier' ? 'sender' : 'carrier';
  const field = (name: keyof typeof form, label: string, extra: object = {}) => (
    <Field label={label} name={name} value={form[name]} onChange={e => setForm(f => ({ ...f, [name]: e.target.value }))} {...extra} />
  );

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const phone = normalizePhone(form.phone);
    if (!phone) return toast.error('Enter a valid 10-digit mobile number.');
    setBusy(true);
    const { error } = await updateProfile({
      first_name: form.firstName.trim(), last_name: form.lastName.trim(), phone_number: phone, date_of_birth: form.dateOfBirth || null, address: form.address.trim(),
    });
    setBusy(false);
    if (error) toast.error(error);
    else toast.success('Profile saved.');
  };
  const switchRole = async () => {
    const { error } = await updateUserRole(other);
    if (error) toast.error(error);
    else toast.success(`You are now using Parcel Bridge as a ${other}.`);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageTitle title="Profile" />
      <Card>
        <CardHeader><CardTitle>Your details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {field('firstName', 'First name', { required: true })}
              {field('lastName', 'Last name', { required: true })}
              {field('phone', 'Mobile number', { type: 'tel', required: true })}
              {field('dateOfBirth', 'Date of birth', { type: 'date', max: todayInIndia() })}
            </div>
            <div className="space-y-1"><Label htmlFor="address">Address</Label><Textarea id="address" rows={3} maxLength={500} value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} /></div>
            <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save'}</Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Account</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          <dl className="grid grid-cols-2 gap-4">
            <Fact label="Email">{user.email}</Fact>
            <Fact label="Email confirmed">{user.isEmailVerified ? 'Yes' : 'No'}</Fact>
            <Fact label="Using Parcel Bridge as">{user.role ?? 'Not chosen'}</Fact>
            <Fact label="Aadhaar">{user.isAadhaarVerified ? 'Verified' : <Link href="/auth/aadhaar-verification" className="text-blue-600 underline">Verify now</Link>}</Fact>
          </dl>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={switchRole}>Switch to {other}</Button>
            <Button variant="outline" className="text-red-600" onClick={() => signOut()}>Sign out</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function ProfilePage() {
  const { user } = useSimpleAuth();
  return user ? <ProfileForm key={user.id} user={user} /> : null;
}
