import type { Snapshot, SaleLine } from './types';
import { activeInventory, unsoldItems } from './inventory';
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
export function exactPounds(pence: number) {
  const absolute = Math.abs(pence);
  return (
    (pence < 0 ? '-' : '') +
    Math.floor(absolute / 100) +
    '.' +
    String(absolute % 100).padStart(2, '0')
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
export function emptyFlow() {
  return {
    gross: 0,
    revenueReversed: 0,
    sold: 0,
    purchaseSpending: 0,
    sellingCosts: 0,
    sellingPaid: 0,
    costOfSales: 0,
    expenses: 0,
    receipts: 0,
    refunds: 0,
  };
}

type Flow = ReturnType<typeof emptyFlow>;

export function summarizeFlow({ sellingPaid, ...flow }: Flow) {
  const invested = flow.purchaseSpending + sellingPaid + flow.expenses;
  const recovered = flow.receipts - flow.refunds;
  return {
    ...flow,
    profit: flow.gross - flow.revenueReversed - flow.costOfSales - flow.sellingCosts,
    invested,
    recovered,
    cash: recovered - invested,
  };
}

function flowFor<Key>(groups: Map<Key, Flow>, key: Key) {
  const existing = groups.get(key);
  if (existing) return existing;
  const flow = emptyFlow();
  groups.set(key, flow);
  return flow;
}

// Apply each dated entry to the period and, for Reports, to its month and sale channel.
export function account(
  snapshot: Snapshot,
  start = '0000-01-01',
  end = '9999-12-31',
  monthFor?: (day: string) => string,
) {
  const data = activeInventory(snapshot);
  const sales = new Map(data.sales.map((sale) => [sale.id, sale]));
  const period = emptyFlow();
  const months = new Map<string, Flow>();
  const platforms = new Map<string | null, Flow>();
  let unpaid = 0;
  let unpaidProfit = 0;
  let hasActivity = false;

  function book(day: string | null, apply: (flow: Flow) => void, channel?: string | null) {
    if (!day || !inRange(day, start, end)) return;
    hasActivity = true;
    apply(period);
    if (!monthFor) return;
    apply(flowFor(months, monthFor(day)));
    if (channel !== undefined) apply(flowFor(platforms, channel));
  }

  for (const lot of data.lots)
    book(lot.purchased_on, (flow) => {
      flow.purchaseSpending += lot.purchase_pence + lot.additional_pence;
    });
  for (const expense of data.expenses)
    book(expense.spent_on, (flow) => {
      flow.expenses += expense.amount_pence;
    });
  for (const line of data.lines) {
    const sale = sales.get(line.sale_id);
    if (!sale) continue;
    const channel = sale.channel?.trim() ? sale.channel : null;
    const direct = costs(line);
    const payout = line.gross_pence - line.fees_pence;
    book(
      sale.sold_on,
      (flow) => {
        flow.gross += line.gross_pence;
        flow.costOfSales += line.cost_pence;
        flow.sellingCosts += direct;
        flow.sellingPaid += direct - line.fees_pence;
        flow.sold++;
      },
      channel,
    );
    if (sale.state !== 'completed') {
      book(
        sale.reversed_on,
        (flow) => {
          flow.revenueReversed += line.gross_pence;
          flow.costOfSales -= line.cost_pence;
          flow.sold--;
          if (sale.state === 'refunded') flow.refunds += line.gross_pence;
        },
        channel,
      );
    }
    book(sale.payout_on, (flow) => {
      flow.receipts += payout;
    });
    if (sale.state === 'completed' && !sale.payout_on) {
      unpaid += payout;
      if (sale.payout_on === null) unpaidProfit += profit(line);
    }
  }

  const stock = unsoldItems(data.items);
  return {
    figures: {
      ...summarizeFlow(period),
      available: stock.filter((i) => ['in_stock', 'listed', 'returned'].includes(i.status)).length,
      stockCost: stock.reduce((sum, item) => sum + item.cost_pence, 0),
      archivedCost: data.items
        .filter((item) => item.status === 'archived')
        .reduce((sum, item) => sum + item.cost_pence, 0),
      unpaid,
      unpaidProfit,
    },
    months,
    platforms,
    hasActivity,
  };
}

export function totals(data: Snapshot, start?: string, end?: string) {
  return account(data, start, end).figures;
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
