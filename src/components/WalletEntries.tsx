'use client';

import { Empty, LoadError } from '@/components/parcels';
import { useLoad } from '@/hooks/useLoad';
import { moment, rupees } from '@/lib/format';
import { walletEntries, type WalletEntry } from '@/lib/parcels';
import { cn } from '@/lib/utils';

const look: Record<WalletEntry['type'], [string, string]> = {
  CREDIT: ['+', 'text-green-700'], DEBIT: ['-', 'text-red-700'], LOCK: ['held ', 'text-amber-700'], UNLOCK: ['released ', 'text-green-700'], FORFEIT: ['lost ', 'text-red-700'],
};

export function WalletEntries({ limit }: { limit?: number }) {
  const { data, error, reload } = useLoad(walletEntries);
  if (error) return <LoadError message={error} retry={reload} />;
  if (data?.length === 0) return <Empty title="No transactions yet" />;
  return (
    <ul className="divide-y">
      {data?.slice(0, limit).map(t => (
        <li key={t.id} className="flex items-center justify-between gap-4 py-3 text-sm">
          <span>{t.description}<span className="block text-xs text-muted-foreground">{moment(t.created_at)}</span></span>
          <span className={cn('whitespace-nowrap font-medium', look[t.type][1])}>{look[t.type][0]}{rupees(t.amount)}</span>
        </li>
      ))}
    </ul>
  );
}
