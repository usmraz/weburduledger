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

function renderDiscountSummary(discountSummary, inline = false) {
  if (!discountSummary?.hasDiscount) return '';
  const cls = inline ? 'bill-discount-inline' : 'bill-discount-bar';
  return `<div class="${cls}">
    <span><strong>${FIXED_URDU_LABELS.grossAmount}:</strong> <span class="mono" dir="ltr">${formatAmount(discountSummary.grossTotal)}</span></span>
    <span><strong>${FIXED_URDU_LABELS.discount}:</strong> <span class="mono" dir="ltr">${formatAmount(discountSummary.discountAmount)}</span></span>
    ${
      discountSummary.taxAmount > 0
        ? `<span><strong>${FIXED_URDU_LABELS.tax}:</strong> <span class="mono" dir="ltr">${formatAmount(discountSummary.taxAmount)}</span></span>`
        : ''
    }
    <span><strong>${FIXED_URDU_LABELS.netAmount}:</strong> <span class="mono" dir="ltr">${formatAmount(discountSummary.netAmount)}</span></span>
  </div>`;
}

function formatItemUnit(rawUnit) {
  const u = String(rawUnit || '').trim();
  if (!u || /^pcs$/i.test(u) || u === 'عدد') return 'Pcs';
  if (/^nos$/i.test(u)) return 'nos';
  return u;
}

function renderCompactItems(entry, vocabMap) {
  if (!entry.items || entry.items.length === 0) return '';
  return `
    <div class="item-list">
      ${entry.items
        .map((item) => {
          const itemUrdu = translateTerm(item.name, vocabMap);
          const unitLabel = formatItemUnit(item.unit);
          return `
            <div class="item-line compact-item-line">
              <span class="item-name">• ${escapeHtml(itemUrdu)}${item.description ? ` <span class="desc-party">(${escapeHtml(item.description)})</span>` : ''}</span>
              <span class="item-math num" dir="ltr">${formatAmount(item.qty)} ${escapeHtml(unitLabel)} × ${formatAmount(item.rate)} = ${formatAmount(item.grossLineTotal)}</span>
            </div>
          `;
        })
        .join('')}
      ${renderDiscountSummary(entry.discountSummary, true)}
    </div>
  `;
}

function renderBalanceCell(value) {
  if (value === null || value === undefined) return '—';
  if (value < 0) {
    return `<span class="num">${formatAccountingBalance(value)}</span> <span class="bal-cr-unit">${FIXED_URDU_LABELS.creditShort}</span>`;
  }
  return `<span class="num">${formatAmount(value)}</span>`;
}

