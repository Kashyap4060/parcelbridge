'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { WalletEntries } from '@/components/WalletEntries';
import { Field } from '@/components/auth/AuthForm';
import { PageTitle } from '@/components/parcels';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CollateralStatus } from '@/components/ui/CollateralStatus';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { messageOf } from '@/lib/api';
import { collateral } from '@/lib/carrier';
import { pay } from '@/lib/checkout';
import { rupees } from '@/lib/format';
import { MAX_TOPUP, MIN_TOPUP } from '@/lib/rules';

export default function WalletPage() {
  const { user, refreshUser } = useSimpleAuth();
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => { refreshUser(); }, [refreshUser]);
  if (!user) return null;

  const topUp = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const outcome = await pay({ purpose: 'wallet_topup', amount: Number(amount) });
      if (outcome === 'paid') toast.success(`${rupees(amount)} added to your wallet.`);
      if (outcome === 'pending') toast('We are confirming your payment. Your balance will update shortly.');
      if (outcome !== 'cancelled') setAmount('');
      await refreshUser();
      setVersion(v => v + 1);
    } catch (error) {
      toast.error(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageTitle title="Wallet" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Available</p><p className="text-3xl font-bold">{rupees(user.walletBalance)}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Held as collateral</p><p className="text-3xl font-bold">{rupees(user.lockedAmount)}</p></CardContent></Card>
      </div>
      {user.role === 'carrier' && <CollateralStatus {...collateral(user)} />}
      <Card>
        <CardHeader><CardTitle>Add money</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={topUp} className="space-y-4">
            <Field label="Amount (₹)" name="amount" type="number" required min={MIN_TOPUP} max={MAX_TOPUP} step={1} value={amount} onChange={e => setAmount(e.target.value)} />
            <div className="flex flex-wrap gap-2">{[300, 500, 1000, 2000].map(a => <Button key={a} type="button" size="sm" variant="outline" onClick={() => setAmount(String(a))}>{rupees(a)}</Button>)}</div>
            <Button type="submit" disabled={busy}>{busy ? 'Please wait...' : 'Add money'}</Button>
          </form>
          <p className="mt-4 text-xs text-muted-foreground">To withdraw your balance to a bank account, <Link href="/contact" className="underline">contact us</Link>.</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex-row items-center justify-between"><CardTitle>Recent activity</CardTitle><Link href="/dashboard/wallet/transactions" className="text-sm text-blue-600 hover:underline">See all</Link></CardHeader>
        <CardContent><WalletEntries key={version} limit={8} /></CardContent>
      </Card>
    </div>
  );
}
