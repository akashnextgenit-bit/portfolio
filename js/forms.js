import { api } from './api.js';
const wa = d => `https://wa.me/918530393791?text=${encodeURIComponent([`Hi Akash NextGen IT, I'm ${d.name || [d.first_name, d.last_name].filter(Boolean).join(' ')}.`, d.service && `Service: ${d.service}`, d.phone && `Phone or WhatsApp: ${d.phone}`, d.subject, d.message, d.email].filter(Boolean).join('\n'))}`;
function mark(form, field, message) {
  const el = form.elements[field]; if (!el) return;
  el.setAttribute('aria-invalid', Boolean(message)); el.setAttribute('aria-describedby', el.id + '-e');
  document.getElementById(el.id + '-e').textContent = message;
}
function check(form) {
  const bad = [...form.elements].filter(el => el.name).filter(el => {
    const v = el.value.trim(); let m = '';
    if (el.type === 'file') { const f = el.files[0]; if (!f) m = 'Please attach your resume.'; else if (f.size > 5 * 1048576) m = 'The file is larger than 5 MB.'; else if (!/\.(pdf|jpe?g|png|webp)$/i.test(f.name)) m = 'Use a PDF, JPG, PNG or WebP file.'; }
    else if (el.required && !v) m = 'This field is required.';
    else if (el.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) m = 'Enter a valid email address.';
    else if (el.type === 'tel' && v && !/^\+?[\d\s()-]{8,20}$/.test(v)) m = 'Enter a valid phone or WhatsApp number.';
    else if (v && el.minLength > 0 && v.length < el.minLength) m = `Enter at least ${el.minLength} characters.`;
    mark(form, el.name, m); return m;
  });
  bad[0]?.focus(); return !bad.length;
}
const human = { name: 'Enter your name (2 to 100 characters).', first_name: 'Enter your first name (2 to 50 letters).', last_name: 'Enter your last name (2 to 50 letters).', email: 'Enter a valid email address.', phone: 'Enter a valid phone or WhatsApp number.', service: 'Choose the service you need.', message: 'Enter at least 10 characters.', subject: 'Keep the subject under 160 characters.', coverLetter: 'Keep the cover letter under 5,000 characters.', resume: 'Attach a PDF, JPG, PNG or WebP file up to 5 MB.' };
const fail = err => err.status === 422 && err.details?.length ? 'Please correct the highlighted fields.' : err.status >= 500 ? 'The server had a problem, so this was not sent.' : err.message;
export function wire(form, send, { success, fallback } = {}) {
  const button = form.querySelector('button'), status = form.querySelector('.status');
  const say = (state, text) => { status.dataset.state = state; status.textContent = text; };
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled || !check(form)) return;
    const data = Object.fromEntries(new FormData(form)), label = button.textContent;
    button.disabled = true; button.textContent = 'Sending…'; say('', '');
    const slow = setTimeout(() => say('', 'The server is waking up. This can take a few seconds.'), 4000);
    try { const result = await send(data, form); form.reset(); say('success', success || result.message); }
    catch (err) {
      err.details?.forEach(d => mark(form, { name: 'first_name', subject: 'service' }[d.field] || d.field, human[d.field] || d.message));
      say('error', err.status ? fail(err) : 'We could not reach the server, so we cannot confirm this was sent.');
      if (fallback && err.status !== 422) { const a = Object.assign(document.createElement('a'), { href: wa(data), target: '_blank', rel: 'noopener noreferrer', textContent: ' Send it on WhatsApp instead' }); status.append(a); }
    } finally { clearTimeout(slow); button.disabled = false; button.textContent = label; }
  });
}
export const json = body => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const payloadFor = d => {
  const lines = ['Service: ' + d.service];
  if (d.phone) lines.push('Phone or WhatsApp: ' + d.phone);
  lines.push('', 'Project description:', d.message);
  return { name: [d.first_name, d.last_name].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(), email: d.email, subject: `Website enquiry: ${d.service}`.slice(0, 160), message: lines.join('\n') };
};
export function initForms() {
  wire(document.getElementById('contact-form'), d => api('/enquiries', json(payloadFor(d))), { success: 'Thank you. Your enquiry has been received and we will reply within one business day.', fallback: true });
  wire(document.getElementById('newsletter'), d => api('/newsletter', json(d)));
}
