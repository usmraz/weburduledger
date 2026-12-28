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

  it('parses credit/payable parenthesized balances, RCV credits, and mid-table Opening Balance without overwriting or dropping credits', () => {
    const page1 = [
      { str: 'NAYA SAWERA GHOTKI', x: 33, y: 798 },
      { str: 'PAWAN SARHAD A/C', x: 33, y: 790 },
      { str: 'Sundry Debtors', x: 33, y: 781 },
      { str: '01/10/2026 to 27/12/2026', x: 33, y: 773 },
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
      { str: 'PKR0.00', x: 423, y: 732 },
      // RCV4080 credit 1,500,000.00 -> (1,500,000.00)
      { str: '05/10/2026', x: 35, y: 720 },
      { str: 'Meezan Bank Usman', x: 74, y: 720 },
      { str: 'RCV4080', x: 189, y: 720 },
      { str: 'Receipt', x: 324, y: 720 },
      { str: '1,500,000.00', x: 472, y: 720 },
      { str: '(1,500,000.00)', x: 514, y: 720 },
      // Sales debit 282,000.00 -> (1,218,000.00)
      { str: '10/10/2026', x: 35, y: 700 },
      { str: 'Syngenta Sales', x: 74, y: 700 },
      { str: '680500', x: 189, y: 700 },
      { str: 'Sales', x: 324, y: 700 },
      { str: '282,000.00', x: 435, y: 700 },
      { str: '(1,218,000.00)', x: 514, y: 700 },
    ];

    const page2 = [
      { str: 'DATE', x: 40, y: 794 },
      { str: 'PARTICULARS', x: 80, y: 794 },
      { str: 'VCH NO', x: 195, y: 794 },
      { str: 'REF NO', x: 263, y: 794 },
      { str: 'VCH TYPE', x: 330, y: 794 },
      { str: 'DEBIT', x: 444, y: 794 },
      { str: 'CREDIT', x: 489, y: 794 },
      { str: 'RUNNING', x: 527, y: 798 },
      { str: 'BALANCE', x: 529, y: 789 },
      // Mid-table repeated Opening Balance: PKR0.00 should not overwrite actual opening
      { str: 'Opening Balance:', x: 324, y: 774 },
      { str: 'PKR0.00', x: 423, y: 774 },
      // Second sale debit 254,400.00 -> (963,600.00)
      { str: '15/11/2026', x: 35, y: 760 },
      { str: 'Syngenta Sales', x: 74, y: 760 },
      { str: '680900', x: 189, y: 760 },
      { str: 'Sales', x: 324, y: 760 },
      { str: '254,400.00', x: 435, y: 760 },
      { str: '(963,600.00)', x: 516, y: 760 },
      { str: 'Current Total', x: 324, y: 730 },
      { str: 'PKR536,400.00 PKR1,500,000.00', x: 427, y: 730 },
      { str: 'Closing Balance:', x: 324, y: 718 },
      { str: '(PKR963,600.00)', x: 423, y: 718 },
    ];

    const ledger = extractLedgerFromItems([page1, page2]);
    expect(ledger.openingBalance).toBe(0);
    expect(ledger.closingBalance).toBe(-963600);
    expect(ledger.reportedTotals.debit).toBe(536400);
    expect(ledger.reportedTotals.credit).toBe(1500000);
    expect(ledger.entries).toHaveLength(3);
    expect(ledger.entries[0].credit).toBe(1500000);
    expect(ledger.entries[0].runningBalance).toBe(-1500000);
    expect(ledger.entries[1].debit).toBe(282000);
    expect(ledger.entries[1].runningBalance).toBe(-1218000);
    expect(ledger.entries[2].debit).toBe(254400);
    expect(ledger.entries[2].runningBalance).toBe(-963600);
  });

  it('does not overwrite non-zero opening balance with mid-table Opening Balance: PKR0.00 and preserves credit-only Current Total', () => {
    const page1 = [
      { str: 'NAYA SAWERA GHOTKI', x: 33, y: 798 },
      { str: 'SUPPLIER A/C', x: 33, y: 790 },
      { str: 'DATE', x: 40, y: 752 },
      { str: 'PARTICULARS', x: 80, y: 752 },
      { str: 'VCH NO', x: 195, y: 752 },
      { str: 'VCH TYPE', x: 330, y: 752 },
      { str: 'DEBIT', x: 444, y: 752 },
      { str: 'CREDIT', x: 489, y: 752 },
      { str: 'RUNNING', x: 527, y: 756 },
      { str: 'BALANCE', x: 529, y: 747 },
      { str: 'Opening Balance:', x: 324, y: 732 },
      { str: 'PKR100,000.00', x: 423, y: 732 },
      { str: '05/10/2026', x: 35, y: 720 },
      { str: 'Cash', x: 74, y: 720 },
      { str: 'RCV4080', x: 189, y: 720 },
      { str: 'Receipt', x: 324, y: 720 },
      { str: '1,500,000.00', x: 472, y: 720 },
      { str: '(1,400,000.00)', x: 514, y: 720 },
      // Mid-table repeated Opening Balance: PKR0.00
      { str: 'Opening Balance:', x: 324, y: 700 },
      { str: 'PKR0.00', x: 423, y: 700 },
      // Credit-only Current Total
      { str: 'Current Total', x: 324, y: 680 },
      { str: 'PKR1,500,000.00', x: 470, y: 680 },
      { str: 'Closing Balance:', x: 324, y: 668 },
      { str: '(PKR1,400,000.00)', x: 423, y: 668 },
    ];

    const ledger = extractLedgerFromItems([page1]);
    expect(ledger.openingBalance).toBe(100000);
    expect(ledger.closingBalance).toBe(-1400000);
    expect(ledger.reportedTotals.debit ?? 0).toBe(0);
    expect(ledger.reportedTotals.credit).toBe(1500000);
  });
});
