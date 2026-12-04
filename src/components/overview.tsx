'use client';

import { ArrowUpRight, ChevronDown, ChevronRight, List, ReceiptText } from 'lucide-react';
import { useState } from 'react';
import { money, overviewPeriods, overviewPeriodSummary, type OverviewPeriod } from '@/lib/overview';
import type { Snapshot } from '@/lib/types';
import styles from './overview.module.css';

const contextualPounds = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function OverviewFigures({
  data,
  annualReport,
  history,
  asOf,
}: {
  data: Snapshot;
  annualReport: { label: string; detail: string; open: () => void };
  history: () => void;
  asOf?: Date;
}) {
  const [period, setPeriod] = useState<OverviewPeriod>('all');
  const { figures, emptyMessage } = overviewPeriodSummary(data, period, asOf);
  const allTime = period === 'all';

  return (
    <div className={styles.finance}>
      <div className={styles.overviewGrid}>
        <div role="group" aria-label="Overview period" className={styles.periodSelector}>
          {(Object.keys(overviewPeriods) as OverviewPeriod[]).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={period === option}
              onClick={() => setPeriod(option)}
            >
              {overviewPeriods[option]}
            </button>
          ))}
        </div>
        <section className={styles.hero} aria-labelledby="profit-label">
          <h2 id="profit-label">Overall profit</h2>
          <p className={styles.heroAmount} aria-live="polite">
            {money(figures.profitAfterExpenses)}
          </p>
          <p className={styles.heroNote}>What you’ve made after costs and expenses.</p>
          <div className={styles.heroFooter}>
            <span>{overviewPeriods[period]}</span>
            <button type="button" className={styles.heroLink} onClick={history}>
              Monthly activity <ArrowUpRight aria-hidden="true" size={17} />
            </button>
          </div>
        </section>

        <div className={styles.stack}>
          <section
            className={`${styles.surface} ${styles.summaryCard}`}
            aria-label="Sales and profit"
          >
            <MoneyRows
              rows={[
                ['Total sales', figures.salesAfterReversals],
                ['Profit on sold items', figures.profit],
              ]}
            />
            {emptyMessage && <p className={styles.inlineEmpty}>{emptyMessage}</p>}
            {allTime && !data.sales.length && (
              <p className={styles.inlineEmpty}>No sales recorded yet.</p>
            )}
          </section>
          <section className={`${styles.surface} ${styles.summaryCard}`} aria-label="Spending">
            <MoneyRows
              rows={[
                ['Money spent on stock', figures.purchaseSpending],
                ['Money spent in total', figures.invested],
              ]}
            />
          </section>
        </div>

        <FinancialBreakdown figures={figures} allTime={allTime} />
        <button
          type="button"
          className={`${styles.surface} ${styles.rowButton} ${styles.overviewAction}`}
          onClick={annualReport.open}
        >
          <span className={styles.rowIcon}>
            <ReceiptText size={20} aria-hidden="true" />
          </span>
          <span>
            <strong>{annualReport.label}</strong>
            <small>{annualReport.detail}</small>
          </span>
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function MoneyRows({
  rows,
}: {
  rows: ReadonlyArray<readonly [label: string, amount: number, total?: boolean]>;
}) {
  return (
    <dl className={styles.ledger}>
      {rows.map(([label, amount, total]) => (
        <div key={label} className={total ? styles.ledgerTotal : undefined}>
          <dt>{label}</dt>
          <dd>{money(amount)}</dd>
        </div>
      ))}
    </dl>
  );
}

