'use client';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import {
  ArrowUpRight,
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

type StockView = 'grid' | 'list';
const viewKey = 'halocloset-stock-view';
const mobileStock = '(max-width: 760px)';

function subscribeToWidth(onChange: () => void) {
  const query = window.matchMedia(mobileStock);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

export default function Stock({
  data,
  demo,
  edit,
  sell,
  purchases,
  available,
  stockCost,
}: {
  data: Snapshot;
  demo: boolean;
  edit: (item: Item) => void;
  sell: (item: Item) => void;
  purchases: () => void;
  available: number;
  stockCost: number;
}) {
  const [search, setSearch] = useState(''),
    [filter, setFilter] = useState('in_stock'),
    [status, setStatus] = useState('all'),
    [lot, setLot] = useState('');
  const [savedView, setSavedView] = useState<StockView | null>(null);
  const isMobile = useSyncExternalStore(
    subscribeToWidth,
    () => window.matchMedia(mobileStock).matches,
    () => false,
  );
  const view = savedView ?? (isMobile ? 'grid' : 'list');
  const [showFilters, setShowFilters] = useState(false);
  const panelId = useId();
  const filterButton = useRef<HTMLButtonElement>(null);
  const [sort, setSort] = useState<StockSort>('added-newest');
  const [dateBasis, setDateBasis] = useState<'added' | 'purchased'>('added');
  const [period, setPeriod] = useState<AddedPeriod>('any');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const range = addedRange(period, { from, to });
  const invalidRange = period === 'custom' && !!from && !!to && from > to;
  const lots = new Map(data.lots.map((purchase) => [purchase.id, purchase]));
  const filterCount = Number(status !== 'all') + Number(!!lot) + Number(period !== 'any');
  const sortChanged = sort !== 'added-newest';
  const panelCount = filterCount + Number(sortChanged);
  const filtersActive = Boolean(search || filter !== 'in_stock' || filterCount);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(viewKey);
      if (stored === 'grid' || stored === 'list') setSavedView(stored);
    } catch {
      // Stock still follows the viewport when browser preferences are unavailable.
    }
  }, []);

  function chooseView(next: StockView) {
    setSavedView(next);
    try {
      localStorage.setItem(viewKey, next);
    } catch {
      // The selected view still applies for the current visit.
    }
  }

  function closeFilters() {
    setShowFilters(false);
    filterButton.current?.focus();
  }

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
      <div
        className="stock-toolbar"
        onKeyDown={(event) => {
          if (showFilters && event.key === 'Escape' && !event.defaultPrevented) closeFilters();
        }}
      >
        <div className="stock-search-row">
          <label className="search">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search stock"
              placeholder="Search stock"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <button
            type="button"
            ref={filterButton}
            className="stock-filter-button"
            aria-label={`Filters and sort${panelCount ? `, ${panelCount} active` : ''}`}
            aria-expanded={showFilters}
            aria-controls={panelId}
            onClick={() => setShowFilters(!showFilters)}
          >
            <SlidersHorizontal size={17} aria-hidden="true" />
            Filters{panelCount > 0 && <span aria-hidden="true">{panelCount}</span>}
          </button>
        </div>
        <section
          id={panelId}
          className="stock-filter-panel"
          aria-label="Stock filters and sorting"
          hidden={!showFilters}
        >
          <label className="field stock-sort">
            <span>Sort stock</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as StockSort)}>
              <option value="added-newest">Recently added first</option>
              <option value="added-oldest">Oldest added first</option>
              <option value="purchased-newest">Recently purchased first</option>
              <option value="purchased-oldest">Oldest purchased first</option>
            </select>
          </label>
          <div className="stock-filter-fields">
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
            <label className="field">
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
                    aria-describedby="stock-date-help"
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
                    aria-describedby="stock-date-help"
                    aria-invalid={invalidRange || undefined}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </label>
                <p className="stock-date-help" id="stock-date-help">
                  {invalidRange
                    ? 'Choose an end date on or after the start date.'
                    : 'UK dates include both ends. Leave either end blank for an open range.'}
                </p>
              </>
            )}
          </div>
          <div className="stock-filter-footer">
            <button
              type="button"
              className="text-link"
              disabled={!filtersActive && !sortChanged}
              onClick={() => {
                reset();
                setSort('added-newest');
              }}
            >
              Reset all
            </button>
            <button type="button" className="primary" onClick={closeFilters}>
              Done
            </button>
          </div>
        </section>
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
              onClick={() => chooseView('grid')}
            >
              <Grid2X2 size={19} />
            </button>
            <button
              aria-label="List view"
              aria-pressed={view === 'list'}
              className={view === 'list' ? 'active' : ''}
              onClick={() => chooseView('list')}
            >
              <List size={19} />
            </button>
          </div>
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
            {data.items.length > 0 && (
              <button className="primary" onClick={() => reset('all')}>
                Show all stock
              </button>
            )}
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
                <div className="stock-item-media">
                  <ItemPhoto item={{ ...i, title: name }} demo={demo} variant="stock" />
                </div>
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
                  {!['sold', 'archived'].includes(i.status) && (
                    <div className="item-actions">
                      <button className="text-link mark-sold" onClick={() => sell(i)}>
                        Mark Sold
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
