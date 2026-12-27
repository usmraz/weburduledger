import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { extractLedgerFromItems, extractLedgerFromPdf } from '../src/parser/pdfExtractor.js';

describe('pdfExtractor', () => {
  it('extracts and parses the real sample PDF Ledger - Barkat Dawai 2026.pdf', async () => {
    const pdfPath = path.resolve(process.cwd(), 'Ledger - Barkat Dawai 2026.pdf');
    const buffer = fs.readFileSync(pdfPath);
    const ledger = await extractLedgerFromPdf(new Uint8Array(buffer));

    expect(ledger.meta.company).toBe('NAYA SAWERA GHOTKI');
    expect(ledger.meta.accountName).toBe('BARKAT DAWAI 2026 A/C');
    expect(ledger.meta.accountGroup).toBe('Sundry Debtors');
    expect(ledger.meta.dateRange).toBe('01/10/2026 to 27/12/2026');

    expect(ledger.openingBalance).toBe(232400);
    expect(ledger.reportedTotals.debit).toBe(86300);
    expect(ledger.reportedTotals.credit).toBe(150700);
    expect(ledger.closingBalance).toBe(168000);

    expect(ledger.entries.length).toBe(21);
    const firstSale = ledger.entries[0];
    expect(firstSale.date).toBe('06/10/2026');
    expect(firstSale.particulars).toBe('Syngenta Sales');
    expect(firstSale.vchNo).toBe('680277');
    expect(firstSale.vchType).toBe('Sales');
    expect(firstSale.debit).toBe(1550);
    expect(firstSale.credit).toBe(0);
    expect(firstSale.runningBalance).toBe(233950);
    expect(firstSale.items).toHaveLength(1);
    expect(firstSale.items[0].name).toBe('AMISTAR TOP 200ML');
    expect(firstSale.items[0].qty).toBe(1);
    expect(firstSale.items[0].unit).toBe('Pcs');
    expect(firstSale.items[0].rate).toBe(1550);
    expect(firstSale.items[0].value).toBe(1550);

    // Check multi-item bill (15/12/2026)
    const multiBill = ledger.entries.find((e) => e.vchNo === '64166');
    expect(multiBill).toBeDefined();
    expect(multiBill.items).toHaveLength(2);
    expect(multiBill.items[0].name).toBe('NAYA ZINC PLUS');
    expect(multiBill.items[1].name).toBe('Walter Super');

    // Check item with description (91067)
    const ureaBill = ledger.entries.find((e) => e.vchNo === '63636-643');
    expect(ureaBill.items[0].description).toBe('91067');
  });

  it('handles multi-line product names, blank narrations, and dot-separated balances', () => {
    const syntheticPage = [
      { str: 'NAYA SAWERA GHOTKI', x: 33, y: 798 },
      { str: 'TEST PARTY A/C', x: 33, y: 790 },
      { str: 'DATE', x: 40, y: 752 },
      { str: 'PARTICULARS', x: 80, y: 752 },
      { str: 'VCH NO', x: 195, y: 752 },
      { str: 'REF NO', x: 263, y: 752 },
      { str: 'VCH TYPE', x: 330, y: 752 },
      { str: 'DEBIT', x: 444, y: 752 },
      { str: 'CREDIT', x: 489, y: 752 },
      { str: 'RUNNING', x: 527, y: 756 },
      { str: 'BALANCE', x: 529, y: 747 },
      { str: 'Opening Balance:', x: 324, y: 732 },
      { str: 'PKR200.000.00', x: 423, y: 732 },
      // Row with blank narration and dot-separated balance
      { str: '01/11/2026', x: 35, y: 720 },
      { str: '65001', x: 189, y: 720 },
      { str: 'Sales', x: 324, y: 720 },
      { str: '17,600.00', x: 440, y: 720 },
      { str: '217.600.00', x: 528, y: 720 },
      // Sub-table header
      { str: 'ITEM/SERVICE', x: 82, y: 700 },
      { str: 'QUANTITY', x: 158, y: 700 },
      { str: 'RATE', x: 213, y: 700 },
      { str: 'VALUE', x: 343, y: 700 },
      // Multi-line product name
      { str: 'AMISTAR TOP 200ML', x: 82, y: 685 },
      { str: '10.00 Pcs', x: 162, y: 685 },
      { str: '1,760.00', x: 201, y: 685 },
      { str: '17,600.00', x: 335, y: 685 },
      { str: 'SYNGENTA PACK', x: 82, y: 675 },
      // Footer
      { str: 'Closing Balance:', x: 324, y: 650 },
      { str: 'PKR217.600.00', x: 423, y: 650 },
    ];

    const ledger = extractLedgerFromItems([syntheticPage]);
    expect(ledger.openingBalance).toBe(200000);
    expect(ledger.closingBalance).toBe(217600);
    expect(ledger.entries).toHaveLength(1);
    expect(ledger.entries[0].particulars).toBe('');
    expect(ledger.entries[0].runningBalance).toBe(217600);
    expect(ledger.entries[0].items).toHaveLength(1);
    expect(ledger.entries[0].items[0].name).toBe('AMISTAR TOP 200ML SYNGENTA PACK');
  });
});
