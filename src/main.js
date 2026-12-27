import './ui/styles.css';
import './ui/print.css';

import { extractLedgerFromPdf } from './parser/pdfExtractor.js';
import { classifyAndAuditLedger } from './parser/classifierAndAudit.js';
import { applyDiscountRules } from './ledger/discounts.js';
import {
  deleteVocabEntry,
  loadSettings,
  loadVocabMap,
  saveSettings,
  saveVocabEntries,
} from './vocab/vocabStore.js';
import { collectUnmappedTerms, translateViaAppsScript } from './vocab/translator.js';
import { renderStep1Upload } from './ui/step1Upload.js';
import { renderStep2Names } from './ui/step2Names.js';
import { renderStep3Preview } from './ui/step3Preview.js';
import { renderVocabModal } from './ui/vocabModal.js';

const state = {
  step: 1,
  fileName: '',
  isParsing: false,
  parseError: null,
  ledger: null,
  vocabMap: new Map(),
  unmappedTerms: [],
  settings: loadSettings(),
  isTranslating: false,
  appsScriptStatus: null,
  showVocabModal: false,
  typography: {
    fontSize: 13,
    lineHeight: 2.15,
  },
};

function refreshUnmapped() {
  if (!state.ledger) {
    state.unmappedTerms = [];
    return;
  }
  const existingDrafts = new Map(state.unmappedTerms.map((t) => [t.key, t.urdu]));
  const fresh = collectUnmappedTerms(state.ledger, state.vocabMap);
  state.unmappedTerms = fresh.map((t) => ({
    ...t,
    urdu: existingDrafts.get(t.key) || t.urdu || '',
  }));
}

async function handleFileSelected(file) {
  state.fileName = file.name;
  state.isParsing = true;
  state.parseError = null;
  render();

  try {
    const buffer = await file.arrayBuffer();
    const rawLedger = await extractLedgerFromPdf(new Uint8Array(buffer));
    const audited = classifyAndAuditLedger(rawLedger);
    state.ledger = applyDiscountRules(audited);
    state.appsScriptStatus = null;
    refreshUnmapped();
  } catch (err) {
    state.parseError = `Failed to parse PDF: ${err?.message || 'Unknown error'}`;
    state.ledger = null;
  } finally {
    state.isParsing = false;
    render();
  }
}

async function handleTranslateAppsScript() {
  const missing = state.unmappedTerms.filter((t) => !t.urdu.trim()).map((t) => t.source);
  if (missing.length === 0) return;

  state.isTranslating = true;
  state.appsScriptStatus = null;
  render();

  const res = await translateViaAppsScript(missing, {
    url: state.settings.appsScriptUrl,
    token: state.settings.appsScriptToken,
  });

  state.isTranslating = false;
  if (!res.ok) {
    state.appsScriptStatus = { error: res.error };
  } else {
    let filled = 0;
    for (const term of state.unmappedTerms) {
      if (res.translations[term.source]) {
        term.urdu = res.translations[term.source];
        filled++;
      }
    }
    state.appsScriptStatus = {
      message: `Received ${filled} translation(s) from Apps Script. Review and click Save before continuing.`,
    };
  }
  render();
}

async function handleSaveDrafts() {
  const toSave = state.unmappedTerms.filter((t) => t.urdu && t.urdu.trim());
  if (toSave.length > 0) {
    await saveVocabEntries(toSave);
    state.vocabMap = await loadVocabMap();
    refreshUnmapped();
    state.appsScriptStatus = { message: `Saved ${toSave.length} term(s) to local vocabulary.` };
    render();
  }
}

function render() {
  const root = document.getElementById('app');
  root.innerHTML = `
    <div class="app-shell">
      <header class="app-header no-print">
        <div class="brand-block">
          <h1>Naya Sawera Urdu Ledger Web</h1>
          <div class="brand-sub">
            <span>Naya Sawera Ghotki • Franchise Code <strong class="mono">26289585</strong></span>
            <span class="urdu" style="font-size: 0.95rem; color: var(--accent);">نیا سویرا گھوٹکی</span>
          </div>
        </div>
        <div class="header-actions">
          <button class="btn" id="open-vocab-btn">Vocabulary (${state.vocabMap.size})</button>
        </div>
      </header>

      <nav class="stepper no-print" aria-label="Workflow steps">
        <button class="step-tab ${state.step === 1 ? 'active' : ''}" data-step="1">
          <span class="step-num">1</span>
          <span>Upload PDF & Audit</span>
        </button>
        <button class="step-tab ${state.step === 2 ? 'active' : ''}" data-step="2" ${!state.ledger ? 'disabled' : ''}>
          <span class="step-num">2</span>
          <span>Check Names (${state.unmappedTerms.length})</span>
        </button>
        <button class="step-tab ${state.step === 3 ? 'active' : ''}" data-step="3" ${!state.ledger ? 'disabled' : ''}>
          <span class="step-num">3</span>
          <span>RTL Preview & Print</span>
        </button>
      </nav>

      <main id="step-content"></main>
      <div id="modal-root" class="no-print"></div>
    </div>
  `;

  root.querySelector('#open-vocab-btn').addEventListener('click', () => {
    state.showVocabModal = true;
    render();
  });

  root.querySelectorAll('.step-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number(btn.dataset.step);
      if (target === 1 || state.ledger) {
        state.step = target;
        render();
      }
    });
  });

  const stepContent = root.querySelector('#step-content');
  if (state.step === 1) {
    renderStep1Upload(stepContent, state, {
      onFileSelected: handleFileSelected,
      onNextStep: () => {
        state.step = 2;
        render();
      },
    });
  } else if (state.step === 2) {
    renderStep2Names(stepContent, state, {
      onTranslateAppsScript: handleTranslateAppsScript,
      onSaveDrafts: handleSaveDrafts,
      onUpdateDraft: (idx, val) => {
        if (state.unmappedTerms[idx]) state.unmappedTerms[idx].urdu = val;
      },
      onUpdateSettings: (newSettings) => {
        state.settings = newSettings;
        saveSettings(newSettings);
      },
      onPrevStep: () => {
        state.step = 1;
        render();
      },
      onNextStep: () => {
        state.step = 3;
        render();
      },
    });
  } else if (state.step === 3) {
    renderStep3Preview(stepContent, state, {
      onUpdateTypography: (typo) => {
        state.typography = typo;
      },
      onPrevStep: () => {
        state.step = 2;
        render();
      },
    });
  }

  const modalRoot = root.querySelector('#modal-root');
  renderVocabModal(modalRoot, state, {
    onClose: () => {
      state.showVocabModal = false;
      render();
    },
    onAddOrUpdate: async (entry) => {
      await saveVocabEntries([entry]);
      state.vocabMap = await loadVocabMap();
      refreshUnmapped();
      render();
    },
    onDelete: async (source) => {
      await deleteVocabEntry(source);
      state.vocabMap = await loadVocabMap();
      refreshUnmapped();
      render();
    },
    onBulkImport: async (entries) => {
      await saveVocabEntries(entries);
      state.vocabMap = await loadVocabMap();
      refreshUnmapped();
      render();
    },
  });
}

(async function init() {
  state.vocabMap = await loadVocabMap();
  render();
})();
