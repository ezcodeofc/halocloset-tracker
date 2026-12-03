'use client';
import { Plus, ShoppingBag, ArrowRight, Package, Shirt } from 'lucide-react';
import type { Snapshot, Item, Lot } from '@/lib/types';
import { gbp, totals, profit } from '@/lib/money';
import { itemName } from './simple-ui';
import { OverviewFigures } from './overview';
export default function Home({
  data,
  add,
  sell,
  stock,
  sales,
  edit,
  purchase,
  expenses,
  history,
  annualReports,
  retry,
}: {
  data: Snapshot;
  add: () => void;
  sell: () => void;
  stock: () => void;
  sales: () => void;
  edit: (item: Item) => void;
  purchase: (lot: Lot) => void;
  expenses: () => void;
  history: () => void;
  annualReports: () => void;
  retry: () => void;
}) {
  const itemById = new Map(data.items.map((item) => [item.id, item]));
  const saleIds = new Set(data.sales.map((sale) => sale.id));
  const lineBySale = new Map([...data.lines].reverse().map((line) => [line.sale_id, line]));
  // Related records are loaded independently. Suppress totals if part of a sale is missing.
  if (
    data.sales.some((sale) => !lineBySale.has(sale.id)) ||
    data.lines.some((line) => !saleIds.has(line.sale_id) || !itemById.has(line.item_id))
  ) {
    return (
      <section className="panel">
        <h2>Overview unavailable</h2>
        <p role="alert">
          Some sale records could not be loaded. Reload your dashboard to try again.
        </p>
        <button className="primary" onClick={retry}>
          Reload dashboard
        </button>
      </section>
    );
  }
  const all = totals(data);
  const activity = [
    ...data.lots.map((l) => ({
      id: `lot-${l.id}`,
      date: l.purchased_on,
      time: l.created_at,
      title: l.title,
      description: `${data.items.filter((i) => i.lot_id === l.id).length} ${data.items.filter((i) => i.lot_id === l.id).length === 1 ? 'item' : 'items'} added`,
      value: gbp(l.purchase_pence + l.additional_pence),
      kind: 'purchase',
      action: () => purchase(l),
    })),
    ...data.sales.map((s) => {
      const line = lineBySale.get(s.id)!,
        item = itemById.get(line.item_id)!;
      return {
        id: s.id,
        date: s.reversed_on ?? s.sold_on,
        time: s.created_at,
        title: itemName(
          item,
          data.lots.find((l) => l.id === item.lot_id),
        ),
        description:
          s.state === 'completed'
            ? `Sold on ${s.channel}`
            : s.state === 'refunded'
              ? 'Returned & refunded'
              : 'Sale cancelled',
        value: s.state === 'completed' ? `${gbp(profit(line))} profit` : null,
        kind: 'sale',
        action: () => edit(item),
      };
    }),
    ...data.expenses.map((e) => ({
      id: e.id,
      date: e.spent_on,
      time: e.created_at,
      title: e.title,
      description: 'Expense added',
      value: gbp(e.amount_pence),
      kind: 'expense',
      action: expenses,
    })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time))
    .slice(0, 4);
  return (
    <div className="simple-home">
      <OverviewFigures
        data={data}
        history={history}
        annualReport={{
          label: 'Tax-year reports',
          detail: 'View bookkeeping totals and CSV exports',
          open: annualReports,
        }}
      />
      <div className="home-shortcuts">
        <button className="primary" onClick={add}>
          <Plus size={22} /> Add Stock
        </button>
        <button className="secondary" onClick={sell}>
          <ShoppingBag size={21} /> Record Sale
        </button>
      </div>
      <details className="detail-section">
        <summary>Stock and recent activity</summary>
        <div className="stock-counters">
          <button onClick={stock}>
            <span>
              <Shirt size={20} /> Items in stock
            </span>
            <strong>{all.available}</strong>
            <small>Ready to sell now</small>
          </button>
          <button onClick={sales}>
            <span>
              <ShoppingBag size={20} /> Items sold
            </span>
            <strong>{all.sold}</strong>
            <small>All time, less returns</small>
          </button>
        </div>
        <section className="panel activity-panel">
          <div className="panel-heading">
            <h2>Recent activity</h2>
            <span>Latest updates</span>
          </div>
          {!activity.length ? (
            <div className="empty">
              <Shirt size={28} />
              <h3>Your first find starts here</h3>
              <p>Add one item or a bundle to get going.</p>
            </div>
          ) : (
            activity.map((a) => (
              <button className="activity-row" key={a.id} onClick={a.action}>
                <span className={`activity-icon ${a.kind}`}>
                  {a.kind === 'purchase' ? (
                    <Package size={20} />
                  ) : a.kind === 'sale' ? (
                    <ShoppingBag size={20} />
                  ) : (
                    <ArrowRight size={20} />
                  )}
                </span>
                <span>
                  <strong>{a.title}</strong>
                  <small>
                    {a.description} · {a.date}
                  </small>
                </span>
                {a.value && <span className="activity-value">{a.value}</span>}
                <ArrowRight size={16} />
              </button>
            ))
          )}
        </section>
      </details>
    </div>
  );
}
