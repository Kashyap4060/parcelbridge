'use client';

import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { Field } from '@/components/auth/AuthForm';
import { LoadError } from '@/components/parcels';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useLoad } from '@/hooks/useLoad';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { api, messageOf } from '@/lib/api';

interface Account { method: 'upi' | 'bank'; name: string; target: string; pan: string }
const load = async () => (await api<{ account: Account | null }>('/api/payout-account')).account;

/** Where a carrier's earnings are sent. */
export function PayoutForm() {
  const { refreshUser } = useSimpleAuth();
  const { data, error, loading, reload } = useLoad(load);
  const [editing, setEditing] = useState(false);
  const [method, setMethod] = useState<'upi' | 'bank'>('upi');
  const [busy, setBusy] = useState(false);

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = { ...Object.fromEntries(new FormData(e.currentTarget)), method };
    setBusy(true);
    try {
      await api('/api/payout-account', { method: 'PUT', body });
      await Promise.all([reload(), refreshUser()]);
      setEditing(false);
      toast.success('Payout details saved.');
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  if (error) return <LoadError message={error} retry={reload} />;
  if (loading) return <p className="text-sm text-muted-foreground">Loading...</p>;
  if (data && !editing) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p><span className="font-medium">{data.target}</span><span className="block text-muted-foreground">{data.name} · PAN {data.pan}</span></p>
        <Button size="sm" variant="outline" onClick={() => setEditing(true)}>Change</Button>
      </div>
    );
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <div className="space-y-1">
        <Label htmlFor="payout-method">Pay me by</Label>
        <select id="payout-method" value={method} onChange={e => setMethod(e.target.value as 'upi' | 'bank')} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
          <option value="upi">UPI</option><option value="bank">Bank transfer</option>
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Account holder name" name="accountName" required maxLength={100} />
        <Field label="PAN" name="pan" required maxLength={10} autoComplete="off" hint="Needed for tax records" />
        {method === 'upi' && <Field label="UPI ID" name="upiId" required autoComplete="off" placeholder="name@bank" />}
        {method === 'bank' && <Field label="Account number" name="accountNumber" required inputMode="numeric" autoComplete="off" />}
        {method === 'bank' && <Field label="IFSC code" name="ifsc" required maxLength={11} autoComplete="off" />}
      </div>
      <div className="flex gap-3">
        <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save payout details'}</Button>
        {data && <Button type="button" variant="outline" onClick={() => setEditing(false)}>Keep current</Button>}
      </div>
    </form>
  );
}
