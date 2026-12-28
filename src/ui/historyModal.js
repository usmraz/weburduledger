import { formatAccountingBalance, formatAmount } from '../parser/numberParser.js';
import { exportHistoryJSON, parseHistoryJSON } from '../history/historyStore.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function formatTimestamp(ts) {
  try {
    return new Date(ts).toLocaleString();
  } catch {
    return String(ts || '');
  }
}

export function renderHistoryModal(
  modalRoot,
  state,
  { onClose, onLoadRun, onDeleteRun, onClearAll, onImportHistory }
) {
  if (!state.showHistoryModal) return;

  const entries = state.historyList || [];

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="history-backdrop">
      <div class="modal-panel" role="dialog" aria-modal="true" aria-label="Conversion History">
        <div class="modal-header">
          <h3 style="margin: 0; font-size: 1rem;">Local Conversion History (${entries.length} / 50)</h3>
          <button class="btn btn-sm" id="close-history-btn">Close</button>
        </div>
        <div class="modal-body">
          <div style="display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; margin-bottom: 14px;">
            <div style="display: flex; flex-wrap: wrap; gap: 8px;">
              <button class="btn btn-sm" id="export-history-json-btn" ${entries.length === 0 ? 'disabled' : ''}>Export JSON</button>
              <button class="btn btn-sm" id="import-history-btn">Import JSON</button>
              <input type="file" id="import-history-file" accept=".json" style="display: none;" />
            </div>
            <button class="btn btn-sm btn-danger" id="clear-history-btn" ${entries.length === 0 ? 'disabled' : ''}>Clear All</button>
          </div>

          ${
            entries.length === 0
              ? `<div class="banner banner-warn">No conversion runs saved yet. Reach Step 3 (RTL Preview) to save a run automatically.</div>`
              : `<div class="history-list">
                  ${entries
                    .map(
                      (item) => `
                    <div class="history-item" data-id="${escapeHtml(item.id)}">
                      <div class="history-item-main">
                        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                          <strong>${escapeHtml(item.accountTitle)}</strong>
                          <span class="badge ${item.auditStatus === 'matched' ? 'badge-ok' : 'badge-warn'}">
                            ${item.auditStatus === 'matched' ? 'Audit Matched' : 'Audit Warning'}
                          </span>
                        </div>
                        <div class="history-meta">
                          <span class="mono">${escapeHtml(item.sourceFileName)}</span>
                          ${item.dateRange ? ` • <span class="mono">${escapeHtml(item.dateRange)}</span>` : ''}
                          • <span>${escapeHtml(formatTimestamp(item.timestamp))}</span>
                        </div>
                        <div class="history-totals mono">
                          <span>Open: ${formatAccountingBalance(item.openingBalance)}${item.openingBalance < 0 ? ' Cr' : ''}</span>
                          <span>Dr: ${formatAmount(item.totalDebits)}</span>
                          <span>Cr: ${formatAmount(item.totalCredits)}</span>
                          <span>Disc: ${formatAmount(item.totalDiscount)}</span>
                          <span>Close: <strong>${formatAccountingBalance(item.closingBalance)}${item.closingBalance < 0 ? ' Cr' : ''}</strong></span>
                        </div>
                      </div>
                      <div class="history-item-actions">
                        <button class="btn btn-primary btn-sm load-history-btn" data-id="${escapeHtml(item.id)}">Open Preview</button>
                        <button class="btn btn-sm delete-history-btn" data-id="${escapeHtml(item.id)}">Delete</button>
                      </div>
                    </div>
                  `
                    )
                    .join('')}
                </div>`
          }
        </div>
      </div>
    </div>
  `;

  modalRoot.querySelector('#close-history-btn').addEventListener('click', onClose);
  modalRoot.querySelector('#history-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'history-backdrop') onClose();
  });

  modalRoot.querySelector('#export-history-json-btn')?.addEventListener('click', () => {
    downloadFile('naya-sawera-history.json', exportHistoryJSON(entries), 'application/json');
  });

  const fileInput = modalRoot.querySelector('#import-history-file');
  modalRoot.querySelector('#import-history-btn').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseHistoryJSON(text);
      await onImportHistory(parsed);
    } catch (err) {
      alert(`History import failed: ${err.message}`);
    }
  });

  modalRoot.querySelector('#clear-history-btn')?.addEventListener('click', () => {
    if (confirm('Clear all saved conversion history from this browser?')) {
      onClearAll();
    }
  });

  modalRoot.querySelectorAll('.load-history-btn').forEach((btn) => {
    btn.addEventListener('click', () => onLoadRun(btn.dataset.id));
  });

  modalRoot.querySelectorAll('.delete-history-btn').forEach((btn) => {
    btn.addEventListener('click', () => onDeleteRun(btn.dataset.id));
  });
}
