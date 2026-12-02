import { z } from 'zod';
import { channels, statuses } from './types';
import { MAX_PENCE } from './money';
const amount = z.number().int().min(0).max(MAX_PENCE);
const allocatedAmount = z
  .number()
  .int()
  .min(0)
  .max(MAX_PENCE * 2);
const reason = z.string().trim().min(1, 'Please enter a reason.').max(500);
export const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (d) => !isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d,
    'Enter a valid date.',
  );
const text = z.string().trim().max(500);
const path = z.string().max(300).nullable().default(null);
export const purchaseSchema = z.object({
  title: text.min(1),
  purchased_on: date,
  source: text,
  purchase_pence: amount,
  additional_pence: amount,
  count: z.number().int().min(1).max(500),
  photo_path: path,
  receipt_path: path,
  item: z
    .object({
      brand: text,
      category: text,
      size: text,
      sku: text,
      notes: z.string().max(4000),
      listing_pence: amount.nullable(),
      status: z.enum(['in_stock', 'listed', 'reserved', 'returned', 'archived']),
    })
    .optional(),
});
export const itemSchema = z.object({
  id: z.uuid(),
  title: text.min(1),
  brand: text,
  category: text,
  size: text,
  sku: text,
  notes: z.string().max(4000),
  listing_pence: amount.nullable(),
  status: z.enum(statuses),
  photo_path: path,
});
export const saleSchema = z
  .object({
    item_id: z.uuid(),
    gross_pence: amount,
    shipping_pence: amount,
    fees_pence: amount,
    packaging_pence: amount,
    other_pence: amount,
    channel: z.enum(channels),
    sold_on: date,
    payout_on: date.nullable(),
    reference: text,
    notes: z.string().max(4000),
  })
  .refine(
    (s) => s.payout_on === null || s.payout_on >= s.sold_on,
    'Payout date cannot precede sale date.',
  )
  .refine((s) => s.fees_pence <= s.gross_pence, 'Fees cannot exceed the gross sale value.');
export const expenseSchema = z.object({
  title: text.min(1),
  spent_on: date,
  amount_pence: amount,
  notes: z.string().max(4000),
});
export const commandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('purchase'), workspace_id: z.uuid(), payload: purchaseSchema }),
  z.object({ action: z.literal('item'), workspace_id: z.uuid(), payload: itemSchema }),
  z.object({ action: z.literal('sale'), workspace_id: z.uuid(), payload: saleSchema }),
  z.object({
    action: z.literal('sale_price'),
    workspace_id: z.uuid(),
    payload: z.object({
      sale_id: z.uuid(),
      expected_gross_pence: amount,
      gross_pence: amount,
    }),
  }),
  z.object({
    action: z.literal('purchase_price'),
    workspace_id: z.uuid(),
    payload: z.object({ item_id: z.uuid(), purchase_pence: amount }),
  }),
  z.object({
    action: z.literal('void_purchase'),
    workspace_id: z.uuid(),
    payload: z.object({ lot_id: z.uuid(), reason }),
  }),
  z.object({
    action: z.literal('archive'),
    workspace_id: z.uuid(),
    payload: z.object({ item_id: z.uuid(), reason }),
  }),
  z.object({
    action: z.literal('allocate'),
    workspace_id: z.uuid(),
    payload: z.object({
      lot_id: z.uuid(),
      allocations: z
        .array(z.object({ id: z.uuid(), cost_pence: allocatedAmount }))
        .min(1)
        .max(500),
    }),
  }),
  z.object({ action: z.literal('expense'), workspace_id: z.uuid(), payload: expenseSchema }),
  z.object({
    action: z.literal('reverse'),
    workspace_id: z.uuid(),
    payload: z.object({ sale_id: z.uuid(), date, kind: z.enum(['refunded', 'cancelled']) }),
  }),
  z.object({
    action: z.literal('payout'),
    workspace_id: z.uuid(),
    payload: z.object({ sale_id: z.uuid(), date }),
  }),
  z.object({
    action: z.literal('invite'),
    workspace_id: z.uuid(),
    payload: z.object({ email: z.email().max(254) }),
  }),
]);
