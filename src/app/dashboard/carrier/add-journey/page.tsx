'use client';

import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import ProtectedRoute from '@/components/ProtectedRoute';
import { Field, Notice } from '@/components/auth/AuthForm';
import { PageTitle } from '@/components/parcels';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { StationSelector } from '@/components/ui/StationSelector';
import { api, messageOf } from '@/lib/api';
import { COACHES } from '@/lib/coaches';
import type { Station } from '@/lib/stationService';
import { addDays, todayInIndia } from '@/lib/validation';

type Details = Record<'trainNumber' | 'trainName' | 'departureDate' | 'departureTime' | 'arrivalDate' | 'arrivalTime' | 'coachType' | 'coachNumber' | 'seatNumber', string>;
const empty: Details = { trainNumber: '', trainName: '', departureDate: '', departureTime: '', arrivalDate: '', arrivalTime: '', coachType: '', coachNumber: '', seatNumber: '' };

function AddJourney() {
  const router = useRouter();
  const [pnr, setPnr] = useState('');
  const [from, setFrom] = useState<Station | null>(null);
  const [to, setTo] = useState<Station | null>(null);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState<'lookup' | 'save' | null>(null);
  const [note, setNote] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const set = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  const lookup = async () => {
    setBusy('lookup');
    setNote(null);
    try {
      const { from: f, to: t, ...details } = await api<Details & { from: Station | null; to: Station | null }>(`/api/pnr/${pnr}`);
      setForm({ ...empty, ...details });
      setFrom(f);
      setTo(t);
      setNote({ tone: 'success', text: f && t ? 'Found your booking. Check the details and save.' : 'Found your booking. Please choose the stations below.' });
    } catch (e) {
      setNote({ tone: 'error', text: messageOf(e) });
    } finally {
      setBusy(null);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!from || !to) return toast.error('Choose both stations from the list.');
    setBusy('save');
    try {
      const { verified } = await api<{ verified: boolean }>('/api/journeys/create', { body: { pnr, fromCode: from.code, toCode: to.code, ...form } });
      toast.success(verified ? 'Journey added and PNR verified.' : 'Journey added.');
      router.push('/dashboard/carrier/parcels');
    } catch (error) {
      toast.error(messageOf(error));
      setBusy(null);
    }
  };

  const today = todayInIndia();
  const last = addDays(today, 120);
  return (
    <form onSubmit={submit} className="mx-auto max-w-3xl space-y-6">
      <PageTitle title="Add a journey" text="We match parcels at any station along your route." />
      <Card>
        <CardHeader><CardTitle>Your ticket</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex-1"><Field label="PNR" name="pnr" inputMode="numeric" required pattern="\d{10}" maxLength={10} value={pnr} onChange={e => setPnr(e.target.value.replace(/\D/g, ''))} hint="10 digits. Never shown to senders." /></div>
            <Button type="button" variant="outline" className="mt-6" onClick={lookup} disabled={pnr.length !== 10 || busy !== null}>{busy === 'lookup' ? 'Looking...' : 'Fill from PNR'}</Button>
          </div>
          {note && <Notice tone={note.tone}>{note.text}</Notice>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Journey</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <Field label="Train number" name="trainNumber" inputMode="numeric" required pattern="\d{4,5}" value={form.trainNumber} onChange={set} placeholder="12951" />
          <Field label="Train name (optional)" name="trainName" value={form.trainName} onChange={set} />
          <StationSelector label="Boarding at" value={from} onChange={setFrom} required />
          <StationSelector label="Getting off at" value={to} onChange={setTo} required />
          <Field label="Departure date" name="departureDate" type="date" required min={today} max={last} value={form.departureDate} onChange={set} />
          <Field label="Departure time" name="departureTime" type="time" required value={form.departureTime} onChange={set} />
          <Field label="Arrival date (optional)" name="arrivalDate" type="date" min={form.departureDate || today} value={form.arrivalDate} onChange={set} />
          <Field label="Arrival time (optional)" name="arrivalTime" type="time" value={form.arrivalTime} onChange={set} />
          <div className="space-y-1">
            <Label htmlFor="coachType">Class (optional)</Label>
            <select id="coachType" name="coachType" value={form.coachType} onChange={set} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">Not set</option>
              {COACHES.map(([code, name]) => <option key={code} value={code}>{code} - {name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Coach (optional)" name="coachNumber" maxLength={10} value={form.coachNumber} onChange={set} placeholder="B1" />
            <Field label="Seat (optional)" name="seatNumber" maxLength={10} value={form.seatNumber} onChange={set} placeholder="35" />
          </div>
        </CardContent>
      </Card>
      <div className="flex gap-4">
        <Button type="button" variant="outline" className="flex-1" onClick={() => router.push('/dashboard/carrier/journeys')}>Cancel</Button>
        <Button type="submit" className="flex-1" disabled={busy !== null}>{busy === 'save' ? 'Saving...' : 'Save journey'}</Button>
      </div>
    </form>
  );
}

export default function AddJourneyPage() {
  return <ProtectedRoute requireRole="carrier"><AddJourney /></ProtectedRoute>;
}
