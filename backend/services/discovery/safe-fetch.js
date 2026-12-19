// Guards outbound requests made to business websites. Without this, a website
// listed as http://127.0.0.1/ or on the local network could make the server
// probe internal services (SSRF). DISCOVERY_ALLOW_PRIVATE_HOSTS=true exists only
// so automated tests can use a local mock server; never set it in production.
import dns from 'node:dns/promises';
import net from 'node:net';

const allowPrivate = () => process.env.DISCOVERY_ALLOW_PRIVATE_HOSTS === 'true';

export function isPrivateAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')
      || lower.startsWith('::ffff:127.') || lower.startsWith('::ffff:10.') || lower.startsWith('::ffff:192.168.');
  }
  return true;
}

export async function assertPublicHttpUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('blocked: invalid URL'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('blocked: unsupported protocol');
  if (url.username || url.password) throw new Error('blocked: credentials in URL');
  if (allowPrivate()) return url;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) throw new Error('blocked: local host');
  const addresses = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) throw new Error('blocked: non-public address');
  return url;
}
