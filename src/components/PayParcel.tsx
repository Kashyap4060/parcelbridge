'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { api, messageOf } from '@/lib/api';
import { pay } from '@/lib/checkout';
import { rupees } from '@/lib/format';
import { Button } from '@/components/ui/button';

/** Pay for a parcel online, or from the wallet when it holds enough. */
export function PayParcel({ parcelId, amount, onDone }: { parcelId: string; amount: number; onDone: () => void }) {
  const { user, refreshUser } = useSimpleAuth();
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    try {
      const message = await action();
      if (message) {
        toast.success(message);
        onDone();
      }
    } catch (error) {
      toast.error(messageOf(error));
    } finally {
      setBusy(false);
    }
  };
  const online = () => run(async () => {
    const outcome = await pay({ purpose: 'parcel', parcelId });
    if (outcome === 'cancelled') return null;
    return outcome === 'paid' ? 'Payment received. We are looking for a carrier.' : 'We are confirming your payment. This page will update shortly.';
  });
  const wallet = () => run(async () => {
    await api(`/api/parcels/${parcelId}/pay-from-wallet`, { method: 'POST' });
    await refreshUser();
    return 'Paid from your wallet. We are looking for a carrier.';
  });
  return (
    <div className="flex flex-wrap gap-3">
      <Button onClick={online} disabled={busy}>{busy ? 'Please wait...' : `Pay ${rupees(amount)}`}</Button>
      {user && user.walletBalance >= amount && <Button variant="outline" onClick={wallet} disabled={busy}>Use wallet ({rupees(user.walletBalance)})</Button>}
    </div>
  );
}
