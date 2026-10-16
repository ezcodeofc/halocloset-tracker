'use client';
import { useState } from 'react';
import { Plus, ShoppingBag, ArrowRight, Package, Shirt } from 'lucide-react';
import type { Snapshot, Item, Lot } from '@/lib/types';
import { gbp, totals, profit } from '@/lib/money';
import { today } from './forms';
import { Info, itemName } from './simple-ui';
export default function Home({
  data,
  add,
  sell,
  stock,
  sales,
  edit,
  purchase,
  expenses,
}: {
  data: Snapshot;
  add: () => void;
  sell: () => void;
  stock: () => void;
  sales: () => void;
  edit: (item: Item) => void;
  purchase: (lot: Lot) => void;
  expenses: () => void;
}) {
  const [period, setPeriod] = useState<'all' | 'month'>('all');
  const current = today(),
    start = period === 'month' ? current.slice(0, 7) + '-01' : '0000-01-01',
    end = period === 'month' ? current : '9999-12-31';
  const summary = totals(data, start, end),
    all = totals(data);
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
      const line = data.lines.find((l) => l.sale_id === s.id)!,
        item = data.items.find((i) => i.id === line.item_id)!;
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
      <div className="home-period">
        <span>Your business, at a glance</span>
        <div className="segment" role="group" aria-label="Home date filter">
          <button
            aria-pressed={period === 'all'}
            className={period === 'all' ? 'selected' : ''}
            onClick={() => setPeriod('all')}
          >
            All Time
          </button>
          <button
            aria-pressed={period === 'month'}
            className={period === 'month' ? 'selected' : ''}
            onClick={() => setPeriod('month')}
          >
            This Month
          </button>
        </div>
      </div>
      <section className="home-figures" aria-label="Business totals">
        <article className="home-money">
          <div>
            <h2>Money spent on stock</h2>
            <Info label="Money spent on stock">
              What you paid to buy clothes, including extra acquisition costs. Uses purchase dates
              and counts each purchase once.
            </Info>
          </div>
          <strong>{gbp(summary.purchaseSpending)}</strong>
        </article>
        <article className="home-money">
          <div>
            <h2>Sales after refunds</h2>
            <Info label="Sales after refunds">
              What your items sold for, less refunded and cancelled sales, before selling fees and
              costs. Sales use the sale date; refunds and cancellations use their return or
              cancellation date. This includes sales awaiting payout. Gross sales and the refund
              breakdown are in Reports; money actually received is tracked in Sales.
            </Info>
          </div>
          <strong>{gbp(summary.gross - summary.revenueReversed)}</strong>
        </article>
        <article className="home-money profit-card">
          <div>
            <h2>Profit on sold items</h2>
            <Info label="Profit on sold items">
              Sale value minus the sold items’ allocated purchase costs and direct selling costs.
              Returns adjust profit on the return date. Unsold stock purchases and general business
              expenses aren’t deducted here. This is separate from overall cash position.
            </Info>
          </div>
          <strong>{gbp(summary.profit)}</strong>
          <p>Profit from the clothes you’ve already sold.</p>
        </article>
      </section>
      <p className="period-note">
        {period === 'month'
          ? `Purchases and sales dated this month, up to ${new Date(current + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' })}. Refunds and cancellations reduce sales and profit on their recorded date.`
          : 'All-time purchases and sales. Sales and profit include refunds and cancellations.'}
      </p>
      <div className="stock-counters">
        <button onClick={stock}>
          <span>
            <Shirt size={20} />
            Items in stock
          </span>
          <strong>{all.available}</strong>
          <small>Ready to sell now</small>
        </button>
        <button onClick={sales}>
          <span>
            <ShoppingBag size={20} />
            Items sold
          </span>
          <strong>{summary.sold}</strong>
          <small>
            {period === 'month' ? 'This month, less returns' : 'All time, less returns'}
          </small>
        </button>
      </div>
      <div className="home-shortcuts">
        <button className="primary" onClick={add}>
          <Plus size={22} />
          Add Stock
        </button>
        <button className="secondary" onClick={sell}>
          <ShoppingBag size={21} />
          Record Sale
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
    </div>
  );
}
