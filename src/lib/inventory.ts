import type { Item, Snapshot } from './types';

// Retain the full snapshot for correction evidence; use this view for inventory and CSVs.
export function activeInventory(data: Snapshot): Snapshot {
  const lots = data.lots.filter((lot) => !lot.voided_at);
  const ids = new Set(lots.map((lot) => lot.id));
  return { ...data, lots, items: data.items.filter((item) => ids.has(item.lot_id)) };
}

export function unsoldItems(items: Item[]) {
  return items.filter((item) => item.status !== 'sold' && item.status !== 'archived');
}
