import { describe, it, expect } from 'vitest';
import { classifyAndAuditLedger } from '../src/parser/classifierAndAudit.js';

describe('classifierAndAudit', () => {
  it('classifies RCV, SLR, PAY, Sales and corrects column-shifted debit/credit rows', () => {
    const ledger = {
      meta: { company: 'NAYA SAWERA GHOTKI' },
      openingBalance: 100000,
      closingBalance: 98000,
      reportedTotals: { debit: 10000, credit: 12000 },
      entries: [
        {
          id: 'vch-1',
          date: '01/10/2026',
          particulars: 'Syngenta Sales',
          vchNo: '68001',
          vchType: 'Sales',
          debit: 10000,
          credit: 0,
          runningBalance: 110000,
          items: [],
          warnings: [],
        },
        {
          id: 'vch-2',
          date: '02/10/2026',
          particulars: 'Cash',
          vchNo: 'RCV1001',
          vchType: 'Receipt',
          // Column-shifted: RCV amount landed in debit instead of credit!
          debit: 5000,
          credit: 0,
          runningBalance: 105000,
          items: [],
          warnings: [],
        },
        {
          id: 'vch-3',
          date: '03/10/2026',
          particulars: 'Return',
          vchNo: 'SLR200',
          vchType: '',
          debit: 0,
          credit: 7000,
          runningBalance: 98000,
          items: [],
          warnings: [],
        },
      ],
    };

    const result = classifyAndAuditLedger(ledger);
    expect(result.entries[0].category).toBe('SALES');
    expect(result.entries[1].category).toBe('RECEIPT');
    expect(result.entries[1].credit).toBe(5000);
    expect(result.entries[1].debit).toBe(0);
    expect(result.entries[1].warnings.length).toBeGreaterThan(0);
    expect(result.entries[2].category).toBe('SALES_RETURN');

    expect(result.audit.passed).toBe(true);
    expect(result.audit.totalDebits).toBe(10000);
    expect(result.audit.totalCredits).toBe(12000);
    expect(result.audit.expectedClosing).toBe(98000);
  });

  it('flags audit failure when Opening + Debits - Credits != Closing', () => {
    const ledger = {
      meta: {},
      openingBalance: 50000,
      closingBalance: 60000,
      reportedTotals: { debit: 5000, credit: 0 },
      entries: [
        {
          id: 'vch-1',
          date: '01/10/2026',
          particulars: 'Cash Payment',
          vchNo: 'PAY101',
          vchType: 'Payment',
          debit: 5000,
          credit: 0,
          runningBalance: 55000,
          items: [],
          warnings: [],
        },
      ],
    };

    const result = classifyAndAuditLedger(ledger);
    expect(result.entries[0].category).toBe('PAYMENT');
    expect(result.audit.passed).toBe(false);
    expect(result.audit.discrepancy).toBe(-5000);
    expect(result.audit.warnings.some((w) => w.includes('Closing balance mismatch'))).toBe(true);
  });

  it('reconciles credit/payable balances (Opening 0 + Debits 536,400 - Credits 1,500,000 == Closing -963,600) with zero discrepancy', () => {
    const ledger = {
      meta: { company: 'NAYA SAWERA GHOTKI', accountName: 'PAWAN SARHAD A/C' },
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

    const result = classifyAndAuditLedger(ledger);
    expect(result.entries[0].category).toBe('RECEIPT');
    expect(result.audit.passed).toBe(true);
    expect(result.audit.opening).toBe(0);
    expect(result.audit.totalDebits).toBe(536400);
    expect(result.audit.totalCredits).toBe(1500000);
    expect(result.audit.expectedClosing).toBe(-963600);
    expect(result.audit.actualClosing).toBe(-963600);
    expect(result.audit.discrepancy).toBe(0);
    expect(result.audit.warnings).toHaveLength(0);
  });
});
