'use client';

import { useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import ProtectedRoute from '@/components/ProtectedRoute';
import { Empty, Fact, LoadError, PageTitle, Parties, StatusBadge } from '@/components/parcels';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageSpinner } from '@/components/ui/spinner';
import { useLoad } from '@/hooks/useLoad';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { api, messageOf } from '@/lib/api';
import { day, rupees, shortId } from '@/lib/format';
import { carriedParcels, type Parcel } from '@/lib/parcels';
import { CARRIER_SHARE } from '@/lib/rules';

function Delivery({ parcel, reload }: { parcel: Parcel; reload: () => void }) {
  const { refreshUser } = useSimpleAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const active = parcel.status === 'ACCEPTED' || parcel.status === 'IN_TRANSIT';

  const act = async (action: 'pickup' | 'deliver' | 'release', done: string, body?: object) => {
    setBusy(true);
    try {
      const result = await api<{ forfeited?: boolean }>(`/api/parcels/${parcel.id}/${action}`, { method: 'POST', body });
      toast.success(result.forfeited ? 'Cancelled. Your collateral was not returned because departure is within 24 hours.' : done);
      await refreshUser();
      reload();
    } catch (e) {
      toast.error(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-5 pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-semibold">{parcel.pickup_station} → {parcel.drop_station}</p>
            <p className="text-sm text-muted-foreground">{shortId(parcel.id)} · {parcel.parcel_type}, {parcel.weight} kg · you earn {rupees(parcel.estimated_fare * CARRIER_SHARE)}</p>
          </div>
          <StatusBadge status={parcel.status} />
        </div>
        {active && (
          <>
            <Parties parcelId={parcel.id} who="Sender" />
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Fact label="Receiver">{parcel.receiver_name}</Fact>
              <Fact label="Receiver phone"><a className="text-blue-600 underline" href={`tel:+91${parcel.receiver_phone}`}>{parcel.receiver_phone}</a></Fact>
            </dl>
          </>
        )}
        {parcel.status === 'ACCEPTED' && (
          <div className="flex flex-wrap gap-3">
            <Button disabled={busy} onClick={() => window.confirm('Do you have the parcel, and have you checked what is inside?') && act('pickup', 'Marked as picked up.')}>I have the parcel</Button>
            <Button variant="outline" className="text-red-600" disabled={busy} onClick={() => window.confirm('Cancel this delivery? Within 24 hours of departure you lose the collateral.') && act('release', 'Cancelled. Your collateral is back in your wallet.')}>Cancel delivery</Button>
          </div>
        )}
        {parcel.status === 'IN_TRANSIT' && (
          <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); act('deliver', 'Delivered. Your earnings are in your wallet.', { code }); }}>
            <div className="space-y-1">
              <Label htmlFor={`code-${parcel.id}`}>Delivery code from the receiver</Label>
              <Input id={`code-${parcel.id}`} inputMode="numeric" autoComplete="off" required pattern="\d{6}" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} className="font-mono tracking-widest" />
            </div>
            <Button type="submit" disabled={busy || code.length !== 6}>Complete delivery</Button>
          </form>
        )}
        {parcel.status === 'DELIVERED' && parcel.delivered_at && <p className="text-sm text-muted-foreground">Delivered on {day(parcel.delivered_at)}</p>}
      </CardContent>
    </Card>
  );
}

function Deliveries() {
  const { data, error, loading, reload } = useLoad(carriedParcels);
  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title="My deliveries" text="Parcels you are carrying or have delivered." />
      {error && <LoadError message={error} retry={reload} />}
      {loading && <PageSpinner />}
      {data?.length === 0 && <Empty title="No deliveries yet" action={<Button asChild><Link href="/dashboard/carrier/parcels">Find parcels</Link></Button>} />}
      <div className="space-y-4">{data?.map(p => <Delivery key={p.id} parcel={p} reload={reload} />)}</div>
    </div>
  );
}

export default function DeliveriesPage() {
  return <ProtectedRoute requireRole="carrier"><Deliveries /></ProtectedRoute>;
}
