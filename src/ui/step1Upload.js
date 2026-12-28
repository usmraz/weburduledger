import { formatAccountingBalance, formatAmount } from '../parser/numberParser.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderStep1Upload(container, state, { onFileSelected, onNextStep }) {
  const { ledger, fileName, parseError, isParsing } = state;

  container.innerHTML = `
    <section class="card">
      <h2>Step 1: Upload English Ledger PDF</h2>
      <div class="dropzone" id="pdf-dropzone" tabindex="0" role="button" aria-label="Upload ledger PDF">
        <p style="font-size: 1.05rem; font-weight: 600; color: var(--ink);">
          ${isParsing ? 'Parsing PDF in browser…' : 'Drop an English ledger PDF here, or click to browse'}
        </p>
        <p>100% client-side extraction — your financial figures never leave this browser.</p>
        ${fileName ? `<p class="mono" style="color: var(--accent); margin-top: 10px;">Loaded: ${escapeHtml(fileName)}</p>` : ''}
        <input type="file" id="pdf-file-input" accept="application/pdf,.pdf" style="display: none;" />
      </div>
      ${parseError ? `<div class="banner banner-err">${escapeHtml(parseError)}</div>` : ''}
    </section>
  `;

  const dropzone = container.querySelector('#pdf-dropzone');
  const fileInput = container.querySelector('#pdf-file-input');

  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) onFileSelected(file);
  });
  fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) onFileSelected(file);
  });

  if (!ledger) return;

  const { meta, audit, entries, totals } = ledger;
  const auditCard = document.createElement('section');
  auditCard.className = 'card';
  auditCard.innerHTML = `
    <h2>Pre-Export Audit Summary</h2>
    <p style="margin: 0 0 10px; color: var(--ink-muted); font-size: 0.9rem;">
      <strong>${escapeHtml(meta.company)}</strong> — ${escapeHtml(meta.accountName || 'Account')}
      ${meta.accountGroup ? `(${escapeHtml(meta.accountGroup)})` : ''}
      ${meta.dateRange ? ` • <span class="mono">${escapeHtml(meta.dateRange)}</span>` : ''}
    </p>

    <div class="banner ${audit.passed ? 'banner-ok' : 'banner-err'}">
      ${
        audit.passed
          ? `Audit Passed: Opening (${formatAccountingBalance(audit.opening)}) + Debits (${formatAmount(audit.totalDebits)}) − Credits (${formatAmount(audit.totalCredits)}) = Closing (${formatAccountingBalance(audit.expectedClosing)}${audit.expectedClosing < 0 ? ' Credit / Payable' : ''})`
          : `Audit Warning: Expected Closing ${formatAccountingBalance(audit.expectedClosing)} ≠ PDF Closing ${formatAccountingBalance(audit.actualClosing)} (Discrepancy: ${formatAmount(audit.discrepancy)})`
      }
    </div>

    <div class="audit-grid">
      <div class="stat-box">
        <div class="stat-label">Opening Balance</div>
        <div class="stat-val mono">${formatAccountingBalance(audit.opening)}</div>
        ${audit.opening < 0 ? '<div style="font-size: 0.75rem; color: var(--accent); font-weight: 600;">Credit / Payable</div>' : ''}
      </div>
      <div class="stat-box">
        <div class="stat-label">Total Debits</div>
        <div class="stat-val mono">${formatAmount(audit.totalDebits)}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Total Credits</div>
        <div class="stat-val mono">${formatAmount(audit.totalCredits)}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Closing Balance</div>
        <div class="stat-val mono">${formatAccountingBalance(audit.actualClosing)}</div>
        ${audit.actualClosing < 0 ? '<div style="font-size: 0.75rem; color: var(--accent); font-weight: 600;">Credit / Payable</div>' : ''}
      </div>
      <div class="stat-box">
        <div class="stat-label">Vouchers Parsed</div>
        <div class="stat-val mono">${entries.length}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Total Bill Discount</div>
        <div class="stat-val mono">${formatAmount(totals?.totalDiscount || 0)}</div>
      </div>
    </div>

    ${
      audit.warnings.length > 0
        ? `<div class="banner banner-warn">
            <strong>Parser & Audit Notes (${audit.warnings.length}):</strong>
            <ul style="margin: 6px 0 0; padding-left: 18px;">
              ${audit.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}
            </ul>
          </div>`
        : ''
    }

    <div class="step-footer">
      <span></span>
      <button class="btn btn-primary" id="step1-next-btn">Continue to Check Names →</button>
    </div>
  `;

  container.appendChild(auditCard);
  auditCard.querySelector('#step1-next-btn').addEventListener('click', onNextStep);
}
