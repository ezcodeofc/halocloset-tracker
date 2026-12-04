import { account, gbp, totals, type summarizeFlow } from './money';
import { addedDay } from './stock-dates';
import type { Snapshot } from './types';

export const overviewPeriods = {
  all: 'All time',
  month: 'This month',
  year: 'This year',
} as const;

export type OverviewPeriod = keyof typeof overviewPeriods;

export function money(pence: number) {
  return gbp(pence).replace(/^-/, '−');
}

export function datedFigures<T extends ReturnType<typeof summarizeFlow>>(summary: T) {
  // Report spending already excludes withheld fees, which are taken out of payouts.
  const otherSellingCosts = summary.invested - summary.purchaseSpending - summary.expenses;
  return {
    ...summary,
    salesAfterReversals: summary.gross - summary.revenueReversed,
    profitAfterExpenses: summary.profit - summary.expenses,
    otherSellingCosts,
    platformFees: summary.sellingCosts - otherSellingCosts,
  };
}

export function financialFigures(summary: ReturnType<typeof totals>) {
  return {
    ...datedFigures(summary),
    netPayouts: summary.recovered + summary.unpaid,
  };
}

export function overviewFigures(data: Snapshot) {
  return financialFigures(totals(data));
}

export function overviewPeriodSummary(data: Snapshot, period: OverviewPeriod, now = new Date()) {
  if (period === 'all') {
    return { figures: overviewFigures(data), emptyMessage: null };
  }

  const today = addedDay(now.toISOString());
  const start = period === 'month' ? `${today.slice(0, 7)}-01` : `${today.slice(0, 4)}-01-01`;
  const { figures, hasActivity } = account(data, start, today);
  const emptyMessage = hasActivity
    ? null
    : account(data).hasActivity
      ? 'No activity recorded in this period.'
      : 'No activity recorded yet.';

  return { figures: financialFigures(figures), emptyMessage };
}
