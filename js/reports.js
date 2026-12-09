/* ============================================================
   MutuaLink · Report Generation Module (client-side builder)
   PHP build: run the equivalent SQL, then render with DOMPDF/TCPDF
   (PDF) or stream CSV/XLSX. The column definitions below are the
   report specifications to replicate server-side.
   ============================================================ */
(function (ML) {
  'use strict';
  const TYPES = [
    { value: 'approved_members', label: 'Approved Member List', kind: 'membership', description: 'Active and historical members with approval information.' },
    { value: 'pending_applications', label: 'Pending Membership Applications', kind: 'membership', description: 'Applications submitted or under review awaiting a decision.' },
    { value: 'incomplete_applications', label: 'Incomplete Application Summary', kind: 'membership', description: 'Applications flagged incomplete or returned for correction.' },
    { value: 'loan_listing', label: 'Loan Account Listing', kind: 'loan', description: 'All recorded loan accounts with terms and statuses.' },
    { value: 'repayment_summary', label: 'Repayment Summary', kind: 'loan', description: 'Payments posted per loan account within the selected period.' },
    { value: 'outstanding_balances', label: 'Outstanding Loan Balances', kind: 'loan', description: 'Loans with remaining balances and next due dates.' },
    { value: 'overdue_loans', label: 'Overdue Loan Report', kind: 'loan', description: 'Accounts with missed installments and days past due.' },
  ];

  function build(params, generatedBy) {
    const db = ML.db.get(); ML.db.refreshLoanStatuses();
    const def = TYPES.find((t) => t.value === params.type) || TYPES[0];
    const branchId = Number(params.branchId) || 0;
    const bn = (id) => ML.db.branchName(id);
    const amt = ML.amount; const today = ML.today();
    const inRange = (iso) => (!params.from || iso >= params.from) && (!params.to || iso <= params.to);
    const inRangeTs = (ts) => inRange(String(ts).slice(0, 10));
    const name = (p) => `${p.lastName}, ${p.firstName}${p.middleName ? ' ' + p.middleName : ''}`;
    const filters = [
      ['Branch', branchId ? bn(branchId) : 'All branches'],
      ['Date range', params.from || params.to ? `${params.from ? ML.fmtDate(params.from) : '…'} to ${params.to ? ML.fmtDate(params.to) : '…'}` : 'All dates'],
    ];
    const base = { title: def.label, kind: def.kind, description: def.description, filters, generatedAt: new Date(), generatedBy };
    const L = 'left', R = 'right';

    if (def.kind === 'membership') {
      if (params.product) filters.push(['Plan / Product', params.product]);
      if (params.status) filters.push(['Status', ML.statusLabel(params.status)]);
      if (def.value === 'approved_members') {
        const rows = db.members.filter((m) => (!branchId || m.branchId === branchId) && inRange(m.membershipDate) && (!params.product || m.productCodes.includes(params.product)) && (!['active', 'inactive', 'lapsed'].includes(params.status) || m.status === params.status)).sort((a, b) => a.membershipDate.localeCompare(b.membershipDate));
        return Object.assign(base, {
          columns: ['Member No.', 'Member Name', 'Branch', 'Membership Date', 'Plans', 'Status', 'Approved By', 'Application Ref.'], align: [L, L, L, L, L, L, L, L],
          rows: rows.map((m) => { const app = ML.db.application(m.applicationId); return [m.memberNo, name(m), bn(m.branchId), ML.fmtDate(m.membershipDate), m.productCodes.join(', '), ML.statusLabel(m.status), ML.db.userName(m.approvedById), app ? app.referenceNo : '—']; }),
          totals: [`${rows.length} member(s)`],
        });
      }
      const statuses = def.value === 'pending_applications' ? ['submitted', 'under_review'] : ['incomplete', 'correction_requested'];
      const rows = db.applications.filter((a) => (statuses.includes(params.status) ? a.status === params.status : statuses.includes(a.status)) && (!branchId || a.branchId === branchId) && inRangeTs(a.submittedAt) && (!params.product || a.productCodes.includes(params.product))).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
      if (def.value === 'pending_applications') {
        return Object.assign(base, {
          columns: ['Reference No.', 'Applicant', 'Branch', 'Submitted', 'Status', 'Plans', 'Days Pending'], align: [L, L, L, L, L, L, R],
          rows: rows.map((a) => [a.referenceNo, name(a), bn(a.branchId), ML.fmtDate(a.submittedAt), ML.statusLabel(a.status), a.productCodes.join(', '), String(ML.daysBetween(a.submittedAt.slice(0, 10), today))]),
          totals: [`${rows.length} application(s)`],
        });
      }
      return Object.assign(base, {
        columns: ['Reference No.', 'Applicant', 'Branch', 'Submitted', 'Status', 'Reviewer', 'Remarks / Missing Items'], align: [L, L, L, L, L, L, L],
        rows: rows.map((a) => [a.referenceNo, `${a.lastName}, ${a.firstName}`, bn(a.branchId), ML.fmtDate(a.submittedAt), ML.statusLabel(a.status), ML.db.userName(a.reviewedById), a.remarks || '—']),
        totals: [`${rows.length} application(s)`],
      });
    }

    /* ----- Loan reports ----- */
    if (params.loanStatus) filters.push(['Loan status', ML.statusLabel(params.loanStatus)]);
    const loanRows = db.loans.map((l) => ({ l, m: ML.db.member(l.memberId) })).filter(({ l, m }) =>
      m && (!branchId || m.branchId === branchId) &&
      (!ML.LOAN_STATUSES.includes(params.loanStatus) || l.status === params.loanStatus) &&
      (def.value !== 'overdue_loans' || l.status === 'overdue') &&
      (def.value !== 'outstanding_balances' || l.status !== 'fully_paid') &&
      (def.value === 'repayment_summary' || inRange(l.releaseDate))).sort((a, b) => b.l.releaseDate.localeCompare(a.l.releaseDate));
    const mname = (m) => `${m.lastName}, ${m.firstName}`;
    const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);

    if (def.value === 'loan_listing') {
      return Object.assign(base, {
        columns: ['Loan No.', 'Member', 'Branch', 'Principal', 'Rate (p.a.)', 'Term', 'Released', 'Maturity', 'Status', 'Balance'], align: [L, L, L, R, R, R, L, L, L, R],
        rows: loanRows.map(({ l, m }) => [l.loanNo, mname(m), bn(m.branchId), amt(l.principalAmount), `${l.interestRate.toFixed(2)}%`, `${l.termMonths} mo`, ML.fmtDate(l.releaseDate), ML.fmtDate(l.maturityDate), ML.statusLabel(l.status), amt(l.outstandingBalance)]),
        totals: [`${loanRows.length} loan(s)`, '', '', amt(sum(loanRows, (x) => x.l.principalAmount)), '', '', '', '', '', amt(sum(loanRows, (x) => x.l.outstandingBalance))],
      });
    }
    if (def.value === 'repayment_summary') {
      const byLoan = {};
      db.payments.filter((p) => inRange(p.paymentDate)).forEach((p) => { const c = byLoan[p.loanId] || (byLoan[p.loanId] = { count: 0, sum: 0, last: '' }); c.count++; c.sum += p.amount; if (p.paymentDate > c.last) c.last = p.paymentDate; });
      const rows = loanRows.filter(({ l }) => (!params.from && !params.to) || byLoan[l.id]);
      return Object.assign(base, {
        columns: ['Loan No.', 'Member', 'Branch', 'Total Payable', 'Payments', 'Paid in Period', 'Last Payment', 'Total Paid', 'Balance', 'Status'], align: [L, L, L, R, R, R, L, R, R, L],
        rows: rows.map(({ l, m }) => { const a = byLoan[l.id] || { count: 0, sum: 0, last: '' }; return [l.loanNo, mname(m), bn(m.branchId), amt(l.totalPayable), String(a.count), amt(a.sum), a.last ? ML.fmtDate(a.last) : '—', amt(l.totalPaid), amt(l.outstandingBalance), ML.statusLabel(l.status)]; }),
        totals: [`${rows.length} loan(s)`, '', '', '', String(sum(rows, (x) => (byLoan[x.l.id] || { count: 0 }).count)), amt(sum(rows, (x) => (byLoan[x.l.id] || { sum: 0 }).sum)), '', '', '', ''],
      });
    }
    if (def.value === 'outstanding_balances') {
      return Object.assign(base, {
        columns: ['Loan No.', 'Member', 'Branch', 'Principal', 'Total Payable', 'Total Paid', 'Outstanding', 'Next Due', 'Status'], align: [L, L, L, R, R, R, R, L, L],
        rows: loanRows.map(({ l, m }) => [l.loanNo, mname(m), bn(m.branchId), amt(l.principalAmount), amt(l.totalPayable), amt(l.totalPaid), amt(l.outstandingBalance), ML.fmtDate(l.nextDueDate), ML.statusLabel(l.status)]),
        totals: [`${loanRows.length} loan(s)`, '', '', '', '', '', amt(sum(loanRows, (x) => x.l.outstandingBalance)), '', ''],
      });
    }
    // overdue_loans
    const rows = loanRows.map(({ l, m }) => { const s = ML.db.schedulesFor(l.id).filter((x) => x.status === 'overdue'); return { l, m, s, overdueAmt: sum(s, (x) => x.amountDue - x.paidAmount), days: s.length ? ML.daysBetween(s[0].dueDate, today) : 0 }; });
    return Object.assign(base, {
      columns: ['Loan No.', 'Member', 'Branch', 'Contact', 'Missed Installments', 'Overdue Amount', 'Earliest Due', 'Days Past Due', 'Balance'], align: [L, L, L, L, R, R, L, R, R],
      rows: rows.map((x) => [x.l.loanNo, mname(x.m), bn(x.m.branchId), x.m.mobile, String(x.s.length), amt(x.overdueAmt), x.s[0] ? ML.fmtDate(x.s[0].dueDate) : '—', String(x.days), amt(x.l.outstandingBalance)]),
      totals: [`${rows.length} loan(s)`, '', '', '', String(sum(rows, (x) => x.s.length)), amt(sum(rows, (x) => x.overdueAmt)), '', '', amt(sum(rows, (x) => x.l.outstandingBalance))],
    });
  }

  /* Excel-compatible CSV (UTF-8 BOM so Excel opens it correctly) */
  function csvLines(r) {
    const lines = [ML.csvLine([`${ML.ORG} - ${r.title}`]), ML.csvLine([`Generated ${ML.fmtDateTime(r.generatedAt)} by ${r.generatedBy} via ${ML.APP}`])];
    r.filters.forEach((f) => lines.push(ML.csvLine(f)));
    lines.push('', ML.csvLine(r.columns));
    r.rows.forEach((row) => lines.push(ML.csvLine(row)));
    if (r.totals) lines.push(ML.csvLine(r.totals));
    return lines;
  }

  /* Preview table markup (also used as the print/PDF layout) */
  function tableHTML(r) {
    const cls = (i) => (r.align[i] === 'right' ? ' class="num"' : '');
    const totals = r.totals ? r.columns.map((_, i) => r.totals[i] || '') : null;
    return `<div class="table-wrap"><table class="table table--report">
      <thead><tr>${r.columns.map((c, i) => `<th${cls(i)}>${ML.esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${r.rows.length ? r.rows.map((row) => `<tr>${row.map((c, i) => `<td${cls(i)}>${ML.esc(c)}</td>`).join('')}</tr>`).join('') : ML.emptyRow(r.columns.length, 'No records matched the selected parameters.')}</tbody>
      ${totals ? `<tfoot><tr>${totals.map((c, i) => `<td${cls(i)}>${ML.esc(c)}</td>`).join('')}</tr></tfoot>` : ''}
    </table></div>`;
  }

  ML.reports = { TYPES, build, csvLines, tableHTML };
})(window.ML);
