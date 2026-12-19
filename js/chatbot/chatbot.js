// Floating chatbot widget. Vanilla JS, no framework, no AI service. Rule-based replies (replies.js) and the enquiry flow (lead.js).
// All user and config text is inserted with textContent, never innerHTML.
import { respond, topicReply, welcomeReply, menuReply, leadIntroReply, TOPICS, SERVICE_LABELS, SERVICE_KEYS, waUrl, WA_GENERIC } from './replies.js';
import { LeadFlow } from './lead.js';
import { company } from '../config.js';

const root = document.getElementById('chatbot');
if (root) init(root);

function init(root) {
  const ICON = {
    chat: '<svg class="bot" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><rect class="bot-antenna" x="23.2" y="3" width="1.6" height="6" rx="0.8" fill="#FFFFFF"/><circle class="bot-light" cx="24" cy="2.6" r="2.2" fill="#5FD0A6"/><g class="bot-body"><rect x="13" y="9" width="22" height="15" rx="6" fill="#FFFFFF"/><circle class="bot-eye" cx="19.5" cy="16.5" r="2.3" fill="#1257E0"/><circle class="bot-eye" cx="28.5" cy="16.5" r="2.3" fill="#1257E0"/><path d="M20.5 20.4q3.5 2 7 0" fill="none" stroke="#1257E0" stroke-width="1.4" stroke-linecap="round"/><rect x="21" y="24" width="6" height="2.4" fill="#E3EAFA"/><rect x="14.5" y="26" width="19" height="13" rx="4.5" fill="#FFFFFF"/><circle class="bot-chest" cx="24" cy="32.5" r="2" fill="#6D4AE0"/><rect x="8.5" y="27" width="4" height="10" rx="2" fill="#E3EAFA"/><g class="bot-arm"><rect x="35.5" y="27" width="4" height="10" rx="2" fill="#E3EAFA"/></g><rect x="17" y="39" width="5" height="6" rx="2" fill="#FFFFFF"/><rect x="26" y="39" width="5" height="6" rx="2" fill="#FFFFFF"/><rect x="15" y="44" width="9" height="3" rx="1.5" fill="#E3EAFA"/><rect x="24" y="44" width="9" height="3" rx="1.5" fill="#E3EAFA"/></g></svg>',
    min: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 12h14"/></svg>',
    max: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    menu: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
    restart: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
    clear: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    send: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/></svg>',
    wa: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"/></svg>'
  };

  root.innerHTML = `
    <p class="cb-tagline" aria-hidden="true"><span class="cb-tagline-text">Hi! Need help with your project?</span></p>
    <button type="button" class="cb-launcher" aria-expanded="false" aria-controls="cb-panel" aria-label="Chat with Akash NextGen IT">${ICON.chat}</button>
    <div id="cb-panel" class="cb-panel" role="dialog" aria-modal="false" aria-labelledby="cb-title" aria-hidden="true" inert>
      <div class="cb-head">
        <span class="cb-avatar"><img src="assets/brand/logo-mark.png" alt="" width="256" height="209"></span>
        <div class="cb-who">
          <h2 id="cb-title">Akash NextGen IT</h2>
          <p><span class="cb-status" aria-hidden="true"></span>Online</p>
        </div>
        <div class="cb-ctrl">
          <button type="button" class="cb-icon" data-act="min" aria-label="Minimize chat" aria-expanded="true">${ICON.min}</button>
          <button type="button" class="cb-icon" data-act="close" aria-label="Close chat">${ICON.close}</button>
        </div>
      </div>
      <div class="cb-body">
        <div class="cb-tools" role="toolbar" aria-label="Chat actions">
          <button type="button" class="cb-tool" data-act="menu">${ICON.menu}<span>Back to menu</span></button>
          <button type="button" class="cb-tool" data-act="restart">${ICON.restart}<span>Restart</span></button>
          <button type="button" class="cb-tool" data-act="clear">${ICON.clear}<span>Clear chat</span></button>
          <a class="cb-tool wa" href="${waUrl(WA_GENERIC)}" target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp (opens in a new tab)">${ICON.wa}<span>WhatsApp</span></a>
        </div>
        <div class="cb-log" role="log" aria-live="polite" aria-relevant="additions"></div>
        <form class="cb-form" autocomplete="off">
          <label class="sr" for="cb-input">Type your message</label>
          <input id="cb-input" class="cb-input" type="text" maxlength="300" placeholder="Type your message…" enterkeyhint="send">
          <button type="submit" class="cb-send" aria-label="Send message">${ICON.send}</button>
        </form>
      </div>
    </div>`;

  const $ = s => root.querySelector(s);
  const launcher = $('.cb-launcher'), panel = $('#cb-panel'), log = $('.cb-log'), form = $('.cb-form');

  /* Rotating taglines above the launcher (skipped for reduced motion; the first line stays) */
  const taglines = ['Hi! Need help with your project?', 'Ask us about websites and AI', 'Final year project? Let us talk', 'Quick answers, right here'];
  const tagEl = $('.cb-tagline-text');
  if (tagEl && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let tagIdx = 0;
    setInterval(() => {
      if (root.classList.contains('is-open')) return;
      tagEl.classList.add('is-out');
      setTimeout(() => {
        tagIdx = (tagIdx + 1) % taglines.length;
        tagEl.textContent = taglines[tagIdx];
        tagEl.classList.remove('is-out');
      }, 300);
    }, 4000);
  }
  const input = $('#cb-input'), sendBtn = $('.cb-send'), minBtn = $('[data-act=min]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let started = false, busy = false, flow = null;

  /* ---------- helpers ---------- */
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const wait = ms => new Promise(r => setTimeout(r, reduce.matches ? 0 : ms));
  const stamp = () => {
    const d = new Date(), t = el('time', 'cb-time', d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    t.dateTime = d.toISOString(); return t;
  };
  const scrollEnd = () => log.scrollTo({ top: log.scrollHeight, behavior: reduce.matches ? 'auto' : 'smooth' });
  const add = node => { log.append(node); scrollEnd(); return node; };
  const setBusy = v => { busy = v; sendBtn.disabled = v; };
  const setPlaceholder = text => { input.placeholder = text || 'Type your message…'; input.maxLength = flow?.step === 'description' ? 1500 : 300; };

  /* ---------- rendering ---------- */
  function block(b) {
    switch (b.t) {
      case 'lead': return el('div', 'cb-bubble cb-lead', b.text);
      case 'list': {
        const ul = el('ul', 'cb-bubble cb-list');
        b.items.forEach(i => ul.append(el('li', '', i)));
        return ul;
      }
      case 'price': {
        const wrap = el('div', 'cb-prices');
        b.rows.forEach(([name, price, desc]) => {
          const r = el('div', 'cb-price');
          r.append(el('strong', '', name), el('span', 'cb-pv', price), el('p', '', desc));
          wrap.append(r);
        });
        return wrap;
      }
      case 'note': return el('div', 'cb-note', b.text);
      default: return el('div', 'cb-bubble', b.text);
    }
  }
  function chipRow(chips, handler = choose) {
    const row = el('div', 'cb-chips');
    chips.forEach(c => {
      const t = TOPICS[c.topic];
      if (!t) return;
      const b = el('button', 'cb-chip', t.label);
      b.type = 'button';
      b.addEventListener('click', () => handler(c.topic));
      row.append(b);
    });
    return row;
  }
  function actionRow(actions) {
    const row = el('div', 'cb-actions');
    actions.forEach(a => {
      if (a.kind === 'wa') {
        const link = el('a', 'cb-btn cb-btn-wa', a.label);
        link.href = waUrl(a.text);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.setAttribute('aria-label', `${a.label} (opens in a new tab)`);
        row.append(link);
      } else if (a.kind === 'mail') {
        const link = el('a', 'cb-btn ghost', a.label);
        link.href = `mailto:${company.email}?subject=${encodeURIComponent(a.subject)}`;
        row.append(link);
      } else if (a.kind === 'link') {
        const link = el('a', a.cls || 'cb-btn ghost', a.label);
        link.href = a.href;
        if (/^https?:/.test(a.href)) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
        row.append(link);
      } else if (a.kind === 'lead') {
        const b = el('button', 'cb-btn ghost', a.label);
        b.type = 'button';
        b.addEventListener('click', () => startLead(a.service));
        row.append(b);
      }
    });
    return row;
  }
  function renderReply(reply) {
    const g = el('div', 'cb-msg bot'), stack = el('div', 'cb-stack');
    (reply.blocks || []).forEach(b => stack.append(block(b)));
    g.append(stack);
    if (reply.card === 'review') g.append(reviewCard());
    if (reply.chips?.length) g.append(chipRow(reply.chips));
    if (reply.actions?.length) g.append(actionRow(reply.actions));
    g.append(stamp());
    return g;
  }
  function userMsg(text) {
    const g = el('div', 'cb-msg me');
    g.append(el('div', 'cb-bubble', text), stamp());
    add(g);
  }
  function typingNode() {
    const g = el('div', 'cb-msg bot');
    const b = el('div', 'cb-bubble cb-typing');
    b.setAttribute('role', 'status');
    b.setAttribute('aria-label', 'Akash NextGen IT is typing');
    b.append(el('span'), el('span'), el('span'));
    g.append(b);
    return g;
  }
  // Bot reply with a typing indicator first. The delay depends on reply length and stays short.
  async function say(reply) {
    setBusy(true);
    const typing = add(typingNode());
    const size = JSON.stringify(reply.blocks || []).length;
    await wait(Math.min(1400, 450 + size * 2));
    typing.remove();
    add(renderReply(reply));
    setBusy(false);
  }

  /* ---------- review card (summary, consent, send, change) ---------- */
  function reviewCard() {
    const card = el('div', 'cb-review');
    const dl = el('dl', 'cb-summary');
    flow.summary().forEach(({ key, label, value }) => {
      const group = el('div', 'cb-sum-row');
      group.append(el('dt', '', label), el('dd', key === 'description' ? 'cb-pre' : '', value));
      dl.append(group);
    });
    const consentId = `cb-consent-${Date.now()}`;
    const consent = el('label', 'cb-consent');
    consent.htmlFor = consentId;
    const box = el('input');
    box.type = 'checkbox'; box.id = consentId; box.checked = flow.consent;
    const txt = el('span', '', 'I agree that Akash NextGen IT may store these details and contact me by email or WhatsApp about this enquiry. ');
    const policy = el('a', '', 'Privacy policy');
    policy.href = 'privacy.html'; policy.target = '_blank'; policy.rel = 'noopener noreferrer';
    txt.append(policy);
    consent.append(box, txt);

    const sendBtn = el('button', 'cb-btn', 'Send enquiry');
    sendBtn.type = 'button';
    sendBtn.disabled = !flow.consent;
    const cancelBtn = el('button', 'cb-btn ghost', 'Cancel enquiry');
    cancelBtn.type = 'button';
    const actions = el('div', 'cb-actions');
    actions.append(sendBtn, cancelBtn);

    const changeLabel = el('p', 'cb-change-label', 'Change a detail');
    const changes = el('div', 'cb-chips');
    [['name', 'Name'], ['email', 'Email'], ['whatsapp', 'WhatsApp'], ['service', 'Service'], ['description', 'Project']].forEach(([step, label]) => {
      const b = el('button', 'cb-chip', label);
      b.type = 'button';
      b.addEventListener('click', () => changeDetail(step, label));
      changes.append(b);
    });

    box.addEventListener('change', () => { flow?.setConsent(box.checked); sendBtn.disabled = !box.checked; });
    sendBtn.addEventListener('click', () => submitFlow(card));
    cancelBtn.addEventListener('click', () => cancelFlow());
    card.append(dl, consent, actions, changeLabel, changes);
    return card;
  }
  // Disable a review card once the enquiry has moved on, so its buttons cannot resend it.
  function freeze(card) { card.querySelectorAll('button, input').forEach(n => { n.disabled = true; }); }

  // Result of a submission, shown as a bot message so it lines up with the rest of the conversation.
  function resultCard(kind, text, extraActions = [], extra = null) {
    const g = el('div', 'cb-msg bot'), box = el('div', `cb-result ${kind}`);
    box.append(el('p', '', text));
    if (extraActions.length) box.append(actionRow(extraActions));
    if (extra) box.append(extra);
    g.append(box, stamp());
    return g;
  }

  /* ---------- enquiry flow ---------- */
  function flowReply(prompt, error) {
    const blocks = [];
    if (error) blocks.push({ t: 'p', text: error });
    if (prompt.review) return { blocks: [...blocks, { t: 'p', text: prompt.text }], card: 'review' };
    blocks.push({ t: 'p', text: prompt.text });
    return { blocks, chips: prompt.chips ? prompt.chips.map(topic => ({ topic })) : undefined };
  }
  async function askFlow(error) {
    const prompt = flow.prompt();
    setPlaceholder(prompt.placeholder);
    await say(flowReply(prompt, error));
  }

  async function startLead(service, { echo = true } = {}) {
    if (busy) return;
    if (flow) flow = null;
    if (echo) userMsg(service ? `Enquire about ${SERVICE_LABELS[service]}` : 'Send an enquiry');
    flow = new LeadFlow(service);
    await say(leadIntroReply(flow.data.service));
    await askFlow();
  }

  // A chip or typed answer while the enquiry is at a question.
  async function answerFlow(raw) {
    const result = flow.answer(raw);
    if (!result.ok) return say(flowReply(flow.prompt(), result.error));
    await askFlow();
  }

  function changeDetail(step, label) {
    if (busy || !flow) return;
    userMsg(`Change ${label.toLowerCase()}`);
    flow.changeTo(step);
    askFlow();
  }

  async function submitFlow(card) {
    if (busy || !flow || !flow.canSend()) return;
    freeze(card);
    userMsg('Send my enquiry');
    setBusy(true);
    const typing = add(typingNode());
    const res = await flow.send();
    typing.remove();
    setBusy(false);
    if (res.ok) {
      const ref = res.id ? ` Reference: ${String(res.id).slice(-8).toUpperCase()}.` : '';
      add(resultCard('ok', `Thank you. Your enquiry has been received and we will reply within one business day.${ref} If you do not receive a confirmation email, message us on WhatsApp.`));
      flow = null;
      setPlaceholder();
      return;
    }
    if (res.field) return askFlow(res.message);
    if (flow.phase === 'failed') {
      const retry = el('button', 'cb-btn ghost', 'Try sending again');
      retry.type = 'button';
      retry.addEventListener('click', () => { retry.disabled = true; if (flow?.retry()) reviewAgain(); });
      const wrap = el('div', 'cb-actions');
      wrap.append(retry);
      add(resultCard('err', res.message, [
        { kind: 'link', cls: 'cb-btn cb-btn-wa', label: 'Send on WhatsApp', href: flow.whatsappLink() },
        { kind: 'link', label: 'Email us', href: flow.emailLink() }
      ], wrap));
      return;
    }
    // Any other rejection: show the message and bring the review card back so the user can try again.
    return say({ blocks: [{ t: 'p', text: res.message }], card: 'review' });
  }
  function reviewAgain() {
    if (!flow) return;
    userMsg('Try sending again');
    say({ blocks: [{ t: 'p', text: 'Your details are still here. Send the enquiry again when you are ready.' }], card: 'review' });
  }

  function cancelFlow() {
    if (!flow) return;
    flow = null;
    setPlaceholder();
    add(el('p', 'cb-sys', 'Enquiry cancelled. Nothing was sent.'));
  }

  /* ---------- free text and chips ---------- */
  async function handleText(text) {
    if (flow) {
      if (/^cancel( enquiry)?$/i.test(text)) return cancelFlow();
      if (flow.phase === 'review') return say({ blocks: [{ t: 'p', text: 'Use the buttons above to send, change a detail, or cancel.' }], card: 'review' });
      return answerFlow(text);
    }
    const reply = respond(text);
    if (reply?.lead) return startLead(reply.service, { echo: false });
    return say(reply);
  }

  function choose(topic) {
    if (busy) return;
    if (flow) {
      if (flow.step === 'service' && flow.phase === 'collecting' && SERVICE_KEYS.includes(topic)) {
        userMsg(TOPICS[topic].label);
        return answerFlow(topic);
      }
      cancelFlow();
    }
    userMsg(TOPICS[topic].label);
    say(topicReply(topic));
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    if (busy) return;
    const text = input.value.trim().slice(0, input.maxLength);
    if (!text) return;
    input.value = '';
    userMsg(text);
    handleText(text);
  });

  root.querySelector('.cb-tools').addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (busy) return;
    if (act === 'menu') { cancelFlow(); userMsg('Back to menu'); say(menuReply()); }
    if (act === 'restart') { flow = null; setPlaceholder(); log.replaceChildren(); add(el('p', 'cb-sys', 'Conversation restarted.')); say(welcomeReply()); }
    if (act === 'clear') { flow = null; setPlaceholder(); log.replaceChildren(); add(el('p', 'cb-sys', 'Chat cleared.')); add(renderReply(menuReply())); }
  });

  /* ---------- open, close, minimize ---------- */
  function setOpen(open, { focusLauncher = true } = {}) {
    root.classList.toggle('is-open', open);
    launcher.setAttribute('aria-expanded', String(open));
    launcher.setAttribute('aria-label', open ? 'Close chat' : 'Chat with Akash NextGen IT');
    panel.setAttribute('aria-hidden', String(!open));
    panel.inert = !open;
    if (open && !started) { started = true; say(welcomeReply()); }
    if (open) {
      setTimeout(() => (root.classList.contains('is-min') ? minBtn : input).focus({ preventScroll: true }), 220);
    } else if (focusLauncher) {
      launcher.focus({ preventScroll: true });
    }
  }
  launcher.addEventListener('click', () => {
    const openNow = root.classList.contains('is-open') && !root.classList.contains('is-min');
    if (openNow) return setOpen(false);
    root.classList.remove('is-min');
    setOpen(true);
  });
  root.querySelector('[data-act=close]').addEventListener('click', () => setOpen(false));
  minBtn.addEventListener('click', () => {
    const min = root.classList.toggle('is-min');
    minBtn.innerHTML = min ? ICON.max : ICON.min;
    minBtn.setAttribute('aria-label', min ? 'Expand chat' : 'Minimize chat');
    minBtn.setAttribute('aria-expanded', String(!min));
    if (!min) setTimeout(() => input.focus({ preventScroll: true }), 0);
    else launcher.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && root.classList.contains('is-open')) setOpen(false);
  });
}
