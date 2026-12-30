'use client';

import { useCallback } from 'react';
import { useParams } from 'next/navigation';
import { Fact, LoadError, PageTitle } from '@/components/parcels';
import { Card, CardContent } from '@/components/ui/card';
import { PageSpinner } from '@/components/ui/spinner';
import { useLoad } from '@/hooks/useLoad';
import { api } from '@/lib/api';
import { clock, day } from '@/lib/format';
import type { Journey } from '@/lib/parcels';

interface Details {
  journey: Journey & { carrierName: string; pnr: string | null };
  route: { sequence: number; station_code: string; distance_km: number; arrival_time: string | null; departure_time: string | null }[];
}

export default function JourneyDetailsPage() {
  const { journeyId } = useParams<{ journeyId: string }>();
  const load = useCallback(() => api<Details>(`/api/journeys/${journeyId}`), [journeyId]);
  const { data, error, reload } = useLoad(load);
  if (error) return <LoadError message={error} retry={reload} />;
  if (!data) return <PageSpinner />;
  const { journey: j, route } = data;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageTitle title={`${j.source_station} → ${j.destination_station}`} text={`${j.train_number} ${j.train_name ?? ''}`} />
      <Card>
        <CardContent className="pt-6">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Fact label="Carrier">{j.carrierName}</Fact>
            <Fact label="Departs">{day(j.journey_date)} {clock(j.departure_time)}</Fact>
            {j.arrival_date && <Fact label="Arrives">{day(j.arrival_date)} {clock(j.arrival_time)}</Fact>}
            <Fact label="Class">{j.coach_type || 'Not set'}</Fact>
            <Fact label="Coach and seat">{j.coach_number || '-'} / {j.seat_number || '-'}</Fact>
            <Fact label="Ticket">{j.pnr && `${j.pnr}, `}{j.pnr_verified ? 'verified' : 'not verified'}</Fact>
          </dl>
        </CardContent>
      </Card>
      {route.length > 0 && (
        <Card>
          <CardContent className="pt-6">
            <h2 className="mb-3 font-semibold">Stops on this train</h2>
            <ol className="divide-y text-sm">
              {route.map(s => (
                <li key={s.sequence} className="flex justify-between py-2"><span className="font-mono">{s.station_code}</span><span className="text-muted-foreground">{clock(s.arrival_time ?? s.departure_time)} · {Math.round(s.distance_km - route[0].distance_km)} km</span></li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
