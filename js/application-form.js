/* ============================================================
   MutuaLink · Digital Membership Application (KGI-MBA Form No. 01)
   Multi-section form controller with JavaScript validation:
   missing required fields, invalid dates, beneficiary shares,
   required documents, and incomplete consent sections.
   ============================================================ */
(function (ML) {
  'use strict';
  const STEPS = ['Applicant Information', 'Branch & Membership Plans', 'Spouse & Dependents', 'Beneficiaries', 'Supporting Documents', 'Declarations & Consent', 'Review & Submit'];
  const db = ML.db.get();
  const session = ML.session.get();
  const isApplicantSession = !!session && session.role === 'applicant';
  const form = document.getElementById('applyForm');
  const lists = {
    dependents: [],
    beneficiaries: [{ name: '', relationship: 'Spouse', birthDate: '', sharePercent: 100, type: 'primary' }],
    documents: [],
  };
  let step = 0;
  const $ = (s) => form.querySelector(s);
  const val = (name) => { const el = form.elements[name]; return el ? String(el.value || '').trim() : ''; };
  const esc = ML.esc;

  /* ---------- Initial render ---------- */
  function init() {
    if (session && !isApplicantSession) {
      document.getElementById('applyWrap').innerHTML = ML.alert('warn', `You are signed in as a ${esc(session.role)}. New membership applications are submitted by applicants. Please <a href="${ML.session.homeFor(session.role)}">return to your dashboard</a> or sign out to apply on behalf of a new applicant.`);
      return;
    }
    ML.html('#stepper', STEPS.map((s, i) => `<li data-i="${i}"><span class="stepper__num">${i + 1}</span><span>${s}</span></li>`).join(''));
    $('#branchSelect').innerHTML = ML.options(db.branches.map((b) => ({ value: b.id, label: `${b.name} — ${b.address}` })), '', 'Select a branch…');
    $('#productList').innerHTML = db.products.filter((p) => p.isActive).map((p) => `
      <label class="choice"><input type="checkbox" name="productCodes" value="${p.code}">
        <span><span class="choice__title">${esc(p.name)}</span><span class="choice__meta">${p.code} · ${esc(p.category)}</span>
        <span class="choice__desc">${esc(p.description)}</span>
        <span class="choice__price">${ML.money(p.premiumAmount)} / month · Coverage ${ML.money(p.coverageAmount)}</span></span></label>`).join('');
    form.elements.gender.innerHTML = ML.options(ML.GENDERS, '', 'Select…');
    form.elements.civilStatus.innerHTML = ML.options(ML.CIVIL_STATUSES, '', 'Select…');
    form.querySelectorAll('input[type=date]').forEach((d) => { d.max = ML.today(); });
    $('#signedDate').value = ML.today();
    if (isApplicantSession) {
      form.elements.email.value = session.email || ''; form.elements.email.disabled = !!session.email;
      form.elements.signedName.value = session.fullName; $('#portalAccess').classList.add('hidden');
    }
    renderDependents(); renderBeneficiaries(); renderDocs(); show(0);

    const syncListField = (t) => {
      if (!t.dataset.list) return;
      const row = lists[t.dataset.list][Number(t.dataset.i)]; if (!row) return;
      row[t.dataset.k] = t.dataset.k === 'sharePercent' ? Number(t.value) : t.value;
    };
    form.addEventListener('change', (e) => {
      const t = e.target;
      syncListField(t);
      if (t.name === 'civilStatus') { updateCivil(); renderDocs(); }
      if (t.name === 'productCodes') { t.closest('.choice').classList.toggle('is-checked', t.checked); updateProducts(); }
      if (t.name === 'docfile') {
        const type = t.dataset.type; lists.documents = lists.documents.filter((d) => d.type !== type);
        const f = t.files && t.files[0];
        if (f) { if (f.size > 5 * 1024 * 1024) { ML.toast('File exceeds 5 MB limit.', 'error'); t.value = ''; } else lists.documents.push({ type, label: t.dataset.label, fileName: f.name, fileSize: f.size }); }
        updateDocStatus(type);
      }
    });
    form.addEventListener('input', (e) => syncListField(e.target));
    form.addEventListener('click', (e) => {
      const b = e.target.closest('[data-action]'); if (!b) return; e.preventDefault();
      const a = b.dataset.action;
      if (a === 'next') next();
      if (a === 'back') back();
      if (a === 'submit') submit();
      if (a === 'add-dependent') { lists.dependents.push({ name: '', relationship: 'Child', birthDate: '' }); renderDependents(); }
      if (a === 'remove-dependent') { lists.dependents.splice(Number(b.dataset.i), 1); renderDependents(); }
      if (a === 'add-beneficiary') { lists.beneficiaries.push({ name: '', relationship: 'Spouse', birthDate: '', sharePercent: 100, type: b.dataset.type }); renderBeneficiaries(); }
      if (a === 'remove-beneficiary') { lists.beneficiaries.splice(Number(b.dataset.i), 1); renderBeneficiaries(); }
    });
    form.addEventListener('submit', (e) => e.preventDefault());
  }

  /* ---------- Dynamic sections ---------- */
  function updateCivil() {
    const married = val('civilStatus') === 'Married';
    $('#spouseBox').classList.toggle('hidden', !married);
    $('#spouseNote').classList.toggle('hidden', married);
    ML.text('#civilEcho', val('civilStatus') || 'not set');
  }
  function updateProducts() {
    const codes = selectedProducts();
    const total = codes.reduce((s, c) => s + ML.n((ML.db.product(c) || {}).premiumAmount), 0);
    ML.html('#premiumTotal', codes.length ? `Estimated total monthly contribution: <strong>${ML.money(total)}</strong>` : '');
    const cic = codes.includes('CLIP');
    $('#cicCheck').classList.toggle('check--highlight', cic);
    ML.text('#cicLead', cic ? 'Required for the Credit Life Insurance Plan: ' : 'Applicable where relevant: ');
  }
  const selectedProducts = () => Array.from(form.querySelectorAll('input[name=productCodes]:checked')).map((x) => x.value);
  function renderDependents() {
    ML.html('#dependentsList', lists.dependents.length ? lists.dependents.map((d, i) => `
      <div class="repeat-row">
        <label class="field"><span class="label">Full name <b class="req">*</b></span><input class="input" data-list="dependents" data-i="${i}" data-k="name" value="${esc(d.name)}"></label>
        <label class="field"><span class="label">Relationship <b class="req">*</b></span><select class="select" data-list="dependents" data-i="${i}" data-k="relationship">${ML.options(ML.RELATIONSHIPS, d.relationship)}</select></label>
        <label class="field"><span class="label">Date of birth <b class="req">*</b></span><input class="input" type="date" max="${ML.today()}" data-list="dependents" data-i="${i}" data-k="birthDate" value="${esc(d.birthDate)}"></label>
        <button class="btn btn--ghost" data-action="remove-dependent" data-i="${i}">Remove</button>
      </div>`).join('') : '<div class="empty">No dependents added.</div>');
  }
  function renderBeneficiaries() {
    ['primary', 'secondary'].forEach((type) => {
      const rows = lists.beneficiaries.map((b, i) => ({ b, i })).filter((x) => x.b.type === type);
      ML.html(`#${type}List`, rows.length ? rows.map(({ b, i }) => `
        <div class="repeat-row repeat-row--5">
          <label class="field"><span class="label">Full name <b class="req">*</b></span><input class="input" data-list="beneficiaries" data-i="${i}" data-k="name" value="${esc(b.name)}"></label>
          <label class="field"><span class="label">Relationship <b class="req">*</b></span><select class="select" data-list="beneficiaries" data-i="${i}" data-k="relationship">${ML.options(ML.RELATIONSHIPS, b.relationship)}</select></label>
          <label class="field"><span class="label">Date of birth <b class="req">*</b></span><input class="input" type="date" max="${ML.today()}" data-list="beneficiaries" data-i="${i}" data-k="birthDate" value="${esc(b.birthDate)}"></label>
          <label class="field"><span class="label">Share % <b class="req">*</b></span><input class="input" type="number" min="1" max="100" data-list="beneficiaries" data-i="${i}" data-k="sharePercent" value="${b.sharePercent}"></label>
          <button class="btn btn--ghost" data-action="remove-beneficiary" data-i="${i}">Remove</button>
        </div>`).join('') : `<div class="empty">No ${type} beneficiaries.</div>`);
    });
  }
  function renderDocs() {
    const cs = val('civilStatus');
    ML.html('#docsList', ML.REQUIRED_DOCUMENTS.map((d) => {
      const req = d.required(cs);
      return `<div class="doc-row">
        <div><p class="text-strong">${esc(d.label)} ${req ? '<b class="req">*</b>' : '<span class="text-muted text-xs">(optional)</span>'}</p><p class="text-xs text-muted">${esc(d.hint)}</p><p class="text-xs text-good mt-1" id="docstatus-${d.type}"></p></div>
        <input class="file" type="file" name="docfile" data-type="${d.type}" data-label="${esc(d.label)}" accept=".jpg,.jpeg,.png,.pdf">
      </div>`;
    }).join(''));
    ML.REQUIRED_DOCUMENTS.forEach((d) => updateDocStatus(d.type));
  }
  function updateDocStatus(type) {
    const d = lists.documents.find((x) => x.type === type);
    ML.text(`#docstatus-${type}`, d ? `✓ ${d.fileName} (${Math.round(d.fileSize / 1024)} KB)` : '');
  }

  /* ---------- Payload & validation ---------- */
  function payload() {
    return {
      lastName: val('lastName'), firstName: val('firstName'), middleName: val('middleName'), suffix: val('suffix'), birthDate: val('birthDate'), birthPlace: val('birthPlace'),
      gender: val('gender'), civilStatus: val('civilStatus'), nationality: val('nationality') || 'Filipino', address: val('address'), barangay: val('barangay'), city: val('city'), province: val('province'), zipCode: val('zipCode'),
      mobile: val('mobile'), email: val('email'), occupation: val('occupation'), monthlyIncome: val('monthlyIncome'), password: val('password'),
      branchId: Number(val('branchId')) || 0, productCodes: selectedProducts(),
      spouse: val('civilStatus') === 'Married' ? { lastName: val('spouseLastName'), firstName: val('spouseFirstName'), middleName: val('spouseMiddleName'), birthDate: val('spouseBirthDate'), occupation: val('spouseOccupation'), contactNo: val('spouseContactNo') } : null,
      dependents: lists.dependents.map((d) => Object.assign({}, d)),
      beneficiaries: lists.beneficiaries.map((b) => Object.assign({}, b, { sharePercent: ML.n(b.sharePercent) })),
      documents: lists.documents.slice(),
      declarationTruth: form.elements.declarationTruth.checked, dataPrivacyConsent: form.elements.dataPrivacyConsent.checked, cicDisclosureConsent: form.elements.cicDisclosureConsent.checked, signedName: val('signedName'),
    };
  }
  function validateStep(i) {
    const p = payload(); const e = []; const v = ML.v;
    if (i === 0) {
      if (!v.required(p.lastName)) e.push('Last name is required.');
      if (!v.required(p.firstName)) e.push('First name is required.');
      if (!v.date(p.birthDate)) e.push('Enter a valid date of birth.');
      else if (!v.pastDate(p.birthDate)) e.push('Date of birth cannot be in the future.');
      else if (ML.age(p.birthDate) < 18) e.push('Applicants must be at least 18 years old.');
      if (!p.gender) e.push('Select a gender.');
      if (!p.civilStatus) e.push('Select a civil status.');
      if (!p.address || !p.city || !p.province) e.push('Complete address (street, city/municipality, province) is required.');
      if (!v.mobile(p.mobile)) e.push('Mobile number must be 11 digits starting with 09.');
      if (!v.email(p.email)) e.push('Enter a valid email address (used as your portal username).');
      if (p.monthlyIncome && ML.n(p.monthlyIncome) < 0) e.push('Monthly income cannot be negative.');
      if (!isApplicantSession) {
        if (!v.minLen(p.password, 8)) e.push('Portal password must be at least 8 characters.');
        else if (p.password !== val('confirmPassword')) e.push('Portal passwords do not match.');
      }
    }
    if (i === 1) {
      if (!p.branchId) e.push('Select the branch where you will be enrolled.');
      if (!p.productCodes.length) e.push('Select at least one membership plan or insurance product.');
    }
    if (i === 2) {
      if (p.civilStatus === 'Married') {
        if (!p.spouse.lastName || !p.spouse.firstName) e.push("Legal spouse's first and last name are required for married applicants.");
        if (p.spouse.birthDate && !v.pastDate(p.spouse.birthDate)) e.push('Spouse date of birth is invalid.');
      }
      p.dependents.forEach((d, idx) => {
        if (!v.required(d.name)) e.push(`Dependent #${idx + 1}: name is required.`);
        if (!v.pastDate(d.birthDate)) e.push(`Dependent #${idx + 1}: enter a valid date of birth.`);
      });
    }
    if (i === 3) {
      const primaries = p.beneficiaries.filter((b) => b.type === 'primary'); const secondaries = p.beneficiaries.filter((b) => b.type === 'secondary');
      if (!primaries.length) e.push('At least one primary beneficiary is required.');
      p.beneficiaries.forEach((b, idx) => {
        if (!v.required(b.name)) e.push(`Beneficiary #${idx + 1}: name is required.`);
        if (!v.pastDate(b.birthDate)) e.push(`Beneficiary #${idx + 1}: enter a valid date of birth.`);
        if (!(b.sharePercent > 0 && b.sharePercent <= 100)) e.push(`Beneficiary #${idx + 1}: share must be between 1 and 100%.`);
      });
      const ps = primaries.reduce((s, b) => s + b.sharePercent, 0); if (primaries.length && Math.round(ps) !== 100) e.push(`Primary beneficiary shares must total 100% (currently ${ps}%).`);
      const ss = secondaries.reduce((s, b) => s + b.sharePercent, 0); if (secondaries.length && Math.round(ss) !== 100) e.push(`Secondary beneficiary shares must total 100% (currently ${ss}%).`);
    }
    if (i === 4) ML.REQUIRED_DOCUMENTS.filter((d) => d.required(p.civilStatus)).forEach((d) => { if (!p.documents.some((x) => x.type === d.type)) e.push(`${d.label} is required.`); });
    if (i === 5) {
      if (!p.declarationTruth) e.push('You must certify that the information provided is true and correct.');
      if (!p.dataPrivacyConsent) e.push('Consent to the processing of personal data under R.A. 10173 is required.');
      if (p.productCodes.includes('CLIP') && !p.cicDisclosureConsent) e.push('CIC disclosure consent under R.A. 9510 is required for the Credit Life Insurance Plan.');
      if (!v.required(p.signedName)) e.push('Type your full name as your electronic signature.');
    }
    return e;
  }

  /* ---------- Navigation ---------- */
  function show(i) {
    step = i;
    form.querySelectorAll('.step').forEach((s) => s.classList.toggle('is-active', Number(s.dataset.step) === i));
    ML.$$('#stepper li').forEach((li, idx) => { li.classList.toggle('is-active', idx === i); li.classList.toggle('is-done', idx < i); li.querySelector('.stepper__num').textContent = idx < i ? '✓' : idx + 1; });
    ML.text('#stepCounter', `Section ${i + 1} of ${STEPS.length}`); ML.text('#stepTitle', STEPS[i]);
    $('#backBtn').disabled = i === 0;
    $('#nextBtn').classList.toggle('hidden', i === STEPS.length - 1);
    $('#submitBtn').classList.toggle('hidden', i !== STEPS.length - 1);
    if (i === 6) renderReview();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function showErrors(errors) { ML.html('#formErrors', errors.length ? ML.errorList(errors) : ''); }
  function next() { const e = validateStep(step); showErrors(e); if (!e.length) show(Math.min(step + 1, STEPS.length - 1)); }
  function back() { showErrors([]); show(Math.max(0, step - 1)); }
  function submit() {
    const all = [0, 1, 2, 3, 4, 5].flatMap(validateStep); showErrors(all); if (all.length) return;
    $('#submitBtn').disabled = true;
    const res = ML.db.submitApplication(payload(), session);
    if (res.ok) location.href = `receipt.html?ref=${encodeURIComponent(res.referenceNo)}`;
    else { showErrors([res.error]); $('#submitBtn').disabled = false; }
  }
  function renderReview() {
    const p = payload(); const branch = ML.db.branch(p.branchId); const prods = p.productCodes.map((c) => ML.db.product(c)).filter(Boolean);
    const block = (title, items) => `<div class="review-block"><p class="review-block__title">${title}</p><dl>${items.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v || '—')}</dd></div>`).join('')}</dl></div>`;
    const bens = (t) => p.beneficiaries.filter((b) => b.type === t).map((b) => `${b.name} (${b.relationship}, ${b.sharePercent}%)`).join('; ');
    ML.html('#reviewBox', [
      block('Applicant', [['Name', `${p.firstName} ${p.middleName} ${p.lastName} ${p.suffix}`.replace(/\s+/g, ' ').trim()], ['Date of birth', `${p.birthDate} (${ML.v.date(p.birthDate) ? ML.age(p.birthDate) : '?'} yrs)`], ['Gender / Civil status', `${p.gender} / ${p.civilStatus}`], ['Address', [p.address, p.barangay, p.city, p.province, p.zipCode].filter(Boolean).join(', ')], ['Contact', `${p.mobile} · ${p.email}`], ['Occupation / Income', `${p.occupation || '—'} · ${p.monthlyIncome ? ML.money(p.monthlyIncome) : '—'}`]]),
      block('Branch & plans', [['Branch', branch ? branch.name : '—'], ['Plans', prods.map((x) => `${x.name} (${x.code})`).join(', ')], ['Monthly contribution', ML.money(prods.reduce((s, x) => s + x.premiumAmount, 0))]]),
      block('Family', [['Spouse', p.spouse ? `${p.spouse.firstName} ${p.spouse.lastName}` : 'N/A'], ['Dependents', p.dependents.length ? p.dependents.map((d) => `${d.name} (${d.relationship})`).join('; ') : 'None'], ['Primary beneficiaries', bens('primary')], ['Secondary beneficiaries', bens('secondary') || 'None']]),
      block('Documents & consent', [['Documents', p.documents.map((d) => `${d.label}: ${d.fileName}`).join('; ') || 'None'], ['Declarations', `Truth: ${p.declarationTruth ? 'Yes' : 'No'} · R.A. 10173: ${p.dataPrivacyConsent ? 'Yes' : 'No'} · R.A. 9510: ${p.cicDisclosureConsent ? 'Yes' : 'No'}`], ['Signed by', `${p.signedName} on ${ML.today()}`]]),
      ML.alert('warn', `By clicking <strong>Submit application</strong>, your application will be transmitted to the ${esc(branch ? branch.name : 'selected branch')} operations team for review. A digital receipt with your reference number will be generated.`),
    ].join(''));
  }

  init();
})(window.ML);
