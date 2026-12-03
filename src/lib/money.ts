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
  return { start: `${startYear}-04-06`, end: `${startYear + 1}-04-05` };
}
export function taxYearFor(date: string) {
  const year = Number(date.slice(0, 4));
  return date >= `${year}-04-06` ? year : year - 1;
}
export function inRange(date: string | null, start: string, end: string) {
  return !!date && date >= start && date <= end;
}
export function reportMonths(start: string, end: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end)
    return [];
  const first = Number(start.slice(0, 4)) * 12 + Number(start.slice(5, 7)) - 1,
    last = Number(end.slice(0, 4)) * 12 + Number(end.slice(5, 7)) - 1;
  return Array.from({ length: Math.min(1200, last - first + 1) }, (_, i) => {
    const n = first + i,
      year = Math.floor(n / 12),
      month = n % 12;
    const ms = `${year}-${String(month + 1).padStart(2, '0')}-01`,
      me = `${year}-${String(month + 1).padStart(2, '0')}-${new Date(Date.UTC(year, month + 1, 0)).getUTCDate()}`;
    return {
      key: ms,
      label: new Date(Date.UTC(year, month, 1)).toLocaleDateString('en-GB', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }),
      start: ms > start ? ms : start,
      end: me < end ? me : end,
    };
  });
}
export function totals(data: Snapshot, start = '0000-01-01', end = '9999-12-31') {
  data = activeInventory(data);
  const sales = data.sales.filter((s) => inRange(s.sold_on, start, end));
  const allLines = data.lines.filter((l) => sales.some((s) => s.id === l.sale_id));
  const reversals = data.lines.filter((l) =>
    data.sales.some(
      (s) => s.id === l.sale_id && s.state !== 'completed' && inRange(s.reversed_on, start, end),
    ),
  );
  const lots = data.lots.filter((l) => inRange(l.purchased_on, start, end));
  const expenses = data.expenses
    .filter((e) => inRange(e.spent_on, start, end))
    .reduce((a, e) => a + e.amount_pence, 0);
  const purchaseSpending = lots.reduce((a, l) => a + l.purchase_pence + l.additional_pence, 0);
  // Fees are withheld from payouts. Shipping, packaging and other costs are paid on sale date.
  const sellingPaid = allLines.reduce((a, l) => a + costs(l) - l.fees_pence, 0);
  const receipts = data.lines
    .filter((l) => data.sales.some((s) => s.id === l.sale_id && inRange(s.payout_on, start, end)))
    .reduce((a, l) => a + l.gross_pence - l.fees_pence, 0);
  const refunds = data.lines
    .filter((l) =>
      data.sales.some(
        (s) => s.id === l.sale_id && s.state === 'refunded' && inRange(s.reversed_on, start, end),
      ),
    )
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
      .filter((l) =>
        data.sales.some((s) => s.id === l.sale_id && s.state === 'completed' && !s.payout_on),
      )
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
