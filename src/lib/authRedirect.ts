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

export const destinationAfterLogin = (search: string, hasRole: boolean) => {
  const wanted = safePath(new URLSearchParams(search).get('redirect'));
  return hasRole ? wanted ?? '/dashboard' : '/auth/select-role';
};
