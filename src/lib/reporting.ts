import {
  calendarMonth,
  inRange,
  isCalendarDay,
  monthIndex,
  reportMonths,
  taxYear,
  taxYearFor,
  totals,
} from './money';
import { financialFigures } from './overview';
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

export function validReportRange({ start, end }: ReportRange) {
  return isCalendarDay(start) && isCalendarDay(end) && start <= end;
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
export type ReportMonth = ReturnType<typeof reportMonths>[number] & { figures: FinancialFigures };

export function periodReport(data: Snapshot, range: ReportRange) {
  const { start, end } = range;
  const activity = reportDays(data).filter((day) => inRange(day, start, end));
  const activeMonths = new Set(activity.map((day) => day.slice(0, 7)));
  const empty = financialFigures(
    totals({ ...data, lots: [], items: [], sales: [], lines: [], expenses: [] }),
  );
  const months: ReportMonth[] = reportMonths(start, end).map((month) => ({
    ...month,
    figures: activeMonths.has(month.key.slice(0, 7))
      ? financialFigures(totals(data, month.start, month.end))
      : empty,
  }));
  const expenses = data.expenses
    .filter((expense) => inRange(expense.spent_on, start, end))
    .sort(
      (a, b) => b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at),
    );
  return {
    figures: financialFigures(totals(data, start, end)),
    months,
    expenses,
    hasActivity: activity.length > 0,
  };
}
