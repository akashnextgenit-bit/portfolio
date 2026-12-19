import { api, origin } from './api.js';
import { initForms, wire } from './forms.js';
const $ = id => document.getElementById(id);
const el = (tag, text, props) => Object.assign(document.createElement(tag), text ? { textContent: text } : {}, props);
const header = document.querySelector('.top'), menu = $('menu'), nav = $('nav'), line = document.querySelector('.timeline-line');
const toggle = open => { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); };
menu.addEventListener('click', () => toggle(!nav.classList.contains('open')));
nav.addEventListener('click', e => e.target.closest('a') && toggle(false));
addEventListener('keydown', e => {
  if (e.key !== 'Tab' || !nav.classList.contains('open') || getComputedStyle(menu).display === 'none') return;
  const f = [menu, ...nav.querySelectorAll('a')], i = f.indexOf(document.activeElement);
  if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && (i < 0 || i === f.length - 1)) { e.preventDefault(); menu.focus(); }
});
addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { toggle(false); menu.focus(); } });
const onScroll = () => {
  header.classList.toggle('scrolled', scrollY > 8);
  const r = line.parentElement.getBoundingClientRect();
  line.style.setProperty('--progress', Math.min(1, Math.max(0, (innerHeight * .75 - r.top) / r.height)));
};
addEventListener('scroll', onScroll, { passive: true }); onScroll();
document.querySelectorAll('[data-subject]').forEach(a => a.addEventListener('click', () => { const sel = $('service'); if (sel) sel.value = a.dataset.subject; }));
initForms();

const safe = url => { try { const u = new URL(url, origin); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
function card(item, title, text, kind) {
  const c = el('article', '', { className: 'card' });
  const img = item.image?.url || item.featuredImage?.url;
  if (img && safe(img)) c.append(el('img', '', { src: safe(img), alt: item.image?.alt || item.featuredImage?.alt || '', loading: 'lazy', onerror() { this.remove(); } }));
  c.append(el('h3', title), el('p', text));
  if (kind) { const b = el('button', 'Read more', { type: 'button', className: 'btn ghost' }); b.onclick = () => detail(kind, item.slug); c.append(b); }
  return c;
}
async function detail(kind, slug) {
  const box = $('detail'); $('detail-title').textContent = 'Loading…'; $('detail-body').replaceChildren(); box.showModal();
  try {
    const { item } = await api(`/${kind}/${encodeURIComponent(slug)}`);
    $('detail-title').textContent = item.title; $('detail-body').textContent = item.content || item.summary || item.excerpt || '';
    for (const [url, label] of [[item.liveUrl, 'Live site'], [item.githubUrl, 'Source code']]) if (url && safe(url)) $('detail-body').append(el('p'), el('a', label, { href: safe(url), target: '_blank', rel: 'noopener noreferrer' }));
  } catch (e) { $('detail-title').textContent = 'Could not load this page'; $('detail-body').textContent = 'Close this window and try again.'; }
}
const names = [...document.querySelectorAll('#project-list h3')].map(h => h.textContent.toLowerCase().replace(/\s/g, ''));
api('/projects').then(({ items = [] }) => items.filter(p => !names.includes(p.title.toLowerCase().replace(/\s/g, ''))).forEach(p =>
  $('project-list').append(card(p, p.title, [p.status === 'in_progress' ? 'In development.' : '', p.summary, (p.technologies || []).join(', ')].filter(Boolean).join(' '), 'projects')))).catch(() => {});
api('/posts').then(({ items = [] }) => { $('blog').hidden = !items.length; items.forEach(p => $('post-list').append(card(p, p.title, p.excerpt || '', 'posts'))); }).catch(() => {});

let jobId;
const form = $('apply');
wire(form, () => { const body = new FormData(form); if (!body.get('coverLetter')) body.delete('coverLetter'); return api(`/jobs/${jobId}/applications`, { method: 'POST', body, timeout: 60000 }); });
function loadJobs() {
  const status = $('jobs-status'); status.textContent = 'Loading open roles…';
  api('/jobs').then(({ items = [] }) => {
    status.textContent = items.length ? '' : 'There are no open roles right now.';
    items.forEach(j => {
      const c = card(j, j.title, [j.location, j.employmentType].filter(Boolean).join(', '));
      const b = el('button', 'Apply', { type: 'button', className: 'btn' });
      b.onclick = () => { jobId = j._id || j.id; form.hidden = false; $('apply-title').textContent = `Apply: ${j.title}`; $('a-name').focus(); };
      c.append(el('p', j.description, { style: 'white-space:pre-wrap' }), b); $('job-list').append(c);
    });
  }).catch(() => { status.textContent = 'Open roles could not be loaded. '; const b = el('button', 'Try again', { type: 'button', className: 'btn ghost' }); b.onclick = loadJobs; status.append(b); });
}
loadJobs();

const pause = $('pause-motion');
pause?.addEventListener('click', () => {
  const on = pause.getAttribute('aria-pressed') !== 'true';
  pause.setAttribute('aria-pressed', on); pause.textContent = on ? 'Play animation' : 'Pause animation';
  $('hero').classList.toggle('paused', on);
});

// Navbar: highlight the link for the section currently in view (aria-current, styled in site.css).
// Only in-page anchors take part in section tracking; external pages such as /admin-portal must not be passed to querySelector.
const sectionLinks = [...nav.querySelectorAll('a.nav-link')].filter(a => (a.getAttribute('href') || '').startsWith('#'));
const linkTargets = sectionLinks.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);
if (linkTargets.length && 'IntersectionObserver' in window) {
  const setCurrent = id => sectionLinks.forEach(a => (a.getAttribute('href') === '#' + id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  const spy = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) setCurrent(e.target.id); }), { rootMargin: '-45% 0px -50% 0px' });
  linkTargets.forEach(t => spy.observe(t));
}


// Development process: the rocket travels the route and each stage lights up as it is reached.
const flow = document.querySelector('.process-live .flow');
if (flow) {
  const line = flow.querySelector('.flow-line'), rocket = flow.querySelector('.flow-rocket');
  const nodes = [...flow.querySelectorAll('.flow-node')], steps = [...document.querySelectorAll('#process .timeline li')];
  const total = line.getTotalLength();
  const at = len => line.getPointAtLength(len);
  // Route length at which each stage sits (nearest sampled point on the path).
  const stops = nodes.map(n => {
    const x = +n.dataset.x, y = +n.dataset.y; let best = 0, bd = Infinity;
    for (let i = 0; i <= 600; i++) { const len = total * i / 600, p = at(len), d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = len; } }
    return best;
  });
  const draw = len => {
    const p = at(len), q = at(Math.min(total, len + 2)), angle = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI + 90;
    line.style.strokeDashoffset = `${total - len}px`;
    rocket.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${angle})`);
    stops.forEach((s, i) => { const on = len >= s - 2; nodes[i].classList.toggle('is-on', on); steps[i]?.classList.toggle('is-active', on); });
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    line.style.strokeDasharray = 'none'; draw(total);
  } else {
    line.style.strokeDasharray = `${total}px`; draw(0);
    let raf = 0; const DUR = 7000;
    const play = () => {
      cancelAnimationFrame(raf); const start = performance.now();
      const tick = now => {
        const t = Math.min(1, (now - start) / DUR), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        draw(total * e); if (t < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    new IntersectionObserver(entries => entries.forEach(e => (e.isIntersecting ? play() : (cancelAnimationFrame(raf), draw(0)))), { threshold: 0.4 }).observe(flow);
  }
}
