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
    expect(sheet.textContent).toContain('برکت دوائی 2026 کھاتہ');
    expect(sheet.textContent).not.toContain('26289585');
    expect(sheet.textContent).not.toContain('فرنچائز کوڈ');
    expect(sheet.textContent).not.toContain('متفرق قرض دار');
    expect(sheet.textContent).not.toContain('Sundry Debtors');
    expect(sheet.textContent).not.toContain('مختصر رپورٹ');
    expect(sheet.textContent).not.toContain('تفصیلی رپورٹ');
    expect(sheet.querySelectorAll('tbody.voucher-group').length).toBe(21);
    // Compact mode by default: 5-column mock layout, no repeated sub-table headers
    expect(sheet.querySelectorAll('.items-subtable').length).toBe(0);
    expect(sheet.querySelectorAll('.compact-item-line').length).toBeGreaterThan(0);
    expect(sheet.querySelectorAll('.opening-row').length).toBe(1);
    expect(sheet.querySelectorAll('.total-row').length).toBe(1);
    expect(sheet.querySelectorAll('.closing-row').length).toBe(1);
    expect(sheet.textContent).toContain('تاریخ / واؤچر');
    expect(sheet.textContent).toContain('تفصیل و آئٹم بریک ڈاؤن');
    expect(sheet.textContent).toContain('•');

    // BiDi Option B: isolated LTR math with Pcs/nos (never عدد) and isolated date range
    const mathSpans = [...sheet.querySelectorAll('.item-math')];
    expect(mathSpans.length).toBeGreaterThan(0);
    expect(mathSpans[0].getAttribute('dir')).toBe('ltr');
    expect(mathSpans.some((el) => /\d+\.\d{2}\s+Pcs\s+×/.test(el.textContent))).toBe(true);
    expect(mathSpans.some((el) => el.textContent.includes('عدد'))).toBe(false);
    const dateRangeEl = sheet.querySelector('.doc-header-period .date-range');
    expect(dateRangeEl).not.toBeNull();
    expect(dateRangeEl.getAttribute('dir')).toBe('ltr');
    expect(sheet.querySelector('.doc-header-company')?.textContent.trim()).toBe('نیا سویرا گھوٹکی');
    expect(sheet.querySelector('.doc-header-account')?.textContent.trim()).toBe('برکت دوائی 2026 کھاتہ');

    // Toggle to Detailed mode restores expanded sub-tables
    const detailedBtn = container.querySelector('#layout-detailed-btn');
    expect(detailedBtn).not.toBeNull();
    detailedBtn.click();
    const detailedSheet = container.querySelector('#ledger-sheet');
    expect(detailedSheet.querySelectorAll('.items-subtable').length).toBeGreaterThan(0);

    // Toggle back to Compact
    container.querySelector('#layout-compact-btn').click();
    expect(container.querySelector('#ledger-sheet').querySelectorAll('.items-subtable').length).toBe(0);
  });

  it('reconciles credit/payable ledger (Pawan Sarhad fixture) and displays credit/payable balances in English and Urdu views', () => {
    const raw = {
      meta: {
        company: 'NAYA SAWERA GHOTKI',
        accountName: 'PAWAN SARHAD A/C',
        accountGroup: 'Sundry Debtors',
        dateRange: '01/10/2026 to 27/12/2026',
      },
      openingBalance: 0,
      closingBalance: -963600,
      reportedTotals: { debit: 536400, credit: 1500000 },
      entries: [
        {
          id: 'vch-1',
          date: '05/10/2026',
          particulars: 'Meezan Bank Usman',
          vchNo: 'RCV4080',
          vchType: 'Receipt',
          debit: 0,
          credit: 1500000,
          runningBalance: -1500000,
          items: [],
          warnings: [],
        },
        {
          id: 'vch-2',
          date: '10/10/2026',
          particulars: 'Syngenta Sales',
          vchNo: '680500',
          vchType: 'Sales',
          debit: 282000,
          credit: 0,
          runningBalance: -1218000,
          items: [],
          warnings: [],
        },
        {
          id: 'vch-3',
          date: '15/11/2026',
          particulars: 'Syngenta Sales',
          vchNo: '680900',
          vchType: 'Sales',
          debit: 254400,
          credit: 0,
          runningBalance: -963600,
          items: [],
          warnings: [],
        },
      ],
    };

    const audited = classifyAndAuditLedger(raw);
    const ledger = applyDiscountRules(audited);

    expect(ledger.audit.passed).toBe(true);
    expect(ledger.audit.discrepancy).toBe(0);
    expect(ledger.audit.actualClosing).toBe(-963600);

    const vocabMap = new Map(
      DEFAULT_VOCAB_ENTRIES.map((e) => [normalizeKey(e.source), { ...e, key: normalizeKey(e.source) }])
    );
    vocabMap.set(normalizeKey('PAWAN SARHAD A/C'), {
      key: normalizeKey('PAWAN SARHAD A/C'),
      source: 'PAWAN SARHAD A/C',
      urdu: 'پون سرحد کھاتہ',
      category: 'customer',
    });

    const container = document.createElement('div');
    const state = {
      ledger,
      fileName: 'Ledger - Pawan Sarhad.pdf',
      parseError: null,
      isParsing: false,
      vocabMap,
      unmappedTerms: [],
      settings: { appsScriptUrl: '', appsScriptToken: '' },
      appsScriptStatus: null,
      isTranslating: false,
      typography: { fontSize: 13, lineHeight: 2.15 },
    };

    renderStep1Upload(container, state, { onFileSelected: () => {}, onNextStep: () => {} });
    expect(container.textContent).toContain('Audit Passed');
    expect(container.textContent).toContain('536,400.00');
    expect(container.textContent).toContain('1,500,000.00');
    expect(container.textContent).toContain('963,600.00');
    expect(container.textContent).toMatch(/Credit\s*\/\s*Payable/i);

    renderStep3Preview(container, state, {
      onUpdateTypography: () => {},
      onPrevStep: () => {},
    });
    const sheet = container.querySelector('#ledger-sheet');
    expect(sheet.getAttribute('dir')).toBe('rtl');
    expect(sheet.textContent).toContain('(1,500,000.00)');
    expect(sheet.textContent).toContain('(1,218,000.00)');
    expect(sheet.textContent).toContain('(963,600.00)');
    expect(sheet.textContent).toContain('کریڈٹ / واجب الادا');
  });

  it('runs full pipeline on Ledger - Pawan Sarhad_3.pdf fixture with advance receipt, credit note, journal, and narrations', async () => {
    const { extractLedgerFromItems } = await import('../src/parser/pdfExtractor.js');
    const page1 = [
      { str: 'NAYA SAWERA GHOTKI', x: 33, y: 798 },
      { str: 'PAWAN SARHAD A/C', x: 33, y: 790 },
      { str: 'Sundry Debtors', x: 33, y: 781 },
      { str: '01/10/2026 to 28/12/2026', x: 33, y: 773 },
      { str: 'DATE', x: 35, y: 752 },
      { str: 'PARTICULARS', x: 75, y: 752 },
      { str: 'VCH NO', x: 165, y: 752 },
      { str: 'REF NO', x: 215, y: 752 },
      { str: 'VCH TYPE', x: 265, y: 752 },
      { str: 'DEBIT', x: 335, y: 752 },
      { str: 'CREDIT', x: 385, y: 752 },
      { str: 'RUNNING', x: 435, y: 756 },
      { str: 'BALANCE', x: 435, y: 747 },
      { str: 'NARRATION', x: 500, y: 752 },
      { str: 'Opening Balance:', x: 265, y: 732 },
      { str: 'PKR0.00', x: 340, y: 732 },
      { str: '05/10/2026', x: 35, y: 718 },
      { str: 'Meezan Bank Usman', x: 75, y: 718 },
      { str: 'RCV4080', x: 165, y: 718 },
      { str: 'Receipt', x: 265, y: 718 },
      { str: '1,500,000.00', x: 375, y: 718 },
      { str: '(1,500,000.00)', x: 430, y: 718 },
      { str: 'Advance for wheat', x: 500, y: 718 },
      { str: '10/10/2026', x: 35, y: 698 },
      { str: 'Syngenta Sales', x: 75, y: 698 },
      { str: '680500', x: 165, y: 698 },
      { str: 'Sales', x: 265, y: 698 },
      { str: '500,000.00', x: 330, y: 698 },
      { str: '(1,000,000.00)', x: 430, y: 698 },
      { str: '15/10/2026', x: 35, y: 678 },
      { str: 'Syngenta Sales', x: 75, y: 678 },
      { str: 'SLR901', x: 165, y: 678 },
      { str: 'Credit Note', x: 265, y: 678 },
      { str: '10,000.00', x: 380, y: 678 },
      { str: '(1,010,000.00)', x: 430, y: 678 },
      { str: '20/10/2026', x: 35, y: 658 },
      { str: 'Discount On Sale', x: 75, y: 658 },
      { str: 'JRN105', x: 165, y: 658 },
      { str: 'Journal', x: 265, y: 658 },
      { str: '5,600.00', x: 380, y: 658 },
      { str: '(1,015,600.00)', x: 430, y: 658 },
      { str: 'Current Total', x: 265, y: 630 },
      { str: '500,000.001,515,600.00', x: 335, y: 630 },
      { str: 'Closing Balance:', x: 265, y: 616 },
      { str: '(PKR1,015,600.00)', x: 340, y: 616 },
    ];

    const raw = extractLedgerFromItems([page1]);
    const audited = classifyAndAuditLedger(raw);
    const ledger = applyDiscountRules(audited);

    expect(ledger.audit.passed).toBe(true);
    expect(ledger.audit.discrepancy).toBe(0);
    expect(ledger.audit.warnings).toHaveLength(0);
    expect(ledger.audit.actualClosing).toBe(-1015600);

    const vocabMap = new Map(
      DEFAULT_VOCAB_ENTRIES.map((e) => [normalizeKey(e.source), { ...e, key: normalizeKey(e.source) }])
    );
    const unmapped = collectUnmappedTerms(ledger, vocabMap);
    expect(unmapped.map((u) => u.source)).toContain('Advance for wheat');

    vocabMap.set(normalizeKey('Advance for wheat'), {
      key: normalizeKey('Advance for wheat'),
      source: 'Advance for wheat',
      urdu: 'گندم کے لیے پیشگی رقم',
      category: 'narration',
    });

    const container = document.createElement('div');
    renderStep3Preview(
      container,
      { ledger, vocabMap, typography: { fontSize: 13, lineHeight: 2.15 } },
      { onUpdateTypography: () => {}, onPrevStep: () => {} }
    );
    const sheet = container.querySelector('#ledger-sheet');
    expect(sheet.textContent).toContain('گندم کے لیے پیشگی رقم');
    expect(sheet.textContent).toContain('(1,015,600.00)');
  });

  it('preserves explicit nos unit and renders Pcs (never عدد) in isolated LTR item math', () => {
    const ledger = {
      meta: {
        company: 'NAYA SAWERA GHOTKI',
        accountName: 'TEST PARTY A/C',
        accountGroup: 'Sundry Debtors',
        dateRange: '12/09/2026 to 28/12/2026',
      },
      audit: {
        passed: true,
        opening: 0,
        totalDebits: 7800,
        totalCredits: 0,
        expectedClosing: 7800,
        actualClosing: 7800,
        discrepancy: 0,
        warnings: [],
      },
      totals: { totalGross: 7800, totalDiscount: 0, totalTax: 0 },
      entries: [
        {
          id: 'vch-1',
          date: '12/09/2026',
          particulars: 'Syngenta Sales',
          vchNo: '680029',
          vchType: 'Sales',
          category: 'SALES',
          debit: 7800,
          credit: 0,
          runningBalance: 7800,
          items: [
            { name: 'AMISTAR TOP 200ML', qty: 2, unit: 'Pcs', rate: 1550, grossLineTotal: 3100, description: '' },
            { name: 'Axial lt', qty: 1, unit: 'nos', rate: 4700, grossLineTotal: 4700, description: '' },
          ],
          discountSummary: { hasDiscount: false },
          warnings: [],
        },
      ],
    };

    const vocabMap = new Map(
      DEFAULT_VOCAB_ENTRIES.map((e) => [normalizeKey(e.source), { ...e, key: normalizeKey(e.source) }])
    );
    const container = document.createElement('div');
    renderStep3Preview(
      container,
      { ledger, vocabMap, typography: { fontSize: 12.5, lineHeight: 1.85 } },
      { onUpdateTypography: () => {}, onPrevStep: () => {} }
    );

    const maths = [...container.querySelectorAll('.item-math')].map((el) => el.textContent.trim());
    expect(maths).toEqual([
      '2.00 Pcs × 1,550.00 = 3,100.00',
      '1.00 nos × 4,700.00 = 4,700.00',
    ]);
    expect(container.querySelector('.date-range')?.getAttribute('dir')).toBe('ltr');
    expect(container.querySelector('#ledger-sheet')?.textContent).not.toContain('عدد');
  });
});
