'use client';

import Link from 'next/link';
import { CarrierSetup } from '@/components/CarrierSetup';
import ProtectedRoute from '@/components/ProtectedRoute';
import { Empty, LoadError, PageTitle, StatusBadge } from '@/components/parcels';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CollateralStatus } from '@/components/ui/CollateralStatus';
import { useLoad } from '@/hooks/useLoad';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { collateral } from '@/lib/carrier';
import { clock, day, rupees } from '@/lib/format';
import { carriedParcels, myJourneys } from '@/lib/parcels';
import { CARRIER_SHARE } from '@/lib/rules';
import { todayInIndia } from '@/lib/validation';

function CarrierHome() {
  const { user } = useSimpleAuth();
  const parcels = useLoad(carriedParcels);
  const journeys = useLoad(myJourneys);
  const active = parcels.data?.filter(p => p.status === 'ACCEPTED' || p.status === 'IN_TRANSIT');
  const earned = parcels.data?.filter(p => p.status === 'DELIVERED').reduce((sum, p) => sum + p.estimated_fare * CARRIER_SHARE, 0);
  const today = todayInIndia();
  const upcoming = journeys.data?.filter(j => j.journey_date >= today).reverse();
  const stats = [['Active deliveries', active?.length], ['Upcoming journeys', upcoming?.length], ['Earned so far', earned === undefined ? undefined : rupees(earned)]] as const;
  return (
    <div className="mx-auto max-w-5xl">
      <PageTitle title="Carrier overview" action={<Button asChild><Link href="/dashboard/carrier/parcels">Find parcels</Link></Button>} />
      <CarrierSetup />
      {(parcels.error || journeys.error) && <LoadError message={parcels.error || journeys.error} retry={() => { parcels.reload(); journeys.reload(); }} />}
      <div className="my-6 grid gap-4 sm:grid-cols-3">
        {stats.map(([label, value]) => <Card key={label}><CardContent className="pt-6"><p className="text-2xl font-bold">{value ?? '...'}</p><p className="text-sm text-muted-foreground">{label}</p></CardContent></Card>)}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Carrying now</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {active?.map(p => <Link key={p.id} href="/dashboard/carrier/deliveries" className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm hover:bg-muted">{p.pickup_station} → {p.drop_station}<StatusBadge status={p.status} /></Link>)}
            {active?.length === 0 && <Empty title="Nothing at the moment" />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Upcoming journeys</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {upcoming?.slice(0, 5).map(j => <Link key={j.id} href={`/dashboard/journey-details/${j.id}`} className="block rounded-lg border p-3 text-sm hover:bg-muted"><span className="font-medium">{j.source_station} → {j.destination_station}</span><span className="block text-muted-foreground">{j.train_number} · {day(j.journey_date)} {clock(j.departure_time)}</span></Link>)}
            {upcoming?.length === 0 && <Empty title="No journeys planned" action={<Button size="sm" asChild><Link href="/dashboard/carrier/add-journey">Add a journey</Link></Button>} />}
          </CardContent>
        </Card>
        {user && <CollateralStatus {...collateral(user)} />}
      </div>
    </div>
  );
}

export default function CarrierPage() {
  return <ProtectedRoute requireRole="carrier"><CarrierHome /></ProtectedRoute>;
}
