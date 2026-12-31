'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { Empty, LoadError, PageTitle } from '@/components/parcels';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageSpinner } from '@/components/ui/spinner';
import { useLoad } from '@/hooks/useLoad';
import { api, messageOf } from '@/lib/api';
import { moment } from '@/lib/format';

interface Message { id: string; name: string; email: string; subject: string; message: string; created_at: string; handled_at: string | null }
const load = async () => (await api<{ messages: Message[] }>('/api/admin/messages')).messages;

/** The API refuses anyone who is not an admin, so this page needs no guard of its own. */
export default function AdminMessagesPage() {
  const { data, error, loading, reload } = useLoad(load);
  const [busy, setBusy] = useState('');
  const mark = async (m: Message) => {
    setBusy(m.id);
    try {
      await api('/api/admin/messages', { method: 'PATCH', body: { id: m.id, handled: !m.handled_at } });
      await reload();
    } catch (e) {
      toast.error(messageOf(e));
    } finally {
      setBusy('');
    }
  };
  const open = data?.filter(m => !m.handled_at) ?? [];
  const done = data?.filter(m => m.handled_at) ?? [];
  const row = (m: Message) => (
    <Card key={m.id}>
      <CardContent className="space-y-3 pt-6 text-sm">
        <div className="flex flex-wrap justify-between gap-2">
          <p className="font-medium">{m.subject}<span className="block font-normal text-muted-foreground">{m.name} · {m.email}</span></p>
          <p className="text-xs text-muted-foreground">{moment(m.created_at)}</p>
        </div>
        <p className="whitespace-pre-wrap break-words">{m.message}</p>
        <div className="flex gap-2">
          <Button asChild size="sm"><a href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(`Re: ${m.subject}`)}`}>Reply by email</a></Button>
          <Button size="sm" variant="outline" disabled={busy === m.id} onClick={() => mark(m)}>{m.handled_at ? 'Move back to new' : 'Mark as done'}</Button>
        </div>
      </CardContent>
    </Card>
  );
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageTitle title="Messages" text="Sent through the contact form." />
      {error && <LoadError message={error} retry={reload} />}
      {loading && <PageSpinner />}
      {data && (open.length ? open.map(row) : <Empty title="No new messages" />)}
      {done.length > 0 && <><h2 className="pt-4 text-lg font-semibold">Done</h2>{done.map(row)}</>}
    </div>
  );
}
