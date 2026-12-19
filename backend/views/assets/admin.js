(() => {
  'use strict';

  const API = '/api/v1';
  const $ = (id) => document.getElementById(id);
  const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  const num = (n) => Number(n || 0).toLocaleString('en-IN');
  const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const LEAD_LABELS = {
    new: 'New', researched: 'Researched', contacted: 'Contacted', reply_received: 'Reply received',
    qualified: 'Qualified', interested: 'Interested', meeting_scheduled: 'Meeting scheduled',
    proposal_sent: 'Proposal sent', negotiation: 'Negotiation', won: 'Won', lost: 'Lost', not_interested: 'Not interested'
  };
  const FUNNEL = ['new', 'researched', 'contacted', 'reply_received', 'qualified', 'interested', 'meeting_scheduled', 'proposal_sent', 'negotiation', 'won'];
  const CLOSED = ['lost', 'not_interested'];
  const PROJECT_LABELS = {
    todo: 'To do', in_progress: 'In progress', done: 'Done', planning: 'Planning', design: 'Design',
    development: 'Development', testing: 'Testing', review: 'Review', deployment: 'Deployment',
    completed: 'Completed', on_hold: 'On hold'
  };

  let admin = null;
  const ON_LOGIN_PAGE = location.pathname === '/admin-portal/login' || location.pathname === '/admin';
  const DASHBOARD_URL = '/admin-portal/dashboard';
  const LOGIN_URL = '/admin-portal/login';
  let dashboard = null;
  let growthRange = 30;

  /* ---------- Helpers ---------- */

  const label = (map, key) => map[key] || String(key || 'Unknown').replace(/_/g, ' ');

  function toast(message, type = 'info') {
    const el = document.createElement('div');
    el.className = 'toast' + (type === 'error' ? ' error' : '');
    el.textContent = message;
    $('toast').appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  async function request(path, options = {}) {
    const response = await fetch(API + path, {
      ...options,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
    });
    if (response.status === 401 && !path.startsWith('/auth/login') && !ON_LOGIN_PAGE) {
      location.replace(LOGIN_URL + '?expired=1');
      throw new Error('Your session has expired. Please sign in again.');
    }
    if (!response.ok) {
      let message = response.status === 429
        ? 'Too many sign-in attempts. Please wait a few minutes and try again.'
        : 'Request failed';
      try {
        const body = await response.json();
        message = body.error?.details?.[0]?.message || body.error?.message || message;
      } catch { /* non-JSON response: keep default message */ }
      throw new Error(message);
    }
    if (response.status === 204) return null;
    return response.json();
  }

  /* ---------- Login ---------- */

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function setFieldError(input, errorEl, message) {
    errorEl.textContent = message;
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  function validateLogin(email, password) {
    const errors = {};
    if (!email) errors.email = 'Enter your email address.';
    else if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid email address, such as name@company.com.';
    if (!password) errors.password = 'Enter your password.';
    else if (password.length < 8) errors.password = 'Password must be at least 8 characters.';
    return errors;
  }

  function setLoginBusy(busy) {
    const btn = $('loginBtn');
    btn.disabled = busy;
    btn.setAttribute('aria-busy', String(busy));
    $('loginBtnText').textContent = busy ? 'Signing in…' : 'Sign in securely';
  }

  $('togglePw').addEventListener('click', () => {
    const input = $('password');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    const btn = $('togglePw');
    btn.textContent = show ? 'Hide' : 'Show';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });

  ['email', 'password'].forEach((id) => {
    $(id).addEventListener('input', () => {
      $(id).setAttribute('aria-invalid', 'false');
      $(id + 'Error').textContent = '';
      $('loginError').textContent = '';
    });
  });

  $('loginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = $('email').value.trim();
    const password = $('password').value;
    const errors = validateLogin(email, password);

    setFieldError($('email'), $('emailError'), errors.email || '');
    setFieldError($('password'), $('passwordError'), errors.password || '');
    if (errors.email) return $('email').focus();
    if (errors.password) return $('password').focus();

    $('loginError').textContent = '';
    setLoginBusy(true);
    try {
      const result = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      $('password').value = '';
      goAfterLogin();
    } catch (err) {
      $('loginError').textContent = err.message;
      $('password').select();
    } finally {
      setLoginBusy(false);
    }
  });

  function showLogin() {
    admin = null;
    closeMenus();
    $('app').classList.add('hidden');
    $('login').classList.remove('hidden');
    $('loginBtn').disabled = false;
    $('email').focus({ preventScroll: true });
  }

  function showApp(user) {
    admin = user;
    $('login').classList.add('hidden');
    $('app').classList.remove('hidden');
    const name = user.name || user.email || 'Admin';
    $('userName').textContent = name;
    $('menuName').textContent = name;
    $('menuEmail').textContent = user.email || '';
    $('menuRole').textContent = user.role || 'admin';
    $('avatar').textContent = name.trim().charAt(0).toUpperCase();
    $('today').textContent = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()) + ' · Live business data';
    loadDashboard();
  }

  // Only same-admin paths are accepted from ?next=, so the parameter cannot send users off-site.
  function safeNext() {
    const next = new URLSearchParams(location.search).get('next') || '';
    return /^\/admin(-portal)?(\/|$|\?|#)/.test(next) && !next.includes('//') && !next.includes('\\') ? next : '';
  }
  function goAfterLogin() {
    location.replace(safeNext() || DASHBOARD_URL);
  }

  $('logoutBtn').addEventListener('click', async () => {
    try { await request('/auth/logout', { method: 'POST' }); } catch { /* session already gone */ }
    location.replace(LOGIN_URL);
  });

  /* ---------- Shell: sidebar, drawer, profile menu ---------- */

  const app = $('app');
  const mobileQuery = window.matchMedia('(max-width: 960px)');

  function closeMenus() {
    app.classList.remove('nav-open');
    $('profileMenu').classList.remove('open');
    $('profileBtn').setAttribute('aria-expanded', 'false');
    $('menuBtn').setAttribute('aria-expanded', 'false');
  }

  $('sidebarToggle').addEventListener('click', () => {
    const collapsed = app.classList.toggle('collapsed');
    const btn = $('sidebarToggle');
    btn.setAttribute('aria-expanded', String(!collapsed));
    btn.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
    btn.textContent = collapsed ? '›' : '‹';
  });

  $('menuBtn').addEventListener('click', () => {
    const open = !app.classList.contains('nav-open');
    app.classList.toggle('nav-open', open);
    $('menuBtn').setAttribute('aria-expanded', String(open));
    if (open) $('sidebar').querySelector('a').focus();
  });

  $('scrim').addEventListener('click', closeMenus);

  $('profileBtn').addEventListener('click', (event) => {
    event.stopPropagation();
    const menu = $('profileMenu');
    const open = !menu.classList.contains('open');
    menu.classList.toggle('open', open);
    $('profileBtn').setAttribute('aria-expanded', String(open));
    if (open) $('logoutBtn').focus();
  });

  document.addEventListener('click', (event) => {
    if (!$('profileMenu').contains(event.target) && event.target !== $('profileBtn')) {
      $('profileMenu').classList.remove('open');
      $('profileBtn').setAttribute('aria-expanded', 'false');
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if ($('profileMenu').classList.contains('open')) {
      $('profileMenu').classList.remove('open');
      $('profileBtn').setAttribute('aria-expanded', 'false');
      $('profileBtn').focus();
    }
    if (app.classList.contains('nav-open')) {
      closeMenus();
      $('menuBtn').focus();
    }
  });

  mobileQuery.addEventListener('change', closeMenus);

  /* ---------- Dashboard rendering ---------- */

  function changeChip(change) {
    if (change === null || change === undefined) return '<span class="chg neutral">No earlier data</span>';
    const up = change >= 0;
    return `<span class="chg ${up ? 'up' : 'down'}" aria-label="${up ? 'Up' : 'Down'} ${Math.abs(change)} percent">${up ? '▲' : '▼'} ${Math.abs(change)}%</span>`;
  }

  function sparkline(values) {
    if (!values.some((v) => v > 0)) return '';
    const w = 100, h = 34, max = Math.max(1, ...values);
    const step = w / Math.max(1, values.length - 1);
    const points = values.map((v, i) => `${(i * step).toFixed(1)},${(h - 3 - (v / max) * (h - 6)).toFixed(1)}`).join(' ');
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false"><polyline fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${points}"/></svg>`;
  }

  function kpi({ label: title, icon, value, foot, spark = '' }) {
    return `<article class="card kpi">
      <div class="kpi-top"><span class="kpi-label">${title}</span><span class="kpi-icon" aria-hidden="true">${icon}</span></div>
      <div class="kpi-value">${value}</div>
      <div class="kpi-foot"><div class="kpi-note">${foot}</div>${spark}</div>
    </article>`;
  }

  function renderKpis(d) {
    const a = d.analytics;
    const L = a.leads, C = a.clients, P = a.projects, R = a.revenue;
    const leadSpark = sparkline(a.leadsDaily.map((x) => x.count));
    $('kpis').innerHTML = [
      kpi({ label: 'Total leads', icon: '◎', value: num(L.total), foot: `${num(L.newLast30)} added in last 30 days`, spark: leadSpark }),
      kpi({ label: 'New leads (30 days)', icon: '✦', value: num(L.newLast30), foot: `${changeChip(L.newChange)} <span class="muted">vs previous 30 days</span>` }),
      kpi({ label: 'Qualified leads', icon: '✓', value: num(L.qualified), foot: 'Qualified stage or later' }),
      kpi({ label: 'Conversion rate', icon: '↗', value: L.conversionRate === null ? '—' : `${L.conversionRate}%`, foot: `${num(L.won)} won of ${num(L.total)} leads` }),
      kpi({ label: 'Clients', icon: '♙', value: num(C.total), foot: `${changeChip(C.newChange)} <span class="muted">new vs previous 30 days</span>` }),
      kpi({ label: 'Total projects', icon: '▣', value: num(P.total), foot: `${num(P.completed)} completed · ${num(P.pending)} pending` }),
      kpi({ label: 'Monthly revenue', icon: '₹', value: money.format(R.thisMonth), foot: `${changeChip(R.monthChange)} <span class="muted">vs last month</span>` }),
      kpi({ label: 'Total revenue', icon: '▤', value: money.format(R.total), foot: 'All paid income recorded' })
    ].join('');
  }

  function renderGrowth() {
    const all = dashboard.analytics.leadsDaily;
    const data = all.slice(-growthRange);
    const total = data.reduce((s, d) => s + d.count, 0);
    if (total === 0) {
      $('growth').innerHTML = `<div class="empty"><strong>No new leads in the last ${growthRange} days</strong>New leads from the website, client finder and outreach will appear here.</div>`;
      return;
    }
    const max = Math.max(1, ...data.map((d) => d.count));
    const bars = data.map((d) => {
      const h = d.count === 0 ? 3 : Math.max(6, Math.round((d.count / max) * 200));
      const dateLabel = new Date(d.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      return `<div class="bar${d.count === 0 ? ' zero' : ''}" style="height:${h}px" title="${dateLabel}: ${d.count} ${d.count === 1 ? 'lead' : 'leads'}" role="presentation"></div>`;
    }).join('');
    const first = new Date(data[0].date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    const last = new Date(data[data.length - 1].date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    $('growth').innerHTML = `<div class="bars" role="img" aria-label="Lead growth: ${num(total)} new leads in the last ${growthRange} days">${bars}</div>
      <div class="axis"><span>${first}</span><span>${last}</span></div>
      <p class="note-line">${num(total)} new leads in the last ${growthRange} days</p>`;
  }

  function renderFunnel() {
    const counts = new Map(dashboard.analytics.leadStatus.map((r) => [r.status, r.count]));
    const total = dashboard.analytics.leads.total;
    if (total === 0) {
      $('funnel').innerHTML = '<div class="empty"><strong>No leads yet</strong>Leads will move through the pipeline stages shown here.</div>';
      return;
    }
    const rows = FUNNEL.map((status) => {
      const count = counts.get(status) || 0;
      const pct = Math.round((count / total) * 100);
      return `<div class="funnel-row"><span>${escapeHtml(label(LEAD_LABELS, status))}</span><div class="track" aria-hidden="true"><div class="fill${status === 'won' ? ' gold' : ''}" style="width:${pct}%"></div></div><strong>${num(count)}</strong></div>`;
    }).join('');
    const closed = CLOSED.reduce((s, k) => s + (counts.get(k) || 0), 0);
    $('funnel').innerHTML = `<div class="funnel">${rows}</div><p class="note-line">${num(closed)} lost or not interested</p>`;
  }

  function renderProjectStatus() {
    const rows = dashboard.analytics.projectStatus.slice().sort((a, b) => b.count - a.count);
    const total = rows.reduce((s, r) => s + r.count, 0);
    if (total === 0) {
      $('projectStatus').innerHTML = '<div class="empty"><strong>No business projects yet</strong>Projects added under Projects &amp; proposals will show their stages here.</div>';
      return;
    }
    $('projectStatus').innerHTML = `<div class="funnel">${rows.map((r) => {
      const pct = Math.round((r.count / total) * 100);
      return `<div class="funnel-row"><span>${escapeHtml(label(PROJECT_LABELS, r.status))}</span><div class="track" aria-hidden="true"><div class="fill" style="width:${pct}%"></div></div><strong>${num(r.count)}</strong></div>`;
    }).join('')}</div>`;
  }

  function renderRecent(rows) {
    $('recentRows').innerHTML = rows?.length
      ? rows.map((x) => {
          const status = x.status || 'new';
          const cls = status === 'completed' ? 'completed' : status === 'in_progress' ? 'in-progress' : 'new';
          return `<tr>
            <td><strong>${escapeHtml(x.name || 'Unknown')}</strong><br><span class="muted">${escapeHtml(x.email || '')}</span></td>
            <td>${escapeHtml(x.subject || '—')}</td>
            <td><span class="pill ${cls}">${escapeHtml(status.replace(/_/g, ' '))}</span></td>
            <td>${x.createdAt ? new Date(x.createdAt).toLocaleDateString('en-IN') : '—'}</td>
          </tr>`;
        }).join('')
      : '<tr><td colspan="4"><div class="empty"><strong>No enquiries yet</strong>Website enquiries will appear here.</div></td></tr>';
  }

  function renderError(message) {
    $('kpis').innerHTML = `<div class="card" style="grid-column:1/-1;padding:20px;color:var(--error)" role="alert">Unable to load dashboard data: ${escapeHtml(message)}</div>`;
  }

  /* ---------- Trend charts (real six-month data from the API) ---------- */
  function renderBarSeries(el, rows, valueKey, labelKey, format, emptyTitle, emptyText) {
    const total = rows.reduce((sum, r) => sum + Number(r[valueKey] || 0), 0);
    if (total === 0) {
      el.innerHTML = `<div class="empty"><strong>${escapeHtml(emptyTitle)}</strong>${escapeHtml(emptyText)}</div>`;
      return;
    }
    const max = Math.max(1, ...rows.map((r) => Number(r[valueKey] || 0)));
    const bars = rows.map((r) => {
      const v = Number(r[valueKey] || 0);
      const h = v === 0 ? 3 : Math.max(6, Math.round((v / max) * 200));
      return `<div class="bar${v === 0 ? ' zero' : ''}" style="height:${h}px" title="${escapeHtml(r[labelKey])}: ${escapeHtml(format(v))}" role="presentation"></div>`;
    }).join('');
    const axis = rows.map((r) => `<span>${escapeHtml(r[labelKey])}</span>`).join('');
    el.innerHTML = `<div class="bars" role="img" aria-label="${escapeHtml(emptyTitle)}, ${escapeHtml(format(total))} in total">${bars}</div><div class="axis">${axis}</div>`;
  }

  function renderTrends(a) {
    renderBarSeries($('revenueTrend'), a.revenueMonthly || [], 'total', 'month', (v) => money.format(v),
      'No paid income in the last six months', 'Paid income recorded under Finance & reports will appear here.');
    renderBarSeries($('clientTrend'), a.clientsMonthly || [], 'count', 'month', (v) => `${num(v)} new`,
      'No new clients in the last six months', 'Clients added to the Clients module will appear here.');
    const rows = a.serviceDistribution || [];
    const total = rows.reduce((sum, r) => sum + r.count, 0);
    if (!total) {
      $('serviceDist').innerHTML = '<div class="empty"><strong>No service requests recorded yet</strong>Leads with a required service will be grouped here.</div>';
      return;
    }
    $('serviceDist').innerHTML = `<div class="funnel">${rows.map((r) => {
      const pct = Math.round((r.count / total) * 100);
      return `<div class="funnel-row"><span title="${escapeHtml(r.service)}">${escapeHtml(r.service)}</span><div class="track" aria-hidden="true"><div class="fill" style="width:${pct}%"></div></div><strong>${num(r.count)}</strong></div>`;
    }).join('')}</div>`;
  }

  async function loadDashboard() {
    $('kpis').innerHTML = Array.from({ length: 8 }, () => '<div class="skeleton" aria-hidden="true"></div>').join('');
    try {
      dashboard = await request('/admin/dashboard');
      renderKpis(dashboard);
      renderGrowth();
      renderFunnel();
      renderProjectStatus();
      renderRecent(dashboard.recent?.enquiries || []);
      renderTrends(dashboard.analytics);
    } catch (err) {
      renderError(err.message);
      toast(err.message, 'error');
    }
  }

  document.querySelectorAll('[data-range]').forEach((btn) => {
    btn.addEventListener('click', () => {
      growthRange = Number(btn.dataset.range);
      document.querySelectorAll('[data-range]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      if (dashboard) renderGrowth();
    });
  });

  /* ---------- Boot: restore an existing session ---------- */

  // The server has already checked the session before serving this page; these checks only choose what to show.
  (async () => {
    if (new URLSearchParams(location.search).get('expired')) {
      $('loginError').textContent = 'Your session has expired. Please sign in again.';
    }
    try {
      const data = await request('/auth/me');
      if (ON_LOGIN_PAGE) { goAfterLogin(); return; }
      showApp(data.admin);
    } catch {
      if (ON_LOGIN_PAGE) showLogin();
    }
  })();
})();
