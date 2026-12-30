'use client';

import { Suspense, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import ProtectedRoute from '@/components/ProtectedRoute';
import { PayParcel } from '@/components/PayParcel';
import { PageTitle } from '@/components/parcels';
import { Field } from '@/components/auth/AuthForm';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FeeBreakdown, FeeBreakdownError, FeeBreakdownSkeleton } from '@/components/ui/FeeBreakdown';
import { Label } from '@/components/ui/label';
import { PageSpinner } from '@/components/ui/spinner';
import { StationSelector } from '@/components/ui/StationSelector';
import { Textarea } from '@/components/ui/textarea';
import { useFeeCalculation } from '@/hooks/useFeeCalculation';
import { api, messageOf } from '@/lib/api';
import { COACHES } from '@/lib/coaches';
import { rupees } from '@/lib/format';
import { LIMITS, sizeProblem } from '@/lib/pricing';
import type { Station } from '@/lib/stationService';
import { addDays, normalizePhone, todayInIndia } from '@/lib/validation';

const TYPES = ['Documents', 'Clothes', 'Grocery', 'Electronics', 'Books', 'Medicines', 'Gifts', 'Food items', 'Other'];
const selectClass = 'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm';

function station(raw: string | null): Station | null {
  try {
    const s = JSON.parse(raw ?? '');
    return typeof s?.code === 'string' && typeof s?.name === 'string' ? { code: s.code, name: s.name } : null;
  } catch {
    return null;
  }
}

