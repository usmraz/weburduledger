import { formatAccountingBalance, formatAmount } from '../parser/numberParser.js';
import { FIXED_URDU_LABELS } from '../vocab/defaultVocab.js';
import { translateTerm } from '../vocab/translator.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderVoucherGroup(entry, vocabMap) {
  const particularsUrdu = entry.particulars
    ? translateTerm(entry.particulars, vocabMap)
    : '—';
  const narrationUrdu = entry.narration ? translateTerm(entry.narration, vocabMap) : '';
  const vchTypeUrdu = entry.vchType ? translateTerm(entry.vchType, vocabMap) : '';

  const itemsHtml =
    entry.items && entry.items.length > 0
      ? `
      <tr class="voucher-items-row">
        <td colspan="7">
          <table class="items-subtable">
            <thead>
              <tr>
                <th>${FIXED_URDU_LABELS.item}</th>
                <th class="num">${FIXED_URDU_LABELS.qty}</th>
                <th class="num">${FIXED_URDU_LABELS.rate}</th>
                <th class="num">${FIXED_URDU_LABELS.lineTotal}</th>
                <th>تفصیل</th>
              </tr>
            </thead>
            <tbody>
              ${entry.items
                .map((item) => {
                  const itemUrdu = translateTerm(item.name, vocabMap);
                  const unitUrdu = item.unit ? translateTerm(item.unit, vocabMap) : '';
                  return `
                    <tr>
                      <td>${escapeHtml(itemUrdu)}</td>
                      <td class="num">${formatAmount(item.qty)} ${escapeHtml(unitUrdu)}</td>
                      <td class="num">${formatAmount(item.rate)}</td>
                      <td class="num">${formatAmount(item.grossLineTotal)}</td>
                      <td>${escapeHtml(item.description || '')}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
          ${
            entry.discountSummary?.hasDiscount
              ? `<div class="bill-discount-bar">
                  <span><strong>${FIXED_URDU_LABELS.grossAmount}:</strong> <span class="mono">${formatAmount(entry.discountSummary.grossTotal)}</span></span>
                  <span><strong>${FIXED_URDU_LABELS.discount}:</strong> <span class="mono">${formatAmount(entry.discountSummary.discountAmount)}</span></span>
                  ${
                    entry.discountSummary.taxAmount > 0
                      ? `<span><strong>${FIXED_URDU_LABELS.tax}:</strong> <span class="mono">${formatAmount(entry.discountSummary.taxAmount)}</span></span>`
                      : ''
                  }
                  <span><strong>${FIXED_URDU_LABELS.netAmount}:</strong> <span class="mono">${formatAmount(entry.discountSummary.netAmount)}</span></span>
                </div>`
              : ''
          }
        </td>
      </tr>
    `
      : '';

  return `
    <tbody class="voucher-group">
      <tr class="voucher-main-row">
        <td class="num">${escapeHtml(entry.date)}</td>
        <td>
          <div>${escapeHtml(particularsUrdu)}</div>
          ${narrationUrdu ? `<div class="voucher-narration">${escapeHtml(narrationUrdu)}</div>` : ''}
        </td>
        <td class="num">${escapeHtml(entry.vchNo || '—')}</td>
        <td>${escapeHtml(vchTypeUrdu)}</td>
        <td class="num">${entry.debit > 0 ? formatAmount(entry.debit) : '—'}</td>
        <td class="num">${entry.credit > 0 ? formatAmount(entry.credit) : '—'}</td>
        <td class="num">${
          entry.runningBalance !== null && entry.runningBalance !== undefined
            ? entry.runningBalance < 0
              ? `${formatAccountingBalance(entry.runningBalance)} <span style="font-family: 'Noto Nastaliq Urdu', serif; font-size: 0.8em;">${FIXED_URDU_LABELS.creditShort}</span>`
              : formatAmount(entry.runningBalance)
            : '—'
        }</td>
      </tr>
      ${itemsHtml}
    </tbody>
  `;
}

export function renderStep3Preview(
  container,
  state,
  { onUpdateTypography, onPrevStep }
) {
  const { ledger, vocabMap, typography } = state;
  const { meta, audit, entries, totals } = ledger;

  const accountUrdu = translateTerm(meta.accountName, vocabMap);
  const groupUrdu = translateTerm(meta.accountGroup, vocabMap);

  container.innerHTML = `
    <div class="toolbar preview-toolbar no-print">
      <div class="slider-group">
        <label>
          Font Size (<span class="mono" id="font-size-val">${typography.fontSize}px</span>)
          <input type="range" id="font-size-slider" min="11" max="20" step="0.5" value="${typography.fontSize}" />
        </label>
        <label>
          Line Height (<span class="mono" id="line-height-val">${typography.lineHeight}</span>)
          <input type="range" id="line-height-slider" min="1.6" max="2.8" step="0.05" value="${typography.lineHeight}" />
        </label>
      </div>
      <div style="display: flex; gap: 10px;">
        <button class="btn" id="step3-prev-btn">← Check Names</button>
        <button class="btn btn-primary" id="print-pdf-btn">Print / Save as PDF</button>
      </div>
    </div>

    <div class="ledger-sheet" id="ledger-sheet" dir="rtl">
      <header class="sheet-header">
        <div>
          <div class="sheet-company">${FIXED_URDU_LABELS.company}</div>
          <div class="sheet-meta">
            ${FIXED_URDU_LABELS.franchiseCodeLabel}: <span class="mono">${FIXED_URDU_LABELS.franchiseCode}</span>
          </div>
        </div>
        <div style="text-align: left;">
          <div style="font-weight: 700; font-size: 1.1em;">${escapeHtml(accountUrdu)}</div>
          <div class="sheet-meta">
            ${groupUrdu ? `${escapeHtml(groupUrdu)} • ` : ''}
            <span class="mono">${escapeHtml(meta.dateRange || '')}</span>
          </div>
        </div>
      </header>

      <div style="display: flex; justify-content: space-between; margin-bottom: 10px; font-weight: 600;">
        <span>${FIXED_URDU_LABELS.ledgerTitle}</span>
        <span>${FIXED_URDU_LABELS.openingBalance}: <span class="mono" dir="ltr">${formatAccountingBalance(audit.opening)}</span>${audit.opening < 0 ? ` <span style="font-size: 0.85em; color: var(--accent);">(${FIXED_URDU_LABELS.creditBalance})</span>` : ''}</span>
      </div>

      <table class="urdu-ledger-table">
        <thead>
          <tr>
            <th class="num">${FIXED_URDU_LABELS.date}</th>
            <th>${FIXED_URDU_LABELS.particulars}</th>
            <th class="num">${FIXED_URDU_LABELS.vchNo}</th>
            <th>${FIXED_URDU_LABELS.vchType}</th>
            <th class="num">${FIXED_URDU_LABELS.debit}</th>
            <th class="num">${FIXED_URDU_LABELS.credit}</th>
            <th class="num">${FIXED_URDU_LABELS.balance}</th>
          </tr>
        </thead>
        ${entries.map((entry) => renderVoucherGroup(entry, vocabMap)).join('')}
      </table>

      <footer class="sheet-footer-totals">
        <div class="footer-total-box">
          <div>${FIXED_URDU_LABELS.currentTotal} (${FIXED_URDU_LABELS.debit})</div>
          <div class="mono" style="font-weight: 700;">${formatAmount(audit.totalDebits)}</div>
        </div>
        <div class="footer-total-box">
          <div>${FIXED_URDU_LABELS.currentTotal} (${FIXED_URDU_LABELS.credit})</div>
          <div class="mono" style="font-weight: 700;">${formatAmount(audit.totalCredits)}</div>
        </div>
        <div class="footer-total-box">
          <div>${FIXED_URDU_LABELS.totalDiscount}</div>
          <div class="mono" style="font-weight: 700;">${formatAmount(totals?.totalDiscount || 0)}</div>
        </div>
        <div class="footer-total-box">
          <div>${FIXED_URDU_LABELS.closingBalance}</div>
          <div class="mono" dir="ltr" style="font-weight: 700;">${formatAccountingBalance(audit.actualClosing)}</div>
          ${audit.actualClosing < 0 ? `<div style="font-size: 0.82em; color: var(--accent); font-weight: 600;">${FIXED_URDU_LABELS.creditBalance}</div>` : ''}
        </div>
      </footer>
    </div>
  `;

  const applyTypo = () => {
    document.documentElement.style.setProperty('--urdu-font-size', `${typography.fontSize}px`);
    document.documentElement.style.setProperty('--urdu-line-height', String(typography.lineHeight));
  };
  applyTypo();

  const fsSlider = container.querySelector('#font-size-slider');
  const lhSlider = container.querySelector('#line-height-slider');
  fsSlider.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    container.querySelector('#font-size-val').textContent = `${val}px`;
    onUpdateTypography({ fontSize: val, lineHeight: Number(lhSlider.value) });
    document.documentElement.style.setProperty('--urdu-font-size', `${val}px`);
  });
  lhSlider.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    container.querySelector('#line-height-val').textContent = String(val);
    onUpdateTypography({ fontSize: Number(fsSlider.value), lineHeight: val });
    document.documentElement.style.setProperty('--urdu-line-height', String(val));
  });

  container.querySelector('#step3-prev-btn').addEventListener('click', onPrevStep);
  container.querySelector('#print-pdf-btn').addEventListener('click', () => window.print());
}
