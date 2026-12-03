'use client';
import { useState } from 'react';
import { CircleHelp, Plus, Shirt, Package, ArrowRight, Search } from 'lucide-react';
import type { Item, Lot, Snapshot } from '@/lib/types';
import { gbp, totals } from '@/lib/money';
import Modal from './modal';
import { ItemPhoto } from './visuals';

// Keep the stored lot-qualified title and its relationship intact; shorten generated names in UI.
export function itemName(item: Item, lot?: Lot) {
  const prefix = lot ? `${lot.title} · ` : '';
  return prefix &&
    item.title.startsWith(prefix) &&
    /^Item \d+$/.test(item.title.slice(prefix.length))
    ? item.title.slice(prefix.length)
    : item.title;
}
export function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="metric-info">
      <summary aria-label={`About ${label}`}>
        <CircleHelp size={18} />
      </summary>
      <div className="info-popover">{children}</div>
    </details>
  );
}
export function AddChoice({
  choose,
  close,
}: {
  choose: (kind: 'single' | 'bundle') => void;
  close: () => void;
}) {
  return (
    <Modal title="Add Stock" close={close} className="stock-dialog stock-choice-dialog">
      <div className="quick-choices">
        <button className="choice-card" onClick={() => choose('single')}>
          <span className="choice-icon" aria-hidden="true">
            <Shirt size={22} />
          </span>
          <span>
            <strong>Add Single Item</strong>
            <small>One item with its own purchase cost.</small>
          </span>
          <ArrowRight size={17} aria-hidden="true" />
        </button>
        <button className="choice-card" onClick={() => choose('bundle')}>
          <span className="choice-icon" aria-hidden="true">
            <Package size={22} />
          </span>
          <span>
            <strong>Add Bundle</strong>
            <small>Several items bought together. The cost is split in exact pennies.</small>
          </span>
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    </Modal>
  );
}
export function SaleChoice({
  data,
  demo,
  choose,
  add,
  close,
}: {
  data: Snapshot;
  demo: boolean;
  choose: (item: Item) => void;
  add: () => void;
  close: () => void;
}) {
  const [search, setSearch] = useState('');
  const available = data.items.filter((i) =>
    ['in_stock', 'listed', 'reserved', 'returned'].includes(i.status),
  );
  const matches = available.filter((i) =>
    `${itemName(
      i,
      data.lots.find((l) => l.id === i.lot_id),
    )} ${i.brand} ${i.sku}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <Modal title="Record Sale" close={close}>
      <div className="sale-picker">
        <p>Which item did you sell?</p>
        <label className="search">
          <Search size={18} />
          <input
            aria-label="Find an item to sell"
            placeholder="Search your stock…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {!available.length ? (
          <div className="empty">
            <Shirt size={30} />
            <h3>No stock to sell yet</h3>
            <p>Add your stock first, then come back to record a sale.</p>
            <button className="primary" onClick={add}>
              <Plus size={18} />
              Add Stock
            </button>
          </div>
        ) : !matches.length ? (
          <p className="form-note">No matching items. Try another name.</p>
        ) : (
          matches.map((i) => (
            <button className="picker-item" key={i.id} onClick={() => choose(i)}>
              <ItemPhoto
                item={{
                  ...i,
                  title: itemName(
                    i,
                    data.lots.find((l) => l.id === i.lot_id),
                  ),
                }}
                demo={demo}
              />
              <span>
                <strong>
                  {itemName(
                    i,
                    data.lots.find((l) => l.id === i.lot_id),
                  )}
                </strong>
                <small>Purchase cost {gbp(i.cost_pence)}</small>
              </span>
              <ArrowRight size={18} />
            </button>
          ))
        )}
      </div>
    </Modal>
  );
}
export function CashPosition({ data, reports }: { data: Snapshot; reports: () => void }) {
  const t = totals(data);
  return (
    <section className="panel overall-cash" aria-label="Overall cash position">
      <div className="cash-title">
        <h2>Overall cash position</h2>
        <Info label="Overall cash position">
          Cash received after withheld marketplace fees, minus cash refunds, stock purchases, paid
          postage/packaging/other selling costs and recorded expenses. Unpaid sales are excluded. A
          negative amount shows more cash spent than received; it isn’t an overall trading loss
          while you still own unsold stock.
        </Info>
      </div>
      <strong className={t.cash < 0 ? 'cash-negative' : ''}>{gbp(t.cash)}</strong>
      <p>Money received minus money spent so far.</p>
      {t.cash < 0 && (
        <p className="cash-explanation">
          More money has gone out than come in. You still have {gbp(t.stockCost)} of unsold stock at
          purchase cost.
        </p>
      )}
      <div className="cash-mini">
        <span>
          Money received, after refunds <b>{gbp(t.recovered)}</b>
        </span>
        <span>
          Money spent <b>{gbp(t.invested)}</b>
        </span>
        <span>
          Not yet received <b>{gbp(t.unpaid)}</b>
        </span>
      </div>
      <button className="text-link" onClick={reports}>
        See the detail in Reports <ArrowRight size={16} />
      </button>
    </section>
  );
}
