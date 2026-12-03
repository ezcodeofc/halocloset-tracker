import { demoCommand } from '../../src/lib/demo';
import type { Item, Snapshot } from '../../src/lib/types';
import { refundedSale } from './report-transactions';

export function purchase(data: Snapshot, title: string, day: string, cost: number, count = 1) {
  return demoCommand(data, 'purchase', {
    title,
    purchased_on: day,
    source: '',
    purchase_pence: cost,
    additional_pence: 0,
    count,
    photo_path: null,
    receipt_path: null,
  });
}

export function recordSale(
  data: Snapshot,
  item: Item,
  channel: string,
  day: string,
  gross: number,
  fees = 0,
  shipping = 0,
) {
  return demoCommand(data, 'sale', {
    item_id: item.id,
    channel,
    sold_on: day,
    payout_on: null,
    gross_pence: gross,
    shipping_pence: shipping,
    fees_pence: fees,
    packaging_pence: 0,
    other_pence: 0,
    notes: '',
    reference: '',
  });
}

export function insightSales() {
  let data = refundedSale('2026-04-05', '2026-11-02', '2026-12-01', '2027-01-02');
  data = purchase(data, 'Synthetic knitwear bundle', '2026-10-01', 1001, 2);
  const [first, second] = data.items.slice(-2);
  data = recordSale(data, first, 'Whatnot', '2027-04-05', 1200, 0, 125);
  data = recordSale(data, second, 'Whatnot', '2027-04-05', 1300, 0, 140);
  // Represent one marketplace order with two historical allocated lines.
  const secondSale = data.sales.pop()!;
  const bundleSale = data.sales.at(-1)!;
  data.lines.find((line) => line.sale_id === secondSale.id)!.sale_id = bundleSale.id;
  data = demoCommand(data, 'reverse', {
    sale_id: bundleSale.id,
    date: '2027-04-06',
    kind: 'cancelled',
  });
  return data;
}

export function insightStock(data: Snapshot) {
  function stock(title: string, day: string, cost: number, status: Item['status'], count = 1) {
    data = purchase(data, title, day, cost, count);
    data.items.at(-1)!.status = status;
  }
  const dated = (title: string, age: number, cost: number, status: Item['status'], count = 1) => {
    const day = new Date('2027-01-03');
    day.setUTCDate(day.getUTCDate() - age);
    stock(title, day.toISOString().slice(0, 10), cost, status, count);
  };

  dated('Synthetic jackets', 29, 1001, 'reserved', 2);
  dated('Synthetic knit', 30, 400, 'listed');
  dated('Synthetic jeans', 60, 600, 'in_stock');
  dated('Synthetic trainers', 61, 700, 'returned');
  dated('Synthetic trousers', 90, 800, 'in_stock');
  dated('Synthetic jumper', 91, 900, 'in_stock');
  dated('Synthetic excluded sold', 29, 9900, 'sold');
  dated('Synthetic excluded archived', 61, 9900, 'archived');
  dated('Synthetic excluded void', 29, 9900, 'in_stock');
  data.lots.at(-1)!.voided_at = '2027-01-02T12:00:00Z';
  dated('Synthetic future coat', -1, 250, 'in_stock');
  dated('Synthetic missing date', 1, 350, 'in_stock');
  data.lots.at(-1)!.purchased_on = '';
  dated('Synthetic invalid date', 1, 450, 'in_stock');
  data.lots.at(-1)!.purchased_on = '2026-11-31';
  return data;
}
