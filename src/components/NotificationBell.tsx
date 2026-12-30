'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BellIcon } from '@heroicons/react/24/outline';
import { useSimpleAuth } from '@/hooks/useSimpleAuth';
import { useLoad } from '@/hooks/useLoad';
import { moment } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

export function NotificationBell() {
  const router = useRouter();
  const { user } = useSimpleAuth();
  const [open, setOpen] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('notifications').select('id, type, title, message, is_read, created_at').order('created_at', { ascending: false }).limit(20);
    if (error) throw error;
    return data;
  }, []);
  const { data = [], reload } = useLoad(load);
  const unread = data.filter(n => !n.is_read);

  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') reload(); };
    const timer = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, [reload]);

  const markRead = async (ids: string[]) => {
    if (!ids.length) return;
    await supabase.from('notifications').update({ is_read: true }).in('id', ids);
    reload();
  };
  const follow = (n: { id: string; type: string; is_read: boolean }) => {
    if (!n.is_read) markRead([n.id]);
    setOpen(false);
    router.push(n.type === 'parcel_available' ? '/dashboard/carrier/parcels' : '/dashboard/sender/requests');
  };

  if (!user) return null;
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={unread.length ? `Notifications, ${unread.length} unread` : 'Notifications'} className="relative rounded-lg p-2 text-muted-foreground hover:text-foreground">
        <BellIcon className="h-6 w-6" />
        {unread.length > 0 && <span className="absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs text-white">{unread.length > 9 ? '9+' : unread.length}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[90vw] rounded-lg border bg-card shadow-lg">
          <div className="flex items-center justify-between border-b p-4">
            <h2 className="font-medium">Notifications</h2>
            {unread.length > 0 && <button className="text-sm text-blue-600 hover:underline" onClick={() => markRead(unread.map(n => n.id))}>Mark all read</button>}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {!data.length && <p className="p-6 text-center text-sm text-muted-foreground">Nothing yet</p>}
            {data.map(n => (
              <button key={n.id} onClick={() => follow(n)} className={cn('block w-full border-b p-4 text-left hover:bg-muted', !n.is_read && 'bg-blue-50 dark:bg-blue-950')}>
                <span className="block text-sm font-medium">{n.title}</span>
                <span className="block text-sm text-muted-foreground">{n.message}</span>
                <span className="text-xs text-muted-foreground">{moment(n.created_at)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
