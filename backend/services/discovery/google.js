// Optional adapter. Only runs when GOOGLE_PLACES_API_KEY is set AND the provider is enabled.
import { cleanPhone, httpUrl } from './util.js';

export async function fetchGooglePlaces({ city, category = '', categoryLabel, key = process.env.GOOGLE_PLACES_API_KEY, fetchImpl = fetch, timeoutMs = 15000 }) {
  if (!key) throw new Error('GOOGLE_PLACES_API_KEY is not set on the backend.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json', 'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.websiteUri,places.internationalPhoneNumber,places.nationalPhoneNumber,places.googleMapsUri,places.types'
      },
      body: JSON.stringify({ textQuery: `${categoryLabel} in ${city}, India`, pageSize: 20, regionCode: 'IN', languageCode: 'en' })
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(payload.error?.message || `Google Places returned HTTP ${res.status}`);
    return (payload.places || []).map((p) => ({
      sourceId: `gplace:${p.id}`,
      sourceType: 'google_places',
      name: (p.displayName?.text || 'Unknown business').slice(0, 180),
      city, category, state: '', address: String(p.formattedAddress || '').slice(0, 300),
      phone: cleanPhone(p.internationalPhoneNumber || p.nationalPhoneNumber || ''),
      email: '', website: httpUrl(p.websiteUri || ''), whatsapp: '', instagram: '', linkedin: '',
      sourceUrl: httpUrl(p.googleMapsUri || ''), lat: null, lon: null,
      source: 'Google Places API', rawTypes: p.types || []
    }));
  } finally {
    clearTimeout(timer);
  }
}
