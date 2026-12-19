// Small, dependency-free helpers shared by the discovery services.

export const CATEGORIES = {
  hospital:       { label: 'Hospital',              filters: [{ k: 'amenity', v: 'hospital' }],                       group: 'health',       booking: true,  support: true },
  clinic:         { label: 'Clinic',                filters: [{ k: 'amenity', v: 'clinic' }, { k: 'healthcare', v: 'clinic' }], group: 'health', booking: true, support: true },
  doctor:         { label: 'Doctor',                filters: [{ k: 'amenity', v: 'doctors' }, { k: 'healthcare', v: 'doctor' }], group: 'health', booking: true, support: true },
  diagnostic_lab: { label: 'Diagnostic lab',        filters: [{ k: 'healthcare', v: 'laboratory' }],                  group: 'health',       booking: true,  support: true },
  education:      { label: 'College / school',      filters: [{ k: 'amenity', re: '^(college|university|school)$' }], group: 'education',  admission: true, support: true },
  coaching:       { label: 'Coaching institute',    filters: [{ k: 'office', v: 'educational_institution' }],      group: 'education',    admission: true, support: true },
  hotel:          { label: 'Hotel',                 filters: [{ k: 'tourism', re: '^(hotel|guest_house)$' }],        group: 'hospitality',  booking: true },
  restaurant:     { label: 'Restaurant',            filters: [{ k: 'amenity', v: 'restaurant' }],                   group: 'hospitality',  booking: true },
  real_estate:    { label: 'Real estate',           filters: [{ k: 'office', v: 'estate_agent' }],                    group: 'services',     support: true },
  manufacturer:   { label: 'Manufacturer',          filters: [{ k: 'man_made', v: 'works' }],                        group: 'industry',     erp: true },
  retail:         { label: 'Retail store',          filters: [{ k: 'shop' }],                                          group: 'retail',       erp: true },
  professional:   { label: 'Professional services', filters: [{ k: 'office', re: '^(company|consulting|it|accountant)$' }], group: 'services', erp: true }
};

export const categoryFor = (key) => CATEGORIES[key] || null;

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
export const isValidEmail = (value) => EMAIL_RE.test(String(value || '').trim()) && String(value).length <= 254;

export function cleanEmail(value) {
  const v = String(value || '').trim().toLowerCase();
  return isValidEmail(v) ? v : '';
}

export function cleanPhone(value) {
  const raw = String(value || '').trim();
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15 ? raw.slice(0, 40) : '';
}

export function httpUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  // Any other explicit scheme (ftp:, javascript:, mailto:) is rejected rather than prefixed.
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https?:\/\//i.test(raw)) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
    return url.href.slice(0, 500);
  } catch {
    return '';
  }
}

export function normalizeName(value) {
  return String(value || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();
}

// Same business in the same city gets the same fingerprint, whatever the source.
export const fingerprintOf = (name, city) => `${normalizeName(name)}|${normalizeName(city)}`;

// CSV cells starting with = + - @ can execute as formulas in Excel; neutralise them.
export function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(rows, columns) {
  const header = columns.map((c) => csvCell(c.label)).join(',');
  const body = rows.map((row) => columns.map((c) => csvCell(c.value(row))).join(','));
  return '\uFEFF' + [header, ...body].join('\r\n') + '\r\n';
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
