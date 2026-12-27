import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { extractLedgerFromPdf } from '../src/parser/pdfExtractor.js';
import { classifyAndAuditLedger } from '../src/parser/classifierAndAudit.js';
import { applyDiscountRules } from '../src/ledger/discounts.js';
import { DEFAULT_VOCAB_ENTRIES } from '../src/vocab/defaultVocab.js';
import { normalizeKey } from '../src/vocab/vocabStore.js';
import { collectUnmappedTerms } from '../src/vocab/translator.js';
import { renderStep1Upload } from '../src/ui/step1Upload.js';
import { renderStep2Names } from '../src/ui/step2Names.js';
import { renderStep3Preview } from '../src/ui/step3Preview.js';

describe('E2E 3-step pipeline on Ledger - Barkat Dawai 2026.pdf', () => {
  it('parses, audits, checks names, and renders RTL Noto Nastaliq Urdu preview', async () => {
    const pdfPath = path.resolve(process.cwd(), 'Ledger - Barkat Dawai 2026.pdf');
    const raw = await extractLedgerFromPdf(new Uint8Array(fs.readFileSync(pdfPath)));
    const audited = classifyAndAuditLedger(raw);
    const ledger = applyDiscountRules(audited);

    expect(ledger.audit.passed).toBe(true);
    expect(ledger.audit.opening).toBe(232400);
    expect(ledger.audit.totalDebits).toBe(86300);
    expect(ledger.audit.totalCredits).toBe(150700);
    expect(ledger.audit.actualClosing).toBe(168000);

    const vocabMap = new Map(
      DEFAULT_VOCAB_ENTRIES.map((e) => [normalizeKey(e.source), { ...e, key: normalizeKey(e.source) }])
    );
    const unmappedTerms = collectUnmappedTerms(ledger, vocabMap);

    const container = document.createElement('div');
    const state = {
      ledger,
      fileName: 'Ledger - Barkat Dawai 2026.pdf',
      parseError: null,
      isParsing: false,
      vocabMap,
      unmappedTerms,
      settings: { appsScriptUrl: '', appsScriptToken: '' },
      appsScriptStatus: null,
      isTranslating: false,
      typography: { fontSize: 13, lineHeight: 2.15 },
    };

    renderStep1Upload(container, state, { onFileSelected: () => {}, onNextStep: () => {} });
    expect(container.textContent).toContain('Audit Passed');
    expect(container.textContent).toContain('232,400.00');
    expect(container.textContent).toContain('168,000.00');

    renderStep2Names(container, state, {
      onTranslateAppsScript: () => {},
      onSaveDrafts: () => {},
      onUpdateDraft: () => {},
      onUpdateSettings: () => {},
      onPrevStep: () => {},
      onNextStep: () => {},
    });
    expect(container.textContent).toContain('Step 2: Check Names');

    renderStep3Preview(container, state, {
      onUpdateTypography: () => {},
      onPrevStep: () => {},
    });
    const sheet = container.querySelector('#ledger-sheet');
    expect(sheet.getAttribute('dir')).toBe('rtl');
    expect(sheet.textContent).toContain('نیا سویرا گھوٹکی');
    expect(sheet.textContent).toContain('26289585');
    expect(sheet.textContent).toContain('برکت دوائی 2026 کھاتہ');
    expect(sheet.querySelectorAll('tbody.voucher-group').length).toBe(21);
  });
});
