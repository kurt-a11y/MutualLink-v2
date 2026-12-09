/* ============================================================
   MutuaLink · demo data layer (prototype only)
   Every function in `ML.db` maps 1:1 to a PHP endpoint / MySQL query
   in the production build (see README.md → "Wiring to PHP").
   Data persists in localStorage so the prototype stays interactive.
   ============================================================ */
(function (ML) {
  'use strict';
  const KEY = 'mutualink_demo_db';
  const VERSION = 1;
  let state = null;
  const r2 = ML.round2;
  const pad = ML.pad;

  /* ---------- Reference data ---------- */
  const BRANCHES = [
    { id: 1, code: 'KGI-MBA', name: 'Subic Main Branch', address: 'Zambales' },
    
  ];
  const PRODUCTS = [
    { code: 'BLIP', name: 'Basic Life Insurance Plan', category: 'Natural or Accidental Death', description: 'Core MBA membership plan with life insurance coverage for the member.', premiumAmount: 60, coverageAmount: 10000, isActive: true },
    { code: 'CLIP', name: 'Credit Life Insurance Plan', category: 'Credit Life', description: 'Covers the outstanding loan balance of the member in case of death or total disability.', premiumAmount: 45, coverageAmount: 10000, isActive: true },
    { code: 'HAPI', name: 'Hospitalization Assistance Pamilya Insurance Plan', category: 'Health', description: 'Helps a member to pay for medical and confinement expenses when you are or your family admitted to a hospital for illness or injury..', premiumAmount: 45, coverageAmount: 3000, isActive: true },
  ];
  const person = (a) => ({ firstName: a[0], middleName: a[1], lastName: a[2], gender: a[3], civilStatus: a[4], birthDate: a[5], branch: a[6], city: a[7], province: a[8], occupation: a[9], income: a[10], products: a[11], status: a[12], daysAgo: a[13], remarks: a[14] });
  const MEMBER_SEEDS = [

  ].map(person);
  const APPLICANT_SEEDS = [

  ].map(person);
  // [memberIndex, principal, termMonths, paidCount, nextDueOffsetDays, purpose, fullyPaid]
  const LOAN_SEEDS = [

  ]
  const refNo = (d, seq) => `APP-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(seq, 5)}`;
  function family(p) {
    const spouse = p.civilStatus === 'Married' ? { lastName: p.lastName, firstName: p.gender === 'Female' ? 'Roberto' : 'Marissa', middleName: 'Reyes', birthDate: '1982-06-15', occupation: p.gender === 'Female' ? 'Construction worker' : 'Housewife', contactNo: '09171234567' } : null;
    const dependents = (p.civilStatus === 'Married' || p.civilStatus === 'Widowed') ? [{ name: `Angelo ${p.lastName}`, relationship: 'Child', birthDate: '2012-02-10' }, { name: `Bea ${p.lastName}`, relationship: 'Child', birthDate: '2015-09-21' }] : [];
    const beneficiaries = spouse
      ? [{ name: `${spouse.firstName} ${spouse.lastName}`, relationship: 'Spouse', birthDate: spouse.birthDate, sharePercent: 100, type: 'primary' }, { name: `Angelo ${p.lastName}`, relationship: 'Child', birthDate: '2012-02-10', sharePercent: 100, type: 'secondary' }]
      : [{ name: `Corazon ${p.middleName}`, relationship: 'Parent', birthDate: '1958-08-30', sharePercent: 100, type: 'primary' }, { name: `Michael ${p.lastName}`, relationship: 'Sibling', birthDate: '1996-03-14', sharePercent: 100, type: 'secondary' }];
    return { spouse, dependents, beneficiaries };
  }
  function documents(p, status, dateISO) {
    const verified = status === 'approved' ? true : null; const slug = p.lastName.toLowerCase();
    const docs = [
      { type: 'gov_id', label: 'Valid Government-issued ID', fileName: `${slug}_philsys_id.jpg`, fileSize: 412233, uploadedAt: dateISO, verified },
      { type: 'birth_cert', label: 'PSA Birth Certificate', fileName: `${slug}_psa_birth.pdf`, fileSize: 988112, uploadedAt: dateISO, verified },
      { type: 'photo', label: '1x1 or 2x2 ID Photo', fileName: `${slug}_photo.jpg`, fileSize: 120441, uploadedAt: dateISO, verified },
    ];
    if (p.civilStatus === 'Married') docs.push({ type: 'marriage_cert', label: 'PSA Marriage Certificate', fileName: `${slug}_psa_marriage.pdf`, fileSize: 870021, uploadedAt: dateISO, verified });
    if (status === 'incomplete') { docs[0].verified = true; docs[1].verified = false; docs[1].note = 'Back page missing'; docs[2].verified = false; docs[2].note = 'Photo is blurred'; }
    if (status === 'under_review') docs[0].verified = true;
    return docs;
  }
  const hist = (db, applicationId, from, to, remarks, by, at) => db.history.push({ id: db.history.length + 1, applicationId, fromStatus: from, toStatus: to, remarks, changedById: by, changedAt: (at instanceof Date ? at : new Date(at)).toISOString() });

  /* ---------- Seed ---------- */
  function seed() {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const iso = ML.toISO;
    const db = { version: VERSION, seededAt: new Date().toISOString(), branches: BRANCHES, products: PRODUCTS, users: [], applications: [], history: [], members: [], loans: [], schedules: [], payments: [], notifications: [], audit: [], resets: [] };
    const addUser = (u) => { const user = Object.assign({ id: db.users.length + 1, email: null, employeeId: null, branchId: null, isActive: true, lastLoginAt: null, createdAt: new Date().toISOString() }, u); db.users.push(user); return user; };
    const admin = addUser({ username: 'admin', password: 'Admin@123', role: 'admin', fullName: 'Maria Theresa Villanueva', email: 'admin@kgi-mba.org', employeeId: 'KGI-ADM-001', branchId: 1 });
    const staff1 = addUser({ username: 'staff01', password: 'Staff@123', role: 'staff', fullName: 'Jose Ramon Dela Cruz', email: 'jr.delacruz@kgi-mba.org', employeeId: 'KGI-OPS-014', branchId: 1 });
    

    MEMBER_SEEDS.forEach((p, i) => {
      const membershipDate = ML.addDays(today, -(600 - i * 45));
      const submitted = ML.addDays(membershipDate, -7);
      const fam = family(p); const reviewer = i % 2 === 0 ? staff1 : staff2;
      const email = `${p.firstName.toLowerCase()}.${p.lastName.toLowerCase()}@example.com`;
      const user = i < 2 ? addUser({ username: `member0${i + 1}`, password: 'Member@123', role: 'member', fullName: `${p.firstName} ${p.lastName}`, email, branchId: p.branch }) : null;
      const app = {
        id: db.applications.length + 1, referenceNo: refNo(submitted, 100 + i), applicantUserId: user ? user.id : null, branchId: p.branch, status: 'approved',
        lastName: p.lastName, firstName: p.firstName, middleName: p.middleName, suffix: null, birthDate: p.birthDate, birthPlace: p.city, gender: p.gender, civilStatus: p.civilStatus, nationality: 'Filipino',
        address: `${120 + i * 7} Mabini Street`, barangay: `Barangay ${10 + i}`, city: p.city, province: p.province, zipCode: '1000', mobile: '09' + String(170000000 + i * 1357911).slice(0, 9), email,
        occupation: p.occupation, monthlyIncome: p.income, productCodes: p.products, spouse: fam.spouse, dependents: fam.dependents, beneficiaries: fam.beneficiaries,
        consents: { declarationTruth: true, dataPrivacyConsent: true, cicDisclosureConsent: true, signedName: `${p.firstName} ${p.middleName.charAt(0)}. ${p.lastName}`, signedDate: iso(submitted) },
        documents: documents(p, 'approved', iso(submitted)), remarks: 'All requirements verified. Approved for membership.', reviewedById: reviewer.id, reviewedAt: membershipDate.toISOString(), submittedAt: submitted.toISOString(), updatedAt: membershipDate.toISOString(),
      };
      db.applications.push(app);
      hist(db, app.id, null, 'submitted', 'Application submitted online.', null, submitted);
      hist(db, app.id, 'submitted', 'under_review', 'Documents under verification.', reviewer.id, ML.addDays(submitted, 2));
      hist(db, app.id, 'under_review', 'approved', app.remarks, reviewer.id, membershipDate);
      db.members.push({ id: db.members.length + 1, memberNo: `KGI-MBA-${membershipDate.getFullYear()}-${pad(i + 1, 4)}`, applicationId: app.id, userId: user ? user.id : null, branchId: p.branch, lastName: p.lastName, firstName: p.firstName, middleName: p.middleName, birthDate: p.birthDate, gender: p.gender, civilStatus: p.civilStatus, address: `${app.address}, ${app.barangay}`, city: p.city, province: p.province, mobile: app.mobile, email, occupation: p.occupation, productCodes: p.products, status: i === 6 ? 'inactive' : 'active', membershipDate: iso(membershipDate), approvedById: reviewer.id, createdAt: membershipDate.toISOString(), updatedAt: membershipDate.toISOString() });
    });

    APPLICANT_SEEDS.forEach((p, i) => {
      const submitted = ML.addDays(today, -p.daysAgo); submitted.setHours(9 + i, 15, 0, 0);
      const fam = family(p); if (p.status === 'correction_requested') fam.beneficiaries[0].sharePercent = 60;
      const user = i === 0 ? addUser({ username: 'applicant01', password: 'Applicant@123', role: 'applicant', fullName: `${p.firstName} ${p.lastName}`, email: 'jenny.alcantara@example.com', branchId: p.branch }) : null;
      const reviewer = p.status === 'submitted' ? null : (i % 2 === 0 ? staff1 : staff2);
      const reviewedAt = reviewer ? ML.addDays(submitted, 1) : null;
      const app = {
        id: db.applications.length + 1, referenceNo: refNo(submitted, 300 + i), applicantUserId: user ? user.id : null, branchId: p.branch, status: p.status,
        lastName: p.lastName, firstName: p.firstName, middleName: p.middleName, suffix: null, birthDate: p.birthDate, birthPlace: p.city, gender: p.gender, civilStatus: p.civilStatus, nationality: 'Filipino',
        address: `${45 + i * 3} Rizal Avenue`, barangay: `Barangay ${20 + i}`, city: p.city, province: p.province, zipCode: '1100', mobile: '09' + String(180000000 + i * 2468013).slice(0, 9), email: `${p.firstName.toLowerCase()}.${p.lastName.toLowerCase()}@example.com`,
        occupation: p.occupation, monthlyIncome: p.income, productCodes: p.products, spouse: fam.spouse, dependents: fam.dependents, beneficiaries: fam.beneficiaries,
        consents: { declarationTruth: true, dataPrivacyConsent: true, cicDisclosureConsent: p.products.includes('CLIP'), signedName: `${p.firstName} ${p.middleName.charAt(0)}. ${p.lastName}`, signedDate: iso(submitted) },
        documents: documents(p, p.status, iso(submitted)), remarks: p.remarks || null, reviewedById: reviewer ? reviewer.id : null, reviewedAt: reviewedAt ? reviewedAt.toISOString() : null, submittedAt: submitted.toISOString(), updatedAt: (reviewedAt || submitted).toISOString(),
      };
      db.applications.push(app);
      hist(db, app.id, null, 'submitted', 'Application submitted online.', null, submitted);
      if (p.status !== 'submitted') hist(db, app.id, 'submitted', 'under_review', 'Application opened for verification.', reviewer.id, reviewedAt);
      if (p.status !== 'submitted' && p.status !== 'under_review') hist(db, app.id, 'under_review', p.status, p.remarks || null, reviewer.id, reviewedAt);
      if (user) db.notifications.push({ id: db.notifications.length + 1, userId: user.id, applicationId: app.id, title: 'Application received', message: `Your membership application ${app.referenceNo} has been received and is queued for review.`, isRead: false, createdAt: submitted.toISOString() });
    });

    LOAN_SEEDS.forEach((L, i) => {
      const [memberIdx, principal, term, paid, offset, purpose, fullyPaid] = L;
      const rate = term >= 24 ? 20 : 24;
      const totalPayable = r2(principal + (principal * rate / 100) * (term / 12));
      const amort = r2(totalPayable / term);
      const paidCount = fullyPaid ? term : paid;
      const release = fullyPaid ? ML.addMonths(ML.addDays(today, -40), -term) : ML.addMonths(ML.addDays(today, offset), -(paidCount + 1));
      const loan = { id: i + 1, loanNo: `LN-${release.getFullYear()}-${1001 + i}`, memberId: memberIdx, principalAmount: principal, interestRate: rate, termMonths: term, monthlyAmortization: amort, totalPayable, totalPaid: 0, outstandingBalance: totalPayable, status: 'active', purpose, releaseDate: iso(release), maturityDate: iso(ML.addMonths(release, term)), nextDueDate: null, createdAt: release.toISOString() };
      let totalPaid = 0;
      for (let k = 1; k <= term; k++) {
        const due = ML.addMonths(release, k);
        const amountDue = k === term ? r2(totalPayable - amort * (term - 1)) : amort;
        const isPaid = k <= paidCount;
        const status = isPaid ? 'paid' : due < today ? 'overdue' : 'pending';
        const paidDate = isPaid ? iso(ML.addDays(due, -(k % 4))) : null;
        if (isPaid) totalPaid = r2(totalPaid + amountDue);
        db.schedules.push({ id: db.schedules.length + 1, loanId: loan.id, installmentNo: k, dueDate: iso(due), amountDue, paidAmount: isPaid ? amountDue : 0, status, paidDate });
        if (isPaid) db.payments.push({ id: db.payments.length + 1, loanId: loan.id, amount: amountDue, paymentDate: paidDate, receiptNo: `OR-${50000 + i * 100 + k}`, method: k % 3 === 0 ? 'GCash' : 'Cash', remarks: `Installment ${k} of ${term}`, recordedById: k % 2 === 0 ? staff1.id : staff2.id, createdAt: paidDate + 'T10:30:00' });
      }
      const open = db.schedules.filter((s) => s.loanId === loan.id && s.status !== 'paid');
      loan.totalPaid = totalPaid; loan.outstandingBalance = Math.max(0, r2(totalPayable - totalPaid));
      loan.status = loan.outstandingBalance <= 0 ? 'fully_paid' : open.some((s) => s.status === 'overdue') ? 'overdue' : 'active';
      loan.nextDueDate = open.length ? open[0].dueDate : null;
      db.loans.push(loan);
    });
    db.audit.push({ id: 1, userId: admin.id, actorName: admin.fullName, action: 'SYSTEM_SEED', entityType: 'system', entityId: null, details: { note: 'Demo data initialized for Sprint 1 prototype.' }, createdAt: new Date().toISOString() });
    return db;
  }

  /* ---------- Data API ---------- */
  const api = {
    get() {
      if (state) return state;
      try { state = JSON.parse(localStorage.getItem(KEY)); } catch (e) { state = null; }
      if (!state || state.version !== VERSION) { state = seed(); api.save(); }
      return state;
    },
    save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ } },
    reset() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } state = null; return api.get(); },
    nextId(coll) { return coll.reduce((m, x) => Math.max(m, x.id), 0) + 1; },

    branch(id) { return api.get().branches.find((b) => b.id === Number(id)) || null; },
    branchName(id) { const b = api.branch(id); return b ? b.name : '—'; },
    product(code) { return api.get().products.find((p) => p.code === code) || null; },
    productName(code) { const p = api.product(code); return p ? p.name : code; },
    user(id) { return api.get().users.find((u) => u.id === Number(id)) || null; },
    userName(id) { const u = api.user(id); return u ? u.fullName : '—'; },
    application(id) { return api.get().applications.find((a) => a.id === Number(id)) || null; },
    member(id) { return api.get().members.find((m) => m.id === Number(id)) || null; },
    memberForUser(userId) { return api.get().members.find((m) => m.userId === Number(userId)) || null; },
    loan(id) { return api.get().loans.find((l) => l.id === Number(id)) || null; },
    historyFor(appId) { return api.get().history.filter((h) => h.applicationId === Number(appId)).map((h) => Object.assign({}, h, { by: h.changedById ? api.userName(h.changedById) : 'Applicant / System' })); },
    schedulesFor(loanId) { return api.get().schedules.filter((s) => s.loanId === Number(loanId)).sort((a, b) => a.installmentNo - b.installmentNo); },
    paymentsFor(loanId) { return api.get().payments.filter((p) => p.loanId === Number(loanId)).sort((a, b) => b.paymentDate.localeCompare(a.paymentDate) || b.id - a.id); },

    audit(actor, action, entityType, entityId, details) {
      const db = api.get();
      db.audit.unshift({ id: api.nextId(db.audit), userId: actor ? actor.id : null, actorName: actor ? actor.fullName : 'System', action, entityType, entityId: entityId === null || entityId === undefined ? null : String(entityId), details: details || null, createdAt: new Date().toISOString() });
    },
    notify(userId, applicationId, title, message) {
      if (!userId) return; const db = api.get();
      db.notifications.unshift({ id: api.nextId(db.notifications), userId, applicationId: applicationId || null, title, message, isRead: false, createdAt: new Date().toISOString() });
    },
    markNotificationsRead(userId) { api.get().notifications.forEach((n) => { if (n.userId === userId) n.isRead = true; }); api.save(); },

    /* --- Loan monitoring --- */
    refreshLoanStatuses() {
      const db = api.get(); const today = ML.today(); let changed = false;
      db.schedules.forEach((s) => { if (s.dueDate < today && (s.status === 'pending' || s.status === 'partial')) { s.status = 'overdue'; changed = true; } });
      db.loans.forEach((l) => {
        if (l.status === 'fully_paid') return;
        const ns = db.schedules.some((s) => s.loanId === l.id && s.status === 'overdue') ? 'overdue' : 'active';
        if (l.status !== ns) { l.status = ns; changed = true; }
      });
      if (changed) api.save();
    },
    applyPayment(input) {
      const db = api.get(); const loan = api.loan(input.loanId);
      if (!loan) throw new Error('Loan record not found.');
      if (loan.status === 'fully_paid') throw new Error('This loan is already fully paid.');
      const amount = r2(input.amount);
      if (!(amount > 0)) throw new Error('Payment amount must be greater than zero.');
      if (amount > loan.outstandingBalance + 0.005) throw new Error(`Payment exceeds the outstanding balance of ${ML.amount(loan.outstandingBalance)}.`);
      if (!input.receiptNo) throw new Error('Official receipt number is required.');
      const today = ML.today(); let remaining = amount;
      api.schedulesFor(loan.id).filter((s) => s.status !== 'paid').forEach((s) => {
        if (remaining <= 0.005) return;
        const pay = Math.min(r2(s.amountDue - s.paidAmount), remaining); remaining = r2(remaining - pay);
        s.paidAmount = r2(s.paidAmount + pay);
        const settled = s.paidAmount >= s.amountDue - 0.005;
        s.status = settled ? 'paid' : (s.dueDate < today ? 'overdue' : 'partial');
        if (settled) s.paidDate = input.paymentDate;
      });
      db.payments.push({ id: api.nextId(db.payments), loanId: loan.id, amount, paymentDate: input.paymentDate, receiptNo: input.receiptNo, method: input.method || 'Cash', remarks: input.remarks || null, recordedById: input.actor ? input.actor.id : null, createdAt: new Date().toISOString() });
      loan.totalPaid = r2(loan.totalPaid + amount);
      loan.outstandingBalance = Math.max(0, r2(loan.totalPayable - loan.totalPaid));
      const open = api.schedulesFor(loan.id).filter((s) => s.status !== 'paid');
      loan.status = loan.outstandingBalance <= 0.005 ? 'fully_paid' : open.some((s) => s.status === 'overdue') ? 'overdue' : 'active';
      loan.nextDueDate = loan.status === 'fully_paid' ? null : (open[0] ? open[0].dueDate : null);
      api.audit(input.actor, 'LOAN_PAYMENT_RECORDED', 'loan', loan.id, { loanNo: loan.loanNo, amount, receiptNo: input.receiptNo, method: input.method, newStatus: loan.status });
      api.save();
      return loan;
    },

    /* --- Application review & verification --- */
    verifyDocument(appId, index, verified, note, actor) {
      const app = api.application(appId); if (!app || !app.documents[index]) return;
      const d = app.documents[index]; d.verified = verified; d.note = note || undefined; app.updatedAt = new Date().toISOString();
      api.audit(actor, 'DOCUMENT_VERIFIED', 'application', app.id, { referenceNo: app.referenceNo, document: d.type, verified, note }); api.save();
    },
    reviewApplication(appId, action, remarks, actor) {
      const db = api.get(); const app = api.application(appId);
      if (!app) return { error: 'Application not found.' };
      if (app.status === 'approved' || app.status === 'rejected') return { error: 'This application has already been finalized.' };
      const map = { start_review: 'under_review', resume: 'under_review', approve: 'approved', incomplete: 'incomplete', correction: 'correction_requested', reject: 'rejected' };
      const to = map[action]; if (!to) return { error: 'Unknown action.' };
      remarks = String(remarks || '').trim();
      if (['incomplete', 'correction_requested', 'rejected'].includes(to) && remarks.length < 5) return { error: 'Please provide remarks describing the missing requirements or reason.' };
      if (to === 'approved') { const un = app.documents.filter((d) => d.verified !== true).length; if (un) return { error: `All uploaded documents must be verified before approval (${un} pending).` }; }
      const now = new Date().toISOString(); const from = app.status;
      hist(db, app.id, from, to, remarks || null, actor.id, now);
      app.status = to; app.remarks = remarks || app.remarks; app.reviewedById = actor.id; app.reviewedAt = now; app.updatedAt = now;
      if (to === 'approved') {
        const year = new Date().getFullYear();
        db.members.push({ id: api.nextId(db.members), memberNo: `KGI-MBA-${year}-${pad(db.members.length + 1, 4)}`, applicationId: app.id, userId: app.applicantUserId, branchId: app.branchId, lastName: app.lastName, firstName: app.firstName, middleName: app.middleName, birthDate: app.birthDate, gender: app.gender, civilStatus: app.civilStatus, address: [app.address, app.barangay].filter(Boolean).join(', '), city: app.city, province: app.province, mobile: app.mobile, email: app.email, occupation: app.occupation, productCodes: app.productCodes, status: 'active', membershipDate: ML.today(), approvedById: actor.id, createdAt: now, updatedAt: now });
        const u = api.user(app.applicantUserId); if (u && u.role === 'applicant') u.role = 'member';
      }
      const messages = { under_review: 'Your application is now being reviewed by KGI-MBA operations staff.', incomplete: `Your application was flagged as incomplete. ${remarks}`, correction_requested: `Corrections are requested on your application. ${remarks}`, approved: 'Congratulations! Your membership application has been approved. You may now access your member portal.', rejected: `We regret to inform you that your application was not approved. ${remarks}` };
      api.notify(app.applicantUserId, app.id, `Application ${ML.statusLabel(to)}`, messages[to]);
      api.audit(actor, 'APPLICATION_STATUS_CHANGE', 'application', app.id, { referenceNo: app.referenceNo, from, to, remarks });
      api.save();
      return { success: `Application ${app.referenceNo} marked as ${ML.statusLabel(to)}.` };
    },

    /* --- Digital membership application (Form No. 01) --- */
    submitApplication(p, sessionUser) {
      const db = api.get();
      const required = ['lastName', 'firstName', 'birthDate', 'gender', 'civilStatus', 'address', 'city', 'province', 'mobile', 'email'];
      for (const k of required) if (!ML.v.required(p[k])) return { ok: false, error: `Missing required field: ${k}.` };
      if (!ML.v.date(p.birthDate)) return { ok: false, error: 'Invalid birth date.' };
      if (ML.age(p.birthDate) < 18) return { ok: false, error: 'Applicants must be at least 18 years old.' };
      if (!p.branchId) return { ok: false, error: 'Please select a branch.' };
      if (!p.productCodes.length) return { ok: false, error: 'Select at least one membership plan or insurance product.' };
      const primaries = p.beneficiaries.filter((b) => b.type === 'primary');
      if (!primaries.length) return { ok: false, error: 'At least one primary beneficiary is required.' };
      if (Math.round(primaries.reduce((s, b) => s + ML.n(b.sharePercent), 0)) !== 100) return { ok: false, error: 'Primary beneficiary shares must total 100%.' };
      if (!p.declarationTruth || !p.dataPrivacyConsent) return { ok: false, error: 'The declaration and data privacy consent are required.' };
      if (p.productCodes.includes('CLIP') && !p.cicDisclosureConsent) return { ok: false, error: 'CIC disclosure consent (R.A. 9510) is required for credit-related products.' };
      if (!ML.v.required(p.signedName)) return { ok: false, error: 'Please type your full name as your electronic signature.' };
      let user; const fullName = `${p.firstName} ${p.lastName}`.trim();
      if (sessionUser && sessionUser.role === 'applicant') user = api.user(sessionUser.id);
      else {
        if (sessionUser) return { ok: false, error: 'Staff and member accounts cannot submit new applications. Please sign out first.' };
        if (String(p.password || '').length < 8) return { ok: false, error: 'Portal password must be at least 8 characters.' };
        const username = p.email.trim().toLowerCase();
        if (db.users.some((u) => u.username.toLowerCase() === username)) return { ok: false, error: 'An account with this email already exists. Please sign in to track or continue your application.' };
        user = { id: api.nextId(db.users), username, password: p.password, role: 'applicant', fullName, email: p.email.trim(), employeeId: null, branchId: p.branchId, isActive: true, lastLoginAt: null, createdAt: new Date().toISOString() };
        db.users.push(user);
      }
      const now = new Date().toISOString();
      const app = {
        id: api.nextId(db.applications), referenceNo: ML.ref('APP'), applicantUserId: user.id, branchId: p.branchId, status: 'submitted',
        lastName: p.lastName.trim(), firstName: p.firstName.trim(), middleName: p.middleName.trim() || null, suffix: p.suffix.trim() || null, birthDate: p.birthDate, birthPlace: p.birthPlace.trim() || null, gender: p.gender, civilStatus: p.civilStatus, nationality: p.nationality.trim() || 'Filipino',
        address: p.address.trim(), barangay: p.barangay.trim() || null, city: p.city.trim(), province: p.province.trim(), zipCode: p.zipCode.trim() || null, mobile: p.mobile.trim(), email: p.email.trim(), occupation: p.occupation.trim() || null, monthlyIncome: p.monthlyIncome ? ML.n(p.monthlyIncome) : null,
        productCodes: p.productCodes, spouse: p.civilStatus === 'Married' ? p.spouse : null, dependents: p.dependents, beneficiaries: p.beneficiaries,
        consents: { declarationTruth: true, dataPrivacyConsent: true, cicDisclosureConsent: !!p.cicDisclosureConsent, signedName: p.signedName.trim(), signedDate: ML.today() },
        documents: p.documents.map((d) => ({ type: d.type, label: d.label, fileName: d.fileName, fileSize: d.fileSize, uploadedAt: now, verified: null })),
        remarks: null, reviewedById: null, reviewedAt: null, submittedAt: now, updatedAt: now,
      };
      db.applications.push(app);
      hist(db, app.id, null, 'submitted', 'Application submitted online via MutuaLink portal.', user.id, now);
      api.notify(user.id, app.id, 'Application received', `Your membership application ${app.referenceNo} has been received and is queued for review by KGI-MBA operations staff.`);
      api.audit({ id: user.id, fullName }, 'APPLICATION_SUBMITTED', 'application', app.id, { referenceNo: app.referenceNo });
      api.save();
      return { ok: true, referenceNo: app.referenceNo, username: user.username };
    },
    resubmit(appId, note, user) {
      const db = api.get(); const app = api.application(appId);
      if (!app || app.applicantUserId !== user.id) return { error: 'Application not found.' };
      if (app.status !== 'incomplete' && app.status !== 'correction_requested') return { error: 'This application is not awaiting your action.' };
      const from = app.status; app.status = 'submitted'; app.updatedAt = new Date().toISOString();
      hist(db, app.id, from, 'submitted', note ? `Applicant resubmitted: ${note}` : 'Applicant resubmitted the application.', user.id, app.updatedAt);
      api.audit(user, 'APPLICATION_RESUBMITTED', 'application', app.id, { note }); api.save();
      return { success: 'Your application has been resubmitted for review.' };
    },

    /* --- Member records --- */
    updateMember(id, patch, actor) {
      const m = api.member(id); if (!m) return { error: 'Member not found.' };
      if (!patch.mobile || !patch.address || !patch.city || !patch.province) return { error: 'Mobile number and complete address are required.' };
      if (!['active', 'inactive', 'lapsed'].includes(patch.status)) return { error: 'Invalid member status.' };
      Object.assign(m, { mobile: patch.mobile, email: patch.email || null, address: patch.address, city: patch.city, province: patch.province, occupation: patch.occupation || null, civilStatus: patch.civilStatus, status: patch.status, updatedAt: new Date().toISOString() });
      api.audit(actor, 'MEMBER_UPDATED', 'member', m.id, patch); api.save();
      return { success: 'Member record updated.' };
    },

    /* --- System security --- */
    createUser(d, actor) {
      const db = api.get(); const username = String(d.username || '').trim().toLowerCase();
      if (!username || !d.fullName) return { error: 'Username and full name are required.' };
      if (d.role !== 'admin' && d.role !== 'staff') return { error: 'Role must be Operations Staff or Administrator.' };
      if (String(d.password || '').length < 8) return { error: 'Temporary password must be at least 8 characters.' };
      if (db.users.some((u) => u.username.toLowerCase() === username)) return { error: 'That username is already taken.' };
      const u = { id: api.nextId(db.users), username, password: d.password, role: d.role, fullName: d.fullName, email: d.email || null, employeeId: d.employeeId || null, branchId: Number(d.branchId) || null, isActive: true, lastLoginAt: null, createdAt: new Date().toISOString() };
      db.users.push(u); api.audit(actor, 'USER_CREATED', 'user', u.id, { username, role: u.role, employeeId: u.employeeId }); api.save();
      return { success: `Account ${username} created with role ${u.role}.` };
    },
    toggleUser(id, actor) {
      const u = api.user(id); if (!u || u.id === actor.id) return;
      u.isActive = !u.isActive; api.audit(actor, u.isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED', 'user', u.id, { username: u.username }); api.save();
    },
    requestReset(identifier) {
      const db = api.get(); const id = String(identifier || '').trim().toLowerCase();
      const user = db.users.find((u) => u.username.toLowerCase() === id || (u.employeeId || '').toLowerCase() === id || (u.email || '').toLowerCase() === id);
      if (!user) return { error: 'We could not find an account matching that information.' };
      const code = String(Math.floor(100000 + Math.random() * 900000));
      db.resets.push({ id: api.nextId(db.resets), userId: user.id, code, expiresAt: new Date(Date.now() + 15 * 60000).toISOString(), usedAt: null });
      api.audit(user, 'PASSWORD_RESET_REQUESTED', 'user', user.id); api.save();
      return { success: `A 6-digit verification code was issued for ${user.username} and sent to ${ML.maskEmail(user.email)}. It expires in 15 minutes.`, code, username: user.username };
    },
    resetPassword(identifier, code, password, confirm) {
      const db = api.get(); const id = String(identifier || '').trim().toLowerCase();
      if (!id || !code) return { error: 'Username and verification code are required.' };
      if (String(password).length < 8) return { error: 'New password must be at least 8 characters.' };
      if (password !== confirm) return { error: 'Passwords do not match.' };
      const user = db.users.find((u) => u.username.toLowerCase() === id || (u.employeeId || '').toLowerCase() === id || (u.email || '').toLowerCase() === id);
      if (!user) return { error: 'Invalid username or verification code.' };
      const reset = db.resets.slice().reverse().find((r) => r.userId === user.id && r.code === code && !r.usedAt && r.expiresAt > new Date().toISOString());
      if (!reset) return { error: 'The verification code is invalid or has expired.' };
      reset.usedAt = new Date().toISOString(); user.password = password;
      const s = ML.session.get(); if (s && s.id === user.id) ML.session.clear();
      api.audit(user, 'PASSWORD_RESET_COMPLETED', 'user', user.id); api.save();
      return { success: 'Your password has been reset. You may now sign in with your new password.' };
    },

    /* --- Dashboard --- */
    stats() {
      api.refreshLoanStatuses(); const db = api.get(); const today = ML.today(); const week = ML.toISO(ML.addDays(new Date(), 7));
      return {
        pending: db.applications.filter((a) => a.status === 'submitted' || a.status === 'under_review').length,
        approvedMembers: db.members.filter((m) => m.status === 'active').length,
        incomplete: db.applications.filter((a) => a.status === 'incomplete' || a.status === 'correction_requested').length,
        activeLoans: db.loans.filter((l) => l.status !== 'fully_paid').length,
        dueSoon: db.loans.filter((l) => l.status === 'active' && l.nextDueDate && l.nextDueDate >= today && l.nextDueDate <= week).length,
        overdue: db.loans.filter((l) => l.status === 'overdue').length,
        portfolio: db.loans.filter((l) => l.status !== 'fully_paid').reduce((s, l) => s + l.outstandingBalance, 0),
        week,
      };
    },
  };
  ML.db = api;
})(window.ML);
