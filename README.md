# MutuaLink UI Kit — HTML / CSS / JavaScript

Framework-free front end for **MutuaLink**, the membership application, verification, member records,
and loan monitoring system of Kazama Grameen Inc. Mutual Benefit Association (KGI-MBA).
It reproduces the Sprint 1 prototype screens with the same design system, module structure,
validation rules, and loan/report logic, so it can be wrapped directly by the PHP + MySQL build.

Open `index.html` in a browser (or visit `/static-ui/index.html` on the running preview).
Demo accounts: `admin / Admin@123`, `staff01` or `KGI-OPS-014 / Staff@123`, `member01 / Member@123`, `applicant01 / Applicant@123`.

## Structure

```
static-ui/
├─ css/mutualink.css          design system: tokens, shell, cards, tables, badges, forms, stepper, print
├─ js/mutualink.js            helpers (dates, money, badges), validation rules, session guard, sidebar/portal shells, CSV
├─ js/data.js                 demo data layer (localStorage) — every ML.db.* function = one PHP endpoint / SQL query
├─ js/application-form.js     Form No. 01 multi-section controller + JavaScript validation
├─ js/reports.js              report definitions (7 reports), CSV lines, preview/print table
├─ tests/run-tests.js        `node tests/run-tests.js` — 37 logic checks (no browser needed)
├─ sql/mutualink_mysql.sql    MySQL 8 schema (+ reference data and the dashboard/status SQL) for the PHP build
├─ mutualink-ui-kit.zip       everything in this folder, ready to drop into the PHP project
│
├─ index.html                 landing + screen index
├─ login.html                 (a) Login page — employee ID / username, role → dashboard redirect
├─ forgot-password.html       (a) Password recovery — verification code → new password
├─ dashboard.html             (b) Operations Staff Dashboard — 6 stats, queues, global search
├─ apply.html                 (c) Digital Membership Application Portal (7 sections)
├─ receipt.html               (c) Digital receipt
├─ track.html                 (c) Public application status tracking
├─ applications.html          (d) Application review queue with filters
├─ application-review.html    (d) Review & verification: documents, decision, status history
├─ members.html               (e) Advanced member search & filtering
├─ member-profile.html        (e) Member profile, authorized updates, related loans, audit
├─ search.html                (e) Global search across applications, members, loans
├─ loans.html                 (f) Loan monitoring — staff list with due/overdue filters
├─ loan-detail.html           (f) Loan record — role-aware (staff: payment posting · member: own loans only)
├─ portal.html                member/applicant overview + notifications
├─ portal-application.html    application status, document verification status, resubmission
├─ portal-loans.html          (f) member loan list
├─ reports.html               (g) Report Generation — parameters, preview, PDF (print) and Excel (CSV)
└─ security.html              System Security — accounts, activation, audit trail (admin only)
```

## Page skeleton (staff module)

```html
<body class="shell">
  <aside id="sidebar" class="sidebar"></aside>          <!-- PHP: include 'partials/sidebar.php' -->
  <div class="main">
    <header id="topbar" class="topbar"></header>        <!-- PHP: include 'partials/topbar.php' -->
    <main class="content"> …page content… </main>
  </div>
  <script src="js/mutualink.js"></script><script src="js/data.js"></script>
  <script>const user = ML.renderShell({ active: 'dashboard' });</script>
</body>
```

Member/applicant pages use `<header id="portalHeader" class="portal-header">` + `ML.renderPortalShell({ active })`.

## Wiring to PHP / MySQL

| Prototype (JS)                                   | Production (PHP)                                                                 |
|--------------------------------------------------|----------------------------------------------------------------------------------|
| `ML.session.login()` / `ML.session.require()`    | `login.php` → `password_verify()`, `session_regenerate_id()`, `$_SESSION['user']`; guard include at top of each page |
| `ML.renderShell()` sidebar/topbar markup         | `partials/sidebar.php`, `partials/topbar.php` (same classes; mark the active link with `is-active`) |
| `ML.db.submitApplication(payload)`               | `submit-application.php` (INSERT applications + application_history + notifications; move uploads) |
| `ML.db.verifyDocument()` / `reviewApplication()` | `application-review.php` POST handlers (status machine identical; approval inserts `members`, promotes user role) |
| `ML.db.updateMember()`                           | `member-update.php` + `audit_logs` insert                                        |
| `ML.db.applyPayment()`                           | `loan-payment.php` (apply to earliest unpaid `loan_schedules`, recompute `loans` balance/status) |
| `ML.db.refreshLoanStatuses()`                    | SQL `UPDATE` run on page load or by a daily cron                                 |
| `ML.reports.build()` + print / CSV               | `report-export.php?format=pdf` (DOMPDF/TCPDF) · `format=csv` (or PhpSpreadsheet) |
| `ML.db.requestReset()` / `resetPassword()`       | `forgot-password.php` (email/SMS the code) · `reset-password.php`                |

Keep the HTML, CSS, and **client-side validation** exactly as they are; render table rows with PHP loops
in place of the `ML.html('#rows', …)` calls. Always repeat the validation server-side.

## Validation rules implemented in `application-form.js`

* Required: last/first name, birth date, gender, civil status, address, city, province, mobile, email, branch, ≥1 product.
* Birth date must be valid, not in the future, and age ≥ 18; dependents/beneficiaries need valid past dates.
* Mobile `09XXXXXXXXX` (11 digits); valid email; portal password ≥ 8 chars and confirmed.
* Spouse first/last name required when civil status = Married; PSA Marriage Certificate becomes required.
* ≥1 primary beneficiary; primary shares total 100 % (secondary too, if any); each share 1–100.
* Required documents: government ID, PSA birth certificate, ID photo (+ marriage certificate when married).
* Consent: declaration + R.A. 10173 data privacy always; R.A. 9510 CIC disclosure required when CLIP is selected; typed e-signature.

## Design tokens

Brand emerald `--brand-900 #064e3b` (sidebar) · `--brand-700 #047857` (primary buttons) · `--brand-600 #059669` (logo/accents);
neutrals on the slate scale; status colours: approved/active = emerald, under review = blue, pending/incomplete = amber,
overdue/rejected = rose, fully paid = sky. Radius 12 px cards / 8 px controls; system font stack.