function FinancialBreakdown({
  figures,
  allTime,
}: {
  figures: ReturnType<typeof overviewPeriodSummary>['figures'];
  allTime: boolean;
}) {
  const comparablePayouts =
    allTime && figures.recovered >= 0 && figures.unpaid >= 0 && figures.netPayouts > 0;
  const difference = contextualPounds.format(Math.abs(figures.cash) / 100);
  const cashExplanation =
    figures.cash < 0
      ? `You’ve spent ${difference} more than you’ve received so far.`
      : figures.cash > 0
        ? `You’ve received ${difference} more than you’ve spent so far.`
        : 'You’ve received exactly what you’ve spent so far.';

  return (
    <details className={`${styles.surface} ${styles.disclosure} ${styles.overviewAction}`}>
      <summary className={styles.rowButton}>
        <span className={styles.rowIcon}>
          <List size={20} aria-hidden="true" />
        </span>
        <span>
          <strong>Financial breakdown</strong>
          <small>See where your money goes.</small>
        </span>
        <ChevronDown size={17} aria-hidden="true" />
      </summary>

      <div className={styles.breakdownGrid}>
        <section aria-labelledby="sales-payouts">
          <h2 id="sales-payouts">Sales and payouts</h2>
          <MoneyRows
            rows={[
              ['Sales before refunds and cancellations', figures.gross],
              ['Refunds and cancellations', -figures.revenueReversed],
              ['Total sales', figures.salesAfterReversals, true],
            ]}
          />
          <p>Total sales accounts for refunds and cancellations before platform fees.</p>
          <div className={styles.breakdownHeading}>
            <h3>Payouts</h3>
            <span>After fees and refunds</span>
          </div>
          {comparablePayouts && (
            <div className={styles.payoutTrack} aria-hidden="true">
              {figures.recovered > 0 && (
                <span className={styles.receivedFill} style={{ flexGrow: figures.recovered }} />
              )}
              {figures.unpaid > 0 && (
                <span className={styles.awaitingFill} style={{ flexGrow: figures.unpaid }} />
              )}
            </div>
          )}
          <dl className={styles.payoutRows}>
            <div>
              <dt>
                <i className={styles.receivedFill} aria-hidden="true" />
                Money received
              </dt>
              <dd>{money(figures.recovered)}</dd>
            </div>
            <div>
              <dt>
                <i className={styles.awaitingFill} aria-hidden="true" />
                Current awaiting payout
              </dt>
              <dd>{money(figures.unpaid)}</dd>
            </div>
          </dl>
          <p>
            Money received counts recorded payouts after withheld fees and cash refunds. Awaiting
            payout is what’s due from completed sales after recorded fees.
          </p>
        </section>

        <section aria-labelledby="spending">
          <h2 id="spending">Where your money went</h2>
          <MoneyRows
            rows={[
              ['Money spent on stock', figures.purchaseSpending],
              ['Other selling costs', figures.otherSellingCosts],
              ['General business expenses', figures.expenses],
              ['Money spent in total', figures.invested, true],
            ]}
          />
          <p>
            Stock spending includes recorded purchases and acquisition costs for the period. Other
            selling costs include postage and packaging. Platform fees already come out of payouts,
            so they don’t count again here.
          </p>
        </section>

        <section aria-labelledby="profit-reconciliation">
          <h2 id="profit-reconciliation">How profit adds up</h2>
          <MoneyRows
            rows={[
              ['Total sales', figures.salesAfterReversals],
              ['Cost of items sold', -figures.costOfSales],
              ['Platform fees', -figures.platformFees],
              ['Other selling costs', -figures.otherSellingCosts],
              ['Profit on sold items', figures.profit, true],
              ['General business expenses', -figures.expenses],
              ['Overall profit', figures.profitAfterExpenses, true],
            ]}
          />
          <p>
            Sold-item profit accounts for stock that sold and its selling costs. General business
            expenses come off next to give overall profit.
          </p>
        </section>

        <section aria-labelledby="stock-cash">
          <h2 id="stock-cash">Stock and cash</h2>
          <MoneyRows rows={[['Money in unsold stock', figures.stockCost]]} />
          <p>Current cost of stock you still hold, including items returned to stock.</p>
          <div className={styles.cashSummary}>
            <h3>{allTime ? 'Overall cash position' : 'Net cash movement'}</h3>
            <strong className={figures.cash < 0 ? styles.negative : undefined}>
              {money(figures.cash)}
            </strong>
            <p>
              {allTime
                ? cashExplanation
                : 'Recorded money received minus money spent in this period.'}
            </p>
          </div>
          {allTime && (
            <p>
              Cash position tracks recorded money in and out of the business. Your bank balance may
              differ. Payouts still due are shown under Sales and payouts.
            </p>
          )}
        </section>
      </div>
    </details>
  );
}
