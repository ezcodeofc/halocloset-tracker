import type { Snapshot, SaleLine } from './types';
import { activeInventory } from './inventory';
export const MAX_PENCE = 100_000_000;
export function pence(value: string, maximum = MAX_PENCE): number {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value.trim()))
    throw new Error('Enter a positive GBP amount with up to two decimal places.');
  const [whole, fraction = ''] = value.trim().split('.');
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(result) || result > maximum)
    throw new Error(`Amount exceeds ${gbp(maximum)}.`);
  return result;
}
export function allocate(total: number, count: number): number[] {
  if (
    !Number.isSafeInteger(total) ||
    total < 0 ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 500
  )
    throw new Error('Invalid allocation.');
  const base = Math.floor(total / count),
    remainder = total % count;
  return Array.from({ length: count }, (_, i) => base + (i < remainder ? 1 : 0));
}
export function gbp(value: number): string {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(
    (value === 0 ? 0 : value) / 100,
  );
}
type SellingCosts = Pick<
  SaleLine,
  'shipping_pence' | 'fees_pence' | 'packaging_pence' | 'other_pence'
>;
export function costs(line: SellingCosts) {
  return line.shipping_pence + line.fees_pence + line.packaging_pence + line.other_pence;
}
export function profit(line: SellingCosts & Pick<SaleLine, 'gross_pence' | 'cost_pence'>) {
  return line.gross_pence - line.cost_pence - costs(line);
}
export function taxYear(startYear: number) {
  return {
    start: `${String(startYear).padStart(4, '0')}-04-06`,
    end: `${String(startYear + 1).padStart(4, '0')}-04-05`,
  };
}
export function taxYearFor(date: string) {
  const year = Number(date.slice(0, 4));
  return date.slice(5) >= '04-06' ? year : year - 1;
}
export function inRange(date: string | null, start: string, end: string) {
  return !!date && date >= start && date <= end;
}
export function isCalendarDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith('0000')) return false;
  const date = new Date(day);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

export function monthIndex(day: string) {
  return Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;
}

export function calendarMonth(index: number) {
  const year = String(Math.floor(index / 12)).padStart(4, '0');
  const month = (index % 12) + 1;
  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDay = new Date(start);
  lastDay.setUTCMonth(month, 0);
  return { start, end: lastDay.toISOString().slice(0, 10) };
}

const monthLabel = new Intl.DateTimeFormat('en-GB', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
export function reportMonths(start: string, end: string) {
  if (!isCalendarDay(start) || !isCalendarDay(end) || start > end) return [];
  const first = monthIndex(start);
  return Array.from({ length: monthIndex(end) - first + 1 }, (_, i) => {
    const { start: firstDay, end: lastDay } = calendarMonth(first + i);
    return {
      key: firstDay,
      label: monthLabel.format(new Date(firstDay)),
      start: firstDay > start ? firstDay : start,
      end: lastDay < end ? lastDay : end,
      partial: firstDay < start || lastDay > end,
    };
  });
}
export function totals(data: Snapshot, start = '0000-01-01', end = '9999-12-31') {
  data = activeInventory(data);
  const sales = new Map(data.sales.map((sale) => [sale.id, sale]));
  const allLines = data.lines.filter((l) =>
    inRange(sales.get(l.sale_id)?.sold_on ?? null, start, end),
  );
  const reversals = data.lines.filter((l) => {
    const sale = sales.get(l.sale_id);
    return sale && sale.state !== 'completed' && inRange(sale.reversed_on, start, end);
  });
  const lots = data.lots.filter((l) => inRange(l.purchased_on, start, end));
  const expenses = data.expenses
    .filter((e) => inRange(e.spent_on, start, end))
    .reduce((a, e) => a + e.amount_pence, 0);
  const purchaseSpending = lots.reduce((a, l) => a + l.purchase_pence + l.additional_pence, 0);
  // Fees are withheld from payouts. Shipping, packaging and other costs are paid on sale date.
  const sellingPaid = allLines.reduce((a, l) => a + costs(l) - l.fees_pence, 0);
  const receipts = data.lines
    .filter((l) => inRange(sales.get(l.sale_id)?.payout_on ?? null, start, end))
    .reduce((a, l) => a + l.gross_pence - l.fees_pence, 0);
  const refunds = data.lines
    .filter((line) => {
      const sale = sales.get(line.sale_id);
      return sale?.state === 'refunded' && inRange(sale.reversed_on, start, end);
    })
    .reduce((a, l) => a + l.gross_pence, 0);
  const stock = data.items.filter((i) => !['sold', 'archived'].includes(i.status));
  const available = stock.filter((i) => ['in_stock', 'listed', 'returned'].includes(i.status));
  return {
    gross: allLines.reduce((a, l) => a + l.gross_pence, 0),
    revenueReversed: reversals.reduce((a, l) => a + l.gross_pence, 0),
    profit:
      allLines.reduce((a, l) => a + profit(l), 0) -
      reversals.reduce((a, l) => a + l.gross_pence - l.cost_pence, 0),
    sold: allLines.length - reversals.length,
    available: available.length,
    stockCost: stock.reduce((a, i) => a + i.cost_pence, 0),
    archivedCost: data.items
      .filter((i) => i.status === 'archived')
      .reduce((a, i) => a + i.cost_pence, 0),
    purchaseSpending,
    sellingCosts: allLines.reduce((a, l) => a + costs(l), 0),
    costOfSales:
      allLines.reduce((a, l) => a + l.cost_pence, 0) -
      reversals.reduce((a, l) => a + l.cost_pence, 0),
    expenses,
    invested: purchaseSpending + sellingPaid + expenses,
    receipts,
    refunds,
    recovered: receipts - refunds,
    cash: receipts - refunds - purchaseSpending - sellingPaid - expenses,
    unpaid: data.lines
      .filter((l) => {
        const sale = sales.get(l.sale_id);
        return sale?.state === 'completed' && !sale.payout_on;
      })
      .reduce((a, l) => a + l.gross_pence - l.fees_pence, 0),
  };
}
export function csv(headers: string[], rows: (string | number | null)[][]): string {
  const cell = (x: string | number | null) => {
    let s = String(x ?? '');
    if (/^[\s]*[=+@-]/.test(s) && typeof x !== 'number' && !/^-\d+(\.\d{1,2})?$/.test(s))
      s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return '\uFEFF' + [headers, ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
}
