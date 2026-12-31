/** Sends people back to the page they wanted after signing in, and only ever within this site. */

/** Returns a safe in-app path, or null. */
export function safePath(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith('/')) return null;
  try {
    // The URL parser resolves tricks such as "//evil.com", "/\evil.com" and embedded tabs.
    const base = 'https://app.invalid';
    const url = new URL(raw, base);
    if (url.origin !== base) return null;
    const path = url.pathname + url.search + url.hash;
    if (path.startsWith('//') || url.pathname.startsWith('/auth/')) return null;
    return path;
  } catch {
    return null;
  }
}

export const loginUrl = (from: string) => {
  const path = safePath(from);
  return path && path !== '/' ? `/auth/login?redirect=${encodeURIComponent(path)}` : '/auth/login';
};

export const destinationAfterLogin = (search: string, setUp: boolean) => {
  const wanted = safePath(new URLSearchParams(search).get('redirect'));
  return setUp ? wanted ?? '/dashboard' : '/auth/select-role';
};

const KEY = 'after-login';
/** Google sign-in leaves the site, so the wanted page is kept in this tab meanwhile. */
export const rememberDestination = (search: string) => {
  const wanted = safePath(new URLSearchParams(search).get('redirect'));
  try { if (wanted) sessionStorage.setItem(KEY, wanted); else sessionStorage.removeItem(KEY); } catch { /* storage blocked */ }
};
export const recallDestination = (): string | null => {
  try {
    const wanted = safePath(sessionStorage.getItem(KEY));
    sessionStorage.removeItem(KEY);
    return wanted;
  } catch { return null; }
};
