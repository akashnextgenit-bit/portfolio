// Browser tests for the chatbot against the real site (served statically) and the real enquiry API.
// Usage (see docs/CHATBOT-SETUP.md):
//   1. Serve the site:   python3 -m http.server 5500      (from the project root)
//   2. Start the API:    a local copy of backend/ on port 5000, or set API_URL to another reachable API that allows http://localhost:5500
//   3. node tests/e2e/chatbot.e2e.mjs
// Env: SITE_URL (default http://localhost:5500/), API_URL (default http://localhost:5000/api/v1), PLAYWRIGHT_PATH, SHOTS (screenshot dir)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = await import(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright/index.mjs');
const SITE = process.env.SITE_URL || 'http://localhost:5500/';
const API = process.env.API_URL || 'http://localhost:5000/api/v1';
const SHOTS = process.env.SHOTS || '';
const STORE = process.env.STORE_FILE || '';
void require;

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: Boolean(ok), detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? '  -> ' + detail : ''}`); };

const browser = await chromium.launch();
async function open(viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await ctx.addInitScript(api => { window.AKASH_API_URL = api; }, API);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errors.push(m.text()); });
  let posts = 0;
  page.on('request', r => { if (r.method() === 'POST' && /\/enquiries$/.test(r.url())) posts++; });
  await page.goto(SITE, { waitUntil: 'load' });
  return { ctx, page, errors, posts: () => posts };
}
const log = page => page.locator('.cb-log');
const botText = page => page.locator('.cb-msg.bot').last().innerText();
async function openChat(page) {
  await page.click('.cb-launcher');
  await page.waitForSelector('.cb-msg.bot .cb-chip', { timeout: 8000 });
  await page.waitForTimeout(150);
}
async function ask(page, text) {
  const before = await page.locator('.cb-msg.bot').count();
  await page.fill('#cb-input', text);
  await page.press('#cb-input', 'Enter');
  await page.waitForFunction(n => document.querySelectorAll('.cb-msg.bot').length > n && !document.querySelector('.cb-typing'), before, { timeout: 8000 });
  await page.waitForTimeout(120);
}
async function chip(page, label) {
  const before = await page.locator('.cb-msg.bot').count();
  await page.locator('.cb-chip', { hasText: label }).last().click();
  await page.waitForFunction(n => document.querySelectorAll('.cb-msg.bot').length > n && !document.querySelector('.cb-typing'), before, { timeout: 8000 });
  await page.waitForTimeout(120);
}
async function waitForBot(page, text) {
  await page.waitForFunction(t => [...document.querySelectorAll('.cb-msg.bot')].some(n => n.innerText.includes(t)), text, { timeout: 8000 });
}
const reply = async (page, text) => { await waitForBot(page, text); return botText(page); };

/* ---------- 1. Quick replies ---------- */
{
  const { ctx, page, errors } = await open();
  await openChat(page);
  check('welcome message shows exact greeting', (await log(page).innerText()).includes('Hello! 👋 Welcome to Akash NextGen IT.') && (await log(page).innerText()).includes('How can we help you today?'));
  const labels = ['Website Development', 'Mobile App Development', 'AI & ML Solutions', 'Custom Software Development', 'ERP & CRM Solutions', 'Final Year Projects', 'Pricing & Packages', 'Contact Our Team'];
  const chipLabels = await page.locator('.cb-msg.bot .cb-chip').allInnerTexts();
  check('eight quick replies in the brief order', JSON.stringify(chipLabels.slice(0, 8)) === JSON.stringify(labels), JSON.stringify(chipLabels));
  const expect = {
    'Website Development': 'Modern, scalable',
    'Mobile App Development': 'Custom mobile apps',
    'AI & ML Solutions': 'AI, ML and data science',
    'Custom Software Development': 'Software tailored to your workflows',
    'ERP & CRM Solutions': 'We build ERP and CRM',
    'Final Year Projects': 'We mentor students',
    'Pricing & Packages': 'Here are our starting prices',
    'Contact Our Team': 'Our team is online'
  };
  for (const label of labels) {
    await chip(page, label);
    const t = await botText(page);
    check(`quick reply "${label}" answers`, t.includes(expect[label]), t.slice(0, 80));
    if (label !== 'Contact Our Team' && label !== 'Pricing & Packages') {
      const hasWa = await page.locator('.cb-msg.bot').last().locator('a.cb-btn-wa').count();
      check(`"${label}" reply offers WhatsApp`, hasWa === 1);
    }
    await page.locator('[data-act=menu]').click();
    await page.waitForTimeout(1600);
  }
  check('no page errors during quick replies', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

/* ---------- 2. Keyword matching, English and Hinglish, unknown input ---------- */
{
  const { ctx, page } = await open();
  await openChat(page);
  const cases = [
    ['I need a website for my salon', 'Modern, scalable'],
    ['mobile app banana hai', 'Custom mobile apps'],
    ['AI chatbot banwana hai', 'AI, ML and data science'],
    ['ERP system chahiye', 'We build ERP and CRM'],
    ['final year project ke liye help chahiye', 'We mentor students'],
    ['kitna kharcha lagega', 'Here are our starting prices'],
    ['contact number do', 'Our team is online'],
    ['namaste', 'How can I help'],
    ['pizza kaha milega', "Sorry, I couldn't understand your question. Please contact our team on WhatsApp."]
  ];
  for (const [q, want] of cases) {
    await ask(page, q);
    const t = await botText(page);
    check(`matches "${q}"`, t.includes(want), t.slice(0, 90));
  }
  await ask(page, 'xyz qwerty');
  const unknown = await page.locator('.cb-msg.bot').last().innerText();
  check('unknown question shows the exact apology', unknown.includes("Sorry, I couldn't understand your question. Please contact our team on WhatsApp."));
  const waHref = await page.locator('.cb-msg.bot').last().locator('a.cb-btn-wa').getAttribute('href');
  check('unknown question offers the configured WhatsApp URL', (waHref || '').startsWith('https://wa.me/918530393791?text='), waHref);
  await ctx.close();
}

/* ---------- 3. Enquiry flow: validation, consent, successful submission ---------- */
const storeBefore = STORE && fs.existsSync(STORE) ? JSON.parse(fs.readFileSync(STORE, 'utf8')).length : 0;
{
  const { ctx, page, errors, posts } = await open();
  await openChat(page);
  await chip(page, 'Website Development');
  await page.locator('.cb-actions button', { hasText: 'Send an enquiry' }).last().click();
  await reply(page, "What's your full name?");
  check('flow starts from the service and asks for name', true);

  await ask(page, 'R');
  check('rejects a one-letter name', (await reply(page, 'Please enter your full name')).length > 0);
  await ask(page, 'R2D2');
  check('rejects a name with digits', (await botText(page)).includes('Please enter your full name'));
  await ask(page, 'Asha Verma');
  await waitForBot(page, "What's your email address?");
  check('accepts a valid name and asks for email', true);

  await ask(page, 'asha@example');
  check('rejects an invalid email', (await botText(page)).includes('valid email'));
  await ask(page, 'Asha@Example.com');
  await waitForBot(page, 'WhatsApp number');
  check('accepts a valid email and asks for WhatsApp', true);

  await ask(page, '12345');
  check('rejects a short WhatsApp number', (await botText(page)).includes('valid WhatsApp number'));
  await ask(page, '98765 43210');
  await waitForBot(page, 'Briefly describe your project');
  check('accepts an Indian mobile and asks for the project description', true);

  await ask(page, 'short');
  check('rejects a description under 10 characters', (await botText(page)).includes('10 to 1500 characters'));
  await ask(page, 'A booking website for my salon with online appointments and a price list.');
  await waitForBot(page, 'Please check your details');
  const review = page.locator('.cb-review').last();
  check('review card shows all details', (await review.innerText()).includes('Asha Verma') && (await review.innerText()).includes('asha@example.com') && (await review.innerText()).includes('Website Development'));
  const sendBtn = review.locator('button', { hasText: 'Send enquiry' });
  check('send is disabled until consent is ticked', await sendBtn.isDisabled());
  await review.locator('input[type=checkbox]').check();
  check('send enables after consent', await sendBtn.isEnabled());
  await review.locator('input[type=checkbox]').uncheck();
  check('unticking consent disables send again', await sendBtn.isDisabled());
  await review.locator('input[type=checkbox]').check();
  await page.locator('[data-act=close]').click();
  await page.locator('.cb-launcher').click();
  await page.waitForTimeout(300);
  check('review state survives closing and reopening the chat', await page.locator('.cb-review').last().locator('input[type=checkbox]').isChecked());

  await sendBtn.dblclick();
  await waitForBot(page, 'Thank you. Your enquiry has been received');
  await page.waitForTimeout(400);
  check('double-click sends exactly one enquiry', posts() === 1, `posts=${posts()}`);
  check('success message shows a reference', (await log(page).innerText()).includes('Reference:'));
  check('card is frozen after sending', await page.locator('.cb-review').last().locator('button').first().isDisabled());
  if (STORE) {
    const rows = JSON.parse(fs.readFileSync(STORE, 'utf8'));
    const rec = rows[rows.length - 1];
    check('stored record has name and email', rec.name === 'Asha Verma' && rec.email === 'asha@example.com', JSON.stringify(rec));
    check('stored subject names the service', rec.subject === 'Website enquiry: Website Development', rec.subject);
    check('stored message holds WhatsApp, service, description and consent', /WhatsApp number: \+919876543210/.test(rec.message) && /Required service: Website Development/.test(rec.message) && /booking website/.test(rec.message) && /Consent:/.test(rec.message), rec.message);
    check('only schema fields are stored (no new fields were invented)', JSON.stringify(Object.keys(rec).filter(k => !['_id','receivedKeys','createdAt','name','email','subject','message'].includes(k))) === '[]');
    check('one new record for one enquiry', rows.length - storeBefore === 1, `${rows.length - storeBefore}`);
  }
  check('no page errors in the enquiry flow', errors.length === 0, errors.join(' | '));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/e2e-enquiry-success.png` });
  await ctx.close();
}

