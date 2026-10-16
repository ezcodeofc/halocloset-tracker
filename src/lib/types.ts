export const statuses = ['in_stock', 'listed', 'sold', 'reserved', 'returned', 'archived'] as const;
export type Status = (typeof statuses)[number];
export const channels = [
  'Vinted',
  'Whatnot',
  'Depop',
  'eBay',
  'HaloCloset Website',
  'In Person',
  'Other',
] as const;
export type Lot = {
  id: string;
  workspace_id: string;
  title: string;
  purchased_on: string;
  source: string;
  purchase_pence: number;
  additional_pence: number;
  photo_path: string | null;
  receipt_path: string | null;
  created_at: string;
  voided_at?: string | null;
  voided_by?: string | null;
  void_reason?: string | null;
};
export type Item = {
  id: string;
  workspace_id: string;
  lot_id: string;
  title: string;
  brand: string;
  category: string;
  size: string;
  sku: string;
  notes: string;
  status: Status;
  cost_pence: number;
  listing_pence: number | null;
  photo_path: string | null;
  created_at: string;
  archived_at?: string | null;
  archived_by?: string | null;
  archive_reason?: string | null;
};
export type Sale = {
  id: string;
  workspace_id: string;
  channel: string;
  sold_on: string;
  payout_on: string | null;
  reference: string;
  notes: string;
  state: 'completed' | 'refunded' | 'cancelled';
  reversed_on: string | null;
  created_at: string;
};
export type SaleLine = {
  id: string;
  workspace_id: string;
  sale_id: string;
  item_id: string;
  gross_pence: number;
  cost_pence: number;
  shipping_pence: number;
  fees_pence: number;
  packaging_pence: number;
  other_pence: number;
};
export type Expense = {
  id: string;
  workspace_id: string;
  title: string;
  spent_on: string;
  amount_pence: number;
  notes: string;
  created_at: string;
};
export type Workspace = { id: string; name: string; role: 'owner' | 'member' };
export type Member = { user_id: string; role: 'owner' | 'member' };
export type Snapshot = {
  workspace: Workspace;
  lots: Lot[];
  items: Item[];
  sales: Sale[];
  lines: SaleLine[];
  expenses: Expense[];
  members: Member[];
};