function CreateRequest() {
  const router = useRouter();
  const params = useSearchParams();
  const [from, setFrom] = useState<Station | null>(() => station(params.get('fromStation')));
  const [to, setTo] = useState<Station | null>(() => station(params.get('toStation')));
  const [form, setForm] = useState({
    weight: params.get('weight') ?? '', length: params.get('length') ?? '', breadth: params.get('breadth') ?? '', height: params.get('height') ?? '',
    parcelType: '', otherType: '', description: '', receiverName: '', receiverPhone: '', preferredDate: '', coachType: '',
  });
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ id: string; amount: number } | null>(null);
  const { result, error: feeError, isCalculating, calculateFee, clearCalculation } = useFeeCalculation();

  const set = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm(f => ({ ...f, [e.target.name]: e.target.value }));
  const weight = Number(form.weight), length = Number(form.length), breadth = Number(form.breadth), height = Number(form.height);
  const fromCode = from?.code, toCode = to?.code;

  useEffect(() => {
    clearCalculation();
    if (!fromCode || !toCode || fromCode === toCode || sizeProblem({ weight, length, width: breadth, height })) return;
    const timer = setTimeout(() => {
      calculateFee({ weight, length, breadth, height, fromStationCode: fromCode, toStationCode: toCode }).catch(() => undefined);
    }, 400);
    return () => clearTimeout(timer);
  }, [fromCode, toCode, weight, length, breadth, height, calculateFee, clearCalculation]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = !from || !to ? 'Choose both stations from the list.'
      : from.code === to.code ? 'Pickup and drop stations must be different.'
      : !normalizePhone(form.receiverPhone) ? 'Enter a valid 10-digit mobile number for the receiver.'
      : sizeProblem({ weight, length, width: breadth, height });
    if (problem) return toast.error(problem);
    setBusy(true);
    try {
      setCreated(await api<{ id: string; amount: number }>('/api/parcel-requests', {
        body: {
          pickupStationCode: from!.code, dropStationCode: to!.code, weight, length, width: breadth, height,
          parcelType: form.parcelType === 'Other' ? form.otherType : form.parcelType, description: form.description,
          receiverName: form.receiverName, receiverPhone: form.receiverPhone, preferredDate: form.preferredDate, coachType: form.coachType,
        },
      }));
      window.scrollTo({ top: 0 });
    } catch (error) {
      toast.error(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardHeader><CardTitle>Request saved. Pay {rupees(created.amount)} to publish it.</CardTitle></CardHeader>
        <CardContent className="space-y-5 text-sm">
          <p>Carriers see your parcel once the fee is paid. The carrier is paid only after your receiver gives them the delivery code. Until someone accepts, you can cancel for a full refund to your original payment method.</p>
          <PayParcel parcelId={created.id} amount={created.amount} onDone={() => router.push('/dashboard/sender/requests')} />
          <Button variant="link" className="px-0" onClick={() => router.push('/dashboard/sender/requests')}>Pay later</Button>
        </CardContent>
      </Card>
    );
  }

  const today = todayInIndia();
  const cm = { type: 'number', required: true, min: LIMITS.minCm, max: LIMITS.maxCm, step: 'any', onChange: set };
  return (
    <form onSubmit={submit} className="mx-auto max-w-3xl space-y-6">
      <PageTitle title="Send a parcel" text="Matched with a train passenger already going that way." />
      <Card>
        <CardHeader><CardTitle>Route and date</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <StationSelector label="Pickup station" value={from} onChange={setFrom} required />
          <StationSelector label="Drop station" value={to} onChange={setTo} required />
          <Field label="Preferred date" name="preferredDate" type="date" required min={today} max={addDays(today, 120)} value={form.preferredDate} onChange={set} hint="Carriers travelling up to 7 days either side can accept" />
          <div className="space-y-1">
            <Label htmlFor="coachType">Preferred coach (optional)</Label>
            <select id="coachType" name="coachType" value={form.coachType} onChange={set} className={selectClass}>
              <option value="">Any</option>
              {COACHES.map(([code, name]) => <option key={code} value={code}>{code} - {name}</option>)}
            </select>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Parcel</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Weight (kg)" name="weight" type="number" required step="any" min={LIMITS.minKg} max={LIMITS.maxKg} value={form.weight} onChange={set} />
            <div className="space-y-1">
              <Label htmlFor="parcelType">What is it?</Label>
              <select id="parcelType" name="parcelType" required value={form.parcelType} onChange={set} className={selectClass}>
                <option value="" disabled>Choose</option>
                {TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
          </div>
          {form.parcelType === 'Other' && <Field label="Describe the item" name="otherType" required maxLength={60} value={form.otherType} onChange={set} />}
          <div className="grid grid-cols-3 gap-4">
            <Field label="Length (cm)" name="length" value={form.length} {...cm} />
            <Field label="Breadth (cm)" name="breadth" value={form.breadth} {...cm} />
            <Field label="Height (cm)" name="height" value={form.height} {...cm} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="description">Notes for the carrier (optional)</Label>
            <Textarea id="description" name="description" rows={3} maxLength={500} value={form.description} onChange={set} />
            <p className="text-xs text-muted-foreground">Carriers on your route can read this before accepting, so leave out personal details.</p>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Receiver</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <Field label="Name" name="receiverName" required maxLength={100} value={form.receiverName} onChange={set} />
          <Field label="Mobile number" name="receiverPhone" type="tel" required value={form.receiverPhone} onChange={set} hint="Shown only to the carrier who accepts" />
        </CardContent>
      </Card>
      {isCalculating && <FeeBreakdownSkeleton />}
      {feeError && <FeeBreakdownError error={feeError} onRetry={() => fromCode && toCode && calculateFee({ weight, length, breadth, height, fromStationCode: fromCode, toStationCode: toCode }).catch(() => undefined)} />}
      {result && <FeeBreakdown result={result} fromStation={from?.name} toStation={to?.name} weight={weight} />}
      <div className="flex gap-4">
        <Button type="button" variant="outline" className="flex-1" onClick={() => router.push('/dashboard/sender/requests')}>Cancel</Button>
        <Button type="submit" className="flex-1" disabled={busy}>{busy ? 'Saving...' : 'Continue to payment'}</Button>
      </div>
    </form>
  );
}

export default function CreateRequestPage() {
  return <ProtectedRoute requireRole="sender"><Suspense fallback={<PageSpinner />}><CreateRequest /></Suspense></ProtectedRoute>;
}
