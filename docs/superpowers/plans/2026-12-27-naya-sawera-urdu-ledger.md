# Naya Sawera Urdu Ledger Web Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone client-side web application ("Naya Sawera Urdu Ledger Web") for Naya Sawera Ghotki (Franchise Code 26289585) that parses English accounting ledger PDFs in-browser, resolves Urdu translations via local vocabulary and optional Google Apps Script, and outputs print-ready RTL Noto Nastaliq Urdu PDFs.

**Architecture:** Vite + Vanilla JS + Vanilla CSS single-page application using `pdfjs-dist` for coordinate-aware PDF extraction, IndexedDB (with `localStorage` fallback) for local vocabulary persistence, and CSS Paged Media (`@page`, repeating `thead`, `break-inside: avoid` per voucher) for RTL print export.

**Tech Stack:** Vite, Vanilla JavaScript (ES Modules), Vanilla CSS, `pdfjs-dist`, Vitest, Google Fonts (`Noto Nastaliq Urdu`, `IBM Plex Sans`, `IBM Plex Mono`).

## Global Constraints
- Standalone client-side web application; no backend server.
- Brand header: **Naya Sawera Ghotki** / **نیا سویرا گھوٹکی** (Franchise Code `26289585`).
- Privacy: Never send amounts, quantities, rates, or balances to Google Apps Script—only unmapped names/narrations (`{"items": [...]}`).
- Explicit `DISCOUNT`, `TAX`, and `TAX AMT` columns in itemized sub-tables take precedence; fall back to `sum(qty * rate) - ledger_debit` only when line-level discount/tax fields are omitted or zero while item total exceeds debit.
- Google Apps Script `POST` requests may encounter CORS/redirect issues; surface a clear error banner in Step 2 and allow manual inline Urdu editing so the workflow is never blocked.

## Review Focus
1. **Dot-separated balances (`217.600.00`)**: Must parse to `217600`, not `NaN` or `217.6`.
2. **Column-shifted debit/credit rows**: When x-coordinate puts a number near the boundary, voucher prefix (`RCV`, `SLR`, `PAY`, `Sales`) + running-balance delta resolves Debit vs Credit and flags discrepancies.
3. **Multi-line product names & wrapped headers**: Sub-table `TAX AMT` wraps onto two lines and product names can wrap across lines; parser must merge continuation lines into the preceding item without creating bogus rows.
4. **Blank narrations**: Rows with empty `PARTICULARS` or `DESCRIPTION` must not shift subsequent columns or crash translation collection.
5. **Apps Script CORS/network failure**: A failed `fetch` to Apps Script must display an actionable banner in Step 2 and leave all unmapped rows editable inline.

---

### Task 1: Project Scaffolding & Number Parser

**Files:**
- Create: `package.json`, `vite.config.js`, `index.html`, `src/parser/numberParser.js`
- Test: `tests/numberParser.test.js`

- [ ] **Step 1: Initialize Vite project and install `pdfjs-dist` and `vitest`**
- [ ] **Step 2: Write failing tests in `tests/numberParser.test.js` for `parseAmount` and `formatAmount`** (`"PKR232,400.00"`, `"217.600.00"`, `"1,550.00"`, `""`, `"-"`).
- [ ] **Step 3: Implement `src/parser/numberParser.js`**
- [ ] **Step 4: Run `npx vitest run tests/numberParser.test.js` and verify PASS.**

### Task 2: Coordinate-Aware PDF Extractor

**Files:**
- Create: `src/parser/pdfExtractor.js`
- Test: `tests/pdfExtractor.test.js`

- [ ] **Step 1: Write failing tests in `tests/pdfExtractor.test.js`** testing synthetic text-item rows (dot-separated balances, multi-line product names, blank narrations, column-shifted debit/credit) AND an integration test against `Ledger - Barkat Dawai 2026.pdf`.
- [ ] **Step 2: Implement `extractLedgerFromItems(pagesItems)` and `extractLedgerFromPdf(arrayBuffer)` in `src/parser/pdfExtractor.js`**.
- [ ] **Step 3: Run `npx vitest run tests/pdfExtractor.test.js` and verify PASS.**

### Task 3: Voucher Classifier & Pre-Export Audit

