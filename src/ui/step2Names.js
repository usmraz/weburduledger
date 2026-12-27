function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderStep2Names(
  container,
  state,
  {
    onTranslateAppsScript,
    onSaveDrafts,
    onUpdateDraft,
    onUpdateSettings,
    onPrevStep,
    onNextStep,
  }
) {
  const { unmappedTerms, settings, appsScriptStatus, isTranslating } = state;

  container.innerHTML = `
    <section class="card">
      <h2>Step 2: Check Names & Urdu Approval</h2>
      <p style="margin: 0 0 12px; color: var(--ink-muted); font-size: 0.9rem;">
        Review or edit Urdu translations for unmapped names, narrations, and SKUs.
        Only text labels (never amounts, quantities, or balances) are sent if you use Google Apps Script.
      </p>

      <details style="margin-bottom: 14px; border: 1px solid var(--border); border-radius: 8px; padding: 10px 14px; background: var(--surface-alt);" ${settings.appsScriptUrl ? '' : 'open'}>
        <summary style="cursor: pointer; font-weight: 600; font-size: 0.9rem;">
          Google Apps Script Translation Settings
        </summary>
        <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 10px; margin-top: 10px;">
          <div>
            <label style="font-size: 0.8rem; color: var(--ink-muted); display: block; margin-bottom: 4px;">Apps Script Web App URL</label>
            <input type="url" class="input" id="gas-url-input" placeholder="https://script.google.com/macros/s/.../exec" value="${escapeHtml(settings.appsScriptUrl)}" />
          </div>
          <div>
            <label style="font-size: 0.8rem; color: var(--ink-muted); display: block; margin-bottom: 4px;">Optional Token</label>
            <input type="password" class="input" id="gas-token-input" placeholder="Optional secret token" value="${escapeHtml(settings.appsScriptToken)}" />
          </div>
        </div>
      </details>

      ${
        appsScriptStatus?.error
          ? `<div class="banner banner-err" role="alert">
              <strong>Translation Service Notice:</strong> ${escapeHtml(appsScriptStatus.error)}
            </div>`
          : appsScriptStatus?.message
            ? `<div class="banner banner-ok">${escapeHtml(appsScriptStatus.message)}</div>`
            : ''
      }

      <div style="display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 14px;">
        <button class="btn" id="gas-translate-btn" ${isTranslating || unmappedTerms.length === 0 ? 'disabled' : ''}>
          ${isTranslating ? 'Translating…' : `Translate ${unmappedTerms.length} Unmapped via Apps Script`}
        </button>
        <button class="btn btn-primary" id="save-names-btn" ${unmappedTerms.length === 0 ? 'disabled' : ''}>
          Save Approved Names to Local Vocabulary
        </button>
      </div>

      ${
        unmappedTerms.length === 0
          ? `<div class="banner banner-ok">All names, narrations, and SKUs in this ledger are mapped in your local vocabulary!</div>`
          : `<table class="data-table">
              <thead>
                <tr>
                  <th style="width: 38%;">English Source</th>
                  <th style="width: 14%;">Category</th>
                  <th style="width: 48%;">Urdu Translation (Editable)</th>
                </tr>
              </thead>
              <tbody>
                ${unmappedTerms
                  .map(
                    (term, idx) => `
                  <tr>
                    <td><strong>${escapeHtml(term.source)}</strong></td>
                    <td><span class="mono" style="font-size: 0.78rem; color: var(--ink-muted);">${escapeHtml(term.category)}</span></td>
                    <td>
                      <input
                        type="text"
                        class="input urdu-input term-urdu-input"
                        data-idx="${idx}"
                        placeholder="اردو نام درج کریں..."
                        value="${escapeHtml(term.urdu)}"
                      />
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>`
      }

      <div class="step-footer">
        <button class="btn" id="step2-prev-btn">← Back to Upload</button>
        <button class="btn btn-primary" id="step2-next-btn">Continue to RTL Preview →</button>
      </div>
    </section>
  `;

  const urlInput = container.querySelector('#gas-url-input');
  const tokenInput = container.querySelector('#gas-token-input');
  const syncSettings = () => {
    onUpdateSettings({
      appsScriptUrl: urlInput.value.trim(),
      appsScriptToken: tokenInput.value,
    });
  };
  urlInput.addEventListener('change', syncSettings);
  tokenInput.addEventListener('change', syncSettings);

  container.querySelectorAll('.term-urdu-input').forEach((input) => {
    input.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.idx);
      onUpdateDraft(idx, e.target.value);
    });
  });

  container.querySelector('#gas-translate-btn').addEventListener('click', () => {
    syncSettings();
    onTranslateAppsScript();
  });
  container.querySelector('#save-names-btn').addEventListener('click', onSaveDrafts);
  container.querySelector('#step2-prev-btn').addEventListener('click', onPrevStep);
  container.querySelector('#step2-next-btn').addEventListener('click', async () => {
    await onSaveDrafts();
    onNextStep();
  });
}
