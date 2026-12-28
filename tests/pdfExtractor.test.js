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

  it('extracts rightmost NARRATION column, merges wrapped narrations, ignores stray 16% fragments, normalizes dot-thousands, and splits fused Current Totals', () => {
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
      // Advance Receipt with wrapped narration
      { str: '05/10/2026', x: 35, y: 718 },
      { str: 'Meezan Bank Usman', x: 75, y: 718 },
      { str: 'RCV4080', x: 165, y: 718 },
      { str: 'Receipt', x: 265, y: 718 },
      { str: '1,500,000.00', x: 375, y: 718 },
      { str: '(1,500,000.00)', x: 430, y: 718 },
      { str: 'Advance received via', x: 500, y: 718 },
      { str: 'online bank transfer', x: 500, y: 708 },
      // Sales row with dot-thousands and stray 16% fragment near numeric columns
      { str: '10/10/2026', x: 35, y: 690 },
      { str: 'Syngenta Sales', x: 75, y: 690 },
      { str: '680500', x: 165, y: 690 },
      { str: 'Sales', x: 265, y: 690 },
      { str: '33.000.00', x: 330, y: 690 },
      { str: '16%', x: 388, y: 690 },
      { str: '(1,467,000.00)', x: 430, y: 690 },
      { str: 'Wheat season', x: 500, y: 690 },
      // Sub-table with dot-thousands rate 4.700.00
      { str: 'ITEM/SERVICE', x: 75, y: 672 },
      { str: 'QUANTITY', x: 158, y: 672 },
      { str: 'RATE', x: 213, y: 672 },
      { str: 'VALUE', x: 335, y: 672 },
      { str: 'AXIAL 330ML', x: 75, y: 658 },
      { str: '7.00 Pcs', x: 160, y: 658 },
      { str: '4.700.00', x: 210, y: 658 },
      { str: '33.000.00', x: 335, y: 658 },
      // Credit Note (SLR) with wrapped narration
      { str: '15/10/2026', x: 35, y: 638 },
      { str: 'Syngenta Sales', x: 75, y: 638 },
      { str: 'SLR901', x: 165, y: 638 },
      { str: 'Credit Note', x: 265, y: 638 },
      { str: '10,000.00', x: 380, y: 638 },
      { str: '(1,477,000.00)', x: 430, y: 638 },
      { str: 'Damaged stock return', x: 500, y: 638 },
      // Journal credit entry (Discount On Sale)
      { str: '20/10/2026', x: 35, y: 618 },
      { str: 'Discount On Sale', x: 75, y: 618 },
      { str: 'JRN105', x: 165, y: 618 },
      { str: 'Journal', x: 265, y: 618 },
      { str: '5,000.00', x: 380, y: 618 },
      { str: '(1,482,000.00)', x: 430, y: 618 },
      { str: 'Seasonal rebate', x: 500, y: 618 },
      // Fused Current Total without space between amounts
      { str: 'Current Total', x: 265, y: 590 },
      { str: '33,000.001,515,000.00', x: 335, y: 590 },
      { str: 'Closing Balance:', x: 265, y: 576 },
      { str: '(PKR1,482,000.00)', x: 340, y: 576 },
    ];

    const ledger = extractLedgerFromItems([page1]);
    expect(ledger.entries).toHaveLength(4);
    expect(ledger.entries[0].narration).toBe('Advance received via online bank transfer');
    expect(ledger.entries[1].debit).toBe(33000);
    expect(ledger.entries[1].credit).toBe(0);
    expect(ledger.entries[1].items[0].rate).toBe(4700);
    expect(ledger.entries[1].narration).toBe('Wheat season');
    expect(ledger.entries[2].credit).toBe(10000);
    expect(ledger.entries[2].narration).toBe('Damaged stock return');
    expect(ledger.entries[3].credit).toBe(5000);
    expect(ledger.entries[3].narration).toBe('Seasonal rebate');
    expect(ledger.reportedTotals.debit).toBe(33000);
    expect(ledger.reportedTotals.credit).toBe(1515000);
    expect(ledger.closingBalance).toBe(-1482000);
  });

  it('splits fused credit + runningBalance + narration items and captures pre-row wrapped narration (Pawan Sarhad layout)', () => {
    const page1 = [
      { str: 'NAYA SAWERA GHOTKI', x: 32.6, y: 799.8 },
      { str: 'PAWAN SARHAD A/C', x: 32.6, y: 792.2 },
      { str: 'Sundry Debtors', x: 32.6, y: 784.5 },
      { str: '01/01/2026 to 28/12/2026', x: 32.6, y: 776.9 },
      { str: 'DATE', x: 39.2, y: 758.1 },
      { str: 'PARTICULARS', x: 74.8, y: 758.1 },
      { str: 'VCH NO', x: 167.8, y: 758.1 },
      { str: 'REF NO', x: 229.8, y: 758.1 },
      { str: 'VCH TYPE', x: 288.7, y: 758.1 },
      { str: 'DEBIT', x: 402.1, y: 758.1 },
      { str: 'CREDIT', x: 447.8, y: 758.1 },
      { str: 'RUNNING', x: 482.9, y: 762.2 },
      { str: 'BALANCE', x: 484.9, y: 753.5 },
      { str: 'NARRATION', x: 524.1, y: 758.1 },
      { str: 'Opening Balance:', x: 283.7, y: 739.8 },
      { str: 'PKR0.00', x: 402.1, y: 739.8 },
      // RCV4080 with narration starting slightly above the date row and fused credit + runningBalance
      { str: 'Online recvd for', x: 519.0, y: 730.1 },
      { str: '08/10/2026', x: 34.1, y: 722.5 },
      { str: 'BAF UTG', x: 69.7, y: 722.5 },
      { str: 'RCV4080', x: 162.7, y: 722.5 },
      { str: 'Receipt', x: 283.7, y: 722.5 },
      { str: '1,500,000.00 (1,500,000.00) ', x: 437.7, y: 722.5 },
      { str: 'Wheat ABS @', x: 519.0, y: 722.5 },
      { str: '16%', x: 519.0, y: 714.9 },
      // Sales 282,000.00
      { str: '08/11/2026', x: 34.1, y: 705.2 },
      { str: 'Syngenta Sales', x: 69.7, y: 705.2 },
      { str: '2026-85', x: 162.7, y: 705.2 },
      { str: 'Sales', x: 283.7, y: 705.2 },
      { str: '282,000.00', x: 393.4, y: 705.2 },
      { str: '(1,218,000.00)', x: 476.3, y: 705.2 },
      // Sales 254,400.00 (combining remaining sales to match totalDebits 536,400)
      { str: '20/12/2026', x: 34.1, y: 484.1 },
      { str: 'Syngenta Sales', x: 69.7, y: 484.1 },
      { str: '64184', x: 162.7, y: 484.1 },
      { str: 'Sales', x: 283.7, y: 484.1 },
      { str: '254,400.00', x: 393.4, y: 484.1 },
      { str: '(963,600.00)', x: 481.4, y: 484.1 },
      // Credit Note SLR676 with fused credit + runningBalance + narration
      { str: '26/12/2026', x: 34.1, y: 419.6 },
      { str: 'Sales Return', x: 69.7, y: 419.6 },
      { str: 'SLR676', x: 162.7, y: 419.6 },
      { str: 'Credit Note', x: 283.7, y: 419.6 },
      { str: '47,000.00 (1,010,600.00) test', x: 446.3, y: 419.6 },
      // Journal JRN2263 with fused credit + runningBalance + narration
      { str: '26/12/2026', x: 34.1, y: 355.0 },
      { str: 'Discount On Sale', x: 69.7, y: 355.0 },
      { str: 'JRN2263', x: 162.7, y: 355.0 },
      { str: 'Journal', x: 283.7, y: 355.0 },
      { str: '5,000.00 (1,015,600.00) discount test', x: 449.9, y: 355.0 },
      { str: 'Current Total', x: 283.7, y: 345.4 },
      { str: 'PKR536,400.00 PKR1,552,000.00', x: 382.8, y: 345.4 },
      { str: 'Closing Balance:', x: 283.7, y: 335.7 },
      { str: '(PKR1,015,600.00)', x: 373.6, y: 335.7 },
    ];

    const ledger = extractLedgerFromItems([page1]);
    expect(ledger.entries).toHaveLength(5);
    expect(ledger.entries[0].credit).toBe(1500000);
    expect(ledger.entries[0].runningBalance).toBe(-1500000);
    expect(ledger.entries[0].narration).toBe('Online recvd for Wheat ABS @ 16%');
    expect(ledger.entries[3].credit).toBe(47000);
    expect(ledger.entries[3].runningBalance).toBe(-1010600);
    expect(ledger.entries[3].narration).toBe('test');
    expect(ledger.entries[4].credit).toBe(5000);
    expect(ledger.entries[4].runningBalance).toBe(-1015600);
    expect(ledger.entries[4].narration).toBe('discount test');
    expect(ledger.closingBalance).toBe(-1015600);
  });
});
