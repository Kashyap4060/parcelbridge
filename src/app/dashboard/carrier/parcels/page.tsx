'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { CarrierSetup } from '@/components/CarrierSetup';
import ProtectedRoute from '@/components/ProtectedRoute';
import { Empty, Fact, LoadError, PageTitle } from '@/components/parcels';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageSpinner } from '@/components/ui/spinner';
import { useLoad } from '@/hooks/useLoad';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { api, messageOf } from '@/lib/api';
import { pay } from '@/lib/checkout';
import { day, rupees } from '@/lib/format';
import { CARRIER_SHARE, DEPOSIT } from '@/lib/rules';

interface Available {
  parcel_id: string; journey_id: string; days_apart: number; pickup_station: string; drop_station: string;
  weight: number; length: number; width: number; height: number; parcel_type: string; description: string | null;
  preferred_date: string; estimated_fare: number; journey_date: string; train_number: string; train_name: string | null;
}
const load = async () => (await api<{ parcels: Available[] }>('/api/parcels/available')).parcels;

function FindParcels() {
  const router = useRouter();
  const { user } = useSimpleAuth();
  const { data, error, loading, reload } = useLoad(load);
  const [busy, setBusy] = useState<string | null>(null);
  const ready = !!user?.isAadhaarVerified && user.payoutReady;

  const accept = async (p: Available) => {
    if (!window.confirm(`Carry this parcel on ${day(p.journey_date)}? You pay a ${rupees(DEPOSIT)} deposit now and get it back after delivery. It is not returned if you cancel within 24 hours of departure, do not turn up, or lose the parcel.`)) return;
    setBusy(p.parcel_id);
    try {
      const outcome = await pay({ purpose: 'deposit', parcelId: p.parcel_id, journeyId: p.journey_id });
      if (outcome === 'cancelled') return;
      if (outcome === 'refunded') {
        toast.error('This parcel is no longer available. Your deposit is being refunded.');
        return reload();
      }
      toast.success(outcome === 'paid' ? 'Accepted. Contact the sender to arrange pickup.' : 'We are confirming your deposit. The parcel will appear here shortly.');
      router.push('/dashboard/carrier/deliveries');
    } catch (e) {
      toast.error(messageOf(e));
      reload();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title="Find parcels" text="Paid parcels that fit your upcoming journeys." action={<Button variant="outline" onClick={reload}>Refresh</Button>} />
      <CarrierSetup />
      {error && <LoadError message={error} retry={reload} />}
      {loading && <PageSpinner />}
      {data?.length === 0 && <Empty title="Nothing on your route right now" text="Add your journeys and we will tell you when a parcel fits." action={<Button asChild><Link href="/dashboard/carrier/add-journey">Add a journey</Link></Button>} />}
      <div className="space-y-4">
        {data?.map(p => (
          <Card key={p.parcel_id}>
            <CardContent className="space-y-4 pt-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="font-semibold">{p.pickup_station} → {p.drop_station}</p>
                <p className="text-right"><span className="text-xl font-bold text-green-700">{rupees(p.estimated_fare * CARRIER_SHARE)}</span><span className="block text-xs text-muted-foreground">you earn</span></p>
              </div>
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Fact label="Contents">{p.parcel_type}</Fact>
                <Fact label="Size">{p.weight} kg, {p.length} × {p.width} × {p.height} cm</Fact>
                <Fact label="Your train">{p.train_number}, {day(p.journey_date)}</Fact>
                <Fact label="Wanted by sender">{day(p.preferred_date)}{p.days_apart > 0 && ` (${p.days_apart} day${p.days_apart > 1 ? 's' : ''} apart)`}</Fact>
              </dl>
              {p.description && <p className="text-sm text-muted-foreground">{p.description}</p>}
              <Button onClick={() => accept(p)} disabled={!ready || busy !== null}>{busy === p.parcel_id ? 'Please wait...' : `Pay ${rupees(DEPOSIT)} deposit and accept`}</Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function FindParcelsPage() {
  return <ProtectedRoute requireRole="carrier"><FindParcels /></ProtectedRoute>;
}
