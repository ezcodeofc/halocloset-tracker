import { gbp, totals } from './money';
import type { Snapshot } from './types';

export function money(pence: number) {
  return gbp(pence).replace(/^-/, '−');
}

export function financialFigures(summary: ReturnType<typeof totals>) {
  // Report spending already excludes withheld fees, which are taken out of payouts.
  const otherSellingCosts = summary.invested - summary.purchaseSpending - summary.expenses;
  return {
    ...summary,
    salesAfterReversals: summary.gross - summary.revenueReversed,
    profitAfterExpenses: summary.profit - summary.expenses,
    netPayouts: summary.recovered + summary.unpaid,
    otherSellingCosts,
    platformFees: summary.sellingCosts - otherSellingCosts,
  };
}

export function overviewFigures(data: Snapshot) {
  return financialFigures(totals(data));
}