/* ---------- 4. Server rejects a field: back to that step ---------- */
{
  const { ctx, page } = await open();
  await page.route('**/api/v1/enquiries', r => r.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Validation failed', details: [{ field: 'email', message: 'Invalid value' }] } }) }));
  await openChat(page);
  await chip(page, 'Website Development');
  await page.locator('.cb-actions button', { hasText: 'Send an enquiry' }).last().click();
  await reply(page, "What's your full name?");
  await ask(page, 'Ravi Patel'); await waitForBot(page, "What's your email");
  await ask(page, 'ravi@example.com'); await waitForBot(page, 'WhatsApp number');
  await ask(page, '9123456789'); await waitForBot(page, 'Briefly describe');
  await ask(page, 'Need a corporate website with three pages.'); await waitForBot(page, 'Please check your details');
  await page.locator('.cb-review').last().locator('input[type=checkbox]').check();
  await page.locator('.cb-review').last().locator('button', { hasText: 'Send enquiry' }).click();
  await waitForBot(page, 'Some details were not accepted');
  await waitForBot(page, "What's your email address?");
  check('422 from server returns the user to the rejected email step', true);
  await ctx.close();
}

/* ---------- 5. Server failure: WhatsApp fallback with details filled in ---------- */
{
  const { ctx, page } = await open();
  await page.route('**/api/v1/enquiries', r => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Internal server error' } }) }));
  await openChat(page);
  await chip(page, 'Mobile App Development');
  await page.locator('.cb-actions button', { hasText: 'Send an enquiry' }).last().click();
  await reply(page, "What's your full name?");
  await ask(page, 'Meera Iyer'); await waitForBot(page, "What's your email");
  await ask(page, 'meera@example.com'); await waitForBot(page, 'WhatsApp number');
  await ask(page, '+44 7700 900123'); await waitForBot(page, 'Briefly describe');
  await ask(page, 'An Android and iOS app for gym members to book classes.'); await waitForBot(page, 'Please check your details');
  await page.locator('.cb-review').last().locator('input[type=checkbox]').check();
  await page.locator('.cb-review').last().locator('button', { hasText: 'Send enquiry' }).click();
  await waitForBot(page, "couldn't send your enquiry");
  const wa = page.locator('.cb-msg.bot a.cb-btn-wa, .cb-result a.cb-btn-wa').last();
  const href = await wa.getAttribute('href');
  check('500 shows the WhatsApp fallback', (await log(page).innerText()).includes('has not been saved'));
  check('fallback WhatsApp link uses the configured number', (href || '').startsWith('https://wa.me/918530393791?text='), href);
  const decoded = decodeURIComponent((href || '').split('?text=')[1] || '');
  check('fallback message carries name, email, WhatsApp and project', decoded.includes('Meera Iyer') && decoded.includes('meera@example.com') && decoded.includes('+447700900123') && decoded.includes('gym members'), decoded);
  check('fallback includes an email option', await page.locator('.cb-result a', { hasText: 'Email us' }).count() === 1);
  check('a retry button is offered', await page.locator('button', { hasText: 'Try sending again' }).count() === 1);
  await ctx.close();
}

/* ---------- 6. Cancel, back to menu, restart and clear during the flow ---------- */
{
  const { ctx, page, posts } = await open();
  await openChat(page);
  const idle = () => page.waitForFunction(() => !document.querySelector('.cb-send').disabled && !document.querySelector('.cb-typing'), null, { timeout: 8000 });
  const newPromptCount = () => page.locator('.cb-msg.bot', { hasText: "What's your full name?" }).count();
  const startEnquiry = async () => {
    await idle();
    const before = await newPromptCount();
    await page.locator('.cb-actions button', { hasText: 'Send an enquiry' }).last().click();
    await page.waitForFunction(n => [...document.querySelectorAll('.cb-msg.bot')].filter(m => m.innerText.includes("What's your full name?")).length > n, before, { timeout: 8000 });
    await idle();
  };
  await chip(page, 'AI & ML Solutions');
  await startEnquiry();
  await page.fill('#cb-input', 'cancel');
  await page.press('#cb-input', 'Enter');
  await page.waitForFunction(() => document.querySelector('.cb-log').innerText.includes('Enquiry cancelled. Nothing was sent.'), null, { timeout: 5000 });
  check('typing "cancel" ends the enquiry', true);

  await startEnquiry();
  await idle();
  await page.locator('[data-act=menu]').click();
  await page.waitForFunction(() => document.querySelector('.cb-log').innerText.includes("Here's the main menu"), null, { timeout: 8000 });
  check('Back to menu during an enquiry cancels it', true);

  await startEnquiry();
  await page.locator('[data-act=restart]').click();
  await page.waitForFunction(() => document.querySelector('.cb-log').innerText.includes('Conversation restarted.') && document.querySelectorAll('.cb-msg.bot').length >= 1, null, { timeout: 8000 });
  await idle();
  const afterRestart = await page.evaluate(() => document.querySelector('.cb-log').innerText);
  check('Restart during an enquiry starts a fresh conversation', afterRestart.includes('Hello! 👋 Welcome to Akash NextGen IT.') && !afterRestart.includes("What's your full name?"));

  await page.locator('[data-act=clear]').click();
  await page.waitForFunction(() => document.querySelector('.cb-log').innerText.includes('Chat cleared.'), null, { timeout: 5000 });
  check('Clear chat empties the log', true);
  check('no enquiry was sent during cancel, menu, restart or clear', posts() === 0, `posts=${posts()}`);
  await ctx.close();
}

/* ---------- 7. Mobile: full flow fits the screen ---------- */
{
  const { ctx, page, errors } = await open({ width: 390, height: 844 });
  await openChat(page);
  await chip(page, 'ERP & CRM Solutions');
  await page.locator('.cb-actions button', { hasText: 'Send an enquiry' }).last().click();
  await reply(page, "What's your full name?");
  await ask(page, 'Dev Malhotra'); await waitForBot(page, "What's your email");
  await ask(page, 'dev@example.com'); await waitForBot(page, 'WhatsApp number');
  await ask(page, '9988776655'); await waitForBot(page, 'Briefly describe');
  await ask(page, 'We need a CRM for leads, follow-ups and invoices.'); await waitForBot(page, 'Please check your details');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/e2e-mobile-review.png` });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  check('mobile: no horizontal overflow with the review card', !overflow);
  const panel = await page.$eval('.cb-panel', e => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
  check('mobile: panel is full screen width', panel[0] >= 389, JSON.stringify(panel));
  const sendBox = await page.locator('.cb-review button', { hasText: 'Send enquiry' }).boundingBox();
  check('mobile: send button is at least 40px tall', sendBox && sendBox.height >= 40, JSON.stringify(sendBox));
  check('mobile: no page errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

/* ---------- 8. Existing website still works ---------- */
{
  const { ctx, page, errors } = await open();
  await page.waitForTimeout(600);
  check('site: hero heading present', await page.locator('#hero h1').isVisible());
  await page.click('#menu, nav a[href="#services"]').catch(() => {});
  check('site: contact form still present', await page.locator('#contact-form').count() === 1);
  await page.evaluate(() => document.querySelector('#contact').scrollIntoView());
  check('site: existing contact form still renders', await page.locator('#contact-form button').isVisible());
  check('site: launcher is inside the viewport on desktop', await page.evaluate(() => {
    const c = document.querySelector('.cb-launcher').getBoundingClientRect();
    return c.right <= innerWidth && c.bottom <= innerHeight && c.width === 60;
  }));
  await page.fill('#first_name', 'Site'); await page.fill('#last_name', 'Tester'); await page.selectOption('#service', 'Website Development');
  await page.fill('#email', 'site-form-test@example.com');
  await page.fill('#message', 'Automated test enquiry from the existing contact form.');
  await page.click('#contact-form button');
  await page.waitForFunction(() => /Thank you\. Your enquiry/.test(document.querySelector('#form-status')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
  check('site: existing contact form still submits to the API', (await page.locator('#form-status').innerText()).startsWith('Thank you'), await page.locator('#form-status').innerText());
  check('site: no page errors on the home page', errors.length === 0, errors.join(' | '));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/e2e-site-with-launcher.png` });
  await ctx.close();
}

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
fs.writeFileSync(process.env.RESULTS_JSON || '/tmp/e2e-results.json', JSON.stringify(results, null, 1));
process.exit(failed.length ? 1 : 0);
