function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Determines voucher category from VCH NO prefix and VCH TYPE.
 */
export function detectVoucherCategory(vchNo = '', vchType = '') {
  const no = String(vchNo).trim().toUpperCase();
  const type = String(vchType).trim().toUpperCase();

  if (no.startsWith('RCV') || type.includes('RECEIPT')) return 'RECEIPT';
  if (no.startsWith('SLR') || no.startsWith('CN') || type.includes('RETURN') || type.includes('CREDIT NOTE')) {
    return 'SALES_RETURN';
  }
  if (no.startsWith('PAY') || type.includes('PAYMENT')) return 'PAYMENT';
  if (no.startsWith('JRN') || no.startsWith('JV') || type.includes('JOURNAL')) return 'JOURNAL';
  if (type.includes('SALES') || /^\d/.test(no)) return 'SALES';
  return 'OTHER';
}

/**
 * Cross-checks voucher classification with running-balance deltas, corrects
 * column-shifted debit/credit rows, and runs Opening + Debits - Credits == Closing audit.
 */
export function classifyAndAuditLedger(ledger) {
  const auditWarnings = [];
  let prevBalance = ledger.openingBalance ?? 0;

  const entries = ledger.entries.map((rawEntry) => {
    const entry = {
      ...rawEntry,
      warnings: [...(rawEntry.warnings || [])],
    };

    const category = detectVoucherCategory(entry.vchNo, entry.vchType);
    entry.category = category;

    let debit = round2(entry.debit || 0);
    let credit = round2(entry.credit || 0);

    if (entry.runningBalance !== null && entry.runningBalance !== undefined) {
      const delta = round2(entry.runningBalance - prevBalance);

      // Column-shift detection & correction using running-balance delta
      if (debit > 0 && credit === 0 && Math.abs(delta + debit) < 0.02) {
        // Amount was in Debit column, but running balance decreased by this amount!
        credit = debit;
        debit = 0;
        const msg = `Row ${entry.date} (${entry.vchNo || entry.particulars}): shifted amount from Debit to Credit based on running balance.`;
        entry.warnings.push(msg);
        auditWarnings.push(msg);
      } else if (credit > 0 && debit === 0 && Math.abs(delta - credit) < 0.02) {
        // Amount was in Credit column, but running balance increased by this amount!
        debit = credit;
        credit = 0;
        const msg = `Row ${entry.date} (${entry.vchNo || entry.particulars}): shifted amount from Credit to Debit based on running balance.`;
        entry.warnings.push(msg);
        auditWarnings.push(msg);
      } else {
        const expectedDelta = round2(debit - credit);
        if (Math.abs(delta - expectedDelta) >= 0.02) {
          const msg = `Row ${entry.date} (${entry.vchNo || entry.particulars}): running balance delta (${delta}) != Debit - Credit (${expectedDelta}).`;
          entry.warnings.push(msg);
          auditWarnings.push(msg);
        }
      }

      // Cross-check category vs direction
      if ((category === 'RECEIPT' || category === 'SALES_RETURN') && debit > 0 && credit === 0) {
        const msg = `Row ${entry.date} (${entry.vchNo}): classified as ${category} but posted as Debit.`;
        entry.warnings.push(msg);
        auditWarnings.push(msg);
      } else if ((category === 'SALES' || category === 'PAYMENT') && credit > 0 && debit === 0) {
        const msg = `Row ${entry.date} (${entry.vchNo}): classified as ${category} but posted as Credit.`;
        entry.warnings.push(msg);
        auditWarnings.push(msg);
      }

      prevBalance = entry.runningBalance;
    } else {
      prevBalance = round2(prevBalance + debit - credit);
    }

    entry.debit = debit;
    entry.credit = credit;
    return entry;
  });

  const totalDebits = round2(entries.reduce((sum, e) => sum + e.debit, 0));
  const totalCredits = round2(entries.reduce((sum, e) => sum + e.credit, 0));
  const opening = round2(ledger.openingBalance || 0);
  const actualClosing = round2(ledger.closingBalance ?? round2(opening + totalDebits - totalCredits));
  const expectedClosing = round2(opening + totalDebits - totalCredits);
  const discrepancy = round2(expectedClosing - actualClosing);
  const passed = Math.abs(discrepancy) < 0.02;

  if (!passed) {
    auditWarnings.push(
      `Closing balance mismatch: Opening (${opening}) + Debits (${totalDebits}) - Credits (${totalCredits}) = ${expectedClosing}, but PDF Closing is ${actualClosing} (diff ${discrepancy}).`
    );
  }

  if (ledger.reportedTotals?.debit !== null && ledger.reportedTotals?.debit !== undefined) {
    if (Math.abs(ledger.reportedTotals.debit - totalDebits) >= 0.02) {
      auditWarnings.push(
        `Reported Current Total Debit (${ledger.reportedTotals.debit}) differs from parsed Debits (${totalDebits}).`
      );
    }
  }
  if (ledger.reportedTotals?.credit !== null && ledger.reportedTotals?.credit !== undefined) {
    if (Math.abs(ledger.reportedTotals.credit - totalCredits) >= 0.02) {
      auditWarnings.push(
        `Reported Current Total Credit (${ledger.reportedTotals.credit}) differs from parsed Credits (${totalCredits}).`
      );
    }
  }

  return {
    ...ledger,
    entries,
    audit: {
      passed,
      opening,
      totalDebits,
      totalCredits,
      expectedClosing,
      actualClosing,
      discrepancy,
      warnings: auditWarnings,
    },
  };
}
