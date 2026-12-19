const base = String(window.AKASH_API_URL || '').replace(/\/$/, '');
export const origin = base.replace(/\/api\/v1$/, '');
export async function api(path, options = {}) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), options.timeout || 20000);
  try {
    const res = await fetch(base + path, { ...options, signal: ctl.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error?.message || `Request failed (${res.status}).`), { status: res.status, details: data.error?.details });
    return data;
  } finally { clearTimeout(timer); }
}
