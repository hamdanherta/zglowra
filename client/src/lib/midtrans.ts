export interface MidtransPublicConfig {
  configured: boolean;
  isProduction: boolean;
  clientKey: string;
  snapUrl: string;
}

export interface SnapPayCallbacks {
  onSuccess?: (result: any) => void;
  onPending?: (result: any) => void;
  onError?: (result: any) => void;
  onClose?: () => void;
}

declare global {
  interface Window {
    snap?: {
      pay: (token: string, callbacks?: SnapPayCallbacks) => void;
    };
  }
}

let cachedConfig: MidtransPublicConfig | null = null;
let snapScriptPromise: Promise<void> | null = null;

export async function fetchMidtransConfig(force = false): Promise<MidtransPublicConfig> {
  if (cachedConfig && !force) return cachedConfig;
  const res = await fetch('/api/payments/midtrans/config');
  const data = await res.json();
  if (data.success && data.midtrans) {
    cachedConfig = data.midtrans;
    return data.midtrans;
  }
  return {
    configured: false,
    isProduction: false,
    clientKey: '',
    snapUrl: 'https://app.sandbox.midtrans.com/snap/snap.js',
  };
}

export function loadMidtransSnapScript(config: MidtransPublicConfig): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window tidak tersedia.'));
  if (window.snap) return Promise.resolve();
  if (!config.configured || !config.clientKey) {
    return Promise.reject(new Error('Client Key Midtrans belum diatur di server/.env.'));
  }

  if (snapScriptPromise) return snapScriptPromise;

  snapScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-midtrans-snap="true"]');
    if (existing) {
      if (window.snap) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => {
        snapScriptPromise = null;
        reject(new Error('Gagal memuat script Midtrans Snap.'));
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = config.snapUrl;
    script.async = true;
    script.setAttribute('data-client-key', config.clientKey);
    script.setAttribute('data-midtrans-snap', 'true');
    script.onload = () => {
      if (window.snap) {
        resolve();
      } else {
        snapScriptPromise = null;
        reject(new Error('Midtrans Snap gagal diinisialisasi.'));
      }
    };
    script.onerror = () => {
      snapScriptPromise = null;
      reject(new Error('Gagal memuat script Midtrans Snap. Periksa koneksi internet Anda.'));
    };
    document.body.appendChild(script);
  });

  return snapScriptPromise;
}

export async function openMidtransSnap(
  snapToken: string,
  callbacks: SnapPayCallbacks = {},
  fallbackRedirectUrl?: string | null
): Promise<void> {
  const config = await fetchMidtransConfig();
  try {
    await loadMidtransSnapScript(config);
    if (window.snap) {
      window.snap.pay(snapToken, callbacks);
      return;
    }
  } catch (err) {
    if (fallbackRedirectUrl) {
      window.open(fallbackRedirectUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    throw err;
  }

  if (fallbackRedirectUrl) {
    window.open(fallbackRedirectUrl, '_blank', 'noopener,noreferrer');
  } else {
    throw new Error('Popup Midtrans Snap tidak tersedia.');
  }
}

