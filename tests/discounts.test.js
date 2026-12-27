import { describe, it, expect } from 'vitest';
import { applyDiscountRules } from '../src/ledger/discounts.js';

describe('discounts', () => {
  it('uses explicit line-level DISCOUNT and TAX AMT when present', () => {
    const ledger = {
      entries: [
        {
          id: 'v1',
          debit: 9500,
          credit: 0,
          items: [
            { name: 'Item A', qty: 5, rate: 2000, discount: 700, taxAmt: 200, value: 9500 },
          ],
        },
      ],
    };

    const res = applyDiscountRules(ledger);
    const v1 = res.entries[0];
    expect(v1.items[0].grossLineTotal).toBe(10000);
    expect(v1.discountSummary.hasDiscount).toBe(true);
    expect(v1.discountSummary.grossTotal).toBe(10000);
    expect(v1.discountSummary.discountAmount).toBe(700);
    expect(v1.discountSummary.taxAmount).toBe(200);
    expect(v1.discountSummary.netAmount).toBe(9500);
    expect(v1.discountSummary.source).toBe('explicit');
    expect(res.totals.totalDiscount).toBe(700);
  });

  it('falls back to sum(qty * rate) - ledger_debit when line-level discount is omitted/zero', () => {
    const ledger = {
      entries: [
        {
          id: 'v2',
          debit: 11500,
          credit: 0,
          items: [
            { name: 'NAYA ZINC PLUS', qty: 5, rate: 2500, discount: 0, taxAmt: 0, value: 12500 },
          ],
        },
      ],
    };

    const res = applyDiscountRules(ledger);
    const v2 = res.entries[0];
    expect(v2.discountSummary.hasDiscount).toBe(true);
    expect(v2.discountSummary.grossTotal).toBe(12500);
    expect(v2.discountSummary.discountAmount).toBe(1000);
    expect(v2.discountSummary.netAmount).toBe(11500);
    expect(v2.discountSummary.source).toBe('inferred');
    expect(res.totals.totalDiscount).toBe(1000);
  });

  it('marks hasDiscount false when item gross total equals ledger debit', () => {
    const ledger = {
      entries: [
        {
          id: 'v3',
          debit: 4600,
          credit: 0,
          items: [
            { name: 'Vibrance Duo 050 FS', qty: 4, rate: 1150, discount: 0, taxAmt: 0, value: 4600 },
          ],
        },
      ],
    };

    const res = applyDiscountRules(ledger);
    expect(res.entries[0].discountSummary.hasDiscount).toBe(false);
    expect(res.entries[0].discountSummary.discountAmount).toBe(0);
    expect(res.totals.totalDiscount).toBe(0);
  });
});
