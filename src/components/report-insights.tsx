import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { money } from '@/lib/overview';
import type { PlatformFigures } from '@/lib/reporting';
import type { StockAge } from '@/lib/stock-age';
import type { Item } from '@/lib/types';
import styles from './reports.module.css';

function SignedAmount({ value }: { value: number }) {
  return <b data-negative={value < 0}>{money(value)}</b>;
}

function SalesByPlatform({ platforms }: { platforms: PlatformFigures[] | undefined }) {
  if (!platforms) return <p>Choose valid report dates to see sales by platform.</p>;
  if (!platforms.length) return <p>No sales, refunds or cancellations recorded in this period.</p>;
  return (
    <div className={styles.insightBody}>
      <p>
        Sales use the sale date. Refunds and cancellations use the reversal date and the original
        platform. Sold-item profit includes allocated stock costs and direct selling costs before
        general business expenses.
      </p>
      <div className={styles.insightRows}>
        {platforms.map(({ channel, figures }) => (
          <details key={channel === null ? 'missing' : 'channel:' + channel}>
            <summary>
              <span className={styles.platformRow}>
                <strong>{channel ?? 'Platform not recorded'}</strong>
                <span>
                  <small>Total sales</small>
                  <SignedAmount value={figures.salesAfterReversals} />
                </span>
                <span>
                  <small>Profit on sold items</small>
                  <SignedAmount value={figures.profit} />
                </span>
              </span>
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <dl className={styles.figures}>
              {(
                [
                  ['Sales before refunds', figures.gross],
                  ['Refunds and cancellations', -figures.revenueReversed],
                  ['Cost of items sold, net of restored stock', -figures.costOfSales],
                  ['Direct selling costs', -figures.sellingCosts],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{money(value)}</dd>
                </div>
              ))}
            </dl>
          </details>
        ))}
      </div>
    </div>
  );
}

const itemsPerPage = 12;

function StockAgeItems({ items, openItem }: { items: Item[]; openItem: (item: Item) => void }) {
  const [page, setPage] = useState(0);
  const lastPage = Math.ceil(items.length / itemsPerPage) - 1;
  const shown = Math.min(page, lastPage);
  const start = shown * itemsPerPage;
  return (
    <div className={styles.ageItems}>
      <ul>
        {items.slice(start, start + itemsPerPage).map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                openItem(item);
              }}
            >
              <span>{item.title}</span>
              <b>{money(item.cost_pence)}</b>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {lastPage > 0 && (
        <div className={styles.agePager}>
          <button type="button" disabled={shown === 0} onClick={() => setPage(shown - 1)}>
            Previous items
          </button>
          <span role="status">
            {start + 1}–{Math.min(start + itemsPerPage, items.length)} of {items.length}
          </span>
          <button type="button" disabled={shown === lastPage} onClick={() => setPage(shown + 1)}>
            Next items
          </button>
        </div>
      )}
    </div>
  );
}

function StockAgeBand({
  group,
  openItem,
}: {
  group: StockAge['groups'][number];
  openItem: (item: Item) => void;
}) {
  const [open, setOpen] = useState(false);
  const { label, items, cost } = group;
  const row = (
    <>
      <span>
        <strong>{label}</strong>
        <small>{items.length === 1 ? '1 item' : items.length + ' items'}</small>
      </span>
      <b>{money(cost)}</b>
    </>
  );
  if (!items.length) return <li className={styles.ageEmpty}>{row}</li>;
  return (
    <li>
      <details onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>
          {row}
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        {open && <StockAgeItems items={items} openItem={openItem} />}
      </details>
    </li>
  );
}

export default function ReportInsights({
  platforms,
  stock,
  stockCost,
  openItem,
}: {
  platforms: PlatformFigures[] | undefined;
  stock: StockAge;
  stockCost: number;
  openItem: (item: Item) => void;
}) {
  return (
    <section className={styles.section} aria-labelledby="report-insights-title">
      <h2 id="report-insights-title">Business insights</h2>
      <div className={styles.disclosures}>
        <details>
          <summary>
            <span>Sales by platform</span>
            <ChevronDown size={18} aria-hidden="true" />
          </summary>
          <SalesByPlatform platforms={platforms} />
        </details>
        <details>
          <summary>
            <span>Current stock insights</span>
            <ChevronDown size={18} aria-hidden="true" />
          </summary>
          <div className={styles.insightBody}>
            <dl className={styles.stockSummary}>
              <div>
                <dt>Unsold items</dt>
                <dd>{stock.count}</dd>
              </div>
              <div>
                <dt>Money in unsold stock</dt>
                <dd>{money(stockCost)}</dd>
              </div>
            </dl>
            <p>Stock age starts on the original purchase date and is measured as of today.</p>
            {stock.count ? (
              <ul className={styles.ageBands} aria-label="Stock age by purchase date">
                {stock.groups
                  .filter((group) => group.items.length || group !== stock.groups.at(-1))
                  .map((group) => (
                    <StockAgeBand key={group.label} group={group} openItem={openItem} />
                  ))}
              </ul>
            ) : (
              <p>No unsold stock in this workspace.</p>
            )}
          </div>
        </details>
      </div>
    </section>
  );
}
