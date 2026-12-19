// Unit tests for the chatbot's rules, validators, enquiry flow and submission. Run with: node --test tests/
// No dependencies. Browser behaviour is covered separately by tests/e2e/chatbot.e2e.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';

// config.js and api.js read window.* at import time, so define them first.
globalThis.window = { AKASH_API_URL: 'https://api.test/api/v1' };
const replies = await import('../js/chatbot/replies.js');
const lead = await import('../js/chatbot/lead.js');
const { respond, UNKNOWN_TEXT, classify, pickTopic } = replies;
const { LeadFlow, validateName, validateEmail, validateWhatsApp, validateService, validateDescription, messageFor, subjectFor } = lead;

const topicOf = text => {
  const r = respond(text);
  return r.lead ? `lead:${r.service}` : r.blocks?.[0]?.text ?? r.blocks?.[0]?.t;
};

/* ---------- keyword matching: English and Hinglish ---------- */
const cases = [
  ['I want a website for my shop', 'website'],
  ['website banwani hai, kitna kharcha lagega?', 'website'],           // website + pricing tie goes to the service
  ['mobile app banana hai', 'mobile'],
  ['Do you make Android and iOS apps with Flutter?', 'mobile'],
  ['AI chatbot banwana hai', 'ai'],
  ['machine learning model chahiye', 'ai'],
  ['custom software for my office', 'software'],
  ['ERP system chahiye', 'erp'],
  ['CRM for sales team', 'erp'],
  ['final year project ke liye help chahiye', 'academic'],
  ['BCA students ke liye project report', 'academic'],
  ['price batao', 'pricing'],
  ['what are your packages', 'pricing'],
  ['contact number do', 'contact'],
  ['kahan ho? office address?', 'contact']
];
const expectedFirstLine = {
  website: 'Modern, scalable and high performance websites',
  mobile: 'Custom mobile apps for Android',
  ai: 'AI, ML and data science solutions',
  software: 'Tailored', // any software reply; checked below via prefix list
  erp: 'We build ERP and CRM solutions',
  academic: 'We mentor students',
  pricing: 'Here are our starting prices',
  contact: 'Our team is online'
};
for (const [text, topic] of cases) {
  test(`matches "${text}" to ${topic}`, () => {
    const got = pickTopic(classify(text).scores);
    assert.equal(got, topic);
    const first = topicOf(text);
    if (topic !== 'software') assert.ok(first.startsWith(expectedFirstLine[topic]), `first line was: ${first}`);
  });
}

test('greetings, thanks and menu requests are handled', () => {
  assert.match(respond('hi').blocks[0].text, /How can I help/);
  assert.match(respond('namaste').blocks[0].text, /How can I help/);
  assert.match(respond('ok thanks').blocks[0].text, /welcome/i);
  assert.match(respond('dhanyavaad').blocks[0].text, /welcome/i);
  assert.match(respond('kya kar sakte ho').blocks[0].text, /main menu/i);
});

test('unrecognised input gets the exact apology with a WhatsApp option', () => {
  for (const q of ['xyz random', 'pizza', 'what is the weather today']) {
    const r = respond(q);
    assert.equal(r.blocks[0].text, UNKNOWN_TEXT);
    assert.equal(r.actions[0].kind, 'wa');
    assert.ok(r.actions[0].text.length > 0);
  }
  assert.equal(UNKNOWN_TEXT, "Sorry, I couldn't understand your question. Please contact our team on WhatsApp.");
});

test('enquiry intent starts the lead flow and carries the service when known', () => {
  assert.deepEqual([respond('I want to enquire about a website').lead, respond('I want to enquire about a website').service], [true, 'website']);
  assert.equal(respond('I want to hire someone').service, null);
  assert.equal(respond('book a call').lead, true);
});

test('every quick-reply topic produces a reply with a WhatsApp action', () => {
  for (const key of replies.MENU) {
    const r = replies.topicReply(key);
    assert.ok(r.blocks.length > 0, key);
    if (key !== 'contact') assert.ok(r.actions.some(a => a.kind === 'wa'), key);
  }
});

test('config entities are decoded for the replies', () => {
  assert.equal(replies.dec('Source &amp; Report &#39;x&#39;'), "Source & Report 'x'");
});

