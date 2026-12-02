import { allocate } from './money';
import { commandSchema } from './validation';
import type { Item, Sale, Snapshot } from './types';
export const DEMO_KEY = 'halocloset-demo-v1';
// Demo record IDs only. getRandomValues also works on local-network HTTP origins.
export function demoUUID(): string {
  const crypto = globalThis.crypto;
  if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID();
  if (typeof crypto?.getRandomValues !== 'function')
    throw new Error(
      'This browser cannot create demo IDs. Update Safari or use a supported browser.',
    );
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
const uuid = demoUUID;
export function emptyDemo(): Snapshot {
  return {
    workspace: { id: uuid(), name: 'HaloCloset · Demo', role: 'owner' },
    lots: [],
    items: [],
    sales: [],
    lines: [],
    expenses: [],
    members: [{ user_id: 'Local demo owner', role: 'owner' }],
  };
}
export function demoCommand(snapshot: Snapshot, action: string, payload: unknown): Snapshot {
  const cmd = commandSchema.parse({ action, workspace_id: snapshot.workspace.id, payload });
  const next = structuredClone(snapshot),
    w = next.workspace.id,
    now = new Date().toISOString();
  switch (cmd.action) {
    case 'purchase_price':
    case 'void_purchase': {
      const p = cmd.payload;
      const item = 'item_id' in p ? next.items.find((i) => i.id === p.item_id) : undefined;
      const lot = next.lots.find((l) => l.id === ('lot_id' in p ? p.lot_id : item?.lot_id));
      if (!lot || lot.voided_at) throw new Error('Purchase unavailable.');
      const items = next.items.filter((i) => i.lot_id === lot.id);
      if (items.some((i) => i.status === 'sold' || next.lines.some((l) => l.item_id === i.id)))
        throw new Error(
          'This purchase has sale history. A financial correction workflow is required, including after a return or refund.',
        );
      if ('purchase_pence' in p) {
        if (items.length !== 1 || !item) throw new Error('Adjust all bundle allocations together.');
        lot.purchase_pence = p.purchase_pence;
        item.cost_pence = p.purchase_pence + lot.additional_pence;
      } else {
        lot.voided_at = now;
        lot.voided_by = 'Local demo owner';
        lot.void_reason = p.reason;
      }
      break;
    }
    case 'archive': {
      const item = next.items.find((i) => i.id === cmd.payload.item_id);
      if (!item || next.lots.find((l) => l.id === item.lot_id)?.voided_at)
        throw new Error('Purchase unavailable.');
      if (['sold', 'archived'].includes(item.status))
        throw new Error('Only available stock can be archived.');
      item.status = 'archived';
      item.archived_at = now;
      item.archived_by = 'Local demo owner';
      item.archive_reason = cmd.payload.reason;
      break;
    }
    case 'purchase': {
      const p = cmd.payload,
        lot = uuid();
      next.lots.push({ ...p, id: lot, workspace_id: w, created_at: now });
      allocate(p.purchase_pence + p.additional_pence, p.count).forEach((cost, i) =>
        next.items.push({
          id: uuid(),
          workspace_id: w,
          lot_id: lot,
          title: p.count === 1 ? p.title : `${p.title} · Item ${i + 1}`,
          brand: p.item?.brand ?? '',
          category: p.item?.category ?? '',
          size: p.item?.size ?? '',
          sku: p.item?.sku ?? '',
          notes: p.item?.notes ?? '',
          status: p.item?.status ?? 'in_stock',
          cost_pence: cost,
          listing_pence: p.item?.listing_pence ?? null,
          photo_path: p.count === 1 ? p.photo_path : null,
          created_at: now,
        }),
      );
      break;
    }
    case 'item': {
      const item = next.items.find((i) => i.id === cmd.payload.id);
      if (!item) throw new Error('Item not found.');
      if (next.lots.find((l) => l.id === item.lot_id)?.voided_at)
        throw new Error('Purchase unavailable.');
      if (cmd.payload.status === 'archived' && item.status !== 'archived')
        throw new Error('Use Archive item.');
      if (
        item.status !== cmd.payload.status &&
        (item.status === 'sold' || cmd.payload.status === 'sold')
      )
        throw new Error('Use the sale or return workflow.');
      Object.assign(item, cmd.payload);
      break;
    }
    case 'sale': {
      const p = cmd.payload,
        item = next.items.find((i) => i.id === p.item_id);
      if (!item || !['in_stock', 'listed', 'reserved', 'returned'].includes(item.status))
        throw new Error('This item is already sold or archived.');
      const lot = next.lots.find((l) => l.id === item.lot_id)!;
      if (lot.voided_at) throw new Error('This mistaken entry has been removed.');
      if (p.sold_on < lot.purchased_on) throw new Error('Sale date cannot precede purchase date.');
      if (
        next.lines.some(
          (l) =>
            l.item_id === item.id &&
            next.sales.some(
              (s) => s.id === l.sale_id && !!s.reversed_on && s.reversed_on > p.sold_on,
            ),
        )
      )
        throw new Error('Resale cannot precede the previous return.');
      const sale = uuid();
      next.sales.push({
        id: sale,
        workspace_id: w,
        channel: p.channel,
        sold_on: p.sold_on,
        payout_on: p.payout_on,
        reference: p.reference,
        notes: p.notes,
        state: 'completed',
        reversed_on: null,
        created_at: now,
      });
      next.lines.push({
        ...p,
        id: uuid(),
        workspace_id: w,
        sale_id: sale,
        cost_pence: item.cost_pence,
      });
      item.status = 'sold';
      break;
    }
    case 'sale_price': {
      const p = cmd.payload;
      const sale = next.sales.find((s) => s.id === p.sale_id && s.workspace_id === w);
      if (!sale || sale.state !== 'completed' || sale.payout_on !== null)
        throw new Error('Only completed sales awaiting payout can be edited.');
      const lines = next.lines.filter((l) => l.sale_id === sale.id && l.workspace_id === w);
      if (lines.length !== 1) throw new Error('Sale price editing requires a single item.');
      const line = lines[0];
      if (p.expected_gross_pence !== line.gross_pence)
        throw new Error('This sale price has changed. Refresh the sales list and try again.');
      if (p.gross_pence < line.fees_pence)
        throw new Error('The selling price cannot be lower than the marketplace fees.');
      line.gross_pence = p.gross_pence;
      break;
    }
    case 'allocate': {
      const p = cmd.payload,
        lot = next.lots.find((l) => l.id === p.lot_id),
        items = next.items.filter((i) => i.lot_id === p.lot_id);
      if (!lot || lot.voided_at) throw new Error('Purchase unavailable.');
      if (next.lines.some((l) => items.some((i) => i.id === l.item_id)))
        throw new Error('Allocations are locked after the first sale.');
      if (
        p.allocations.length !== items.length ||
        new Set(p.allocations.map((a) => a.id)).size !== items.length ||
        p.allocations.some((a) => !items.some((i) => i.id === a.id))
      )
        throw new Error('Include each item exactly once.');
      if (
        p.allocations.reduce((a, x) => a + x.cost_pence, 0) !==
        lot.purchase_pence + lot.additional_pence
      )
        throw new Error('Allocations must equal the original lot cost.');
      p.allocations.forEach((a) => {
        next.items.find((i) => i.id === a.id)!.cost_pence = a.cost_pence;
      });
      break;
    }
    case 'expense':
      next.expenses.push({ ...cmd.payload, id: uuid(), workspace_id: w, created_at: now });
      break;
    case 'payout': {
      const s = next.sales.find((s) => s.id === cmd.payload.sale_id);
      if (!s || s.state !== 'completed' || s.payout_on)
        throw new Error('Sale unavailable or payout already recorded.');
      if (cmd.payload.date < s.sold_on) throw new Error('Payout cannot precede sale.');
      s.payout_on = cmd.payload.date;
      break;
    }
    case 'reverse': {
      const p = cmd.payload,
        s = next.sales.find((s) => s.id === p.sale_id);
      if (!s || s.state !== 'completed') throw new Error('Sale already reversed.');
      if (p.date < (s.payout_on ?? s.sold_on))
        throw new Error('Reversal cannot precede sale or payout.');
      if (p.kind === 'refunded' && !s.payout_on) throw new Error('Record payout before refunding.');
      if (p.kind === 'cancelled' && s.payout_on) throw new Error('Paid sales require a refund.');
      if (p.kind === 'cancelled' && next.lines.some((l) => l.sale_id === s.id && l.fees_pence > 0))
        throw new Error('Cancellation with marketplace fees requires fee reconciliation.');
      s.state = p.kind;
      s.reversed_on = p.date;
      next.lines
        .filter((l) => l.sale_id === s.id)
        .forEach((l) => {
          next.items.find((i) => i.id === l.item_id)!.status = 'returned';
        });
      break;
    }
    case 'invite':
      throw new Error('Member invitations are available in connected workspaces.');
  }
  return next;
}
export function sampleDemo(): Snapshot {
  let d = emptyDemo();
  const items = [
    ['Diesel denim shoulder bag', 'Diesel', 'Accessories', 'One size', 1800, 5400],
    ['Lace-trim camisole', 'Morgan', 'Tops', 'S', 700, 2600],
    ['Vintage cargo trousers', 'Carhartt', 'Bottoms', 'M', 1400, 4800],
    ['Y2K knit cardigan', 'Unknown', 'Knitwear', 'S', 900, 3200],
    ['Denim mini skirt', 'Miss Sixty', 'Bottoms', 'M', 1200, 3600],
    ['Leather biker jacket', 'Vintage', 'Outerwear', 'M', 2600, 8900],
    ['Velour zip hoodie', 'Juicy Couture', 'Tops', 'S', 1600, 5200],
    ['Mesh long-sleeve top', 'Morgan', 'Tops', 'S', 800, 2800],
  ];
  items.forEach((r, i) => {
    d = demoCommand(d, 'purchase', {
      title: r[0],
      source: 'Vintage wholesale',
      purchased_on: `2026-${String(5 + Math.floor(i / 2)).padStart(2, '0')}-02`,
      purchase_pence: r[4],
      additional_pence: 0,
      count: 1,
      photo_path: null,
      receipt_path: null,
      item: {
        brand: r[1],
        category: r[2],
        size: r[3],
        sku: `HC-${String(i + 1).padStart(3, '0')}`,
        notes: 'Illustrative sample only.',
        listing_pence: r[5],
        status: 'listed',
      },
    });
  });
  for (let i = 0; i < 4; i++)
    d = demoCommand(d, 'sale', {
      item_id: d.items[i].id,
      gross_pence: items[i][5],
      shipping_pence: 0,
      fees_pence: 0,
      packaging_pence: 75,
      other_pence: 0,
      channel: i % 2 ? 'Whatnot' : 'Vinted',
      sold_on: `2026-${String(6 + i).padStart(2, '0')}-12`,
      payout_on: `2026-${String(6 + i).padStart(2, '0')}-15`,
      reference: `DEMO-${i + 1}`,
      notes: 'Sample sale — browser only.',
    });
  return d;
}
