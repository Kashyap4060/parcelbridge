export const rupees = (amount: number | string) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(amount));

/** "2026-11-07" as "7 Nov 2026". Date-only values are not shifted between time zones. */
export const day = (value: string) =>
  new Date(value.length === 10 ? `${value}T00:00:00Z` : value).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: value.length === 10 ? 'UTC' : 'Asia/Kolkata',
  });

export const moment = (value: string) =>
  new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

export const clock = (value: string | null) => value?.slice(0, 5) ?? '';
export const shortId = (id: string) => `PB${id.slice(-6).toUpperCase()}`;
