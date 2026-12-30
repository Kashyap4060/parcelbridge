'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { LoadError, PageTitle } from '@/components/parcels';
import { Button } from '@/components/ui/button';
import { PageSpinner } from '@/components/ui/spinner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useLoad } from '@/hooks/useLoad';
import { api, messageOf } from '@/lib/api';
import { day } from '@/lib/format';

interface Row { id: string; email: string; first_name: string; last_name: string; role: string | null; is_aadhaar_verified: boolean; aadhaar_last4: string | null; aadhaar_name: string | null; created_at: string }
const load = async () => (await api<{ users: Row[] }>('/api/admin/aadhaar')).users;

/** The API refuses anyone who is not an admin, so this page needs no guard of its own. */
export default function VerificationsPage() {
  const { data, error, loading, reload } = useLoad(load);
  const [busy, setBusy] = useState(false);
  const change = async (row: Row) => {
    const verified = !row.is_aadhaar_verified;
    if (!window.confirm(`${verified ? 'Mark' : 'Remove'} ${row.email} as verified?`)) return;
    setBusy(true);
    try {
      await api('/api/admin/aadhaar', { method: 'PATCH', body: { userId: row.id, verified } });
      await reload();
    } catch (e) {
      toast.error(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <PageTitle title="Aadhaar verifications" text="The 200 newest accounts. Verify by hand only after checking documents." />
      {error && <LoadError message={error} retry={reload} />}
      {loading && <PageSpinner />}
      {data && (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader><TableRow>{['Account', 'Role', 'Name on Aadhaar', 'Last 4', 'Joined', 'Status', ''].map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
            <TableBody>
              {data.map(r => (
                <TableRow key={r.id}>
                  <TableCell>{r.first_name} {r.last_name}<span className="block text-xs text-muted-foreground">{r.email}</span></TableCell>
                  <TableCell>{r.role ?? '-'}</TableCell>
                  <TableCell>{r.aadhaar_name ?? '-'}</TableCell>
                  <TableCell className="font-mono">{r.aadhaar_last4 ?? '-'}</TableCell>
                  <TableCell>{day(r.created_at)}</TableCell>
                  <TableCell>{r.is_aadhaar_verified ? 'Verified' : 'Not verified'}</TableCell>
                  <TableCell><Button size="sm" variant="outline" disabled={busy} onClick={() => change(r)}>{r.is_aadhaar_verified ? 'Revoke' : 'Verify'}</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
