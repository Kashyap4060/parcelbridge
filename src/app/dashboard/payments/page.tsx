'use client';

import { PayoutForm } from '@/components/PayoutForm';
import { Empty, LoadError, PageTitle } from '@/components/parcels';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageSpinner } from '@/components/ui/spinner';
import { useLoad } from '@/hooks/useLoad';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { moment, rupees, shortId } from '@/lib/format';
import { loadPayments, type Payment } from '@/lib/payments';
import { REFUND_TIME } from '@/lib/rules';

const outcome = (p: Payment) => {
  if (p.refund === 'refunded') return ['Refunded', 'text-green-700'];
  if (p.refund === 'refunding') return ['Refund on its way', 'text-amber-700'];
  if (p.refund === 'kept') return ['Deposit not returned', 'text-red-700'];
  return p.purpose === 'deposit' ? ['Held until delivery', 'text-amber-700'] : ['Paid', 'text-muted-foreground'];
};

export default function PaymentsPage() {
  const { user } = useSimpleAuth();
  const { data, error, loading, reload } = useLoad(loadPayments);
  if (!user) return null;
  const sum = (paid: boolean) => rupees(data?.earnings.filter(e => e.paid === paid).reduce((t, e) => t + e.amount, 0) ?? 0);
  const carrier = user.role === 'carrier' || !!data?.earnings.length;
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageTitle title="Payments" text={carrier ? 'Your earnings, deposits and refunds.' : 'What you have paid and any refunds.'} />
      {error && <LoadError message={error} retry={reload} />}
      {loading && <PageSpinner />}
      {data && carrier && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">To be paid to you</p><p className="text-3xl font-bold">{sum(false)}</p></CardContent></Card>
            <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Paid so far</p><p className="text-3xl font-bold">{sum(true)}</p></CardContent></Card>
          </div>
          <Card id="payout"><CardHeader><CardTitle>Where we pay you</CardTitle></CardHeader><CardContent><PayoutForm /></CardContent></Card>
          <Card>
            <CardHeader><CardTitle>Earnings</CardTitle></CardHeader>
            <CardContent>
              {data.earnings.length === 0 && <Empty title="No earnings yet" text="Each delivery you complete shows up here." />}
              <ul className="divide-y">
                {data.earnings.map(e => (
                  <li key={e.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                    <span>Delivery {shortId(e.parcelId)}<span className="block text-xs text-muted-foreground">{e.paid ? `Paid ${moment(e.at)}, reference ${e.reference}` : `Delivered ${moment(e.at)}, payment due`}</span></span>
                    <span className="whitespace-nowrap font-medium text-green-700">{rupees(e.amount)}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      )}
      {data && (
        <Card>
          <CardHeader><CardTitle>{carrier ? 'Deposits and payments' : 'Payments'}</CardTitle></CardHeader>
          <CardContent>
            {data.payments.length === 0 && <Empty title="No payments yet" />}
            <ul className="divide-y">
              {data.payments.map(p => (
                <li key={p.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span>{p.purpose === 'deposit' ? 'Deposit' : 'Delivery fee'}{p.parcelId && ` for ${shortId(p.parcelId)}`}<span className="block text-xs text-muted-foreground">{moment(p.at)}</span></span>
                  <span className="text-right font-medium">{rupees(p.amount)}<span className={`block text-xs ${outcome(p)[1]}`}>{outcome(p)[0]}</span></span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-muted-foreground">Refunds go back to the UPI account or card you paid with, usually within {REFUND_TIME}.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
