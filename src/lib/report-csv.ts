import { csv, inRange, profit } from './money';
import { activeInventory } from './inventory';
import { periodReport, saleReportDates, type ReportMonth, type ReportRange } from './reporting';
import type { Snapshot } from './types';

export const reportExports = {
  items: { label: 'Items', detail: 'Items purchased in the period, with current status' },
  purchases: { label: 'Purchases', detail: 'Purchase and acquisition costs, once per lot' },
  sales: { label: 'Sales', detail: 'Sales, payouts or reversals dated in the period' },
  expenses: { label: 'Expenses', detail: 'General expenses paid in the period' },
  'monthly-summary': {
    label: 'Monthly financial summary',
    detail: 'Sales, profit and cash movement for each month in the selected period',
  },
} as const;

export type ReportExport = keyof typeof reportExports;

const monthlyColumns = [
  ['sales_before_refunds_gbp', 'gross'],
  ['refunds_and_cancellations_gbp', 'revenueReversed'],
  ['total_sales_gbp', 'salesAfterReversals'],
  ['cost_of_items_sold_gbp', 'costOfSales'],
  ['marketplace_fees_gbp', 'platformFees'],
  ['other_selling_costs_gbp', 'otherSellingCosts'],
  ['profit_on_sold_items_gbp', 'profit'],
  ['general_business_expenses_gbp', 'expenses'],
  ['overall_profit_gbp', 'profitAfterExpenses'],
  ['money_spent_on_stock_gbp', 'purchaseSpending'],
  ['money_spent_in_total_gbp', 'invested'],
  ['money_received_gbp', 'recovered'],
  ['net_cash_movement_gbp', 'cash'],
] as const;

function exactPounds(pence: number) {
  const absolute = Math.abs(pence);
  return (
    (pence < 0 ? '-' : '') +
    Math.floor(absolute / 100) +
    '.' +
    String(absolute % 100).padStart(2, '0')
  );
}

function monthlyReportCSV(months: ReportMonth[]) {
  return csv(
    ['month', 'period_start', 'period_end', ...monthlyColumns.map(([header]) => header)],
    months.map(({ key, start, end, figures }) => [
      key.slice(0, 7),
      start,
      end,
      ...monthlyColumns.map(([, field]) => exactPounds(figures[field])),
    ]),
  );
}

export function reportCSV(
  records: Snapshot,
  kind: ReportExport,
  { start, end }: ReportRange,
  report?: ReturnType<typeof periodReport>,
) {
  if (kind === 'monthly-summary') {
    return monthlyReportCSV((report ?? periodReport(records, { start, end })).months);
  }
  const data = activeInventory(records);
  const pounds = (n: number) => (n / 100).toFixed(2);
  const included = (date: string | null) => inRange(date, start, end);
  const lots = new Map(data.lots.map((lot) => [lot.id, lot]));
  const sales = new Map(data.sales.map((sale) => [sale.id, sale]));
  const items = new Map(data.items.map((item) => [item.id, item]));
  switch (kind) {
    case 'items':
      return csv(
        [
          'item_id',
          'title',
          'brand',
          'category',
          'size',
          'sku',
          'status',
          'lot_id',
          'purchase_date',
          'source',
          'allocated_cost_gbp',
          'intended_listing_gbp',
          'notes',
        ],
        data.items.flatMap((item) => {
          const lot = lots.get(item.lot_id);
          if (!lot || !included(lot.purchased_on)) return [];
          return [
            [
              item.id,
              item.title,
              item.brand,
              item.category,
              item.size,
              item.sku,
              item.status,
              item.lot_id,
              lot.purchased_on,
              lot.source,
              pounds(item.cost_pence),
              item.listing_pence === null ? null : pounds(item.listing_pence),
              item.notes,
            ],
          ];
        }),
      );
    case 'purchases':
      return csv(
        [
          'lot_id',
          'title',
          'purchased_on',
          'source',
          'purchase_gbp',
          'acquisition_gbp',
          'total_gbp',
          'item_count',
        ],
        data.lots
          .filter((lot) => included(lot.purchased_on))
          .map((lot) => [
            lot.id,
            lot.title,
            lot.purchased_on,
            lot.source,
            pounds(lot.purchase_pence),
            pounds(lot.additional_pence),
            pounds(lot.purchase_pence + lot.additional_pence),
            data.items.filter((item) => item.lot_id === lot.id).length,
          ]),
      );
    case 'sales':
      return csv(
        [
          'sale_id',
          'item_id',
          'item_title',
          'sold_on',
          'payout_on',
          'channel',
          'reference',
          'state',
          'reversed_on',
          'gross_gbp',
          'cost_basis_gbp',
          'shipping_gbp',
          'fees_gbp',
          'packaging_gbp',
          'other_gbp',
          'original_item_profit_gbp',
          'net_payout_gbp',
          'full_refund_gbp',
          'notes',
        ],
        data.lines.flatMap((line) => {
          const sale = sales.get(line.sale_id);
          const item = items.get(line.item_id);
          if (!sale || !item || !saleReportDates(sale).some(included)) return [];
          return [
            [
              sale.id,
              line.item_id,
              item.title,
              sale.sold_on,
              sale.payout_on,
              sale.channel,
              sale.reference,
              sale.state,
              sale.reversed_on,
              pounds(line.gross_pence),
              pounds(line.cost_pence),
              pounds(line.shipping_pence),
              pounds(line.fees_pence),
              pounds(line.packaging_pence),
              pounds(line.other_pence),
              pounds(profit(line)),
              sale.payout_on ? pounds(line.gross_pence - line.fees_pence) : null,
              sale.state === 'refunded' ? pounds(line.gross_pence) : null,
              sale.notes,
            ],
          ];
        }),
      );
    case 'expenses':
      return csv(
        ['expense_id', 'title', 'paid_on', 'amount_gbp', 'notes'],
        data.expenses
          .filter((expense) => included(expense.spent_on))
          .map((expense) => [
            expense.id,
            expense.title,
            expense.spent_on,
            pounds(expense.amount_pence),
            expense.notes,
          ]),
      );
  }
}
