// Enquiry (lead) flow for the chatbot: validation, step order, consent gate, submission and WhatsApp fallback.
// Submits to the EXISTING endpoint POST /api/v1/enquiries (name, email, subject, message). No new endpoints.
// The backend Enquiry model only stores name, email, subject and message, so the WhatsApp number and required service
// are written into subject and message. Nothing in the backend is changed.
import { api } from '../api.js';
import { company } from '../config.js';
import { SERVICE_KEYS, SERVICE_LABELS, normalize, waUrl } from './replies.js';

export const MIN_DESC = 10;
export const MAX_DESC = 1500;
const json = body => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), timeout: 20000 });

/* ---------- Validators: each returns { value } or { error } ---------- */

export function validateName(raw) {
  const s = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (s.length < 2 || s.length > 100 || !/^\p{L}[\p{L}\p{M}'.\- ]*$/u.test(s)) {
    return { error: 'Please enter your full name, 2 to 100 letters.' };
  }
  return { value: s };
}

export function validateEmail(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) {
    return { error: 'Please enter a valid email address, like name@example.com.' };
  }
  return { value: s };
}

// Accepts 10 digits starting 6 to 9 (India), a + with country code, or 00 with country code.
export function validateWhatsApp(raw) {
  const d = String(raw ?? '').trim().replace(/[\s\-().]/g, '');
  if (/^\+\d{8,15}$/.test(d)) return { value: d };
  if (/^00\d{8,13}$/.test(d)) return { value: '+' + d.slice(2) };
  if (/^[6-9]\d{9}$/.test(d)) return { value: '+91' + d };
  return { error: 'Please enter a valid WhatsApp number: 10 digits, or add the country code, for example +44 7700 900123.' };
}

// Accepts a service key ('website') or its label ('Website Development'), in any letter case.
export function validateService(raw) {
  const v = String(raw ?? '').trim();
  if (SERVICE_KEYS.includes(v)) return { value: v };
  const t = normalize(v);
  const key = SERVICE_KEYS.find(k => normalize(SERVICE_LABELS[k]) === t);
  return key ? { value: key } : { error: 'Please choose one of the services below.' };
}

export function validateDescription(raw) {
  const s = String(raw ?? '').trim();
  if (s.length < MIN_DESC || s.length > MAX_DESC) {
    return { error: `Please describe your project in ${MIN_DESC} to ${MAX_DESC} characters.` };
  }
  return { value: s };
}

const VALIDATE = { name: validateName, email: validateEmail, whatsapp: validateWhatsApp, service: validateService, description: validateDescription };
const PROMPT = {
  name: "Let's start. What's your full name?",
  email: "What's your email address? We'll use it to confirm your enquiry.",
  whatsapp: "What's your WhatsApp number? Add the country code if you're outside India.",
  service: 'Which service do you need?',
  description: 'Briefly describe your project: what you need, your timeline and any examples you like. (10 to 1,500 characters)',
  review: 'Please check your details. You can change any of them before sending.'
};
const PLACEHOLDER = { name: 'Full name', email: 'name@example.com', whatsapp: 'WhatsApp number', service: 'Type a service, or tap one above', description: 'Describe your project', review: 'Use the buttons above' };
const FIELD_TO_STEP = { name: 'name', email: 'email', message: 'description', subject: 'service' };
const STEP_LABEL = { name: 'Name', email: 'Email', whatsapp: 'WhatsApp', service: 'Service', description: 'Project' };

/* ---------- Message content ---------- */

export const subjectFor = service => `Website enquiry: ${SERVICE_LABELS[service]}`.slice(0, 160);

export function messageFor(d, consentAt) {
  return [
    'Enquiry sent from the website chatbot.',
    `Required service: ${SERVICE_LABELS[d.service]}`,
    `WhatsApp number: ${d.whatsapp}`,
    '',
    'Project description:',
    d.description,
    '',
    `Consent: the enquirer agreed that Akash NextGen IT may contact them by email and WhatsApp about this enquiry (${consentAt}).`
  ].join('\n');
}

export function whatsappTextFor(d) {
  return [
    `Hi Akash NextGen IT, I'd like to enquire about ${SERVICE_LABELS[d.service]}.`,
    `Name: ${d.name}`,
    `Email: ${d.email}`,
    `WhatsApp: ${d.whatsapp}`,
    `Project: ${d.description}`
  ].join('\n');
}

