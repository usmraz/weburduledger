import {
  exportVocabCSV,
  exportVocabJSON,
  parseVocabCSV,
  parseVocabJSON,
} from '../vocab/vocabStore.js';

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

export function renderVocabModal(modalRoot, state, { onClose, onAddOrUpdate, onDelete, onBulkImport }) {
  if (!state.showVocabModal) {
    modalRoot.innerHTML = '';
    return;
  }

  const entries = [...state.vocabMap.values()].sort((a, b) => a.source.localeCompare(b.source));

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="vocab-backdrop">
      <div class="modal-panel" role="dialog" aria-modal="true" aria-label="Vocabulary Manager">
        <div class="modal-header">
          <h3 style="margin: 0; font-size: 1rem;">Local Vocabulary Manager (${entries.length} entries)</h3>
          <button class="btn btn-sm" id="close-vocab-btn">Close</button>
        </div>
        <div class="modal-body">
          <div style="display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px;">
            <button class="btn btn-sm" id="export-json-btn">Export JSON</button>
            <button class="btn btn-sm" id="export-csv-btn">Export CSV</button>
            <button class="btn btn-sm" id="import-vocab-btn">Import JSON / CSV</button>
            <input type="file" id="import-vocab-file" accept=".json,.csv" style="display: none;" />
          </div>

          <form id="add-vocab-form" style="display: grid; grid-template-columns: 1.5fr 1.5fr 1fr auto; gap: 8px; margin-bottom: 14px;">
            <input type="text" class="input" id="new-vocab-source" placeholder="English term" required />
            <input type="text" class="input urdu-input" id="new-vocab-urdu" placeholder="اردو ترجمہ" required />
            <select class="input" id="new-vocab-cat">
              <option value="sku">SKU</option>
              <option value="customer">Customer</option>
              <option value="label">Label</option>
              <option value="custom">Custom</option>
            </select>
            <button type="submit" class="btn btn-primary btn-sm">Add</button>
          </form>

          <input type="search" class="input" id="vocab-search-input" placeholder="Filter vocabulary..." style="margin-bottom: 10px;" />

          <table class="data-table" id="vocab-table">
            <thead>
              <tr>
                <th>English</th>
                <th>Urdu</th>
                <th>Category</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${entries
                .map(
                  (e) => `
                <tr data-search="${escapeHtml((e.source + ' ' + e.urdu + ' ' + (e.category || '')).toLowerCase())}">
                  <td>${escapeHtml(e.source)}</td>
                  <td class="urdu">${escapeHtml(e.urdu)}</td>
                  <td class="mono" style="font-size: 0.78rem;">${escapeHtml(e.category || 'custom')}</td>
                  <td style="text-align: right;">
                    <button class="btn btn-sm delete-vocab-btn" data-source="${escapeHtml(e.source)}">Delete</button>
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  modalRoot.querySelector('#close-vocab-btn').addEventListener('click', onClose);
  modalRoot.querySelector('#vocab-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'vocab-backdrop') onClose();
  });

  modalRoot.querySelector('#export-json-btn').addEventListener('click', () => {
    downloadFile('naya-sawera-vocab.json', exportVocabJSON(entries), 'application/json');
  });
  modalRoot.querySelector('#export-csv-btn').addEventListener('click', () => {
    downloadFile('naya-sawera-vocab.csv', exportVocabCSV(entries), 'text/csv;charset=utf-8');
  });

  const fileInput = modalRoot.querySelector('#import-vocab-file');
  modalRoot.querySelector('#import-vocab-btn').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    try {
      const parsed = file.name.toLowerCase().endsWith('.csv')
        ? parseVocabCSV(text)
        : parseVocabJSON(text);
      await onBulkImport(parsed);
    } catch (err) {
      alert(`Import failed: ${err.message}`);
    }
  });

  modalRoot.querySelector('#add-vocab-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const source = modalRoot.querySelector('#new-vocab-source').value.trim();
    const urdu = modalRoot.querySelector('#new-vocab-urdu').value.trim();
    const category = modalRoot.querySelector('#new-vocab-cat').value;
    if (source && urdu) {
      await onAddOrUpdate({ source, urdu, category });
    }
  });

  modalRoot.querySelector('#vocab-search-input').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    modalRoot.querySelectorAll('#vocab-table tbody tr').forEach((tr) => {
      tr.style.display = !q || tr.dataset.search.includes(q) ? '' : 'none';
    });
  });

  modalRoot.querySelectorAll('.delete-vocab-btn').forEach((btn) => {
    btn.addEventListener('click', () => onDelete(btn.dataset.source));
  });
}
