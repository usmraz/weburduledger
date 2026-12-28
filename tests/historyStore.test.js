import { describe, it, expect, beforeEach } from 'vitest';
import {
  MAX_HISTORY_ITEMS,
  buildHistorySnapshot,
  loadHistoryList,
  saveHistoryEntry,
  deleteHistoryEntry,
  clearHistory,
  exportHistoryJSON,
  parseHistoryJSON,
  importHistoryEntries,
} from '../src/history/historyStore.js';

function makeLedger(accountName = 'TEST PARTY A/C', passed = true) {
  return {
    meta: {
      company: 'NAYA SAWERA GHOTKI',
      accountName,
      accountGroup: 'Sundry Debtors',
      dateRange: '01/10/2026 to 27/12/2026',
    },
    audit: {
      passed,
      opening: 10000,
      totalDebits: 5000,
      totalCredits: 2000,
      expectedClosing: 13000,
      actualClosing: 13000,
      discrepancy: 0,
      warnings: passed ? [] : ['Warning'],
    },
    totals: {
      totalGross: 5500,
      totalDiscount: 500,
      totalTax: 0,
    },
    entries: [],
  };
}

describe('historyStore', () => {
  beforeEach(async () => {
    localStorage.clear();
    await clearHistory();
  });

  it('builds a snapshot and saves/loads newest first', async () => {
    const snap1 = buildHistorySnapshot({
      fileName: 'first.pdf',
      ledger: makeLedger('PARTY ONE', true),
      timestamp: 1000,
      id: 'h-1',
    });
    const snap2 = buildHistorySnapshot({
      fileName: 'second.pdf',
      ledger: makeLedger('PARTY TWO', false),
      timestamp: 2000,
      id: 'h-2',
    });

    await saveHistoryEntry(snap1);
    await saveHistoryEntry(snap2);

    const list = await loadHistoryList();
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe('h-2');
    expect(list[0].auditStatus).toBe('warning');
    expect(list[1].id).toBe('h-1');
    expect(list[1].auditStatus).toBe('matched');
    expect(list[1].totalDiscount).toBe(500);
  });

  it('caps history at 50 entries, keeping the newest 50', async () => {
    for (let i = 1; i <= 55; i++) {
      await saveHistoryEntry(
        buildHistorySnapshot({
          fileName: `file-${i}.pdf`,
          ledger: makeLedger(`PARTY ${i}`),
          timestamp: i * 100,
          id: `h-${i}`,
        })
      );
    }

    const list = await loadHistoryList();
    expect(list).toHaveLength(MAX_HISTORY_ITEMS);
    expect(list[0].id).toBe('h-55');
    expect(list[list.length - 1].id).toBe('h-6');
  });

  it('deletes a single entry and clears all history', async () => {
    await saveHistoryEntry(
      buildHistorySnapshot({ fileName: 'a.pdf', ledger: makeLedger('A'), timestamp: 100, id: 'a' })
    );
    await saveHistoryEntry(
      buildHistorySnapshot({ fileName: 'b.pdf', ledger: makeLedger('B'), timestamp: 200, id: 'b' })
    );

    await deleteHistoryEntry('a');
    let list = await loadHistoryList();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('b');

    await clearHistory();
    list = await loadHistoryList();
    expect(list).toHaveLength(0);
  });

  it('exports and imports history as JSON backup', async () => {
    const snap = buildHistorySnapshot({
      fileName: 'backup.pdf',
      ledger: makeLedger('BACKUP PARTY'),
      timestamp: 5000,
      id: 'h-backup',
    });

    const json = exportHistoryJSON([snap]);
    const parsed = parseHistoryJSON(json);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].sourceFileName).toBe('backup.pdf');

    await importHistoryEntries(parsed);
    const list = await loadHistoryList();
    expect(list).toHaveLength(1);
    expect(list[0].accountTitle).toBe('BACKUP PARTY');
  });

  it('preserves negative credit/payable closing balances in snapshots and JSON export/import', async () => {
    const creditLedger = {
      meta: {
        company: 'NAYA SAWERA GHOTKI',
        accountName: 'PAWAN SARHAD A/C',
        accountGroup: 'Sundry Debtors',
        dateRange: '01/10/2026 to 27/12/2026',
      },
      audit: {
        passed: true,
        opening: 0,
        totalDebits: 536400,
        totalCredits: 1500000,
        expectedClosing: -963600,
        actualClosing: -963600,
        discrepancy: 0,
        warnings: [],
      },
      totals: { totalGross: 536400, totalDiscount: 0, totalTax: 0 },
      entries: [],
    };

    const snap = buildHistorySnapshot({
      fileName: 'Ledger - Pawan Sarhad.pdf',
      ledger: creditLedger,
      timestamp: 9000,
      id: 'h-pawan',
    });

    expect(snap.openingBalance).toBe(0);
    expect(snap.totalDebits).toBe(536400);
    expect(snap.totalCredits).toBe(1500000);
    expect(snap.closingBalance).toBe(-963600);
    expect(snap.auditStatus).toBe('matched');

    await saveHistoryEntry(snap);
    const json = exportHistoryJSON(await loadHistoryList());
    await clearHistory();
    await importHistoryEntries(parseHistoryJSON(json));

    const reloaded = await loadHistoryList();
    expect(reloaded).toHaveLength(1);
    expect(reloaded[0].closingBalance).toBe(-963600);
    expect(reloaded[0].auditStatus).toBe('matched');
  });
});