export function emailLinkFor(d) {
  const body = whatsappTextFor(d).replace(/^Hi Akash NextGen IT, /, 'Hello, ');
  return `mailto:${company.email}?subject=${encodeURIComponent(subjectFor(d.service))}&body=${encodeURIComponent(body)}`;
}

/* ---------- The flow ---------- */

export class LeadFlow {
  constructor(service = null) {
    this.data = { name: '', email: '', whatsapp: '', service: SERVICE_KEYS.includes(service) ? service : null, description: '' };
    this.step = 'name';
    this.reviewing = false; // true while the user is correcting one detail from the review card
    this.consent = false;
    this.phase = 'collecting'; // collecting | review | sending | sent | failed
    this.id = null;
  }

  // Steps in order. The service step is skipped when the enquiry started from a specific service.
  order() {
    return ['name', 'email', 'whatsapp', 'service', 'description'].filter(s => !(s === 'service' && this.data.service));
  }

  prompt() {
    if (this.step === 'review') return { step: 'review', review: true, text: PROMPT.review, placeholder: PLACEHOLDER.review };
    const first = this.data.name.split(' ')[0];
    let text = PROMPT[this.step];
    if (this.step === 'email' && first) text = `Thanks, ${first}. ${text}`;
    return {
      step: this.step,
      text,
      placeholder: PLACEHOLDER[this.step] || 'Type your message',
      chips: this.step === 'service' ? SERVICE_KEYS : null
    };
  }

  // Validate and store the answer for the current step. Returns { ok: true } or { ok: false, error }.
  answer(raw) {
    if (this.phase !== 'collecting') return { ok: false, error: 'Please use the buttons above.' };
    const result = VALIDATE[this.step](raw);
    if (result.error) return { ok: false, error: result.error };
    this.data[this.step] = result.value;
    this.step = this.reviewing ? 'review' : this.order()[this.order().indexOf(this.step) + 1] || 'review';
    if (this.step === 'review') { this.reviewing = false; this.phase = 'review'; }
    return { ok: true };
  }

  // Jump back to one detail from the review card.
  changeTo(step) {
    if (!VALIDATE[step]) return false;
    this.step = step;
    this.reviewing = true;
    this.phase = 'collecting';
    return true;
  }

  setConsent(checked) {
    if (this.phase === 'review' || this.phase === 'failed') this.consent = Boolean(checked);
    return this.consent;
  }

  canSend() {
    return this.phase === 'review' && this.consent && Object.keys(VALIDATE).every(k => !VALIDATE[k](k === 'service' ? this.data.service : this.data[k]).error);
  }

  summary() {
    return ['name', 'email', 'whatsapp', 'service', 'description'].map(k => ({
      key: k,
      label: STEP_LABEL[k],
      value: k === 'service' ? SERVICE_LABELS[this.data.service] : this.data[k]
    }));
  }

  // Submit once. Duplicate calls while sending or after success are refused.
  async send(now = new Date()) {
    if (!this.canSend()) return { ok: false, reason: 'not-ready' };
    this.phase = 'sending';
    const payload = { name: this.data.name, email: this.data.email, subject: subjectFor(this.data.service), message: messageFor(this.data, now.toISOString()) };
    try {
      const res = await api('/enquiries', json(payload));
      this.phase = 'sent';
      this.id = res?.id ?? null;
      return { ok: true, id: this.id };
    } catch (err) {
      if (err.status === 422) {
        // Send the user back to the field the server rejected.
        this.phase = 'review';
        const field = FIELD_TO_STEP[err.details?.[0]?.field] || null;
        if (field) this.changeTo(field);
        return { ok: false, status: 422, field, message: 'Some details were not accepted. Please check the highlighted step and try again.' };
      }
      this.phase = 'failed';
      const busy = err.status === 429;
      return {
        ok: false,
        status: err.status || 0,
        message: busy
          ? 'Too many enquiries were sent from this connection. Please try again in a few minutes, or send it on WhatsApp.'
          : "We couldn't send your enquiry just now, so it has not been saved. Your details are still filled in below. Please send it on WhatsApp instead."
      };
    }
  }

  retry() {
    if (this.phase !== 'failed') return false;
    this.phase = 'review';
    return true;
  }

  whatsappLink() { return waUrl(whatsappTextFor(this.data)); }
  emailLink() { return emailLinkFor(this.data); }
}
