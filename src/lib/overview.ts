import { gbp, totals, type summarizeFlow } from './money';
import type { Snapshot } from './types';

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