/* ---------- validators ---------- */
test('name validation', () => {
  assert.equal(validateName('  Priya   Sharma ').value, 'Priya Sharma');
  assert.equal(validateName('Rajesh Kumar').value, 'Rajesh Kumar');
  assert.equal(validateName("O'Brien-Smith").value, "O'Brien-Smith");
  assert.ok(validateName('A').error);
  assert.ok(validateName('R2D2').error);
  assert.ok(validateName('').error);
  assert.ok(validateName('x'.repeat(101)).error);
});

test('email validation', () => {
  assert.equal(validateEmail(' Name@Example.COM ').value, 'name@example.com');
  for (const bad of ['', 'plain', 'a@b', 'a @b.com', 'a@b.c', 'x'.repeat(250) + '@a.co']) assert.ok(validateEmail(bad).error, bad);
});

test('WhatsApp validation accepts Indian mobiles and international numbers', () => {
  assert.equal(validateWhatsApp('98765 43210').value, '+919876543210');
  assert.equal(validateWhatsApp('+44 7700 900123').value, '+447700900123');
  assert.equal(validateWhatsApp('0044 7700900123').value, '+447700900123');
  assert.ok(validateWhatsApp('12345').error);
  assert.ok(validateWhatsApp('1234567890').error);      // 10 digits, not starting 6-9
  assert.ok(validateWhatsApp('abcdefghij').error);
});

test('service validation accepts keys and labels, rejects others', () => {
  assert.equal(validateService('website').value, 'website');
  assert.equal(validateService('mobile app development').value, 'mobile');
  assert.equal(validateService('ERP & CRM Solutions').value, 'erp');
  assert.ok(validateService('pricing').error);
  assert.ok(validateService('banana').error);
});

test('description validation enforces 10 to 1500 characters', () => {
  assert.ok(validateDescription('too short').error);
  assert.equal(validateDescription('  A website for my bakery shop.  ').value, 'A website for my bakery shop.');
  assert.ok(validateDescription('x'.repeat(1501)).error);
});

/* ---------- flow state machine ---------- */
function filled(service = null) {
  const f = new LeadFlow(service);
  f.answer('Asha Verma');
  f.answer('asha@example.com');
  f.answer('9876543210');
  if (!service) f.answer('mobile');
  f.answer('I need a booking website for my salon with online appointments.');
  return f;
}

test('flow asks the steps in order and skips the service step when it is known', () => {
  const f = new LeadFlow('website');
  assert.equal(f.prompt().step, 'name');
  f.answer('Asha Verma'); assert.equal(f.prompt().step, 'email');
  f.answer('asha@example.com'); assert.equal(f.prompt().step, 'whatsapp');
  f.answer('9876543210'); assert.equal(f.prompt().step, 'description');
  f.answer('A booking website for a salon.'); assert.equal(f.prompt().step, 'review');
});

test('flow asks for the service when it was not known', () => {
  const f = new LeadFlow(null);
  f.answer('Asha Verma'); f.answer('asha@example.com'); f.answer('9876543210');
  const p = f.prompt();
  assert.equal(p.step, 'service');
  assert.deepEqual(p.chips, ['website', 'mobile', 'ai', 'software', 'erp', 'academic']);
});

test('invalid answers keep the same step and return an error', () => {
  const f = new LeadFlow();
  const r = f.answer('R');
  assert.equal(r.ok, false);
  assert.equal(f.prompt().step, 'name');
});

test('the review step requires consent before sending', async () => {
  const f = filled('website');
  assert.equal(f.phase, 'review');
  assert.equal(f.canSend(), false);
  assert.deepEqual(await f.send(), { ok: false, reason: 'not-ready' });
  f.setConsent(true);
  assert.equal(f.canSend(), true);
  f.setConsent(false);
  assert.equal(f.canSend(), false);
});

test('a detail can be changed from review and the flow returns to review', () => {
  const f = filled('website');
  f.changeTo('email');
  assert.equal(f.prompt().step, 'email');
  assert.equal(f.answer('new@example.com').ok, true);
  assert.equal(f.step, 'review');
  assert.equal(f.data.email, 'new@example.com');
});

