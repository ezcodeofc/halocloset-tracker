'use client';
import { useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  Search,
  SlidersHorizontal,
  Grid2X2,
  List,
  Package,
  Shirt,
} from 'lucide-react';
import type { Item, Snapshot } from '@/lib/types';
import { statuses } from '@/lib/types';
import { gbp, profit } from '@/lib/money';
import { labelStatus } from './forms';
import { itemName } from './simple-ui';
import { ItemPhoto } from './visuals';
import {
  addedRange,
  formatAddedDate,
  sortStock,
  withinAddedRange,
  withinStockDateRange,
  type AddedPeriod,
  type StockSort,
} from '@/lib/stock-dates';
export default function Stock({
  data,
  demo,
  edit,
  sell,
  add,
  purchases,
  available,
  stockCost,
}: {
  data: Snapshot;
  demo: boolean;
  edit: (item: Item) => void;
  sell: (item: Item) => void;
  add: () => void;
  purchases: () => void;
  available: number;
  stockCost: number;
}) {
  const [search, setSearch] = useState(''),
    [filter, setFilter] = useState('in_stock'),
    [status, setStatus] = useState('all'),
    [lot, setLot] = useState(''),
    [view, setView] = useState('list');
  const [sort, setSort] = useState<StockSort>('added-newest');
  const [dateBasis, setDateBasis] = useState<'added' | 'purchased'>('added');
  const [period, setPeriod] = useState<AddedPeriod>('any');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const range = addedRange(period, { from, to });
  const invalidRange = period === 'custom' && !!from && !!to && from > to;
  const lots = new Map(data.lots.map((purchase) => [purchase.id, purchase]));
  const advancedCount = Number(status !== 'all') + Number(!!lot) + Number(period !== 'any');
  const filtersActive = Boolean(search || filter !== 'in_stock' || advancedCount);

  function reset(nextFilter = 'in_stock') {
    setSearch('');
    setFilter(nextFilter);
    setStatus('all');
    setLot('');
    setDateBasis('added');
    setPeriod('any');
    setFrom('');
    setTo('');
  }
  const matches = sortStock(
    data.items.filter((i) => {
      const ready = ['in_stock', 'listed', 'returned'].includes(i.status);
      return (
        (filter === 'all' || (filter === 'in_stock' ? ready : i.status === 'sold')) &&
        (status === 'all' || status === i.status) &&
        (!lot || lot === i.lot_id) &&
        (dateBasis === 'added'
          ? withinAddedRange(i, range)
          : withinStockDateRange(lots.get(i.lot_id)?.purchased_on ?? '', range)) &&
        `${i.title} ${i.brand} ${i.sku} ${i.category} ${i.size}`
          .toLowerCase()
          .includes(search.toLowerCase())
      );
    }),
    data.lots,
    sort,
  );
  return (
    <div className="stock-page">
      <section className="stock-summary" aria-label="Workspace inventory totals">
        <div>
          <span className="stock-summary-icon">
            <Shirt size={19} aria-hidden="true" />
          </span>
          <span>Items in stock</span>
          <strong>{available}</strong>
        </div>
        <div>
          <span className="stock-summary-icon">
            <Package size={19} aria-hidden="true" />
          </span>
          <span>Money in unsold stock</span>
          <strong>{gbp(stockCost)}</strong>
        </div>
      </section>
      <div className="stock-toolbar">
        <label className="search">
          <Search size={18} />
          <input
            aria-label="Search stock"
            placeholder="Find a name, brand or SKU…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="stock-filter-line">
          <div className="segment" role="group" aria-label="Stock filters">
            {[
              ['in_stock', 'In Stock'],
              ['sold', 'Sold'],
              ['all', 'All'],
            ].map(([value, label]) => (
              <button
                key={value}
                aria-pressed={filter === value}
                className={filter === value ? 'selected' : ''}
                onClick={() => {
                  setFilter(value);
                  setStatus('all');
                  setLot('');
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="view-toggle">
            <button
              aria-label="Grid view"
              aria-pressed={view === 'grid'}
              className={view === 'grid' ? 'active' : ''}
              onClick={() => setView('grid')}
            >
              <Grid2X2 size={19} />
            </button>
            <button
              aria-label="List view"
              aria-pressed={view === 'list'}
              className={view === 'list' ? 'active' : ''}
              onClick={() => setView('list')}
            >
              <List size={19} />
            </button>
          </div>
        </div>
        <div className="stock-filter-controls">
          <label className="field stock-sort">
            <span>Sort stock</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as StockSort)}>
              <option value="added-newest">Recently added first</option>
              <option value="added-oldest">Oldest added first</option>
              <option value="purchased-newest">Recently purchased first</option>
              <option value="purchased-oldest">Oldest purchased first</option>
            </select>
          </label>
          <details className="advanced-filters">
            <summary>
              <SlidersHorizontal size={17} aria-hidden="true" /> More filters
              {advancedCount > 0 && ` · ${advancedCount} active`}
              <ChevronDown size={15} aria-hidden="true" />
            </summary>
            <div className="form-grid">
              <label className="field">
                <span>Item status</span>
                <select
                  aria-label="Filter status"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setFilter('all');
                  }}
                >
                  <option value="all">All statuses</option>
                  {statuses.map((s) => (
                    <option key={s} value={s}>
                      {labelStatus(s)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Purchase / bundle</span>
                <select
                  aria-label="Filter purchase lot"
                  value={lot}
                  onChange={(e) => setLot(e.target.value)}
                >
                  <option value="">All purchases</option>
                  {data.lots.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Date field</span>
                <select
                  aria-label="Filter by date field"
                  value={dateBasis}
                  onChange={(event) => setDateBasis(event.target.value as 'added' | 'purchased')}
                >
                  <option value="added">Date added</option>
                  <option value="purchased">Purchase date</option>
                </select>
              </label>
              <label className="field stock-added-period">
                <span>{dateBasis === 'added' ? 'Date added' : 'Purchase date'}</span>
                <select value={period} onChange={(e) => setPeriod(e.target.value as AddedPeriod)}>
                  <option value="any">Any time</option>
                  <option value="7">Last 7 days</option>
                  <option value="30">Last 30 days</option>
                  <option value="custom">Custom date range</option>
                </select>
              </label>
              {period === 'custom' && (
                <>
                  <label className="field">
                    <span>{dateBasis === 'added' ? 'Added from' : 'Purchased from'}</span>
                    <input
                      type="date"
                      value={from}
                      max={to || undefined}
                      aria-describedby="added-date-help"
                      aria-invalid={invalidRange || undefined}
                      onChange={(e) => setFrom(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span>{dateBasis === 'added' ? 'Added to' : 'Purchased to'}</span>
                    <input
                      type="date"
                      value={to}
                      min={from || undefined}
                      aria-describedby="added-date-help"
                      aria-invalid={invalidRange || undefined}
                      onChange={(e) => setTo(e.target.value)}
                    />
                  </label>
                </>
              )}
              <p className="stock-date-help" id="added-date-help">
                {invalidRange
                  ? 'Choose an end date on or after the start date.'
                  : 'Dates use UK time. Ranges include both dates; leave either end blank for an open range.'}
              </p>
            </div>
          </details>
        </div>
      </div>
      <div className="stock-results">
        <p role="status">
          {matches.length} {matches.length === 1 ? 'item' : 'items'}
        </p>
        <div>
          {filtersActive && (
            <button className="text-link" onClick={() => reset()}>
              Reset filters
            </button>
          )}
          <button className="text-link" onClick={purchases}>
            Purchases &amp; bundles <ArrowUpRight size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
      {!matches.length ? (
        <section className="panel">
          <div className="empty">
            <Shirt size={32} />
            <h2>{!data.items.length ? 'Your next find belongs here' : 'No items here yet'}</h2>
            <p>
              {!data.items.length
                ? 'Add one piece or a whole bundle to start.'
                : 'Try All or change your search and filters.'}
            </p>
            <button className="primary" onClick={!data.items.length ? add : () => reset('all')}>
              {!data.items.length ? 'Add Stock' : 'Show all stock'}
            </button>
          </div>
        </section>
      ) : (
        <div
          className={
            view === 'grid' ? 'inventory-grid simple-stock' : 'inventory-list simple-stock'
          }
        >
          {matches.map((i) => {
            const l = lots.get(i.lot_id),
              name = itemName(i, l),
              completed = data.lines.find(
                (line) =>
                  line.item_id === i.id &&
                  data.sales.some((s) => s.id === line.sale_id && s.state === 'completed'),
              );
            return (
              <article className="item-card" key={i.id}>
                <button
                  className="photo-button"
                  aria-label={`Edit ${name}`}
                  onClick={() => edit(i)}
                >
                  <ItemPhoto item={{ ...i, title: name }} demo={demo} variant="stock" />
                </button>
                <div className="item-details">
                  <div className="stock-item-info">
                    <button className="item-title" onClick={() => edit(i)}>
                      {name}
                    </button>
                    {(i.brand || i.category || i.size) && (
                      <small>{[i.brand, i.category, i.size].filter(Boolean).join(' · ')}</small>
                    )}
                    <small className="item-added">
                      Added <time dateTime={i.created_at}>{formatAddedDate(i.created_at)}</time>
                    </small>
                    <span className={`status status-${i.status}`}>{labelStatus(i.status)}</span>
                  </div>
                  <div className="stock-item-values">
                    <div className="item-prices">
                      <span>
                        Purchase cost <b>{gbp(i.cost_pence)}</b>
                      </span>
                      {completed ? (
                        <span>
                          Sold for <b>{gbp(completed.gross_pence)}</b>
                        </span>
                      ) : i.listing_pence !== null ? (
                        <span>
                          Planned price <b>{gbp(i.listing_pence)}</b>
                        </span>
                      ) : null}
                    </div>
                    {completed && (
                      <div
                        className={`stock-profit ${profit(completed) < 0 ? 'negative' : 'positive'}`}
                      >
                        Profit {gbp(profit(completed))}
                      </div>
                    )}
                  </div>
                  <div className="item-actions">
                    {!['sold', 'archived'].includes(i.status) ? (
                      <button className="primary mark-sold" onClick={() => sell(i)}>
                        Mark Sold
                      </button>
                    ) : (
                      <button className="secondary" onClick={() => edit(i)}>
                        View details
                      </button>
                    )}
                    <button className="text-link" onClick={() => edit(i)}>
                      {!['sold', 'archived'].includes(i.status) ? 'Edit item' : 'Sale history'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
