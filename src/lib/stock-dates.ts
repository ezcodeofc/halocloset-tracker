import type { Item, Lot } from './types';

// One business timezone for labels and calendar filters, regardless of device timezone.
export const STOCK_TIME_ZONE = 'Europe/London';
export type StockSort = 'added-newest' | 'added-oldest' | 'purchased-newest' | 'purchased-oldest';
export type AddedPeriod = 'any' | '7' | '30' | 'custom';
export type AddedRange = { from: string; to: string };
const dayFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: STOCK_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const labelFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: STOCK_TIME_ZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export function addedDay(timestamp: string): string {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return '';
  const parts = dayFormatter.formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function formatAddedDate(timestamp: string): string {
  const date = new Date(timestamp);
  return Number.isFinite(date.getTime()) ? labelFormatter.format(date) : 'Date unavailable';
}

export function addedRange(period: AddedPeriod, custom: AddedRange, now = new Date()): AddedRange {
  if (period === 'any') return { from: '', to: '' };
  if (period === 'custom') return custom;
  const today = addedDay(now.toISOString());
  // Calendar arithmetic avoids 23/25-hour days when British Summer Time changes.
  const start = new Date(`${today}T12:00:00Z`);
  start.setUTCDate(start.getUTCDate() - (Number(period) - 1));
  return { from: start.toISOString().slice(0, 10), to: today };
}

export function withinAddedRange(item: Item, range: AddedRange): boolean {
  return withinStockDateRange(addedDay(item.created_at), range);
}

export function withinStockDateRange(day: string, range: AddedRange): boolean {
  if (!range.from && !range.to) return true;
  return !!day && (!range.from || day >= range.from) && (!range.to || day <= range.to);
}

export function sortStock(items: Item[], lots: Lot[], sort: StockSort): Item[] {
  const purchases = new Map(lots.map((lot) => [lot.id, lot.purchased_on]));
  const oldest = sort.endsWith('oldest');
  return [...items].sort((a, b) => {
    const added = Date.parse(a.created_at) - Date.parse(b.created_at);
    const primary = sort.startsWith('purchased')
      ? (purchases.get(a.lot_id) ?? '').localeCompare(purchases.get(b.lot_id) ?? '')
      : added;
    // Creation time then ID keeps bundle items and equal dates deterministic.
    return (oldest ? primary : -primary) || (oldest ? added : -added) || a.id.localeCompare(b.id);
  });
}
