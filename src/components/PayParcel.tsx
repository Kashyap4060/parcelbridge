'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { messageOf } from '@/lib/api';
import { pay } from '@/lib/checkout';
import { rupees } from '@/lib/format';
import { Button } from '@/components/ui/button';

const RESULT = {
  paid: 'Payment received. We are looking for a carrier.',
  pending: 'We are confirming your payment. This page will update shortly.',
  refunded: 'This parcel was already paid for, so this payment is being refunded.',
};

export function PayParcel({ parcelId, amount, onDone }: { parcelId: string; amount: number; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try {
      const outcome = await pay({ purpose: 'parcel', parcelId });
      if (outcome === 'cancelled') return;
      toast.success(RESULT[outcome]);
      onDone();
    } catch (error) {
      toast.error(messageOf(error));
    } finally {
      setBusy(false);
    }
  };
  return <Button onClick={start} disabled={busy}>{busy ? 'Please wait...' : `Pay ${rupees(amount)}`}</Button>;
}
