/* ============================================================
   MutuaLink · core front-end script (vanilla JS, no dependencies)
   - formatting helpers, status badges, validation rules
   - session guard  (prototype: localStorage · PHP build: $_SESSION)
   - staff sidebar/topbar + member portal shell rendering
   - CSV export, toasts, small DOM helpers
   ============================================================ */
(function (global) {
  'use strict';
  const ML = {};
  ML.APP = 'MutuaLink';
  ML.ORG = 'Kazama Grameen Inc. Mutual Benefit Association';
  ML.ORG_SHORT = 'KGI-MBA';

  /* ---------- Dates & numbers ---------- */
  const pad = (n, w) => String(n).padStart(w || 2, '0');
  ML.pad = pad;
  ML.toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  ML.today = () => ML.toISO(new Date());
  ML.parseDate = (v) => {
    if (!v) return null;
    if (v instanceof Date) return v;
    const s = String(v);
    const d = new Date(s.length === 10 ? s + 'T00:00:00' : s);
    return isNaN(d.getTime()) ? null : d;
  };
  ML.addDays = (d, n) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
  ML.addMonths = (d, n) => { const r = new Date(d); r.setMonth(r.getMonth() + n); return r; };
  ML.daysBetween = (a, b) => Math.round((ML.parseDate(b) - ML.parseDate(a)) / 86400000);
  ML.age = (iso) => {
    const b = ML.parseDate(iso); if (!b) return NaN;
    const t = new Date(); let a = t.getFullYear() - b.getFullYear();
    const m = t.getMonth() - b.getMonth();
    if (m < 0 || (m === 0 && t.getDate() < b.getDate())) a--;
    return a;
  };
  ML.n = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
  ML.round2 = (v) => Math.round((ML.n(v) + Number.EPSILON) * 100) / 100;
  ML.money = (v) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 2 }).format(ML.n(v));
  ML.amount = (v) => ML.n(v).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  ML.fmtDate = (v) => { const d = ML.parseDate(v); return d ? d.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '—'; };
  ML.fmtDateTime = (v) => { const d = ML.parseDate(v); return d ? d.toLocaleString('en-PH', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'; };
  ML.esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  ML.qs = (k) => new URLSearchParams(global.location ? global.location.search : '').get(k) || '';
  ML.fullName = (p) => [p.firstName, p.middleName ? p.middleName.charAt(0) + '.' : '', p.lastName, p.suffix || ''].filter(Boolean).join(' ');
  ML.ref = (prefix) => { const d = new Date(); return `${prefix}-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`; };
  ML.maskEmail = (e) => (e ? e.replace(/^(.).*(@.*)$/, '$1•••$2') : 'your registered contact');
  ML.dueText = (iso) => {
    if (!iso) return '';
    const d = ML.daysBetween(ML.today(), iso);
    return d < 0 ? `${Math.abs(d)} day(s) overdue` : d === 0 ? 'due today' : `in ${d} day(s)`;
  };
  ML.dueClass = (iso) => { if (!iso) return ''; const d = ML.daysBetween(ML.today(), iso); return d < 0 ? 'text-danger' : d <= 7 ? 'text-warn' : ''; };

  /* ---------- Statuses & reference data ---------- */
  ML.STATUS_LABELS = {
    submitted: 'Submitted', under_review: 'Under Review', incomplete: 'Incomplete', correction_requested: 'Correction Requested',
    approved: 'Approved', rejected: 'Rejected', active: 'Active', fully_paid: 'Fully Paid', overdue: 'Overdue', pending: 'Pending',
    partial: 'Partial', paid: 'Paid', inactive: 'Inactive', lapsed: 'Lapsed', verified: 'Verified', needs_reupload: 'Needs re-upload', deactivated: 'Deactivated',
  };
  ML.APPLICATION_STATUSES = ['submitted', 'under_review', 'incomplete', 'correction_requested', 'approved', 'rejected'];
  ML.LOAN_STATUSES = ['active', 'overdue', 'fully_paid'];
  ML.statusLabel = (s) => ML.STATUS_LABELS[s] || String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  ML.badge = (s, cls) => `<span class="badge badge--${ML.esc(s)}${cls ? ' ' + cls : ''}">${ML.esc(ML.statusLabel(s))}</span>`;
  ML.CIVIL_STATUSES = ['Single', 'Married', 'Widowed', 'Separated', 'Annulled'];
  ML.GENDERS = ['Female', 'Male'];
  ML.RELATIONSHIPS = ['Spouse', 'Child', 'Parent', 'Sibling', 'Grandchild', 'Other'];
  ML.REQUIRED_DOCUMENTS = [
    { type: 'gov_id', label: 'Valid Government-issued ID', required: () => true, hint: 'PhilSys, UMID, Passport, Driver\'s License, etc.' },
    { type: 'birth_cert', label: 'PSA Birth Certificate', required: () => true, hint: 'PSA-issued copy of the applicant\'s birth certificate' },
    { type: 'marriage_cert', label: 'PSA Marriage Certificate', required: (cs) => cs === 'Married', hint: 'Required for married applicants' },
    { type: 'proof_income', label: 'Proof of Income / Livelihood', required: () => false, hint: 'Optional: payslip, barangay certificate, or business permit' },
    { type: 'photo', label: '1x1 or 2x2 ID Photo', required: () => true, hint: 'Recent photo with white background' },
  ];

  /* ---------- DOM helpers ---------- */
  ML.$ = (sel, root) => (root || document).querySelector(sel);
  ML.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  ML.html = (el, html) => { const node = typeof el === 'string' ? ML.$(el) : el; if (node) node.innerHTML = html; return node; };
  ML.text = (el, text) => { const node = typeof el === 'string' ? ML.$(el) : el; if (node) node.textContent = text; return node; };
  ML.options = (items, value, placeholder) =>
    (placeholder !== undefined ? `<option value="">${ML.esc(placeholder)}</option>` : '') +
    items.map((it) => {
      const v = typeof it === 'string' ? it : it.value;
      const l = typeof it === 'string' ? it : it.label;
      return `<option value="${ML.esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${ML.esc(l)}</option>`;
    }).join('');
  ML.formData = (form) => { const o = {}; new FormData(form).forEach((v, k) => { o[k] = typeof v === 'string' ? v.trim() : v; }); return o; };
  ML.emptyRow = (cols, text) => `<tr><td colspan="${cols}" class="table__empty">${ML.esc(text || 'No records found.')}</td></tr>`;
  ML.dl = (items, cols) => `<dl class="dl dl--${cols || 2}">${items.map((i) => `<div><dt>${ML.esc(i[0])}</dt><dd>${i[1] === undefined || i[1] === null || i[1] === '' ? '—' : i[1]}</dd></div>`).join('')}</dl>`;
  ML.timeline = (items) => items.length
    ? `<ol class="timeline">${items.map((h) => `<li><div class="timeline__head">${ML.badge(h.toStatus)}<span class="text-muted text-xs">${ML.fmtDateTime(h.changedAt)}</span></div>${h.by ? `<p class="text-xs text-muted">by ${ML.esc(h.by)}</p>` : ''}${h.remarks ? `<p class="timeline__text">${ML.esc(h.remarks)}</p>` : ''}</li>`).join('')}</ol>`
    : '<div class="empty">No history yet.</div>';
  ML.stat = (label, value, hint, href, tone) => {
    const inner = `<p class="stat__label">${ML.esc(label)}</p><p class="stat__value">${value}</p>${hint ? `<p class="stat__hint">${ML.esc(hint)}</p>` : ''}`;
    const cls = `stat${tone ? ' stat--' + tone : ''}`;
    return href ? `<a class="${cls}" href="${href}">${inner}</a>` : `<div class="${cls}">${inner}</div>`;
  };
  ML.alert = (kind, html) => `<div class="alert alert--${kind}">${html}</div>`;
  ML.errorList = (errors) => ML.alert('error', `<p><strong>Please correct the following before continuing:</strong></p><ul>${errors.map((e) => `<li>${ML.esc(e)}</li>`).join('')}</ul>`);
  ML.toast = (msg, kind) => {
    let host = ML.$('#toasts');
    if (!host) { host = document.createElement('div'); host.id = 'toasts'; host.className = 'toasts'; document.body.appendChild(host); }
    const t = document.createElement('div'); t.className = `toast toast--${kind || 'info'}`; t.textContent = msg; host.appendChild(t);
    setTimeout(() => { t.classList.add('is-leaving'); setTimeout(() => t.remove(), 300); }, 3500);
  };
  ML.setParams = (obj) => { const sp = new URLSearchParams(); Object.keys(obj).forEach((k) => { if (obj[k]) sp.set(k, obj[k]); }); history.replaceState(null, '', location.pathname + (sp.toString() ? '?' + sp : '')); };
  ML.fillForm = (form, values) => Object.keys(values).forEach((k) => { if (form.elements[k] && values[k] !== undefined) form.elements[k].value = values[k]; });

  /* ---------- Validation rules (mirrors server-side rules) ---------- */
  ML.v = {
    required: (v) => String(v === null || v === undefined ? '' : v).trim().length > 0,
    email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim()),
    mobile: (v) => /^09\d{9}$/.test(String(v).trim()),
    date: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !!ML.parseDate(v),
    pastDate: (v) => ML.v.date(v) && v <= ML.today(),
    minLen: (v, n) => String(v === null || v === undefined ? '' : v).length >= n,
  };

  /* ---------- Session guard ----------
     Prototype: localStorage.  PHP build: replace with session_start() + $_SESSION['user'] checks
     at the top of every page (see README.md). */
  const SKEY = 'mutualink_session';
  ML.session = {
    get() { try { return JSON.parse(localStorage.getItem(SKEY)); } catch (e) { return null; } },
    set(u) { localStorage.setItem(SKEY, JSON.stringify(u)); },
    clear() { localStorage.removeItem(SKEY); },
    isStaff(role) { return role === 'admin' || role === 'staff'; },
    homeFor(role) { return ML.session.isStaff(role) ? 'dashboard.html' : 'portal.html'; },
    login(identifier, password) {
      const db = ML.db.get();
      const id = String(identifier || '').trim().toLowerCase();
      const user = db.users.find((u) => u.username.toLowerCase() === id || (u.employeeId || '').toLowerCase() === id);
      if (!user || user.password !== password) {
        ML.db.audit(null, 'LOGIN_FAILED', 'user', identifier, { reason: 'invalid_credentials' }); ML.db.save();
        return { error: 'Invalid employee ID / username or password.' };
      }
      if (!user.isActive) return { error: 'This account has been deactivated. Please contact the system administrator.' };
      user.lastLoginAt = new Date().toISOString();
      ML.db.audit(user, 'LOGIN', 'user', user.id, { role: user.role }); ML.db.save();
      const s = { id: user.id, username: user.username, role: user.role, fullName: user.fullName, email: user.email, branchId: user.branchId, employeeId: user.employeeId };
      ML.session.set(s);
      return { user: s };
    },
    logout() { const u = ML.session.get(); if (u) { ML.db.audit(u, 'LOGOUT', 'user', u.id); ML.db.save(); } ML.session.clear(); location.href = 'login.html'; },
    require(roles) {
      const u = ML.session.get();
      const page = (location.pathname.split('/').pop() || 'index.html') + location.search;
      if (!u) { location.replace(`login.html?next=${encodeURIComponent(page)}`); return null; }
      const live = ML.db.get().users.find((x) => x.id === u.id);
      if (!live || !live.isActive) { ML.session.clear(); location.replace('login.html'); return null; }
      if (live.role !== u.role) { u.role = live.role; ML.session.set(u); } // e.g. applicant promoted to member
      if (roles && !roles.includes(u.role)) { location.replace(ML.session.homeFor(u.role) + (roles.length === 1 && roles[0] === 'admin' ? '?denied=1' : '')); return null; }
      return u;
    },
  };

  /* ---------- Shells ---------- */
  const STAFF_NAV = [
    { href: 'dashboard.html', key: 'dashboard', label: 'Dashboard', icon: '▦' },
    { href: 'applications.html', key: 'applications', label: 'Online Applications', icon: '✎' },
    { href: 'members.html', key: 'members', label: 'Member Records', icon: '☷' },
    { href: 'loans.html', key: 'loans', label: 'Loan Monitoring', icon: '₱' },
    { href: 'search.html', key: 'search', label: 'Search & Filter', icon: '⌕' },
    { href: 'reports.html', key: 'reports', label: 'Report Generation', icon: '▤' },
  ];
  const PORTAL_NAV = [
    { href: 'portal.html', key: 'portal', label: 'Overview' },
    { href: 'portal-application.html', key: 'application', label: 'My Application' },
    { href: 'portal-loans.html', key: 'loans', label: 'My Loans' },
  ];
  ML.logoHTML = (dark, href) => `<a class="logo${dark ? ' logo--dark' : ''}" href="${href || 'index.html'}"><span class="logo__mark">+</span><span><span class="logo__name">${ML.APP}</span><span class="logo__sub">${ML.ORG_SHORT}</span></span></a>`;

  ML.renderShell = function (opts) {
    opts = opts || {};
    const user = ML.session.require(opts.roles || ['admin', 'staff']);
    if (!user) return null;
    const nav = STAFF_NAV.slice();
    if (user.role === 'admin') nav.push({ href: 'security.html', key: 'security', label: 'System Security', icon: '⛨' });
    ML.html('#sidebar', `
      <div class="sidebar__brand">${ML.logoHTML(true, 'dashboard.html')}</div>
      <nav class="sidebar__nav"><p class="sidebar__section">Modules</p>
        ${nav.map((n) => `<a class="nav-link${n.key === opts.active ? ' is-active' : ''}" href="${n.href}"><span class="nav-link__icon" aria-hidden="true">${n.icon}</span>${n.label}</a>`).join('')}
      </nav>
      <div class="sidebar__user"><strong>${ML.esc(user.fullName)}</strong>${user.role === 'admin' ? 'System Administrator' : 'Operations Staff'}${user.employeeId ? ' · ' + ML.esc(user.employeeId) : ''}</div>`);
    ML.html('#topbar', `
      <div class="topbar__inner">
        <button class="btn btn--secondary btn--sm menu-toggle" id="menuToggle" type="button" aria-label="Toggle navigation">☰</button>
        <form class="search" action="search.html" method="get" role="search">
          <span class="search__icon" aria-hidden="true">⌕</span>
          <input type="search" name="q" value="${ML.esc(opts.q || '')}" placeholder="Global search: applicant name, member ID, application reference no., loan no…" aria-label="Global search">
        </form>
        <div class="flex">
          <span class="text-sm text-muted hide-sm">Signed in as <strong>${ML.esc(user.username)}</strong></span>
          <button class="btn btn--secondary btn--sm" id="logoutBtn" type="button">Sign out</button>
        </div>
      </div>`);
    const toggle = ML.$('#menuToggle'); if (toggle) toggle.addEventListener('click', () => ML.$('#sidebar').classList.toggle('is-open'));
    const out = ML.$('#logoutBtn'); if (out) out.addEventListener('click', ML.session.logout);
    document.title = `${opts.title ? opts.title + ' · ' : ''}${ML.APP}`;
    return user;
  };

  ML.renderPortalShell = function (opts) {
    opts = opts || {};
    const user = ML.session.require(['member', 'applicant']);
    if (!user) return null;
    ML.html('#portalHeader', `
      <div class="portal-header__inner">
        ${ML.logoHTML(false, 'portal.html')}
        <nav class="portal-nav">${PORTAL_NAV.map((n) => `<a href="${n.href}"${n.key === opts.active ? ' class="is-active"' : ''}>${n.label}</a>`).join('')}</nav>
        <div class="flex"><span class="text-sm text-muted">${ML.esc(user.fullName)} · ${user.role === 'member' ? 'Member' : 'Applicant'}</span><button class="btn btn--secondary btn--sm" id="logoutBtn" type="button">Sign out</button></div>
      </div>`);
    const out = ML.$('#logoutBtn'); if (out) out.addEventListener('click', ML.session.logout);
    document.title = `${opts.title ? opts.title + ' · ' : ''}${ML.APP} Member Portal`;
    return user;
  };

  /* ---------- CSV export (Excel-compatible) ---------- */
  ML.csvLine = (cells) => cells.map((c) => `"${String(c === null || c === undefined ? '' : c).replace(/"/g, '""')}"`).join(',');
  ML.downloadCsv = (filename, lines) => {
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  /* ---------- Global behaviours ---------- */
  if (global.document) {
    document.addEventListener('click', (e) => {
      const t = e.target.closest('[data-reset-demo]');
      if (t) { e.preventDefault(); if (confirm('Reset all demo data to its initial state?')) { ML.db.reset(); ML.session.clear(); location.href = 'login.html'; } }
      const p = e.target.closest('[data-print]');
      if (p) { e.preventDefault(); window.print(); }
    });
  }

  global.ML = ML;
})(typeof window !== 'undefined' ? window : globalThis);
