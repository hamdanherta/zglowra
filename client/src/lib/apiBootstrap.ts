// Production API & Uploads URL bootstrapper for Vercel -> Railway deployment.
// When VITE_API_URL is unset (local development), Vite proxy handles /api and /uploads as-is.
// When VITE_API_URL is set (e.g. https://zglowra-backend.up.railway.app on Vercel):
//   1. Relative fetch('/api/...') and fetch('/uploads/...') automatically target VITE_API_URL.
//   2. Relative "/uploads/..." strings returned inside JSON API responses are rewritten to
//      "${VITE_API_URL}/uploads/..." so all product/payment/consultation images load directly.

const rawApiBase = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

function rewriteUploadUrls(value: unknown, apiBase: string): unknown {
  if (typeof value === 'string') {
    if (value.startsWith('/uploads/')) {
      return `${apiBase}${value}`;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => rewriteUploadUrls(item, apiBase));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = rewriteUploadUrls(v, apiBase);
    }
    return out;
  }
  return value;
}

export function initApiBootstrap(): void {
  if (!rawApiBase || typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return;
  }

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    let rewrittenInput: RequestInfo | URL = input;
    let isApiRequest = false;

    if (typeof input === 'string') {
      if (input.startsWith('/api/') || input === '/api' || input.startsWith('/uploads/')) {
        rewrittenInput = `${rawApiBase}${input}`;
        isApiRequest = input.startsWith('/api');
      }
    } else if (input instanceof URL) {
      if (input.origin === window.location.origin && (input.pathname.startsWith('/api') || input.pathname.startsWith('/uploads/'))) {
        rewrittenInput = `${rawApiBase}${input.pathname}${input.search}`;
        isApiRequest = input.pathname.startsWith('/api');
      }
    } else if (input instanceof Request) {
      try {
        const parsed = new URL(input.url);
        if (parsed.origin === window.location.origin && (parsed.pathname.startsWith('/api') || parsed.pathname.startsWith('/uploads/'))) {
          rewrittenInput = new Request(`${rawApiBase}${parsed.pathname}${parsed.search}`, input);
          isApiRequest = parsed.pathname.startsWith('/api');
        }
      } catch {
        // Keep original Request if URL parsing fails
      }
    }

    const response = await originalFetch(rewrittenInput, init);

    if (isApiRequest) {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const origJson = response.json.bind(response);
        response.json = async () => {
          const data = await origJson();
          return rewriteUploadUrls(data, rawApiBase);
        };
      }
    }

    return response;
  };
}

initApiBootstrap();
