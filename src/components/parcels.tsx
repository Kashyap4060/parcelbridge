'use client';

import { useCallback, type ReactNode } from 'react';
import { useLoad } from '@/hooks/useLoad';
import { api } from '@/lib/api';
import { clock, day, moment } from '@/lib/format';
import { STATUS, type ParcelParties, type ParcelStatus } from '@/lib/parcels';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const StatusBadge = ({ status }: { status: ParcelStatus }) => (
  <span className={cn('whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium', STATUS[status].color)}>{STATUS[status].label}</span>
);

export const PageTitle = ({ title, text, action }: { title: string; text?: string; action?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
    <div><h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>{text && <p className="text-muted-foreground">{text}</p>}</div>
    {action}
  </div>
);

export const Empty = ({ title, text, action }: { title: string; text?: string; action?: ReactNode }) => (
  <div className="rounded-lg border border-dashed p-10 text-center">
    <p className="font-medium">{title}</p>
    {text && <p className="mt-1 text-sm text-muted-foreground">{text}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const LoadError = ({ message, retry }: { message: string; retry: () => void }) => (
  <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800">
    {message}<Button size="sm" variant="outline" onClick={retry}>Try again</Button>
  </div>
);

export const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-sm font-medium">{children}</dd></div>
);

/** Who the parcel is with, how to reach them, and the delivery code when the viewer is the sender. */
export function Parties({ parcelId, who }: { parcelId: string; who: 'Carrier' | 'Sender' }) {
  const load = useCallback(() => api<ParcelParties>(`/api/parcels/${parcelId}`), [parcelId]);
  const { data, error, reload } = useLoad(load);
  if (error) return <LoadError message={error} retry={reload} />;
  if (!data) return <p className="text-sm text-muted-foreground">Loading...</p>;
  const { contact, journey, deliveryCode } = data;
  return (
    <div className="space-y-4">
      {deliveryCode && (
        <div className="rounded-lg border border-green-300 bg-green-50 p-4 text-green-900">
          <p className="text-sm">Delivery code</p>
          <p className="font-mono text-2xl font-bold tracking-widest">{deliveryCode}</p>
          <p className="mt-1 text-xs">Give this only to your receiver. They tell it to the carrier after checking the parcel, and that confirms the delivery.</p>
        </div>
      )}
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {contact && <Fact label={who}>{contact.name || 'Name not set'}{contact.verified && <span className="ml-1 text-xs text-green-700">Aadhaar verified</span>}</Fact>}
        {contact?.phone && <Fact label="Phone"><a className="text-blue-600 underline" href={`tel:+91${contact.phone}`}>{contact.phone}</a></Fact>}
        {journey && <Fact label="Train">{journey.train_number} {journey.train_name}</Fact>}
        {journey && <Fact label="Departs">{day(journey.journey_date)} {clock(journey.departure_time)}</Fact>}
        {journey?.coach_number && <Fact label="Seat">{journey.coach_number} / {journey.seat_number || '-'}</Fact>}
        {journey && who === 'Carrier' && <Fact label="Ticket">{journey.pnr_verified ? 'PNR verified' : 'PNR not verified'}</Fact>}
      </dl>
    </div>
  );
}

export function Timeline({ parcelId }: { parcelId: string }) {
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('parcel_status_history').select('id, message, timestamp').eq('parcel_id', parcelId).order('timestamp');
    if (error) throw new Error('Could not load the history.');
    return data;
  }, [parcelId]);
  const { data, error, reload } = useLoad(load);
  if (error) return <LoadError message={error} retry={reload} />;
  return (
    <ol className="space-y-2 border-l pl-4">
      {data?.map(e => <li key={e.id} className="text-sm">{e.message} <span className="text-xs text-muted-foreground">{moment(e.timestamp)}</span></li>)}
    </ol>
  );
}
