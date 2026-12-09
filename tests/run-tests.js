/* MutuaLink UI kit · logic tests for js/mutualink.js, js/data.js, js/reports.js
   Run from the kit folder:  node tests/run-tests.js  (no browser or dependencies needed) */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = path.join(__dirname, '..');

const store = {};
const ctx = {
  console, Intl, Date, Math, JSON, Number, String, Array, Object, Error, RegExp, isNaN, setTimeout, confirm: () => true,
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
  location: { search: '', pathname: '/dashboard.html', href: '', replace(u) { this.href = u; } },
  history: { replaceState() {} },
  document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, classList: { add() {} }, click() {}, remove() {}, appendChild() {} }), body: { appendChild() {} }, title: '' },
};
ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
for (const f of ['js/mutualink.js', 'js/data.js', 'js/reports.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
const ML = ctx.ML;

let passed = 0, failed = 0;
const assert = (c, m) => { if (c) { passed++; console.log('ok   ', m); } else { failed++; console.error('FAIL ', m); } };

const db = ML.db.get();
assert(db.users.length === 6 && db.members.length === 10 && db.applications.length === 18 && db.loans.length === 13, `seed sizes (users=${db.users.length}, members=${db.members.length}, applications=${db.applications.length}, loans=${db.loans.length})`);
const st = ML.db.stats();
assert(st.overdue >= 2 && st.dueSoon >= 1 && st.pending === 5 && st.incomplete === 2, `dashboard stats (pending=${st.pending}, incomplete=${st.incomplete}, dueSoon=${st.dueSoon}, overdue=${st.overdue})`);

// Authentication
assert(ML.session.login('KGI-OPS-014', 'Staff@123').user.role === 'staff', 'login with employee ID');
assert(ML.session.login('staff01', 'wrong').error, 'invalid password rejected and audited');
assert(db.audit.some((a) => a.action === 'LOGIN_FAILED'), 'failed login recorded in audit trail');
const staff = ML.session.login('staff01', 'Staff@123').user;

// Application review state machine
const app = db.applications.find((a) => a.status === 'under_review');
let r = ML.db.reviewApplication(app.id, 'approve', '', staff);
assert(r.error && /verified/.test(r.error), 'approval blocked until all documents are verified');
app.documents.forEach((d, i) => ML.db.verifyDocument(app.id, i, true, 'ok', staff));
assert(ML.db.reviewApplication(app.id, 'incomplete', 'x', staff).error, 'remarks required when flagging incomplete');
r = ML.db.reviewApplication(app.id, 'approve', 'All requirements verified.', staff);
assert(r.success && app.status === 'approved', 'approval succeeds after verification');
assert(db.members.some((m) => m.applicationId === app.id), 'member record created on approval');
assert(ML.db.reviewApplication(app.id, 'reject', 'too late', staff).error, 'finalized application cannot be changed');
const sub = db.applications.find((a) => a.status === 'submitted');
assert(ML.db.reviewApplication(sub.id, 'start_review', '', staff).success && sub.status === 'under_review', 'submitted → under review');
assert(ML.db.reviewApplication(sub.id, 'correction', 'Fix beneficiary shares.', staff).success && sub.status === 'correction_requested', 'under review → correction requested');
assert(db.history.filter((h) => h.applicationId === sub.id).length === 3, 'status history rows recorded');

// Loan monitoring
const od = db.loans.find((l) => l.status === 'overdue');
const before = od.outstandingBalance;
let threw = false;
try { ML.db.applyPayment({ loanId: od.id, amount: 999999, paymentDate: ML.today(), receiptNo: 'OR-X', actor: staff }); } catch (e) { threw = /exceeds/.test(e.message); }
assert(threw, 'overpayment rejected');
const paid = ML.db.applyPayment({ loanId: od.id, amount: od.monthlyAmortization * 2, paymentDate: ML.today(), receiptNo: 'OR-T1', method: 'GCash', actor: staff });
assert(Math.abs(before - paid.outstandingBalance - od.monthlyAmortization * 2) < 0.01, 'outstanding balance reduced by payment');
assert(ML.db.schedulesFor(od.id).filter((s) => s.status === 'paid').length >= 2, 'payment applied to earliest unpaid installments');
const small = db.loans.filter((l) => l.status !== 'fully_paid').sort((a, b) => a.outstandingBalance - b.outstandingBalance)[0];
const done = ML.db.applyPayment({ loanId: small.id, amount: small.outstandingBalance, paymentDate: ML.today(), receiptNo: 'OR-T2', actor: staff });
assert(done.status === 'fully_paid' && done.nextDueDate === null && done.outstandingBalance === 0, 'full payoff marks loan fully paid');

// Reports
for (const t of ML.reports.TYPES) {
  const rep = ML.reports.build({ type: t.value }, 'Tester');
  assert(rep.columns.length === rep.align.length && rep.rows.every((row) => row.length === rep.columns.length), `report "${t.label}" builds (${rep.rows.length} rows)`);
}
const rs = ML.reports.build({ type: 'repayment_summary', from: ML.toISO(ML.addDays(new Date(), -400)), to: ML.today(), branchId: '1' }, 'T');
assert(rs.rows.length > 0 && ML.reports.csvLines(rs).length > 5, 'repayment summary with date range + branch exports to CSV');

// Membership application submission (Form No. 01)
const payload = { lastName: 'Dela Rosa', firstName: 'Juana', middleName: 'M', suffix: '', birthDate: '1990-05-20', birthPlace: 'Manila', gender: 'Female', civilStatus: 'Married', nationality: 'Filipino', address: '12 St', barangay: '', city: 'Manila', province: 'MM', zipCode: '', mobile: '09171112233', email: 'juana@example.com', occupation: '', monthlyIncome: '', password: 'Juana@12345', branchId: 1, productCodes: ['BLIP', 'CLIP', 'HAPI'], spouse: { lastName: 'Dela Rosa', firstName: 'Pedro' }, dependents: [], beneficiaries: [{ name: 'Pedro', relationship: 'Spouse', birthDate: '1988-01-01', sharePercent: 100, type: 'primary' }], documents: [{ type: 'gov_id', label: 'ID', fileName: 'id.jpg', fileSize: 1000 }], declarationTruth: true, dataPrivacyConsent: true, cicDisclosureConsent: true, signedName: 'Juana Dela Rosa' };
const s = ML.db.submitApplication(payload, null);
assert(s.ok && /^APP-/.test(s.referenceNo), `application submitted (${s.referenceNo})`);
assert(/already exists/.test(ML.db.submitApplication(payload, null).error || ''), 'duplicate email rejected');
assert(ML.db.submitApplication(Object.assign({}, payload, { email: 'x@y.z', beneficiaries: [{ name: 'P', relationship: 'Spouse', birthDate: '1988-01-01', sharePercent: 60, type: 'primary' }] }), null).error, 'primary beneficiary shares ≠ 100% rejected');
assert(ML.db.submitApplication(Object.assign({}, payload, { email: 'y@y.z', cicDisclosureConsent: false }), null).error, 'CIC consent required when CLIP selected');
assert(ML.db.submitApplication(Object.assign({}, payload, { email: 'z@y.z', birthDate: '2015-01-01' }), null).error, 'under-18 applicant rejected');

// Password recovery
const req = ML.db.requestReset('member01');
assert(req.code && req.code.length === 6, 'verification code issued');
assert(ML.db.resetPassword('member01', '000000', 'NewPass@123', 'NewPass@123').error, 'wrong verification code rejected');
assert(ML.db.resetPassword('member01', req.code, 'NewPass@123', 'NewPass@123').success, 'password reset with correct code');
assert(ML.session.login('member01', 'NewPass@123').user, 'login with new password');

// System security
const admin = ML.session.login('admin', 'Admin@123').user;
assert(ML.db.createUser({ username: 'staff03', fullName: 'New Staff', role: 'staff', password: 'Temp@1234', branchId: 3 }, admin).success, 'staff account created');
ML.db.toggleUser(db.users.find((u) => u.username === 'staff03').id, admin);
assert(!db.users.find((u) => u.username === 'staff03').isActive, 'staff account deactivated');

// Persistence
ML.db.reset();
assert(ML.db.get().loans.length === 13, 'reset restores the seed');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
