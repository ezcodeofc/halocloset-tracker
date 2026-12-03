import { describe, expect, test } from 'vitest';
import { annualExample, exampleSnapshot, overview } from '../src/app/design-preview/fixtures';

describe('design preview fixtures', () => {
  test('sales, proceeds, sold-item profit and cash reconcile after fees and reversals', () => {
    const figures = overview(exampleSnapshot('awaiting'));
    expect(figures).toMatchObject({
      gross: 178_000,
      revenueReversed: 18_000,
      salesAfterReversals: 160_000,
      receipts: 76_500,
      refunds: 10_000,
      recovered: 66_500,
      unpaid: 85_500,
      netPayouts: 152_000,
      profit: 88_500,
      expenses: 3500,
      profitAfterExpenses: 85_000,
      stockCost: 25_000,
      purchaseSpending: 82_500,
      otherSellingCosts: 6000,
      platformFees: 8000,
      costOfSales: 57_500,
      invested: 92_000,
      cash: -25_500,
    });
    expect(figures.recovered + figures.unpaid).toBe(figures.netPayouts);
    expect(figures.netPayouts + figures.platformFees).toBe(figures.salesAfterReversals);
    expect(figures.purchaseSpending + figures.otherSellingCosts + figures.expenses).toBe(
      figures.invested,
    );
    expect(
      figures.salesAfterReversals -
        figures.costOfSales -
        figures.otherSellingCosts -
        figures.platformFees,
    ).toBe(figures.profit);
  });

  test('recording the outstanding payout changes cash without changing profit or sales', () => {
    const before = overview(exampleSnapshot('awaiting'));
    const after = overview(exampleSnapshot('received'));
    expect(after).toMatchObject({
      profitAfterExpenses: before.profitAfterExpenses,
      salesAfterReversals: before.salesAfterReversals,
      cash: 60_000,
      recovered: before.netPayouts,
      unpaid: 0,
    });
    expect(after.cash - before.cash).toBe(before.unpaid);
  });

  test('stock-only and stress scenarios keep meaningful balances', () => {
    expect(overview(exampleSnapshot('empty'))).toMatchObject({
      salesAfterReversals: 0,
      netPayouts: 0,
      stockCost: 15_000,
      cash: -15_000,
    });
    expect(overview(exampleSnapshot('large'))).toMatchObject({
      profitAfterExpenses: 850_000_000,
      cash: -255_000_000,
    });
  });

  test('tax-year samples have distinct dates and reconcile within each fixture', () => {
    expect(annualExample(2026)).toMatchObject({
      start: '2026-04-06',
      end: '2027-04-05',
      income: 840_000,
      expenses: 417_000,
      estimate: 423_000,
    });
    expect(annualExample(2025)).toMatchObject({
      start: '2025-04-06',
      end: '2026-04-05',
      income: 625_000,
      expenses: 291_000,
      estimate: 334_000,
    });
  });
});
