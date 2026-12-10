'use client';
import { ArrowRight, ChevronRight, Search, ShoppingBag } from 'lucide-react';
import { costs, profit, type totals } from '@/lib/money';
import { money } from '@/lib/overview';
import { formatAddedDate } from '@/lib/stock-dates';
import type { Item, Sale, SaleLine, Snapshot } from '@/lib/types';
import type { FormKind } from './forms';
import Modal from './modal';
import { itemName } from './simple-ui';
import { ItemPhoto } from './visuals';

export type SalesView = 'awaiting' | 'all';

export function awaitingPayout(sale: Sale) {
  return sale.state === 'completed' && sale.payout_on === null;
}

export function saleAmounts(lines: SaleLine[]) {
  return {
    gross: lines.reduce((sum, line) => sum + line.gross_pence, 0),
    cost: lines.reduce((sum, line) => sum + line.cost_pence, 0),
    fees: lines.reduce((sum, line) => sum + line.fees_pence, 0),
    profit: lines.reduce((sum, line) => sum + profit(line), 0),
    retained: lines.reduce((sum, line) => sum + costs(line), 0),
  };
}

function SaleStatus({ sale }: { sale: Sale }) {
  const status =
    sale.state === 'refunded'
      ? 'Refunded'
      : sale.state === 'cancelled'
        ? 'Cancelled'
        : awaitingPayout(sale)
          ? 'Awaiting payout'
          : 'Paid';
  return (
    <span className="sales-status" data-status={status}>
      {status}
    </span>
  );
}

function SaleDate({ date }: { date: string }) {
  return <time dateTime={date}>{formatAddedDate(date)}</time>;
}

export function SaleItemHeading({
  item,
  name,
  demo,
  children,
}: {
  item?: Item;
  name: string;
  demo: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="sales-item-heading">
      <SalePhoto item={item} demo={demo} />
      <div>
        <strong>{name}</strong>
        {children}
      </div>
    </div>
  );
}

function SalePhoto({ item, demo }: { item?: Item; demo: boolean }) {
  return (
    <span className="sales-photo" aria-hidden="true">
      {item ? <ItemPhoto item={item} demo={demo} variant="stock" /> : <ShoppingBag size={22} />}
    </span>
  );
}

