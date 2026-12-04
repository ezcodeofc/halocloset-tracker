import { useMemo, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { money } from '@/lib/overview';
import type { FinancialFigures, ReportMonth } from '@/lib/reporting';
import styles from './reports.module.css';

export const REPORT_MONTHS_PER_PAGE = 6;

const metrics = [
  { label: 'Profit', title: 'Overall profit', field: 'profitAfterExpenses' },
  { label: 'Sales', title: 'Total sales', field: 'salesAfterReversals' },
  { label: 'Spending', title: 'Money spent in total', field: 'invested' },
  { label: 'Received', title: 'Money received', field: 'recovered' },
] as const;

export function netMovement(value: number) {
  return value > 0 ? '+' + money(value) : money(value);
}

export function MonthPager({
  months,
  page,
  onPage,
  label,
}: {
  months: ReportMonth[];
  page: number;
  onPage: (page: number) => void;
  label: string;
}) {
  const pages = Math.ceil(months.length / REPORT_MONTHS_PER_PAGE);
  if (pages <= 1) return null;
  return (
    <div className={styles.pager} role="group" aria-label={label}>
      <button
        type="button"
        aria-label="Previous months"
        disabled={page === 0}
        onClick={() => onPage(page - 1)}
      >
        <ChevronLeft size={18} aria-hidden="true" />
      </button>
      <select
        aria-label="Visible months"
        value={page}
        onChange={(event) => onPage(Number(event.target.value))}
      >
        {Array.from({ length: pages }, (_, index) => {
          const first = index * REPORT_MONTHS_PER_PAGE;
          const last = Math.min(first + REPORT_MONTHS_PER_PAGE, months.length) - 1;
          return (
            <option key={first} value={index}>
              {first === last
                ? months[first].label
                : months[first].label + ' – ' + months[last].label}
            </option>
          );
        })}
      </select>
      <button
        type="button"
        aria-label="Next months"
        disabled={page === pages - 1}
        onClick={() => onPage(page + 1)}
      >
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

export default function ReportChart({
  figures,
  months,
  initialPage,
  hasActivity,
  formatDates,
  metricIndex,
  setMetric,
  today,
}: {
  figures: FinancialFigures;
  months: ReportMonth[];
  initialPage: number;
  hasActivity: boolean;
  formatDates: (month: ReportMonth) => string;
  metricIndex: number;
  setMetric: (index: number) => void;
  today: string;
}) {
  const [page, setPage] = useState(initialPage);
  const [selected, setSelected] = useState<string>();
  const metric = metrics[metricIndex];
  const spending = metric.label === 'Spending';
  const received = metric.label === 'Received';
  const first = page * REPORT_MONTHS_PER_PAGE;
  const visible = months.slice(first, first + REPORT_MONTHS_PER_PAGE);
  const selectedMonth = visible.find((month) => month.key === selected);
  const shown = selectedMonth?.figures ?? figures;
  const ongoing = (month: ReportMonth) => month.start <= today && today < month.end;

  const { minimum, maximum } = useMemo(() => {
    let minimum = 0;
    let maximum = 0;
    for (const { figures: monthly } of months) {
      minimum = Math.min(minimum, monthly[metric.field]);
      maximum = Math.max(maximum, monthly[metric.field], received ? monthly.invested : 0);
    }
    return { minimum, maximum };
  }, [months, metric.field, received]);
  const span = maximum - minimum;
  const zero = span ? (100 * maximum) / span : 50;
  const bar = (value: number) => ({
    top: value > 0 ? zero - (100 * value) / span + '%' : zero + '%',
    height: value === 0 ? '2px' : (100 * Math.abs(value)) / span + '%',
  });

  return (
    <section className={styles.chart} aria-labelledby="report-chart-title">
      <div className={styles.metrics} role="group" aria-label="Chart metric">
        {metrics.map((option, index) => (
          <button
            key={option.label}
            type="button"
            aria-pressed={index === metricIndex}
            onClick={() => setMetric(index)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className={styles.readout}>
        <div role="status" className={styles.metricValue}>
          <h2 id="report-chart-title">{metric.title}</h2>
          <strong>{money(shown[metric.field])}</strong>
          <p>
            {selectedMonth
              ? selectedMonth.label + ' · ' + formatDates(selectedMonth)
              : 'Selected period'}
          </p>
        </div>
        {selectedMonth && (
          <button
            className={styles.periodTotal}
            type="button"
            onClick={() => setSelected(undefined)}
          >
            Show period total
          </button>
        )}
      </div>
      {spending && (
        <dl className={styles.chartBreakdown} aria-label="Spending breakdown">
          <div>
            <dt>Stock purchases and acquisition</dt>
            <dd>{money(shown.purchaseSpending)}</dd>
          </div>
          <div>
            <dt>Other selling costs</dt>
            <dd>{money(shown.otherSellingCosts)}</dd>
          </div>
          <div>
            <dt>General business expenses</dt>
            <dd>{money(shown.expenses)}</dd>
          </div>
        </dl>
      )}
      {received && (
        <dl className={styles.chartBreakdown} aria-label="Received and spending comparison">
          <div>
            <dt>
              <span className={styles.spentKey} aria-hidden="true" />
              Money spent in total
            </dt>
            <dd>{money(shown.invested)}</dd>
          </div>
          <div>
            <dt>Net cash movement</dt>
            <dd>{netMovement(shown.cash)}</dd>
          </div>
        </dl>
      )}
      {!hasActivity && (
        <p className={styles.emptyNote}>No financial activity recorded in this period.</p>
      )}
      <div className={styles.chartScale} aria-hidden="true">
        <span>£0 baseline</span>
        {span > 0 && (
          <span>
            {money(minimum)} to {money(maximum)}
          </span>
        )}
      </div>
      <div
        className={styles.plot}
        style={{ '--columns': visible.length, '--zero': zero + '%' } as CSSProperties}
      >
        <div className={styles.plotGrid} aria-hidden="true" />
        {visible.map((month) => {
          const value = month.figures[metric.field];
          const pressed = selected === month.key;
          const annotation = month.partial
            ? ' (partial month)'
            : ongoing(month)
              ? ' (in progress)'
              : '';
          const comparison = received
            ? ', money spent ' +
              money(month.figures.invested) +
              ', net cash movement ' +
              netMovement(month.figures.cash)
            : '';
          return (
            <button
              key={month.key}
              type="button"
              className={styles.monthBar}
              aria-pressed={pressed}
              aria-label={
                month.label + annotation + ', ' + metric.title + ' ' + money(value) + comparison
              }
              onClick={() => setSelected(pressed ? undefined : month.key)}
            >
              <span aria-hidden="true" className={styles.barTrack}>
                <span
                  className={styles.bar}
                  data-negative={value < 0}
                  data-paired={received}
                  style={bar(value)}
                />
                {received && (
                  <span className={styles.spentBar} style={bar(month.figures.invested)} />
                )}
              </span>
              <span aria-hidden="true" className={styles.barLabel}>
                {month.label.split(' ')[0]}
                {annotation && <sup>*</sup>}
              </span>
            </button>
          );
        })}
      </div>
      <div className={styles.chartCaption}>
        <span>
          {visible.some((month) => month.partial || ongoing(month))
            ? '* Partial or in-progress month · Select a month for exact figures'
            : 'Select a month for exact figures'}
        </span>
        {received && (
          <span className={styles.receivedLegend}>
            <i aria-hidden="true" /> Received <i className={styles.spentKey} aria-hidden="true" />{' '}
            Spent
          </span>
        )}
      </div>
      <MonthPager
        months={months}
        page={page}
        label="Chart months"
        onPage={(next) => {
          setPage(next);
          setSelected(undefined);
        }}
      />
    </section>
  );
}
