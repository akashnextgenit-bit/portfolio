// Shared Admin Portal bar for the module pages. Loaded as an external file so the strict
// Content-Security-Policy (script-src 'self') allows it. Links are only to pages that exist.
(() => {
  'use strict';
  const LINKS = [
    ['/admin-portal/dashboard', 'Overview'],
    ['/admin/discovery', 'Client Finder'],
    ['/admin/outreach', 'Outreach'],
    ['/admin/leads', 'Leads'],
    ['/admin/clients', 'Clients'],
    ['/admin/operations', 'Projects & proposals'],
    ['/admin/reminders', 'Follow-ups'],
    ['/admin/social', 'Social media'],
    ['/admin/finance', 'Finance & reports']
  ];
  const here = location.pathname;
  const bar = document.createElement('nav');
  bar.className = 'portal-bar';
  bar.setAttribute('aria-label', 'Admin Portal');
  const brand = document.createElement('a');
  brand.className = 'pb-brand';
  brand.href = '/admin-portal/dashboard';
  brand.textContent = 'Akash NextGen IT · Admin Portal';
  const links = document.createElement('div');
  links.className = 'pb-links';
  for (const [href, text] of LINKS) {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    if (here === href) a.setAttribute('aria-current', 'page');
    links.appendChild(a);
  }
  const out = document.createElement('button');
  out.type = 'button';
  out.className = 'pb-out';
  out.textContent = 'Sign out';
  bar.append(brand, links, out);
  document.body.prepend(bar);
  out.addEventListener('click', async () => {
    try { await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' }); } catch { /* already signed out */ }
    location.replace('/admin-portal/login');
  });
})();