function Amounts({
  values,
  className,
}: {
  values: [label: string, amount: number, tone?: 'profit'][];
  className?: string;
}) {
  return (
    <dl className={className}>
      {values.map(([label, amount, tone]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd className={tone && amount > 0 ? 'sales-positive' : undefined}>{money(amount)}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function Sales({
  data,
  summary,
  demo,
  view,
  setView,
  search,
  setSearch,
  open,
  reports,
  stock,
  retry,
}: {
  data: Snapshot;
  summary: ReturnType<typeof totals>;
  demo: boolean;
  view: SalesView;
  setView: (view: SalesView) => void;
  search: string;
  setSearch: (search: string) => void;
  open: (sale: Sale) => void;
  reports: () => void;
  stock: () => void;
  retry: () => void;
}) {
  const items = new Map(data.items.map((item) => [item.id, item]));
  const lots = new Map(data.lots.map((lot) => [lot.id, lot]));
  const bySale = new Map<string, SaleLine[]>();
  const saleIds = new Set(data.sales.map((sale) => sale.id));
  for (const line of data.lines) {
    const lines = bySale.get(line.sale_id);
    if (lines) lines.push(line);
    else bySale.set(line.sale_id, [line]);
  }
  if (
    data.sales.some((sale) => !bySale.has(sale.id)) ||
    data.lines.some((line) => !saleIds.has(line.sale_id) || !items.has(line.item_id))
  ) {
    return (
      <section className="sales-list sales-empty">
        <h2>Sales unavailable</h2>
        <p role="alert">Some sale records could not load. Reload to try again.</p>
        <button className="secondary" onClick={retry}>
          Reload workspace
        </button>
      </section>
    );
  }
  const candidates = data.sales
    .filter((sale) => view === 'all' || awaitingPayout(sale))
    .sort((a, b) => b.sold_on.localeCompare(a.sold_on) || b.created_at.localeCompare(a.created_at));
  const query = search.trim().toLowerCase();
  const visible = candidates.filter((sale) => {
    if (!query) return true;
    const names = bySale.get(sale.id)?.flatMap((line) => {
      const item = items.get(line.item_id);
      return item ? [item.title, itemName(item, lots.get(item.lot_id))] : [];
    });
    return `${names?.join(' ') ?? ''} ${sale.channel} ${sale.reference}`
      .toLowerCase()
      .includes(query);
  });
  return (
    <div className="sales-page">
      <section className="sales-overview" aria-label="Workspace sales totals">
        <div className="sales-hero">
          <div>
            <h2>Awaiting payout</h2>
            <strong>{money(summary.unpaid)}</strong>
            <p>Completed sales after recorded platform fees.</p>
            <Amounts
              className="sales-awaiting-profit"
              values={[['Profit on awaiting payout items', summary.unpaidProfit, 'profit']]}
            />
          </div>
          <span>All-time workspace totals</span>
        </div>
        <Amounts
          className="sales-summary"
          values={[
            ['Total sales', summary.gross - summary.revenueReversed],
            ['Profit on sold items', summary.profit, 'profit'],
          ]}
        />
      </section>
      <button className="text-link sales-cash-link" onClick={reports}>
        Cash reconciliation in Reports <ArrowRight size={16} aria-hidden="true" />
      </button>
      <div className="sales-toolbar">
        <label className="search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search sales"
            placeholder="Search sales"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <div className="sales-views" role="group" aria-label="Payout selection filter">
          {(['awaiting', 'all'] as const).map((option) => (
            <button
              key={option}
              id={`sales-view-${option}`}
              type="button"
              aria-pressed={view === option}
              aria-controls="payout-selection"
              onClick={() => setView(option)}
            >
              {option === 'awaiting' ? 'Awaiting payout' : 'All sales'}
            </button>
          ))}
        </div>
      </div>
      <p role="status" className="sales-count">
        {visible.length} {visible.length === 1 ? 'sale' : 'sales'} shown
      </p>
      <section className="sales-list" id="payout-selection" aria-label="Sales">
        {!data.sales.length ? (
          <div className="sales-empty">
            <ShoppingBag size={24} aria-hidden="true" />
            <h2>No sales recorded yet</h2>
            <p>Choose an item from your stock to record its sale.</p>
            <button className="secondary" onClick={stock}>
              Open Stock
            </button>
          </div>
        ) : !candidates.length || !visible.length ? (
          <div className="sales-empty">
            <h2>{candidates.length ? 'No matching sales' : 'No sales awaiting payout'}</h2>
            <p>
              {view === 'awaiting'
                ? 'Open All sales to see your sales history.'
                : 'Try another item, platform or order reference.'}
            </p>
          </div>
        ) : (
          visible.map((sale) => {
            const lines = bySale.get(sale.id) ?? [];
            const item = items.get(lines[0]?.item_id);
            const name = item ? itemName(item, lots.get(item.lot_id)) : 'Sale';
            const amounts = saleAmounts(lines);
            return (
              <article className="sales-row" key={sale.id}>
                <button
                  className="sales-row-button"
                  aria-labelledby={`sale-title-${sale.id}`}
                  aria-describedby={`sale-info-${sale.id} sale-amount-${sale.id}`}
                  onClick={(event) => {
                    event.currentTarget.focus({ preventScroll: true });
                    open(sale);
                  }}
                >
                  <SalePhoto item={item} demo={demo} />
                  <span className="sales-row-description">
                    <strong id={`sale-title-${sale.id}`}>
                      {name}
                      {lines.length > 1 && ` + ${lines.length - 1}`}
                    </strong>
                    <span id={`sale-info-${sale.id}`} className="sales-row-meta">
                      <small>
                        {sale.channel} <span aria-hidden="true">·</span>{' '}
                        <SaleDate date={sale.sold_on} />
                      </small>
                      <SaleStatus sale={sale} />
                    </span>
                  </span>
                  <span className="sales-row-amount" id={`sale-amount-${sale.id}`}>
                    <strong>{money(amounts.gross)}</strong>
                    {sale.state === 'completed' ? (
                      <small className={amounts.profit > 0 ? 'sales-positive' : undefined}>
                        {money(amounts.profit)} profit
                      </small>
                    ) : (
                      <small>Original price</small>
                    )}
                  </span>
                  <ChevronRight className="sales-row-arrow" size={17} aria-hidden="true" />
                </button>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}

export function SaleDetails({
  sale,
  data,
  demo,
  close,
  open,
}: {
  sale: Sale;
  data: Snapshot;
  demo: boolean;
  close: () => void;
  open: (form: FormKind) => void;
}) {
  const lines = data.lines.filter((line) => line.sale_id === sale.id);
  const items = new Map(data.items.map((item) => [item.id, item]));
  const lots = new Map(data.lots.map((lot) => [lot.id, lot]));
  const item = items.get(lines[0]?.item_id);
  const amounts = saleAmounts(lines);
  const reversed = sale.state !== 'completed';
  const awaiting = awaitingPayout(sale);
  const canEdit = awaiting && lines.length === 1 && item;
  const canReverse = !reversed && (sale.payout_on !== null || amounts.fees === 0);
  return (
    <Modal title="Sale details" close={close} className="sales-dialog" minimalHeader>
      <div className="sales-detail">
        <SaleItemHeading
          item={item}
          name={
            lines.length > 1
              ? `${lines.length} items sold together`
              : item
                ? itemName(item, lots.get(item.lot_id))
                : 'Sale'
          }
          demo={demo}
        >
          <p>
            {sale.channel} <span aria-hidden="true">·</span> <SaleDate date={sale.sold_on} />
          </p>
          <SaleStatus sale={sale} />
        </SaleItemHeading>
        <Amounts
          className="sales-detail-amounts"
          values={
            reversed
              ? [
                  ['Original selling price', amounts.gross],
                  ['Original purchase cost', amounts.cost],
                  ['Profit impact after reversal', -amounts.retained],
                ]
              : [
                  ['Selling price', amounts.gross],
                  ['Purchase cost', amounts.cost],
                  ['Profit on sold items', amounts.profit, 'profit'],
                ]
          }
        />
        {awaiting && (
          <div className="sales-detail-actions">
            <button className="primary" onClick={() => open({ kind: 'payout', sale })}>
              Record payout
            </button>
            {canEdit && (
              <button
                className="secondary"
                onClick={() => open({ kind: 'salePrice', item, line: lines[0] })}
              >
                Edit sale price
              </button>
            )}
          </div>
        )}
        {!canEdit && (
          <p className="sales-note">
            Price corrections are available for single-item sales awaiting payout.
          </p>
        )}
        {lines.length > 1 && (
          <section className="sales-detail-items" aria-label="Items in this sale">
            <h3>Items in this sale</h3>
            {lines.map((line) => {
              const soldItem = items.get(line.item_id);
              return (
                <div className="sales-detail-line" key={line.id}>
                  <SaleItemHeading
                    item={soldItem}
                    name={soldItem ? itemName(soldItem, lots.get(soldItem.lot_id)) : 'Item'}
                    demo={demo}
                  />
                  <Amounts
                    values={[
                      [reversed ? 'Original selling price' : 'Selling price', line.gross_pence],
                      ['Purchase cost', line.cost_pence],
                      [
                        reversed ? 'Retained selling costs' : 'Profit',
                        reversed ? costs(line) : profit(line),
                        reversed ? undefined : 'profit',
                      ],
                    ]}
                  />
                </div>
              );
            })}
          </section>
        )}
        <details className="sales-disclosure">
          <summary>Financial breakdown</summary>
          <div>
            <Amounts
              values={[
                ['Platform fees', amounts.fees],
                ['Postage', lines.reduce((sum, line) => sum + line.shipping_pence, 0)],
                ['Packaging', lines.reduce((sum, line) => sum + line.packaging_pence, 0)],
                ['Other selling costs', lines.reduce((sum, line) => sum + line.other_pence, 0)],
                ...(reversed ? [['Original profit', amounts.profit] as [string, number]] : []),
              ]}
            />
            <dl className="sales-history">
              {sale.payout_on && (
                <div>
                  <dt>Payout date</dt>
                  <dd>
                    <SaleDate date={sale.payout_on} />
                  </dd>
                </div>
              )}
              {sale.reversed_on && (
                <div>
                  <dt>{sale.state === 'refunded' ? 'Refund date' : 'Cancellation date'}</dt>
                  <dd>
                    <SaleDate date={sale.reversed_on} />
                  </dd>
                </div>
              )}
              {sale.reference && (
                <div>
                  <dt>Order reference</dt>
                  <dd>{sale.reference}</dd>
                </div>
              )}
              {sale.notes && (
                <div>
                  <dt>Notes</dt>
                  <dd className="sales-notes-text">{sale.notes}</dd>
                </div>
              )}
            </dl>
            {reversed && (
              <p className="sales-note">
                The original sale and purchase amounts are kept in history. Recorded selling costs
                remain in your totals.
              </p>
            )}
          </div>
        </details>
        <details className="sales-disclosure">
          <summary>Original purchase and stock</summary>
          <div>
            {lines.map((line) => {
              const soldItem = items.get(line.item_id);
              if (!soldItem) return null;
              const lot = lots.get(soldItem.lot_id);
              return (
                <div className="sales-purchase" key={line.id}>
                  <strong>{itemName(soldItem, lot)}</strong>
                  {lot && (
                    <p>
                      {lot.title} · <SaleDate date={lot.purchased_on} />
                      {lot.source && ` · ${lot.source}`}
                    </p>
                  )}
                  <button
                    className="text-link"
                    onClick={() => open({ kind: 'edit', item: soldItem })}
                  >
                    View stock item <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </details>
        {!reversed && (
          <div className="sales-reversal">
            {canReverse ? (
              <button className="text-link" onClick={() => open({ kind: 'reverse', sale })}>
                {sale.payout_on ? 'Return / refund' : 'Cancel sale'}
              </button>
            ) : (
              <p className="sales-note">
                This unpaid sale has recorded platform fees. Those fees need to be reconciled before
                it can be cancelled.
              </p>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