function renderVoucherGroup(entry, vocabMap, layoutMode = 'compact') {
  const particularsUrdu = entry.particulars
    ? translateTerm(entry.particulars, vocabMap)
    : '—';
  const narrationUrdu = entry.narration ? translateTerm(entry.narration, vocabMap) : '';
  const vchTypeUrdu = entry.vchType ? translateTerm(entry.vchType, vocabMap) : '';
  const isCreditVoucher =
    entry.category === 'RECEIPT' ||
    entry.category === 'SALES_RETURN' ||
    entry.category === 'JOURNAL';

  if (layoutMode === 'compact') {
    const compactItemsHtml = renderCompactItems(entry, vocabMap);
    return `
      <tbody class="voucher-group">
        <tr class="voucher-main-row">
          <td>
            <div class="vch-date num">${escapeHtml(entry.date)}</div>
            <div class="vch-no">${
              vchTypeUrdu
                ? `<span class="vch-type-label${isCreditVoucher ? ' vch-type-credit' : ''}">${escapeHtml(vchTypeUrdu)}</span> `
                : ''
            }<span class="num">${escapeHtml(entry.vchNo || '—')}</span></div>
          </td>
          <td>
            <span class="desc-main">${escapeHtml(particularsUrdu)}</span>${narrationUrdu ? ` <span class="desc-party">— ${escapeHtml(narrationUrdu)}</span>` : ''}
            ${compactItemsHtml}
          </td>
          <td class="num-cell debit-val">${entry.debit > 0 ? `<span class="num">${formatAmount(entry.debit)}</span>` : '<span class="muted">—</span>'}</td>
          <td class="num-cell credit-val">${entry.credit > 0 ? `<span class="num">${formatAmount(entry.credit)}</span>` : '<span class="muted">—</span>'}</td>
          <td class="num-cell bal-val">${renderBalanceCell(entry.runningBalance)}</td>
        </tr>
      </tbody>
    `;
  }

  const detailedItemsRowHtml =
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
                  const unitLabel = formatItemUnit(item.unit);
                  return `
                    <tr>
                      <td>${escapeHtml(itemUrdu)}</td>
                      <td class="num" dir="ltr">${formatAmount(item.qty)} ${escapeHtml(unitLabel)}</td>
                      <td class="num">${formatAmount(item.rate)}</td>
                      <td class="num">${formatAmount(item.grossLineTotal)}</td>
                      <td>${escapeHtml(item.description || '')}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
          ${renderDiscountSummary(entry.discountSummary, false)}
        </td>
      </tr>
    `
      : '';

  return `
    <tbody class="voucher-group">
      <tr class="voucher-main-row">
        <td class="num">${escapeHtml(entry.date)}</td>
        <td>
          <div class="voucher-particulars">${escapeHtml(particularsUrdu)}</div>
          ${narrationUrdu ? `<div class="voucher-narration">${escapeHtml(narrationUrdu)}</div>` : ''}
        </td>
        <td class="num">${escapeHtml(entry.vchNo || '—')}</td>
        <td>${
          vchTypeUrdu
            ? `<span class="vch-type-label${isCreditVoucher ? ' vch-type-credit' : ''}">${escapeHtml(vchTypeUrdu)}</span>`
            : ''
        }</td>
        <td class="num">${entry.debit > 0 ? formatAmount(entry.debit) : '—'}</td>
        <td class="num">${entry.credit > 0 ? formatAmount(entry.credit) : '—'}</td>
        <td class="num">${renderBalanceCell(entry.runningBalance)}</td>
      </tr>
      ${detailedItemsRowHtml}
    </tbody>
  `;
}

