import { taxYear, totals } from '@/lib/money';
import type { Item, Lot, Sale, Snapshot } from '@/lib/types';

export const scenarios = {
  awaiting: 'Awaiting payout',
  received: 'Positive cash position',
  empty: 'No sales yet',
  large: 'Large balances',
  unavailable: 'Unavailable example',
} as const;

export type Scenario = keyof typeof scenarios;
type AvailableScenario = Exclude<Scenario, 'unavailable'>;

const workspace: Snapshot['workspace'] = {
  id: 'design-example',
  name: 'Sample workspace',
  role: 'owner',
};

export function examplePurchase(
  id: string,
  title: string,
  amount: number,
  date: string,
  status: Item['status'] = 'in_stock',
) {
  const lot: Lot = {
    id,
    workspace_id: workspace.id,
    title,
    purchased_on: date,
    source: 'Sample stock intake',
    purchase_pence: amount,
    additional_pence: 0,
    photo_path: null,
    receipt_path: null,
    created_at: `${date}T12:00:00Z`,
  };
  const item: Item = {
    id,
    workspace_id: workspace.id,
    lot_id: id,
    title,
    brand: '',
    category: 'Clothing',
    size: '',
    sku: '',
    notes: '',
    status,
    cost_pence: amount,
    listing_pence: null,
    photo_path: null,
    created_at: lot.created_at,
  };
  return { lot, item };
}

export function exampleSnapshot(scenario: AvailableScenario): Snapshot {
  const scale = scenario === 'large' ? 10_000 : 1;
  const positive = scenario === 'received';
  const lots: Lot[] = [];
  const items: Item[] = [];
  const sales: Sale[] = [];
  const lines: Snapshot['lines'] = [];
  const stock = [
    examplePurchase('coat', 'Wool coat', 10_000 * scale, '2026-10-16', 'listed'),
    examplePurchase('denim', 'Straight-leg denim', 5_000 * scale, '2026-11-04'),
  ];
  for (const { lot, item } of stock) {
    lots.push(lot);
    items.push(item);
  }
  if (scenario !== 'empty') {
    const orders = [
      {
        id: 'outerwear',
        title: 'Outerwear edit',
        gross: 70_000,
        cost: 26_500,
        fee: 2500,
        shipping: 1500,
        packaging: 500,
        channel: 'Vinted',
        sold: '2026-11-09',
        payout: '2026-11-14',
        reversed: null,
        state: 'completed',
      },
      {
        id: 'knitwear',
        title: 'Knitwear collection',
        gross: 90_000,
        cost: 31_000,
        fee: 4500,
        shipping: 2500,
        packaging: 500,
        channel: 'Whatnot',
        sold: '2026-11-23',
        payout: positive ? '2026-11-29' : null,
        reversed: null,
        state: 'completed',
      },
      {
        id: 'blazer',
        title: 'Tailored blazer',
        gross: 10_000,
        cost: 7000,
        fee: 1000,
        shipping: 600,
        packaging: 400,
        channel: 'Vinted',
        sold: '2026-10-28',
        payout: '2026-11-02',
        reversed: '2026-11-06',
        state: 'refunded',
      },
      {
        id: 'shirt',
        title: 'Cotton shirt',
        gross: 8000,
        cost: 3000,
        fee: 0,
        shipping: 0,
        packaging: 0,
        channel: 'Vinted',
        sold: '2026-11-19',
        payout: null,
        reversed: '2026-11-20',
        state: 'cancelled',
      },
    ] satisfies Array<{
      id: string;
      title: string;
      gross: number;
      cost: number;
      fee: number;
      shipping: number;
      packaging: number;
      channel: string;
      sold: string;
      payout: string | null;
      reversed: string | null;
      state: Sale['state'];
    }>;

    for (const order of orders) {
      const { lot, item } = examplePurchase(
        order.id,
        order.title,
        order.cost * scale,
        '2026-10-16',
        order.state === 'completed' ? 'sold' : order.state === 'refunded' ? 'returned' : 'in_stock',
      );
      lots.push(lot);
      items.push(item);
      sales.push({
        id: order.id,
        workspace_id: workspace.id,
        channel: order.channel,
        sold_on: order.sold,
        payout_on: order.payout,
        reference: '',
        notes: '',
        state: order.state,
        reversed_on: order.reversed,
        created_at: `${order.sold}T12:00:00Z`,
      });
      lines.push({
        id: order.id,
        workspace_id: workspace.id,
        sale_id: order.id,
        item_id: item.id,
        gross_pence: order.gross * scale,
        cost_pence: item.cost_pence,
        fees_pence: order.fee * scale,
        shipping_pence: order.shipping * scale,
        packaging_pence: order.packaging * scale,
        other_pence: 0,
      });
    }
  }
  return {
    workspace,
    lots,
    items,
    sales,
    lines,
    members: [],
    expenses:
      scenario === 'empty'
        ? []
        : [
            {
              id: 'supplies',
              workspace_id: workspace.id,
              title: 'Photography supplies',
              spent_on: '2026-11-16',
              amount_pence: 3500 * scale,
              notes: '',
              created_at: '2026-11-16T12:00:00Z',
            },
          ],
  };
}

export function overview(data: Snapshot) {
  const summary = totals(data);
  const otherSellingCosts = summary.invested - summary.purchaseSpending - summary.expenses;
  return {
    ...summary,
    salesAfterReversals: summary.gross - summary.revenueReversed,
    profitAfterExpenses: summary.profit - summary.expenses,
    netPayouts: summary.recovered + summary.unpaid,
    otherSellingCosts,
    platformFees: summary.sellingCosts - otherSellingCosts,
  };
}

const exampleYears = {
  2026: [840_000, 320_000, 42_000, 35_000, 20_000],
  2025: [625_000, 220_000, 31_000, 26_000, 14_000],
} as const;

export type ExampleYear = keyof typeof exampleYears;
export const years: ExampleYear[] = [2026, 2025];

export function annualExample(year: ExampleYear) {
  const [income, stock, fees, postage, other] = exampleYears[year];
  const expenses = stock + fees + postage + other;
  return {
    ...taxYear(year),
    label: `${year}/${String(year + 1).slice(2)}`,
    income,
    expenses,
    estimate: income - expenses,
    rows: [
      ['Trading income', income],
      ['Stock purchases', -stock],
      ['Platform fees', -fees],
      ['Postage and packaging', -postage],
      ['Other recorded expenses', -other],
    ] as const,
  };
}
