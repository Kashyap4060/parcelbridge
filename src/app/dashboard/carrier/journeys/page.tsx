'use client';

import Link from 'next/link';
import toast from 'react-hot-toast';
import ProtectedRoute from '@/components/ProtectedRoute';
import { Empty, LoadError, PageTitle } from '@/components/parcels';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageSpinner } from '@/components/ui/spinner';
import { useLoad } from '@/hooks/useLoad';
import { messageOf } from '@/lib/api';
import { clock, day } from '@/lib/format';
import { deleteJourney, myJourneys } from '@/lib/parcels';
import { todayInIndia } from '@/lib/validation';

function Journeys() {
  const { data, error, loading, reload } = useLoad(myJourneys);
  const add = <Button asChild><Link href="/dashboard/carrier/add-journey">Add a journey</Link></Button>;
  const remove = async (id: string) => {
    if (!window.confirm('Delete this journey?')) return;
    try {
      await deleteJourney(id);
      toast.success('Journey deleted.');
    } catch (e) {
      toast.error(messageOf(e));
    }
    reload();
  };
  const today = todayInIndia();
  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title="My journeys" action={add} />
      {error && <LoadError message={error} retry={reload} />}
      {loading && <PageSpinner />}
      {data?.length === 0 && <Empty title="No journeys yet" text="Add a train you are taking to see parcels along the way." action={add} />}
      <div className="space-y-4">
        {data?.map(j => (
          <Card key={j.id} className={j.journey_date < today ? 'opacity-60' : ''}>
            <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-5">
              <div>
                <p className="font-semibold">{j.source_station} → {j.destination_station}</p>
                <p className="text-sm text-muted-foreground">{j.train_number} {j.train_name} · {day(j.journey_date)} {clock(j.departure_time)}{j.coach_number && ` · ${j.coach_number}/${j.seat_number || '-'}`}</p>
                <p className="text-xs text-muted-foreground">PNR {j.pnr} · {j.pnr_verified ? 'verified' : 'not verified'}</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" asChild><Link href={`/dashboard/journey-details/${j.id}`}>View route</Link></Button>
                <Button size="sm" variant="outline" className="text-red-600" onClick={() => remove(j.id)}>Delete</Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function JourneysPage() {
  return <ProtectedRoute requireRole="carrier"><Journeys /></ProtectedRoute>;
}