export function renderStep3Preview(
  container,
  state,
  callbacks
) {
  const { onUpdateTypography, onPrevStep, onUpdatePreviewLayout } = callbacks;
  const { ledger, vocabMap, typography } = state;
  const layoutMode = state.previewLayout === 'detailed' ? 'detailed' : 'compact';
  const { meta, audit, entries, totals } = ledger;

  const accountUrdu = translateTerm(meta.accountName, vocabMap);
  const groupUrdu = translateTerm(meta.accountGroup, vocabMap);

  const tableHtml =
    layoutMode === 'compact'
      ? `
      <table class="ledger urdu-ledger-table">
        <thead>
          <tr>
            <th style="width: 17%;">تاریخ / واؤچر</th>
            <th style="width: 49%;">تفصیل و آئٹم بریک ڈاؤن</th>
            <th class="num-col" style="width: 11%;">${FIXED_URDU_LABELS.debit}</th>
            <th class="num-col" style="width: 11%;">${FIXED_URDU_LABELS.credit}</th>
            <th class="num-col" style="width: 12%;">${FIXED_URDU_LABELS.balance}</th>
          </tr>
        </thead>
        <tbody>
          <tr class="opening-row">
            <td>—</td>
            <td>${FIXED_URDU_LABELS.openingBalance}${audit.opening < 0 ? ` <span class="sheet-cr-note">(${FIXED_URDU_LABELS.creditBalance})</span>` : ''}</td>
            <td class="num-cell muted">—</td>
            <td class="num-cell muted">—</td>
            <td class="num-cell">${renderBalanceCell(audit.opening)}</td>
          </tr>
        </tbody>
        ${entries.map((entry) => renderVoucherGroup(entry, vocabMap, 'compact')).join('')}
        <tbody>
          <tr class="total-row">
            <td>—</td>
            <td>${FIXED_URDU_LABELS.currentTotal}</td>
            <td class="num-cell"><span class="num">${formatAmount(audit.totalDebits)}</span></td>
            <td class="num-cell"><span class="num">${formatAmount(audit.totalCredits)}</span></td>
            <td class="num-cell muted">—</td>
          </tr>
          <tr class="closing-row">
            <td>—</td>
            <td>${FIXED_URDU_LABELS.closingBalance} | ${FIXED_URDU_LABELS.totalDiscount}: <span class="num">${formatAmount(totals?.totalDiscount || 0)}</span>${audit.actualClosing < 0 ? ` | <span class="sheet-cr-note">${FIXED_URDU_LABELS.creditBalance}</span>` : ''}</td>
            <td class="num-cell muted">—</td>
            <td class="num-cell muted">—</td>
            <td class="num-cell">${renderBalanceCell(audit.actualClosing)}</td>
          </tr>
        </tbody>
      </table>
      `
      : `
      <div class="sheet-opening-bar">
        <span>${FIXED_URDU_LABELS.ledgerTitle}</span>
        <span>${FIXED_URDU_LABELS.openingBalance}: <span class="mono" dir="ltr">${formatAccountingBalance(audit.opening)}</span>${audit.opening < 0 ? ` <span class="sheet-cr-note">(${FIXED_URDU_LABELS.creditBalance})</span>` : ''}</span>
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
        ${entries.map((entry) => renderVoucherGroup(entry, vocabMap, 'detailed')).join('')}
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
          ${audit.actualClosing < 0 ? `<div class="sheet-cr-note">${FIXED_URDU_LABELS.creditBalance}</div>` : ''}
        </div>
      </footer>
      `;

  container.innerHTML = `
    <div class="toolbar preview-toolbar no-print">
      <div class="slider-group">
        <div class="layout-toggle" role="group" aria-label="Preview layout mode">
          <button type="button" class="btn btn-sm ${layoutMode === 'compact' ? 'btn-primary' : ''}" id="layout-compact-btn">Compact</button>
          <button type="button" class="btn btn-sm ${layoutMode === 'detailed' ? 'btn-primary' : ''}" id="layout-detailed-btn">Detailed</button>
        </div>
        <label>
          Font Size (<span class="mono" id="font-size-val">${typography.fontSize}px</span>)
          <input type="range" id="font-size-slider" min="11" max="20" step="0.5" value="${typography.fontSize}" />
        </label>
        <label>
          Line Height (<span class="mono" id="line-height-val">${typography.lineHeight}</span>)
          <input type="range" id="line-height-slider" min="1.5" max="2.8" step="0.05" value="${typography.lineHeight}" />
        </label>
      </div>
      <div style="display: flex; gap: 10px;">
        <button class="btn" id="step3-prev-btn">← Check Names</button>
        <button class="btn btn-primary" id="print-pdf-btn">Print / Save as PDF</button>
      </div>
    </div>

    <div class="ledger-sheet ${layoutMode === 'compact' ? 'layout-compact' : 'layout-detailed'}" id="ledger-sheet" dir="rtl">
      <header class="doc-header">
        <div>
          <h1 class="doc-title">${FIXED_URDU_LABELS.company}</h1>
          <p class="doc-subtitle">${escapeHtml(accountUrdu)}${groupUrdu ? ` — ${escapeHtml(groupUrdu)}` : ''}</p>
        </div>
        <div class="doc-meta">
          <div>${FIXED_URDU_LABELS.franchiseCodeLabel}: <span class="num" dir="ltr">${FIXED_URDU_LABELS.franchiseCode}</span></div>
          <div>${FIXED_URDU_LABELS.periodLabel}: <span class="num date-range" dir="ltr">${escapeHtml(meta.dateRange || '')}</span></div>
          <div>${layoutMode === 'compact' ? 'مختصر رپورٹ' : 'تفصیلی رپورٹ'}</div>
        </div>
      </header>

      ${tableHtml}
    </div>
  `;

  const applyTypo = () => {
    document.documentElement.style.setProperty('--urdu-font-size', `${typography.fontSize}px`);
    document.documentElement.style.setProperty('--urdu-line-height', String(typography.lineHeight));
  };
  applyTypo();

  const setLayout = (mode) => {
    if (onUpdatePreviewLayout) {
      onUpdatePreviewLayout(mode);
    } else {
      state.previewLayout = mode;
      renderStep3Preview(container, state, callbacks);
    }
  };
  container.querySelector('#layout-compact-btn').addEventListener('click', () => setLayout('compact'));
  container.querySelector('#layout-detailed-btn').addEventListener('click', () => setLayout('detailed'));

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
