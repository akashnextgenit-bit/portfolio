// Free, direct website check: status, redirects, mobile viewport tag, copyright year
// and whether an enquiry or booking form is visible. Results are observations, not verdicts.
import { assertPublicHttpUrl } from './safe-fetch.js';
import { userAgent } from './osm.js';

const MAX_BYTES = 256 * 1024;
const REDIRECTS = [301, 302, 303, 307, 308];

async function readLimited(res, limit) {
  if (!res.body) return (await res.text()).slice(0, limit);
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  while (total < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await reader.cancel().catch(() => {});
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).subarray(0, limit).toString('utf8');
}

export function analyzeHtml(html, { httpStatus, finalUrl, now = new Date() }) {
  const hasViewport = /<meta[^>]+name=["']viewport["']/i.test(html);
  const title = (html.match(/<title[^>]*>([^<]{0,200})<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim();
  const years = [...html.matchAll(/(?:©|&copy;|copyright)\s*(?:\D{0,12})?(20\d{2})/gi)].map((m) => Number(m[1]));
  const copyrightYear = years.length ? Math.max(...years) : null;
  const hasEnquiryForm = /<form[\s>]/i.test(html) || /(book(ing)?|appointment|enquir(y|e)|request a quote|contact us)/i.test(html);
  const outdated = copyrightYear !== null && copyrightYear < now.getFullYear() - 3;
  return {
    status: 'ok', httpStatus, finalUrl, https: finalUrl.startsWith('https:'), title: title.slice(0, 200),
    mobileReady: hasViewport ? 'yes' : 'no', copyrightYear, outdated, hasEnquiryForm, checkedAt: now, error: ''
  };
}

export async function checkWebsite(rawUrl, { timeoutMs = 8000, fetchImpl = fetch, now = new Date(), guard = assertPublicHttpUrl } = {}) {
  if (!rawUrl) return { status: 'missing', checkedAt: now, error: '' };
  let current = rawUrl;
  for (let hop = 0; hop <= 3; hop++) {
    try {
      const url = await guard(current);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let res;
      try {
        res = await fetchImpl(url.href, { redirect: 'manual', signal: controller.signal, headers: { 'User-Agent': userAgent(), Accept: 'text/html,application/xhtml+xml' } });
      } finally {
        clearTimeout(timer);
      }
      if (REDIRECTS.includes(res.status) && res.headers.get('location')) {
        current = new URL(res.headers.get('location'), url).href;
        continue;
      }
      if (res.status >= 400) return { status: 'broken', httpStatus: res.status, finalUrl: url.href, checkedAt: now, error: `HTTP ${res.status}` };
      const html = await readLimited(res, MAX_BYTES);
      return analyzeHtml(html, { httpStatus: res.status, finalUrl: url.href, now });
    } catch (err) {
      if (String(err.message).startsWith('blocked:')) return { status: 'blocked', checkedAt: now, error: err.message };
      const reason = err.name === 'AbortError' ? 'timed out' : 'no response';
      return { status: 'unreachable', checkedAt: now, error: reason };
    }
  }
  return { status: 'unreachable', checkedAt: now, error: 'too many redirects' };
}
