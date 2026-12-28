import { describe, it, expect, vi } from 'vitest';
import { DEFAULT_VOCAB_ENTRIES } from '../src/vocab/defaultVocab.js';
import { exportVocabCSV, parseVocabCSV, exportVocabJSON, parseVocabJSON } from '../src/vocab/vocabStore.js';
import { collectUnmappedTerms, translateViaAppsScript } from '../src/vocab/translator.js';

describe('vocabAndTranslator', () => {
  it('includes Naya Sawera Ghotki and Syngenta SKUs in default vocabulary', () => {
    const map = new Map(DEFAULT_VOCAB_ENTRIES.map((e) => [e.source.toLowerCase(), e]));
    expect(map.get('naya sawera ghotki')?.urdu).toBe('نیا سویرا گھوٹکی');
    expect(map.get('amistar top 200ml')?.urdu).toBeTruthy();
    expect(map.get('naya s urea')?.urdu).toBeTruthy();
  });

  it('roundtrips CSV and JSON export/import cleanly', () => {
    const sample = [
      { source: 'Cash', urdu: 'نقد', category: 'label' },
      { source: 'BARKAT DAWAI', urdu: 'برکت دوائی', category: 'customer' },
    ];
    const csv = exportVocabCSV(sample);
    const parsedCsv = parseVocabCSV(csv);
    expect(parsedCsv).toHaveLength(2);
    expect(parsedCsv[1].urdu).toBe('برکت دوائی');

    const json = exportVocabJSON(sample);
    const parsedJson = parseVocabJSON(json);
    expect(parsedJson).toHaveLength(2);
    expect(parsedJson[0].source).toBe('Cash');
  });

  it('collects only unmapped non-numeric names/narrations (never amounts or balances)', () => {
    const vocabMap = new Map([
      ['naya sawera ghotki', { source: 'NAYA SAWERA GHOTKI', urdu: 'نیا سویرا گھوٹکی' }],
      ['cash', { source: 'Cash', urdu: 'نقد' }],
    ]);

    const ledger = {
      meta: {
        company: 'NAYA SAWERA GHOTKI',
        accountName: 'BARKAT DAWAI 2026 A/C',
        accountGroup: 'Sundry Debtors',
      },
      entries: [
        {
          particulars: 'Cash',
          vchType: 'Receipt',
          debit: 0,
          credit: 15000,
          runningBalance: 200000,
          items: [],
        },
        {
          particulars: 'New Custom Party',
          narration: 'Advance received via online transfer',
          vchType: 'Sales',
          debit: 4600,
          credit: 0,
          runningBalance: 204600,
          items: [{ name: 'UNKNOWN AGRO 500ML', qty: 2, rate: 2300 }],
        },
        {
          particulars: '',
          narration: '15/10/2026',
          vchType: 'Sales',
          debit: 1000,
          credit: 0,
          runningBalance: 205600,
          items: [{ name: '1,000.00', qty: 1, rate: 1000 }],
        },
      ],
    };

    const unmapped = collectUnmappedTerms(ledger, vocabMap);
    const sources = unmapped.map((u) => u.source);
    expect(sources).toContain('BARKAT DAWAI 2026 A/C');
    expect(sources).toContain('New Custom Party');
    expect(sources).toContain('Advance received via online transfer');
    expect(sources).toContain('UNKNOWN AGRO 500ML');
    expect(sources).not.toContain('Cash');
    expect(sources).not.toContain('15/10/2026');
    expect(sources).not.toContain('1,000.00');
    expect(sources).not.toContain('15000');
    expect(sources).not.toContain('204600');
  });

  it('batch POSTs {"items": [...]} to Apps Script and handles CORS/network errors gracefully', async () => {
    const mockFetchOk = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ translations: { 'New Custom Party': 'نئی پارٹی' } }),
    });

    const okRes = await translateViaAppsScript(['New Custom Party'], {
      url: 'https://script.google.com/macros/s/test/exec',
      token: 'secret-tok',
      fetchImpl: mockFetchOk,
    });

    expect(okRes.ok).toBe(true);
    expect(okRes.translations['New Custom Party']).toBe('نئی پارٹی');
    const [, reqInit] = mockFetchOk.mock.calls[0];
    const body = JSON.parse(reqInit.body);
    expect(body.items).toEqual(['New Custom Party']);
    expect(body.token).toBe('secret-tok');

    const mockFetchFail = vi.fn().mockRejectedValue(new TypeError('Failed to fetch (CORS)'));
    const errRes = await translateViaAppsScript(['New Custom Party'], {
      url: 'https://script.google.com/macros/s/test/exec',
      fetchImpl: mockFetchFail,
    });
    expect(errRes.ok).toBe(false);
    expect(errRes.error).toContain('Failed to fetch');
    expect(errRes.translations).toEqual({});
  });
});
