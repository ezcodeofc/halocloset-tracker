import { activeInventory, unsoldItems } from './inventory';
import { isCalendarDay } from './money';
import type { Item, Snapshot } from './types';

const bands = [
  { label: 'Under 30 days', through: 29 },
  { label: '30–60 days', through: 60 },
  { label: '61–90 days', through: 90 },
  { label: 'Over 90 days', through: Infinity },
] as const;
const dayMilliseconds = 86_400_000;

export function stockAge(data: Snapshot, today: string) {
  const { items, lots } = activeInventory(data);
  const purchases = new Map(lots.map((lot) => [lot.id, lot.purchased_on]));
  const unsold = unsoldItems(items);
  const groups = [
    ...bands.map(({ label }) => label),
    'Purchase date unavailable or in the future',
  ].map((label) => ({ label, items: [] as Item[], cost: 0 }));
  const asOf = Date.parse(today);
  for (const item of unsold) {
    const purchased = purchases.get(item.lot_id);
    let index: number = bands.length;
    if (purchased && purchased <= today && isCalendarDay(purchased)) {
      const days = (asOf - Date.parse(purchased)) / dayMilliseconds;
      index = bands.findIndex(({ through }) => days <= through);
    }
    groups[index].items.push(item);
    groups[index].cost += item.cost_pence;
  }
  return { count: unsold.length, groups };
}

export type StockAge = ReturnType<typeof stockAge>;
