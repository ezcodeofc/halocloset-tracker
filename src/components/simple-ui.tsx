'use client';
import { useState } from 'react';
import { Plus, Shirt, Package, ArrowRight, Search, ShoppingBag } from 'lucide-react';
import type { Item, Lot, Snapshot } from '@/lib/types';
import { gbp } from '@/lib/money';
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
export function AddChoice({
  choose,
  close,
  sell,
}: {
  choose: (kind: 'single' | 'bundle') => void;
  close: () => void;
  sell?: () => void;
}) {
  return (
    <Modal
      title={sell ? 'Add' : 'Add Stock'}
      close={close}
      className="stock-dialog stock-choice-dialog"
    >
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
        {sell && (
          <button className="choice-card" onClick={sell}>
            <span className="choice-icon" aria-hidden="true">
              <ShoppingBag size={22} />
            </span>
            <span>
              <strong>Record Sale</strong>
              <small>Choose an item you sold.</small>
            </span>
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        )}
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
  const lots = new Map(data.lots.map((lot) => [lot.id, lot]));
  const query = search.trim().toLowerCase();
  const matches = available
    .map((item) => ({ item, name: itemName(item, lots.get(item.lot_id)) }))
    .filter(({ item, name }) => `${name} ${item.brand} ${item.sku}`.toLowerCase().includes(query));
  return (
    <Modal title="Record Sale" close={close} className="sales-dialog" minimalHeader>
      <div className="sale-picker">
        <p>Which item did you sell?</p>
        <label className="search">
          <Search size={18} aria-hidden="true" />
          <input
            aria-label="Find an item to sell"
            type="search"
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
          matches.map(({ item, name }) => (
            <button className="picker-item" key={item.id} onClick={() => choose(item)}>
              <ItemPhoto item={{ ...item, title: name }} demo={demo} variant="stock" />
              <span>
                <strong>{name}</strong>
                <small>Purchase cost {gbp(item.cost_pence)}</small>
              </span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          ))
        )}
      </div>
    </Modal>
  );
}