test('subject and message contain the required service, WhatsApp number and consent line', () => {
  const f = filled('website');
  const msg = messageFor(f.data, '2026-12-16T00:00:00.000Z');
  assert.match(msg, /Required service: Website Development/);
  assert.match(msg, /WhatsApp number: \+919876543210/);
  assert.match(msg, /Project description:\nI need a booking website/);
  assert.match(msg, /Consent: the enquirer agreed/);
  assert.ok(msg.length >= 10 && msg.length <= 5000);
  assert.equal(subjectFor('website'), 'Website enquiry: Website Development');
  assert.ok(subjectFor('erp').length <= 160);
});

/* ---------- submission (mocked fetch, the real api.js helper) ---------- */
function mockFetch(handler) {
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, opts, body: JSON.parse(opts.body) });
    return handler(calls.length);
  };
  return calls;
}
const res = (status, body) => ({ ok: status < 400, status, json: async () => body });

test('successful submission posts to the existing enquiries endpoint only', async () => {
  const calls = mockFetch(() => res(201, { message: 'Enquiry received.', id: '65a1b2c3d4e5f6a7b8c9d0e1' }));
  const f = filled('website');
  f.setConsent(true);
  const out = await f.send(new Date('2026-12-16T00:00:00Z'));
  assert.equal(out.ok, true);
  assert.equal(out.id, '65a1b2c3d4e5f6a7b8c9d0e1');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.test/api/v1/enquiries');
  assert.equal(calls[0].opts.method, 'POST');
  assert.equal(calls[0].opts.headers['Content-Type'], 'application/json');
  assert.deepEqual(Object.keys(calls[0].body).sort(), ['message', 'name', 'email', 'subject'].sort());
  assert.equal(calls[0].body.name, 'Asha Verma');
  assert.equal(f.phase, 'sent');
});

test('a second send after success is refused (no duplicate submission)', async () => {
  const calls = mockFetch(() => res(201, { id: 'abc12345' }));
  const f = filled('website'); f.setConsent(true);
  await f.send();
  assert.deepEqual(await f.send(), { ok: false, reason: 'not-ready' });
  assert.equal(calls.length, 1);
});

test('double-clicking send while a request is in flight sends once', async () => {
  const calls = mockFetch(() => new Promise(r => setTimeout(() => r(res(201, { id: 'x' })), 30)));
  const f = filled('website'); f.setConsent(true);
  const [a, b] = await Promise.all([f.send(), f.send()]);
  assert.equal(calls.length, 1);
  assert.equal(a.ok, true);
  assert.equal(b.reason, 'not-ready');
});

test('a 422 from the server sends the user back to the field it rejected', async () => {
  mockFetch(() => res(422, { error: { message: 'Validation failed', details: [{ field: 'email', message: 'Invalid value' }] } }));
  const f = filled('website'); f.setConsent(true);
  const out = await f.send();
  assert.equal(out.ok, false);
  assert.equal(out.status, 422);
  assert.equal(out.field, 'email');
  assert.equal(f.prompt().step, 'email');
  assert.equal(f.phase, 'collecting');
});

test('a server error or network failure gives a WhatsApp fallback and can be retried', async () => {
  let n = 0;
  mockFetch(() => { n++; if (n === 1) return res(500, { error: { message: 'Internal server error' } }); return res(201, { id: 'ok123456' }); });
  const f = filled('website'); f.setConsent(true);
  const out = await f.send();
  assert.equal(out.ok, false);
  assert.equal(f.phase, 'failed');
  assert.match(f.whatsappLink(), /^https:\/\/wa\.me\/918530393791\?text=/);
  assert.match(decodeURIComponent(f.whatsappLink()), /Required service|enquire about Website Development/);
  assert.match(f.emailLink(), /^mailto:akashnextgenit@gmail\.com\?subject=/);
  assert.equal(f.retry(), true);
  assert.equal((await f.send()).ok, true);
});

test('a network failure (no HTTP status) is treated as a failed submission', async () => {
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  const f = filled('website'); f.setConsent(true);
  const out = await f.send();
  assert.equal(out.ok, false);
  assert.equal(out.status, 0);
  assert.equal(f.phase, 'failed');
});

test('rate limiting (429) shows a clear message', async () => {
  mockFetch(() => res(429, { error: { message: 'Too many requests' } }));
  const f = filled('website'); f.setConsent(true);
  const out = await f.send();
  assert.match(out.message, /Too many enquiries/);
});
