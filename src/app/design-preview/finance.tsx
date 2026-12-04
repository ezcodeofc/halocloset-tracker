import { ChartNoAxesColumnIncreasing, ChevronDown } from 'lucide-react';
import type { CSSProperties } from 'react';
import { reportMonths, totals } from '@/lib/money';
import { money } from '@/lib/overview';
import { OverviewFigures } from '@/components/overview';
import type { Snapshot } from '@/lib/types';
import styles from './preview.module.css';

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
const previewDate = new Date('2026-12-03T12:00:00Z');
export function formatDate(date: string) {
  return dateFormat.format(new Date(`${date}T00:00:00Z`));
}

export { money } from '@/lib/overview';

export function PageHeading({ title, description }: { title: string; description: string }) {
  return (
    <header className={styles.pageHeading}>
      <h1 tabIndex={-1}>{title}</h1>
      <p>{description}</p>
    </header>
  );
}

export function Overview({
  data,
  reports,
  history,
}: {
  data: Snapshot;
  reports: () => void;
  history: () => void;
}) {
  return (
    <>
      <PageHeading title="Overview" description="Your business at a glance." />
      <OverviewFigures
        data={data}
        history={history}
        asOf={previewDate}
        annualReport={{
          label: 'Self Assessment',
          detail: 'View sample tax-year summary',
          open: reports,
        }}
      />
    </>
  );
}

export function History({ data }: { data: Snapshot }) {
  const months = reportMonths('2026-10-01', '2026-12-31').map((month) => {
    const values = totals(data, month.start, month.end);
    return {
      label: month.label,
      sales: values.gross - values.revenueReversed,
      profit: values.profit,
      cash: values.cash,
    };
  });
  const plotted = months.flatMap(({ sales, profit }) => [sales, profit]);
  const minimum = Math.min(0, ...plotted);
  const maximum = Math.max(0, ...plotted);
  const range = maximum - minimum || 1;

  return (
    <>
      <PageHeading
        title="Monthly activity"
        description="Compare sales, sold-item profit and cash movement by month."
      />
      <details className={`${styles.surface} ${styles.disclosure} ${styles.historyChart}`}>
        <summary className={styles.rowButton}>
          <span className={styles.rowIcon}>
            <ChartNoAxesColumnIncreasing size={20} aria-hidden="true" />
          </span>
          <span>
            <strong>Monthly chart</strong>
            <small>Total sales and profit on sold items</small>
          </span>
          <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <div className={styles.chartContent}>
          <p>Exact amounts are listed below by month.</p>
          <div
            aria-hidden="true"
            style={{ '--zero': `${(-minimum / range) * 100}%` } as CSSProperties}
          >
            <div className={styles.chartLegend}>
              <span>
                <i className={styles.awaitingFill} />
                Total sales
              </span>
              <span>
                <i className={styles.receivedFill} />
                Profit on sold items
              </span>
            </div>
            {months.map(({ label, sales, profit }) => (
              <div className={styles.chartMonth} key={label}>
                <span>{label}</span>
                <div className={styles.chartBars}>
                  {[sales, profit].map((value, index) => (
                    <div key={index}>
                      <span
                        className={index === 0 ? styles.awaitingFill : styles.receivedFill}
                        style={{
                          marginInlineStart: `${((Math.min(0, value) - minimum) / range) * 100}%`,
                          width: `${(Math.abs(value) / range) * 100}%`,
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </details>
      <div className={`${styles.surface} ${styles.history}`}>
        {[...months].reverse().map(({ label, sales, profit, cash }) => {
          return (
            <section key={label}>
              <h2>{label}</h2>
              <dl className={styles.ledger}>
                <div>
                  <dt>Total sales</dt>
                  <dd>{money(sales)}</dd>
                </div>
                <div>
                  <dt>Profit on sold items</dt>
                  <dd>{money(profit)}</dd>
                </div>
                <div>
                  <dt>Net cash movement</dt>
                  <dd className={cash < 0 ? styles.negative : undefined}>{money(cash)}</dd>
                </div>
              </dl>
            </section>
          );
        })}
      </div>
    </>
  );
}
