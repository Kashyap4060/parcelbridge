'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import ProtectedRoute from '@/components/ProtectedRoute';
import { PayParcel } from '@/components/PayParcel';
import { Empty, Fact, LoadError, PageTitle, Parties, StatusBadge, Timeline } from '@/components/parcels';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageSpinner } from '@/components/ui/spinner';
import { useLoad } from '@/hooks/useLoad';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { api, messageOf } from '@/lib/api';
import { day, rupees, shortId } from '@/lib/format';
import { sentParcels, type Parcel } from '@/lib/parcels';

function Request({ parcel, reload }: { parcel: Parcel; reload: () => void }) {
  const { refreshUser } = useSimpleAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const unpaid = parcel.status === 'PENDING_PAYMENT';

  const cancel = async () => {
    if (!window.confirm(unpaid ? 'Delete this request?' : `Cancel this parcel? ${rupees(parcel.estimated_fare)} goes back to your wallet.`)) return;
    setBusy(true);
    try {
      await api(`/api/parcels/${parcel.id}/cancel`, { method: 'POST' });
      toast.success(unpaid ? 'Request deleted.' : 'Cancelled. The fee is back in your wallet.');
      await refreshUser();
      reload();
    } catch (error) {
      toast.error(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <button className="flex w-full flex-wrap items-center justify-between gap-3 p-5 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>
          <span className="block font-semibold">{parcel.pickup_station} → {parcel.drop_station}</span>
          <span className="text-sm text-muted-foreground">{shortId(parcel.id)} · {day(parcel.preferred_date)} · {rupees(parcel.estimated_fare)}</span>
        </span>
        <StatusBadge status={parcel.status} />
      </button>
      {open && (
        <CardContent className="space-y-6 border-t pt-5">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Fact label="Contents">{parcel.parcel_type}</Fact>
            <Fact label="Size">{parcel.weight} kg, {parcel.length} × {parcel.width} × {parcel.height} cm</Fact>
            <Fact label="Receiver">{parcel.receiver_name}</Fact>
            <Fact label="Receiver phone">{parcel.receiver_phone}</Fact>
          </dl>
          {['ACCEPTED', 'IN_TRANSIT', 'DELIVERED'].includes(parcel.status) && <Parties parcelId={parcel.id} who="Carrier" />}
          {!unpaid && <Timeline key={parcel.status} parcelId={parcel.id} />}
          <div className="flex flex-wrap gap-3">
            {unpaid && <PayParcel parcelId={parcel.id} amount={parcel.estimated_fare} onDone={reload} />}
            {['PENDING_PAYMENT', 'SEARCHING_CARRIER'].includes(parcel.status) && (
              <Button variant="outline" className="text-red-600" onClick={cancel} disabled={busy}>{unpaid ? 'Delete' : 'Cancel and refund'}</Button>
            )}
          </div>
        </CardContent>
      )}
    </Card>
  );
}

function Requests() {
  const { data, error, loading, reload } = useLoad(sentParcels);
  useEffect(() => {
    // Carriers accept and deliver while this page is open.
    const timer = setInterval(() => { if (document.visibilityState === 'visible') reload(); }, 30_000);
    return () => clearInterval(timer);
  }, [reload]);
  const create = <Button asChild><Link href="/dashboard/sender/create-request">Send a parcel</Link></Button>;
  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title="My parcels" text="Everything you have sent." action={create} />
      {error && <LoadError message={error} retry={reload} />}
      {loading && <PageSpinner />}
      {data?.length === 0 && <Empty title="No parcels yet" text="Create a request to see it here." action={create} />}
      <div className="space-y-4">{data?.map(p => <Request key={p.id} parcel={p} reload={reload} />)}</div>
    </div>
  );
}

export default function RequestsPage() {
  return <ProtectedRoute requireRole="sender"><Requests /></ProtectedRoute>;
}
