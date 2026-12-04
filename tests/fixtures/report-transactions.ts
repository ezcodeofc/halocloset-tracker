import { demoCommand, emptyDemo } from '../../src/lib/demo';

export function refundedSale(purchased: string, sold: string, payout: string, refunded: string) {
  let data = demoCommand(emptyDemo(), 'purchase', {
    title: 'Synthetic coat',
    purchased_on: purchased,
    source: '',
    purchase_pence: 2000,
    additional_pence: 0,
    count: 1,
    photo_path: null,
    receipt_path: null,
  });
  data = demoCommand(data, 'sale', {
    item_id: data.items[0].id,
    channel: 'Vinted',
    sold_on: sold,
    payout_on: null,
    gross_pence: 5000,
    shipping_pence: 0,
    fees_pence: 500,
    packaging_pence: 0,
    other_pence: 0,
    notes: '',
    reference: '',
  });
  data = demoCommand(data, 'payout', { sale_id: data.sales[0].id, date: payout });
  return demoCommand(data, 'reverse', {
    sale_id: data.sales[0].id,
    date: refunded,
    kind: 'refunded',
  });
}
