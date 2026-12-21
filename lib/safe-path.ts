const ALLOWED_PATHS = new Set([
  '/',
  '/admin',
  '/create',
  '/forgot-password',
  '/login',
  '/mfa',
  '/profile',
  '/register',
  '/reset-password',
]);

export function safeInternalPath(value: string | null | undefined, fallback = '/'): string {
  const safeFallback = ALLOWED_PATHS.has(fallback) ? fallback : '/';
  if (!value || /[\\\u0000-\u001f\u007f]/.test(value)) return safeFallback;
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return safeFallback;
  }
  if (/[\\\u0000-\u001f\u007f]/.test(decoded) || decoded.startsWith('//')) return safeFallback;

  try {
    const base = new URL('https://internal.invalid');
    const resolved = new URL(decoded, base);
    if (resolved.origin !== base.origin || resolved.search || resolved.hash) return safeFallback;
    return ALLOWED_PATHS.has(resolved.pathname) ? resolved.pathname : safeFallback;
  } catch {
    return safeFallback;
  }
}
