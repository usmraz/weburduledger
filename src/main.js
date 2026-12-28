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
import {
  buildHistorySnapshot,
  clearHistory,
  deleteHistoryEntry,
  importHistoryEntries,
  loadHistoryList,
  saveHistoryEntry,
} from './history/historyStore.js';
import { renderStep1Upload } from './ui/step1Upload.js';
import { renderStep2Names } from './ui/step2Names.js';
import { renderStep3Preview } from './ui/step3Preview.js';
import { renderVocabModal } from './ui/vocabModal.js';
import { renderHistoryModal } from './ui/historyModal.js';

const THEME_STORAGE_KEY = 'ns_urdu_ledger_theme';

function getInitialTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage errors
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

const state = {
  step: 1,
  fileName: '',
  currentRunId: null,
  isParsing: false,
  parseError: null,
  ledger: null,
  vocabMap: new Map(),
  unmappedTerms: [],
  historyList: [],
  settings: loadSettings(),
  isTranslating: false,
  appsScriptStatus: null,
  showVocabModal: false,
  showHistoryModal: false,
  theme: getInitialTheme(),
  previewLayout: 'compact',
  typography: {
    fontSize: 12.5,
    lineHeight: 1.85,
  },
};

applyTheme(state.theme);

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
    state.currentRunId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    state.appsScriptStatus = null;
    refreshUnmapped();
  } catch (err) {
    state.parseError = `Failed to parse PDF: ${err?.message || 'Unknown error'}`;
    state.ledger = null;
    state.currentRunId = null;
  } finally {
    state.isParsing = false;
    render();
  }
}

async function enterStep3() {
  state.step = 3;
  if (state.ledger) {
    const snapshot = buildHistorySnapshot({
      id: state.currentRunId || undefined,
      fileName: state.fileName,
      ledger: state.ledger,
    });
    state.currentRunId = snapshot.id;
    state.historyList = await saveHistoryEntry(snapshot);
  }
  render();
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
          <button class="btn" id="open-history-btn">History (${state.historyList.length})</button>
          <button class="btn" id="open-vocab-btn">Vocabulary (${state.vocabMap.size})</button>
          <button class="btn" id="theme-toggle-btn" aria-label="Toggle dark or light theme">
            ${state.theme === 'dark' ? '☀️ Light' : '🌙 Dark'}
          </button>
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

  root.querySelector('#open-history-btn').addEventListener('click', () => {
    state.showHistoryModal = true;
    state.showVocabModal = false;
    render();
  });

  root.querySelector('#open-vocab-btn').addEventListener('click', () => {
    state.showVocabModal = true;
    state.showHistoryModal = false;
    render();
  });

  root.querySelector('#theme-toggle-btn').addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme(state.theme);
    render();
  });

  root.querySelectorAll('.step-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number(btn.dataset.step);
      if (target === 3 && state.ledger) {
        enterStep3();
      } else if (target === 1 || state.ledger) {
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
        enterStep3();
      },
    });
  } else if (state.step === 3) {
    renderStep3Preview(stepContent, state, {
      onUpdateTypography: (typo) => {
        state.typography = typo;
      },
      onUpdatePreviewLayout: (layout) => {
        state.previewLayout = layout;
        render();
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

  renderHistoryModal(modalRoot, state, {
    onClose: () => {
      state.showHistoryModal = false;
      render();
    },
    onLoadRun: (id) => {
      const target = state.historyList.find((item) => item.id === id);
      if (!target || !target.ledger) return;
      state.ledger = target.ledger;
      state.fileName = target.sourceFileName;
      state.currentRunId = target.id;
      state.parseError = null;
      state.appsScriptStatus = null;
      refreshUnmapped();
      state.showHistoryModal = false;
      state.step = 3;
      render();
    },
    onDeleteRun: async (id) => {
      state.historyList = await deleteHistoryEntry(id);
      render();
    },
    onClearAll: async () => {
      await clearHistory();
      state.historyList = [];
      render();
    },
    onImportHistory: async (entries) => {
      state.historyList = await importHistoryEntries(entries);
      render();
    },
  });
}

(async function init() {
  state.vocabMap = await loadVocabMap();
  state.historyList = await loadHistoryList();
  render();
})();