**Files:**
- Create: `src/parser/classifierAndAudit.js`
- Test: `tests/classifierAndAudit.test.js`

- [ ] **Step 1: Write failing tests in `tests/classifierAndAudit.test.js`** for `RCV`/`SLR`/`PAY`/`Sales` classification, column-shift correction via running-balance delta, and `Opening + Debits - Credits == Closing` audit (both passing and discrepancy cases).
- [ ] **Step 2: Implement `classifyAndAuditLedger(ledger)` in `src/parser/classifierAndAudit.js`**.
- [ ] **Step 3: Run `npx vitest run tests/classifierAndAudit.test.js` and verify PASS.**

### Task 4: Bill-Level Discount & Tax Rollup

**Files:**
- Create: `src/ledger/discounts.js`
- Test: `tests/discounts.test.js`

- [ ] **Step 1: Write failing tests in `tests/discounts.test.js`** for:
  - Explicit `DISCOUNT` / `TAX AMT` columns on items.
  - Fallback `sum(qty * rate) - ledger_debit` when line-level discount is omitted/zero and `grossTotal > debit`.
  - No-discount bills (`grossTotal == debit`).
  - Ledger-wide `کل رعایت` rollup.
- [ ] **Step 2: Implement `applyDiscountRules(ledger)` in `src/ledger/discounts.js`**.
- [ ] **Step 3: Run `npx vitest run tests/discounts.test.js` and verify PASS.**

### Task 5: Local Vocabulary Store & Apps Script Translator

**Files:**
- Create: `src/vocab/defaultVocab.js`, `src/vocab/vocabStore.js`, `src/vocab/translator.js`
- Test: `tests/vocabAndTranslator.test.js`

- [ ] **Step 1: Write failing tests in `tests/vocabAndTranslator.test.js`** for:
  - Default vocab lookup (`نیا سویرا گھوٹکی`, Syngenta SKUs, fixed labels).
  - CSV/JSON export & import roundtrip.
  - `collectUnmappedTerms` excluding all numbers/amounts/dates.
  - `translateViaAppsScript` sending `{"items": [...]}` with optional token and returning clean error on CORS/network failure.
- [ ] **Step 2: Implement `defaultVocab.js`, `vocabStore.js`, and `translator.js`**.
- [ ] **Step 3: Run `npx vitest run tests/vocabAndTranslator.test.js` and verify PASS.**

### Task 6: Three-Step UI, Vocabulary Manager & RTL Print Preview

**Files:**
- Create: `src/ui/styles.css`, `src/ui/print.css`, `src/ui/step1Upload.js`, `src/ui/step2Names.js`, `src/ui/step3Preview.js`, `src/ui/vocabModal.js`, `src/main.js`
- Update: `index.html`

- [ ] **Step 1: Build `index.html`, `src/ui/styles.css`, and `src/ui/print.css`** with Noto Nastaliq Urdu RTL styling, `@page` rules, repeating `thead`, and `break-inside: avoid` on voucher blocks.
- [ ] **Step 2: Implement Step 1 (`step1Upload.js`)** — Drag-and-drop / file picker PDF upload, sample-ready feedback, and Audit Summary card + warnings list.
- [ ] **Step 3: Implement Step 2 (`step2Names.js`) & `vocabModal.js`** — Check Names approval table, Apps Script URL/token settings, batch translate with clean CORS/error banner, inline Urdu editing, save to local vocab, and CSV/JSON import/export.
- [ ] **Step 4: Implement Step 3 (`step3Preview.js`) & `main.js`** — Live RTL Nastaliq Urdu ledger preview with adjustable font size and line-height sliders, bill-level `کل رقم` / `رعایت` / `خالص رقم` blocks, bottom `کل رعایت` rollup, and Print / Save as PDF button.

### Task 7: Build, Verification & Live Browser Test

- [ ] **Step 1: Run full Vitest suite (`npx vitest run`) and Vite production build (`npm run build`).**
- [ ] **Step 2: Start `npm run dev` and verify the live 3-step workflow in the browser with `Ledger - Barkat Dawai 2026.pdf`.**
- [ ] **Step 3: Commit all changes cleanly to git.**
