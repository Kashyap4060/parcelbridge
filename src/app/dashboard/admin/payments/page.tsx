'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { Empty, Fact, LoadError, PageTitle } from '@/components/parcels';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageSpinner } from '@/components/ui/spinner';
import { useLoad } from '@/hooks/useLoad';
import { api, messageOf } from '@/lib/api';
import { day, moment, rupees, shortId } from '@/lib/format';

interface Person { name: string; phone: string | null }
interface Data {
  payouts: { id: string; parcelId: string; amount: number; at: string; carrier: Person; account: { method: string; account_name: string; upi_id: string | null; account_number: string | null; ifsc: string | null; pan: string } | null }[];
  refunds: { id: string; reason: string; status: string; attempts: number; last_error: string | null; created_at: string }[];
  parcels: { id: string; status: string; route: string; carrier: Person; journey: { train_number: string; journey_date: string } | null }[];
}
const load = () => api<Data>('/api/admin/payments');

/** The API refuses anyone who is not an admin, so this page needs no guard of its own. */
export default function AdminPaymentsPage() {
  const { data, error, loading, reload } = useLoad(load);
  const [busy, setBusy] = useState(false);
  const act = async (body: object, done: string) => {
    setBusy(true);
    try {
      await api('/api/admin/payments', { body });
      toast.success(done);
    } catch (e) {
      toast.error(messageOf(e));
    } finally {
      await reload();
      setBusy(false);
    }
  };
  const paid = (p: Data['payouts'][number]) => {
    const reference = window.prompt(`Send ${rupees(p.amount)} first, then enter the UPI or bank reference number:`)?.trim();
    if (reference) act({ action: 'paid', payoutId: p.id, reference }, 'Marked as paid.');
  };
  const resolve = (parcelId: string, outcome: 'reopen' | 'refund', keepDeposit: boolean) => {
    const what = outcome === 'reopen' ? 'Take this parcel off the carrier and look for another one' : 'Close this delivery and refund the sender';
    if (window.confirm(`${what}? The carrier's deposit will be ${keepDeposit ? 'KEPT' : 'refunded'}.`)) act({ action: 'resolve', parcelId, outcome, keepDeposit }, 'Done.');
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageTitle title="Payouts and refunds" />
      {error && <LoadError message={error} retry={reload} />}
      {loading && <PageSpinner />}
      {data && (
        <>
          <Card>
            <CardHeader><CardTitle>Carriers to pay ({rupees(data.payouts.reduce((t, p) => t + p.amount, 0))})</CardTitle></CardHeader>
            <CardContent className="divide-y">
              {data.payouts.length === 0 && <Empty title="Nobody is waiting for a payout" />}
              {data.payouts.map(p => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <dl className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-4">
                    <Fact label={`Delivery ${shortId(p.parcelId)}`}>{rupees(p.amount)}</Fact>
                    <Fact label="Carrier">{p.carrier.name} {p.carrier.phone}</Fact>
                    <Fact label="Pay to">{p.account ? <>{p.account.account_name}<br />{p.account.upi_id ?? `${p.account.account_number}, ${p.account.ifsc}`}</> : 'No details'}</Fact>
                    <Fact label="PAN">{p.account?.pan ?? '-'}</Fact>
                  </dl>
                  <Button size="sm" disabled={busy || !p.account} onClick={() => paid(p)}>Mark as paid</Button>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Refunds not sent yet</CardTitle>
              {data.refunds.length > 0 && <Button size="sm" disabled={busy} onClick={() => act({ action: 'retry-refunds' }, 'Tried again. Anything left is listed below.')}>Send again</Button>}
            </CardHeader>
            <CardContent className="divide-y">
              {data.refunds.length === 0 && <Empty title="All refunds are with Razorpay" />}
              {data.refunds.map(r => <p key={r.id} className="py-3 text-sm">{r.reason}<span className="block text-xs text-muted-foreground">{moment(r.created_at)} · {r.status} · tried {r.attempts} times{r.last_error && ` · ${r.last_error}`}</span></p>)}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Deliveries in progress</CardTitle></CardHeader>
            <CardContent className="divide-y">
              {data.parcels.length === 0 && <Empty title="No deliveries in progress" />}
              {data.parcels.map(p => (
                <div key={p.id} className="space-y-3 py-4 text-sm">
                  <p><span className="font-medium">{shortId(p.id)} · {p.route}</span><span className="block text-muted-foreground">{p.status === 'ACCEPTED' ? 'Not picked up yet' : 'On the way'} · {p.carrier.name} {p.carrier.phone}{p.journey && ` · train ${p.journey.train_number}, ${day(p.journey.journey_date)}`}</span></p>
                  <div className="flex flex-wrap gap-2">
                    {p.status === 'ACCEPTED' && <Button size="sm" variant="outline" disabled={busy} onClick={() => resolve(p.id, 'reopen', true)}>Carrier did not come</Button>}
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => resolve(p.id, 'refund', true)}>Refund sender, keep deposit</Button>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => resolve(p.id, 'refund', false)}>Refund both</Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
