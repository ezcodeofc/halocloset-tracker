import {
  account,
  calendarMonth,
  emptyFlow,
  inRange,
  isCalendarDay,
  monthIndex,
  reportMonths,
  taxYear,
  taxYearFor,
  summarizeFlow,
} from './money';
import { datedFigures, financialFigures } from './overview';
import { activeInventory } from './inventory';
import type { Sale, Snapshot } from './types';

export type ReportRange = { start: string; end: string };

export const reportPresets = [
  ['month', 'This month'],
  ['last-month', 'Last month'],
  ['last-3', 'Last 3 months'],
  ['last-6', 'Last 6 months'],
  ['last-12', 'Last 12 months'],
  ['year', 'This calendar year'],
] as const;

export type ReportPeriod = (typeof reportPresets)[number][0] | `tax:${number}` | 'all' | 'custom';

const MAX_REPORT_MONTHS = 2_400;

export function reportRangeError({ start, end }: ReportRange) {
  if (!isCalendarDay(start) || !isCalendarDay(end) || start > end)
    return 'Enter valid start and end dates in chronological order.';
  if (monthIndex(end) - monthIndex(start) >= MAX_REPORT_MONTHS)
    return 'Choose a range covering 2,400 calendar months or fewer.';
  return null;
}

export function validReportRange(range: ReportRange) {
  return reportRangeError(range) === null;
}

export function saleReportDates(sale: Sale) {
  return [sale.sold_on, sale.payout_on, sale.reversed_on];
}

// Independently loaded sales and sale lines can be incomplete while records change.
export function hasCompleteSaleRecords(data: Snapshot) {
  const items = new Set(data.items.map((item) => item.id));
  const sales = new Set(data.sales.map((sale) => sale.id));
  const salesWithLines = new Set(data.lines.map((line) => line.sale_id));
  return (
    data.sales.every((sale) => salesWithLines.has(sale.id)) &&
    data.lines.every((line) => sales.has(line.sale_id) && items.has(line.item_id))
  );
}

export function hasCompletePurchaseRecords(data: Snapshot) {
  const lots = new Set(data.lots.map((lot) => lot.id));
  return data.items.every((item) => lots.has(item.lot_id));
}

export function reportDays(data: Snapshot) {
  const { lots, sales, expenses } = activeInventory(data);
  const days = [
    ...lots.map((lot) => lot.purchased_on),
    ...expenses.map((expense) => expense.spent_on),
  ];
  for (const sale of sales) {
    for (const day of saleReportDates(sale)) if (day) days.push(day);
  }
  return [...new Set(days.filter(isCalendarDay))].sort();
}

export function reportTaxYears(today: string, days: string[], period: ReportPeriod) {
  const current = taxYearFor(today);
  const years = new Set(days.map(taxYearFor));
  for (let year = current; year > current - 6; year--) years.add(year);
  if (period.startsWith('tax:')) years.add(Number(period.slice(4)));
  return [...years].filter((year) => year >= 1 && year < 9999).sort((a, b) => b - a);
}

export function resolveReportRange(
  period: ReportPeriod,
  today: string,
  days: string[],
  custom: ReportRange,
): ReportRange {
  if (period === 'custom') return custom;
  if (period === 'all') return { start: days[0] ?? today, end: days.at(-1) ?? today };
  if (period.startsWith('tax:')) return taxYear(Number(period.slice(4)));
  if (period === 'year') {
    const year = today.slice(0, 4);
    return { start: `${year}-01-01`, end: `${year}-12-31` };
  }
  const month = monthIndex(today);
  if (period === 'last-month') return calendarMonth(month - 1);
  const months = Number(period.slice(5)) || 1;
  return { start: calendarMonth(month - months + 1).start, end: today };
}

export type FinancialFigures = ReturnType<typeof financialFigures>;
type DatedFigures = ReturnType<typeof datedFigures>;
export type ReportMonth = ReturnType<typeof reportMonths>[number] & { figures: DatedFigures };
export type PlatformFigures = {
  channel: string | null;
  figures: Pick<
    DatedFigures,
    'gross' | 'revenueReversed' | 'salesAfterReversals' | 'costOfSales' | 'sellingCosts' | 'profit'
  >;
};

const emptyFigures = datedFigures(summarizeFlow(emptyFlow()));

export function periodReport(data: Snapshot, range: ReportRange) {
  const error = reportRangeError(range);
  if (error) throw new RangeError(error);
  const { start, end } = range;
  const calendar = reportMonths(start, end);
  const monthKeys = new Set(calendar.map((month) => month.key));
  const report = account(data, start, end, (day) => {
    const key = day.slice(0, 7) + '-01';
    if (monthKeys.has(key)) return key;
    // Legacy malformed dates may still pass the canonical lexical range check.
    // Assign them to the preceding month so they reconcile without changing period totals.
    let low = 0;
    let high = calendar.length;
    while (low + 1 < high) {
      const middle = Math.floor((low + high) / 2);
      if (calendar[middle].key <= day) low = middle;
      else high = middle;
    }
    return calendar[low].key;
  });
  const months: ReportMonth[] = calendar.map((month) => {
    const flow = report.months.get(month.key);
    return { ...month, figures: flow ? datedFigures(summarizeFlow(flow)) : emptyFigures };
  });
  const platforms: PlatformFigures[] = [...report.platforms]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b, 'en-GB')))
    .map(([channel, flow]) => ({ channel, figures: datedFigures(summarizeFlow(flow)) }));
  const expenses = data.expenses
    .filter((expense) => inRange(expense.spent_on, start, end))
    .sort(
      (a, b) => b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at),
    );
  return {
    figures: financialFigures(report.figures),
    months,
    platforms,
    expenses,
    hasActivity: report.months.size > 0,
  };
}
