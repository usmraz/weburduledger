function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Applies bill-level discount & tax rules:
 * - Each item displays full qty * rate as `grossLineTotal`.
 * - If explicit line-level `discount` or `taxAmt` values are present (> 0), uses those first.
 * - Otherwise, if `sum(qty * rate) > entry.debit` (when debit > 0), infers discount as `grossTotal - debit`.
 * - Keeps net debit in `entry.debit` and rolls up `totalDiscount` (`کل رعایت`) across the ledger.
 */
export function applyDiscountRules(ledger) {
  let totalDiscount = 0;
  let totalTax = 0;
  let totalGross = 0;

  const entries = ledger.entries.map((entry) => {
    const items = (entry.items || []).map((item) => {
      const grossLineTotal = round2((item.qty || 0) * (item.rate || 0));
      return {
        ...item,
        grossLineTotal,
      };
    });

    const grossTotal = round2(items.reduce((sum, it) => sum + it.grossLineTotal, 0));
    const explicitDiscount = round2(items.reduce((sum, it) => sum + (it.discount || 0), 0));
    const explicitTax = round2(items.reduce((sum, it) => sum + (it.taxAmt || 0), 0));

    let discountAmount = 0;
    let taxAmount = explicitTax;
    let source = 'none';

    if (items.length > 0) {
      if (explicitDiscount > 0.009 || explicitTax > 0.009) {
        discountAmount = explicitDiscount;
        source = 'explicit';
      } else if (entry.debit > 0 && grossTotal - entry.debit > 0.009) {
        discountAmount = round2(grossTotal - entry.debit);
        source = 'inferred';
      }
    }

    const netAmount = entry.debit > 0 ? round2(entry.debit) : round2(grossTotal - discountAmount + taxAmount);
    const hasDiscount = discountAmount > 0.009;

    totalDiscount = round2(totalDiscount + discountAmount);
    totalTax = round2(totalTax + taxAmount);
    totalGross = round2(totalGross + (items.length > 0 ? grossTotal : entry.debit || 0));

    return {
      ...entry,
      items,
      discountSummary: {
        hasDiscount,
        grossTotal,
        discountAmount,
        taxAmount,
        netAmount,
        source,
      },
    };
  });

  return {
    ...ledger,
    entries,
    totals: {
      totalGross,
      totalDiscount,
      totalTax,
    },
  };
}
