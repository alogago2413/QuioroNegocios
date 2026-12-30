/** Encabezados de seguridad de la interfaz cuando la sirve Vercel. Son los mismos que pone `secureHeaders` en app.ts. */
export const CSP = {
  defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:'], fontSrc: ["'self'", 'data:'],
  connectSrc: ["'self'"], objectSrc: ["'none'"], baseUri: ["'none'"], frameAncestors: ["'none'"], formAction: ["'self'"],
};
export const HSTS = 'max-age=31536000; includeSubDomains';
export const SEGURIDAD: Record<string, string> = {
  'content-security-policy': Object.entries(CSP).map(([k, v]) => `${k.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`)} ${v.join(' ')}`).join('; '),
  'strict-transport-security': HSTS, 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff',
  'cross-origin-opener-policy': 'same-origin', 'cross-origin-resource-policy': 'same-origin',
};
