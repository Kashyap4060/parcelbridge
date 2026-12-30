'use client';

import Link from 'next/link';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { collateral } from '@/lib/carrier';
import { rupees } from '@/lib/format';
import { Button } from '@/components/ui/button';

/** Lists what a carrier still has to do before accepting parcels. Empty once everything is done. */
export function CarrierSetup() {
  const { user } = useSimpleAuth();
  if (!user) return null;
  const { shortfall, minimumRequired } = collateral(user);
  const steps = [
    !user.isAadhaarVerified && { text: 'Verify your Aadhaar so senders can trust you.', href: '/auth/aadhaar-verification', label: 'Verify' },
    shortfall > 0 && user.lockedAmount === 0 && {
      text: `Add ${rupees(shortfall)} to your wallet. ${rupees(minimumRequired)} is held while you carry a parcel and returned on delivery.`, href: '/dashboard/wallet', label: 'Add money',
    },
  ].filter(s => !!s);
  if (!steps.length) return null;
  return (
    <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-900">
      <p className="font-medium">Before you can accept parcels</p>
      <ul className="mt-2 space-y-2">
        {steps.map(s => (
          <li key={s.href} className="flex flex-wrap items-center justify-between gap-3 text-sm">{s.text}<Button size="sm" asChild><Link href={s.href}>{s.label}</Link></Button></li>
        ))}
      </ul>
    </div>
  );
}
