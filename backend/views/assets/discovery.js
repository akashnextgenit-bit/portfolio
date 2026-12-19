(() => {
  'use strict';
  const API = '/api/v1/admin/discovery';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => Number(n || 0).toLocaleString('en-IN');
  const LEAD_STATUS = [
    ['new', 'New'], ['qualified', 'Qualified'], ['contacted', 'Contacted'], ['follow_up', 'Follow-up'], ['interested', 'Interested'],
    ['meeting_scheduled', 'Meeting scheduled'], ['proposal_sent', 'Proposal sent'], ['converted', 'Converted'], ['not_interested', 'Not interested']
  ];
  const WEBSITE_LABEL = { missing: 'No website listed', ok: 'Working', broken: 'Broken', unreachable: 'Unreachable', blocked: 'Not checked (blocked address)', unchecked: 'Not checked yet' };
  const WEBSITE_TONE = { missing: 'warn', ok: 'good', broken: 'bad', unreachable: 'bad', blocked: 'gray', unchecked: 'gray' };
  const LEAD_TYPE = { business: 'Business', college: 'College / school', agency_partner: 'Agency partner' };
  let categories = [];
  let page = 1, pages = 1;
  let config = null;

  async function api(path, opts = {}) {
    const res = await fetch(API + path, { ...opts, credentials: 'include', headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } });
    if (res.status === 401) throw new Error('Your session has expired. Sign in again from the dashboard.');
    const text = await res.text();
    let data = null; try { data = JSON.parse(text); } catch {}
    if (!res.ok) throw Object.assign(new Error(data?.error?.message || data?.message || `Request failed (${res.status})`), { data, status: res.status });
    return data;
  }

  function msg(text, tone = 'info') {
    const el = $('msg');
    el.textContent = text;
    el.className = 'msg' + (tone === 'error' ? ' error' : tone === 'ok' ? ' ok' : '');
    el.classList.remove('hidden');
  }
  function toast(text) {
    const el = $('toast'); el.textContent = text; el.classList.remove('hidden');
    clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.add('hidden'), 3800);
  }
  const catLabel = (key) => categories.find((c) => c.key === key)?.label || key || '—';
  const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

  /* ---------- Stats ---------- */
  async function loadStats() {
    const s = await api('/stats');
    const card = (label, value, sub = '') => `<article class="card stat"><div class="l">${esc(label)}</div><div class="v">${num(value)}</div>${sub ? `<div class="s">${esc(sub)}</div>` : ''}</article>`;
    $('stats').innerHTML = [
      `<article class="card stat"><div class="l">New prospects today</div><div class="v">${num(s.newToday)} <span class="muted">/ ${num(s.dailyTarget)}</span></div><div class="progress" aria-hidden="true"><div style="width:${s.targetProgress}%"></div></div><div class="s">${s.targetProgress >= 100 ? 'Daily target reached' : 'Shortfall is reported, never filled with invented leads'}</div></article>`,
      card('Total discovered', s.total),
      card('No website listed', s.noWebsite, 'Not proof that none exists'),
      card('Outdated or broken sites', s.outdated, 'Broken, old footer year or no mobile tag'),
      card('Software opportunities', s.needingSoftware, 'Potential, not confirmed'),
      card('AI / automation potential', s.aiPotential, 'Potential, not confirmed'),
      card('College leads', s.college),
      card('Agency partner prospects', s.agencyPartners),
      card('Valid email format', s.validEmail, 'Format only, not verified'),
      card('Has phone listed', s.withPhone, 'As published by source'),
      card('Qualified (score ≥ minimum)', s.qualified),
      card('Added to Lead CRM', s.promoted)
    ].join('');
  }

  /* ---------- Filters ---------- */
  function filterParams() {
    const p = new URLSearchParams();
    const map = { q: 'q', industry: 'industry', leadType: 'leadType', websiteStatus: 'websiteStatus', leadStatus: 'leadStatus', minScore: 'minScore', contact: 'contact', sort: 'sort' };
    for (const [k, id] of Object.entries(map)) { const v = $(id).value.trim(); if (v) p.set(k, v); }
    return p;
  }
  function initFilters() {
    $('industry').innerHTML = '<option value="">All industries</option>' + categories.map((c) => `<option value="${esc(c.key)}">${esc(c.label)}</option>`).join('');
    $('leadStatus').innerHTML = '<option value="">Any</option>' + LEAD_STATUS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
    $('sCategory').innerHTML = categories.map((c) => `<option value="${esc(c.key)}">${esc(c.label)}</option>`).join('');
  }

  /* ---------- Prospects table ---------- */
  function rowHtml(x) {
    const obs = (x.reasons || []).slice(0, 2).map((r) => `<div>• ${esc(r)}</div>`).join('') || '<div class="muted">No specific gap observed from public data.</div>';
    const website = x.website
      ? `<a target="_blank" rel="noopener noreferrer" href="${esc(x.website)}">Open site</a><br>`
      : '';
    const pill = `<span class="pill ${WEBSITE_TONE[x.websiteStatus] || 'gray'}">${esc(WEBSITE_LABEL[x.websiteStatus] || x.websiteStatus)}</span>`;
    const emailLine = x.emailValid ? `<div><a href="mailto:${esc(x.email)}">${esc(x.email)}</a></div>` : (x.email ? `<div class="muted">${esc(x.email)} (invalid format)</div>` : '');
    const phoneLine = x.phone ? `<div><a href="tel:${esc(x.phone.replace(/\s/g, ''))}">${esc(x.phone)}</a></div>` : '';
    const waLine = x.whatsapp ? `<div class="muted">WhatsApp published</div>` : '';
    return `<tr>
      <td><strong>${esc(x.businessName)}</strong><br><span class="muted">${esc([x.address, x.city].filter(Boolean).join(', '))}</span>
        ${x.sourceUrl ? `<br><a class="muted" target="_blank" rel="noopener noreferrer" href="${esc(x.sourceUrl)}">Source record</a>` : ''}</td>
      <td>${esc(catLabel(x.industry))}<br><span class="pill">${esc(LEAD_TYPE[x.leadType] || x.leadType)}</span></td>
      <td>${phoneLine}${emailLine}${waLine}${!phoneLine && !emailLine ? '<span class="muted">None listed</span>' : ''}</td>
      <td>${website}${pill}</td>
      <td style="max-width:360px">${obs}<div style="margin-top:6px"><strong>${esc(x.recommendedService)}</strong></div></td>
      <td><span class="score">${num(x.score)}</span><div class="muted">/ 100</div></td>
      <td><select class="input" style="height:34px;min-width:150px" data-status="${esc(x._id)}" aria-label="Lead status for ${esc(x.businessName)}">${LEAD_STATUS.map(([v, l]) => `<option value="${v}"${v === x.leadStatus ? ' selected' : ''}>${l}</option>`).join('')}</select>${x.followUpDate ? `<div class="muted">Follow-up ${fmtDate(x.followUpDate)}</div>` : ''}</td>
      <td style="white-space:nowrap">
        <button class="btn small" type="button" data-action="check" data-id="${esc(x._id)}">Re-check site</button>
        <button class="btn small" type="button" data-action="outreach" data-id="${esc(x._id)}">Outreach</button>
        ${x.promotedLead ? '<span class="pill good">In CRM</span>' : `<button class="btn small primary" type="button" data-action="promote" data-id="${esc(x._id)}">Add to CRM</button>`}
      </td></tr>`;
  }

  async function loadList(reset = true) {
    if (reset) page = 1;
    const p = filterParams(); p.set('page', page); p.set('limit', 25);
    const data = await api('/?' + p.toString());
    pages = data.pages || 1;
    $('count').textContent = `${num(data.total)} prospect${data.total === 1 ? '' : 's'} match`;
    $('rows').innerHTML = data.items.length ? data.items.map(rowHtml).join('') : '<tr><td colspan="8" class="empty"><strong>No prospects match these filters.</strong><br>Try clearing filters, or run a search in “Find &amp; schedule”.</td></tr>';
    $('pageInfo').textContent = `Page ${page} of ${pages}`;
    $('prevBtn').disabled = page <= 1;
    $('nextBtn').disabled = page >= pages;
  }

  $('rows').addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-status]');
    if (!sel) return;
    sel.disabled = true;
    try {
      await api(`/${sel.dataset.status}/status`, { method: 'PATCH', body: JSON.stringify({ leadStatus: sel.value }) });
      toast('Status saved');
    } catch (err) { msg(err.message, 'error'); }
    finally { sel.disabled = false; }
  });

  $('rows').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id = btn.dataset.id, action = btn.dataset.action;
    btn.disabled = true;
    try {
      if (action === 'check') {
        const r = await api(`/${id}/check-website`, { method: 'POST', body: '{}' });
        toast(`Site checked: ${WEBSITE_LABEL[r.item.websiteStatus] || r.item.websiteStatus}. Score ${r.item.score}.`);
        await loadList(false);
      } else if (action === 'promote') {
        const r = await api(`/${id}/promote`, { method: 'POST', body: '{}' });
        toast(r.message);
        await Promise.all([loadList(false), loadStats()]);
      } else if (action === 'outreach') {
        await openOutreach(id);
      }
    } catch (err) { msg(err.message, 'error'); }
    finally { btn.disabled = false; }
  });

  $('applyBtn').onclick = () => loadList(true).catch((e) => msg(e.message, 'error'));
  $('clearBtn').onclick = () => {
    ['q', 'industry', 'leadType', 'websiteStatus', 'leadStatus', 'minScore', 'contact'].forEach((id) => { $(id).value = ''; });
    $('sort').value = 'score';
    loadList(true).catch((e) => msg(e.message, 'error'));
  };
  $('q').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('applyBtn').click(); });
  $('prevBtn').onclick = () => { if (page > 1) { page--; loadList(false).catch((e) => msg(e.message, 'error')); } };
  $('nextBtn').onclick = () => { if (page < pages) { page++; loadList(false).catch((e) => msg(e.message, 'error')); } };
  $('refreshBtn').onclick = () => refreshAll();
  $('exportBtn').onclick = () => {
    const p = filterParams();
    window.location.href = `${API}/export.csv?${p.toString()}`;
    toast('Download started. Open the CSV in Excel or Google Sheets.');
  };

  /* ---------- Outreach modal ---------- */
  function copyBlock(text, label) {
    return `<button class="btn small" type="button" data-copy="${esc(text)}">Copy ${esc(label)}</button>`;
  }
  async function openOutreach(id) {
    const { outreach: o } = await api(`/${id}/outreach`);
    const waBtn = o.whatsapp.link ? `<a class="btn small" target="_blank" rel="noopener noreferrer" href="${esc(o.whatsapp.link)}">Open WhatsApp</a>` : '<span class="muted">No published WhatsApp number. Use phone or email.</span>';
    const mailBtn = o.email.to ? `<a class="btn small" href="mailto:${esc(o.email.to)}?subject=${encodeURIComponent(o.email.subject)}&body=${encodeURIComponent(o.email.body)}">Open email</a>` : '<span class="muted">No public email listed.</span>';
    const liBtn = o.linkedin.link ? `<a class="btn small" target="_blank" rel="noopener noreferrer" href="${esc(o.linkedin.link)}">Open LinkedIn page</a>` : '';
    $('modalBody').innerHTML = `
      <div class="draft"><h3>Email</h3><div class="muted">Subject</div><pre>${esc(o.email.subject)}</pre>
        <pre>${esc(o.email.body)}</pre><div class="row">${copyBlock(o.email.subject + '\n\n' + o.email.body, 'email')}${mailBtn}</div></div>
      <div class="draft"><h3>WhatsApp</h3><pre>${esc(o.whatsapp.text)}</pre><div class="row">${copyBlock(o.whatsapp.text, 'message')}${waBtn}</div></div>
      <div class="draft"><h3>LinkedIn</h3><div class="muted">Connection request</div><pre>${esc(o.linkedin.connectionNote)}</pre>
        <div class="muted">Follow-up after they accept</div><pre>${esc(o.linkedin.followUp)}</pre>
        <div class="row">${copyBlock(o.linkedin.connectionNote, 'connection note')}${copyBlock(o.linkedin.followUp, 'follow-up')}${liBtn}</div>
        ${o.linkedin.link ? '' : '<p class="note">No LinkedIn page was listed for this business, so search for it yourself.</p>'}</div>
      <p class="note">${esc(o.guardrails)}</p>`;
    $('modal').classList.remove('hidden');
    $('closeModal').focus();
  }
  $('modalBody').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copy); toast('Copied'); }
    catch { toast('Copy failed. Select the text and copy it manually.'); }
  });
  $('closeModal').onclick = () => $('modal').classList.add('hidden');
  $('modal').addEventListener('click', (e) => { if (e.target.id === 'modal') $('modal').classList.add('hidden'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('modal').classList.add('hidden'); });

  /* ---------- Find & schedule ---------- */
  $('searchBtn').onclick = async () => {
    const city = $('sCity').value.trim();
    if (!city) return msg('Enter a city.', 'error');
    $('searchBtn').disabled = true; $('searchBtn').textContent = 'Searching…';
    try {
      const r = await api('/search', { method: 'POST', body: JSON.stringify({ city, category: $('sCategory').value }) });
      msg(`${r.message} ${r.note || ''}`.trim(), 'ok');
      await Promise.all([loadStats(), loadList(true), loadRuns()]);
    } catch (err) { msg(err.message, 'error'); await loadRuns().catch(() => {}); }
    finally { $('searchBtn').disabled = false; $('searchBtn').textContent = 'Search now'; }
  };

  function renderConfig() {
    const c = config.config;
    $('cEnabled').checked = !!c.enabled;
    $('cTarget').value = c.dailyTarget;
    $('cMin').value = c.minScore;
    $('cCities').value = (c.cities || []).join(', ');
    $('cCats').innerHTML = categories.map((cat) => `<label class="check" style="font-weight:500"><input type="checkbox" value="${esc(cat.key)}" ${c.categories.includes(cat.key) ? 'checked' : ''}> ${esc(cat.label)}</label>`).join('');
    $('cfgNote').textContent = config.automaticScheduler
      ? 'Automatic runs are on (DISCOVERY_AUTO=true). They only run while the server process is awake.'
      : 'Automatic runs need DISCOVERY_AUTO=true on the server. Until then, use “Run daily discovery now”.';
  }
  async function loadConfig() { config = await api('/config'); categories = config.categories; initFilters(); renderConfig(); }

  $('saveCfgBtn').onclick = async () => {
    const cats = [...$('cCats').querySelectorAll('input:checked')].map((i) => i.value);
    try {
      const body = { enabled: $('cEnabled').checked, dailyTarget: Number($('cTarget').value), minScore: Number($('cMin').value), cities: $('cCities').value, categories: cats };
      const r = await api('/config', { method: 'PUT', body: JSON.stringify(body) });
      config.config = r.config; msg('Settings saved.', 'ok');
    } catch (err) { msg(err.message, 'error'); }
  };

  $('runDailyBtn').onclick = async () => {
    $('runDailyBtn').disabled = true; $('runDailyBtn').textContent = 'Running… this can take a few minutes';
    try {
      const r = await api('/run-daily', { method: 'POST', body: '{}' });
      if (r.skipped) msg(r.reason, 'info');
      else msg(`Added ${r.addedThisRun} new prospects this run. Today: ${r.todayNew} of ${r.target}. ${r.note}`, r.todayNew >= r.target ? 'ok' : 'info');
      await Promise.all([loadStats(), loadList(true), loadRuns()]);
    } catch (err) { msg(err.message, 'error'); }
    finally { $('runDailyBtn').disabled = false; $('runDailyBtn').textContent = 'Run daily discovery now'; }
  };

  async function loadRuns() {
    const { items } = await api('/runs');
    $('runs').innerHTML = items.length ? items.map((r) => `<tr>
      <td>${fmtDate(r.startedAt)}</td><td>${esc(r.trigger)}</td><td>${esc(r.city)}</td><td>${esc(catLabel(r.category))}</td>
      <td><span class="pill ${r.status === 'success' ? 'good' : r.status === 'failed' ? 'bad' : 'warn'}">${esc(r.status)}</span></td>
      <td>${num(r.found)}</td><td>${num(r.added)}</td><td>${num(r.duplicates)}</td><td class="muted">${esc(r.error || '')}</td></tr>`).join('')
      : '<tr><td colspan="9" class="empty">No runs yet.</td></tr>';
  }

  /* ---------- API manager ---------- */
  async function loadProviders() {
    const { items, attribution } = await api('/providers');
    const conn = (p) => ({ connected: '<span class="pill good">Connected</span>', error: `<span class="pill bad">Error</span><div class="muted">${esc(p.lastError)}</div>`, not_tested: '<span class="pill gray">Not tested</span>' })[p.connection];
    $('providers').innerHTML = items.map((p) => {
      const toggleable = !p.evaluated;
      const enabledCell = p.evaluated ? '<span class="muted">Not available</span>'
        : `<label class="check"><input type="checkbox" data-toggle="${esc(p.id)}" ${p.enabled ? 'checked' : ''}${p.id === 'google_places' && !p.keyConfigured ? ' disabled' : ''}> ${p.enabled ? 'On' : 'Off'}</label>`;
      const testCell = p.id === 'wikidata' || p.id === 'local_rules' ? '<span class="muted">—</span>' : `<button class="btn small" type="button" data-test="${esc(p.id)}">Test connection</button>`;
      const keyCell = p.keyConfigured === null ? esc(p.key) : (p.keyConfigured ? '<span class="pill good">Set on server</span>' : `<span class="pill gray">Not set</span><div class="muted">${esc(p.key)}</div>`);
      return `<tr><td><strong>${esc(p.name)}</strong>${p.core ? '<div><span class="pill">Core</span></div>' : p.optional ? '<div><span class="pill gray">Optional</span></div>' : ''}</td>
        <td>${esc(p.purpose)}</td><td>${esc(p.cost)}</td><td>${keyCell}</td><td class="muted" style="max-width:300px">${esc(p.limits)}</td>
        <td>${p.evaluated || p.id === 'local_rules' ? '<span class="pill gray">n/a</span>' : conn(p)}${p.lastTestAt ? `<div class="muted">Tested ${fmtDate(p.lastTestAt)}</div>` : ''}${p.lastSuccessAt ? `<div class="muted">Last success ${fmtDate(p.lastSuccessAt)}</div>` : ''}</td>
        <td>${enabledCell}</td><td>${toggleable ? testCell : ''}</td></tr>`;
    }).join('') + `<tr><td colspan="8" class="note">${esc(attribution)}</td></tr>`;
  }
  $('providers').addEventListener('change', async (e) => {
    const box = e.target.closest('[data-toggle]');
    if (!box) return;
    box.disabled = true;
    try {
      await api(`/providers/${box.dataset.toggle}`, { method: 'PATCH', body: JSON.stringify({ enabled: box.checked }) });
      msg('Provider setting saved.', 'ok'); await loadProviders();
    } catch (err) { msg(err.message, 'error'); box.checked = !box.checked; box.disabled = false; }
  });
  $('providers').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-test]');
    if (!b) return;
    b.disabled = true; b.textContent = 'Testing…';
    try {
      const r = await api(`/providers/${b.dataset.test}/test`, { method: 'POST', body: '{}' });
      msg(r.message, r.ok ? 'ok' : 'error');
    } catch (err) { msg(err.message, 'error'); }
    finally { await loadProviders().catch(() => {}); }
  });

  /* ---------- Tabs ---------- */
  document.querySelectorAll('[data-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('[data-tab]').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
      ['leads', 'search', 'apis'].forEach((name) => $('panel-' + name).classList.toggle('hidden', name !== tab.dataset.tab));
      if (tab.dataset.tab === 'search') { loadConfig().then(loadRuns).catch((e) => msg(e.message, 'error')); }
      if (tab.dataset.tab === 'apis') loadProviders().catch((e) => msg(e.message, 'error'));
    });
  });

  async function refreshAll() {
    try { await Promise.all([loadStats(), loadList(true)]); msg('Updated.', 'ok'); }
    catch (err) { msg(err.message, 'error'); }
  }

  (async () => {
    try {
      await loadConfig();
      await Promise.all([loadStats(), loadList(true)]);
    } catch (err) {
      msg(err.message, 'error');
    }
  })();
})();
