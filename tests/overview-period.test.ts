import { describe, expect, it } from 'vitest';
import { exampleSnapshot } from '../src/app/design-preview/fixtures';
import { emptyDemo } from '../src/lib/demo';
import { overviewPeriodSummary } from '../src/lib/overview';
import { periodReport } from '../src/lib/reporting';

describe('Overview periods', () => {
  const today = new Date('2026-12-03T12:00:00Z');

  it('preserves the approved all-time figures', () => {
    const { figures } = overviewPeriodSummary(exampleSnapshot('awaiting'), 'all', today);
    expect(figures).toMatchObject({
      salesAfterReversals: 160000,
      costOfSales: 57500,
      platformFees: 8000,
      otherSellingCosts: 6000,
      profit: 88500,
      expenses: 3500,
      profitAfterExpenses: 85000,
      purchaseSpending: 82500,
      invested: 92000,
      recovered: 66500,
      unpaid: 85500,
      stockCost: 25000,
      cash: -25500,
    });
  });

  it('matches exact Reports ranges and books each flow on its own date', () => {
    const data = exampleSnapshot('awaiting');
    for (const sale of data.sales) {
      if (sale.id === 'outerwear') sale.payout_on = '2026-12-01';
      if (sale.id === 'knitwear') sale.sold_on = '2026-12-02';
      if (sale.id === 'blazer') sale.reversed_on = '2026-12-01';
      if (sale.id === 'shirt') sale.reversed_on = '2026-12-03';
    }
    data.expenses[0].spent_on = '2026-12-01';
    const original = structuredClone(data);
    const month = overviewPeriodSummary(data, 'month', today);
    const year = overviewPeriodSummary(data, 'year', today);
    expect(month.figures).toEqual(
      periodReport(data, { start: '2026-12-01', end: '2026-12-03' }).figures,
    );
    expect(year.figures).toEqual(
      periodReport(data, { start: '2026-01-01', end: '2026-12-03' }).figures,
    );
    expect(month.figures).toMatchObject({
      gross: 90000,
      purchaseSpending: 0,
      costOfSales: 31000 - 7000 - 3000,
      revenueReversed: 10000 + 8000,
      receipts: 67500,
      refunds: 10000,
      expenses: 3500,
      profitAfterExpenses: 40000,
      recovered: 57500,
      cash: 51000,
    });
    const { available, stockCost, unpaid } = overviewPeriodSummary(data, 'all', today).figures;
    for (const { figures } of [month, year]) {
      expect(figures).toMatchObject({ available, stockCost, unpaid });
    }
    expect(stockCost).toBe(25000);
    expect(unpaid).toBe(85500);
    expect(data).toEqual(original);
  });

  it('includes today and uses London calendar boundaries at month-end and year-end', () => {
    const data = emptyDemo();
    const expenses = [
      ['2026-01-01', 100],
      ['2026-06-30', 200],
      ['2026-07-01', 400],
      ['2026-07-02', 800],
      ['2026-12-31', 1600],
      ['2027-01-01', 3200],
    ] as const;
    data.expenses = expenses.map(([spent_on, amount_pence], index) => ({
      id: String(index),
      workspace_id: data.workspace.id,
      title: 'Synthetic expense',
      spent_on,
      amount_pence,
      notes: '',
      created_at: spent_on + 'T12:00:00Z',
    }));
    const expense = (period: 'month' | 'year', timestamp: string) =>
      overviewPeriodSummary(data, period, new Date(timestamp)).figures.expenses;
    expect(expense('month', '2026-06-30T22:59:59Z')).toBe(200);
    expect(expense('month', '2026-06-30T23:00:00Z')).toBe(400);
    expect(expense('year', '2026-06-30T23:00:00Z')).toBe(700);
    expect(expense('year', '2026-12-31T23:59:59Z')).toBe(3100);
    expect(expense('year', '2027-01-01T00:00:00Z')).toBe(3200);
  });

  it('distinguishes empty periods, new workspaces and negative expense-only periods', () => {
    const data = exampleSnapshot('awaiting');
    expect(overviewPeriodSummary(data, 'month', new Date('2027-01-01T12:00:00Z'))).toMatchObject({
      emptyMessage: 'No activity recorded in this period.',
      figures: { profitAfterExpenses: 0, cash: 0, stockCost: 25000, unpaid: 85500 },
    });
    expect(overviewPeriodSummary(emptyDemo(), 'month', today).emptyMessage).toBe(
      'No activity recorded yet.',
    );
    data.expenses[0].spent_on = '2026-12-01';
    expect(overviewPeriodSummary(data, 'month', today)).toMatchObject({
      emptyMessage: null,
      figures: { profitAfterExpenses: -3500, cash: -3500 },
    });
  });
});
