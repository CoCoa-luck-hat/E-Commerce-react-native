const DEFAULT_ALLOWED_HEADERS = 'authorization, x-client-info, apikey, content-type';
const DEFAULT_ALLOWED_METHODS = 'POST, OPTIONS';

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
};

function resolveAllowedOrigin(req?: Request): string | null {
  const configured = Deno.env.get('ALLOWED_ORIGINS')?.trim();
  const requestOrigin = req?.headers.get('Origin')?.trim() ?? '';

  if (configured) {
    const allowlist = configured
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
    if (requestOrigin && allowlist.includes(requestOrigin)) {
      return requestOrigin;
    }
    return null;
  }

  // Fallback for local dev when ALLOWED_ORIGINS is not configured
  return '*';
}

export function getCorsHeaders(req?: Request): Record<string, string> {
  const origin = resolveAllowedOrigin(req);
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': DEFAULT_ALLOWED_HEADERS,
    'Access-Control-Allow-Methods': DEFAULT_ALLOWED_METHODS,
    ...SECURITY_HEADERS,
  };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    if (origin !== '*') {
      headers['Vary'] = 'Origin';
    }
  }
  return headers;
}

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': DEFAULT_ALLOWED_HEADERS,
  'Access-Control-Allow-Methods': DEFAULT_ALLOWED_METHODS,
  ...SECURITY_HEADERS,
};

export function jsonResponse(body: unknown, status = 200, req?: Request): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...getCorsHeaders(req),
      'Content-Type': 'application/json',
    },
  });
}

export function serverJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...SECURITY_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

export function timingSafeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i += 1) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STRIPE_PI_RE = /^pi_[A-Za-z0-9_]{8,128}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function isStripePaymentIntentId(value: unknown): value is string {
  return typeof value === 'string' && STRIPE_PI_RE.test(value);
}
