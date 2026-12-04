import { activeInventory } from './inventory';
import { csv, exactPounds, inRange, isCalendarDay, taxYear, taxYearFor } from './money';
import { hasCompletePurchaseRecords, hasCompleteSaleRecords } from './reporting';
import { addedDay } from './stock-dates';
import type { Snapshot } from './types';

const START_OF_TRADING_YEAR = 2026;
const ALLOWANCE = 100_000;

export const incomeRows = [
  ['Sales before refunds', 'sales'],
  ['Refunds and cancellations', 'reversals'],
  ['Net recorded sales before marketplace fees', 'netSales'],
] as const;

export const expenseRows = [
  ['Stock purchases', 'purchases'],
  ['Additional stock acquisition costs', 'acquisition'],
  ['Marketplace fees', 'fees'],
  ['Postage', 'postage'],
  ['Packaging', 'packaging'],
  ['Other direct selling costs', 'other'],
  ['General business expenses', 'expenses'],
  ['Total recorded business costs', 'totalCosts'],
] as const;

export const allowanceRows = [
  ['Provisional profit using recorded costs', 'profit'],
  ['Recorded income after trading allowance', 'afterAllowance'],
] as const;

export const paymentRows = [
  ['Recorded payouts after marketplace fees', 'payouts'],
  ['Recorded cash refunds', 'cashRefunds'],
  ['Recorded money received after refunds', 'received'],
] as const;

export const assessmentGuidance = {
  estimate:
    'This estimate uses recorded sale, refund, purchase and expense dates. It includes sales recorded before a payout is received.',
  verify:
    'Cash basis uses the dates you actually received income and paid allowable business costs. Check your marketplace statements and receipts for those dates, refunds and which costs you can claim, especially around 5 April.',
  payments:
    'Use your marketplace statements to confirm when income was received. A recorded payout or bank withdrawal may fall on a different date.',
  allowance:
    'This comparison assumes you qualify and have confirmed your trading income. The allowance covers up to £1,000 of income in place of business costs. It cannot create a loss.',
  empty:
    'No sales or costs are recorded for these dates. Check your other records for any business activity.',
};

export function taxYearLabel(year: number, separator = '/') {
  return `${year}${separator}${String(year + 1)
    .slice(-2)
    .padStart(2, '0')}`;
}

function validDay(day: unknown): day is string {
  return typeof day === 'string' && isCalendarDay(day);
}

function workspaceRecords(snapshot: Snapshot) {
  const belongs = (row: { workspace_id: string }) => row.workspace_id === snapshot.workspace.id;
  return {
    ...snapshot,
    lots: snapshot.lots.filter(belongs),
    items: snapshot.items.filter(belongs),
    sales: snapshot.sales.filter(belongs),
    lines: snapshot.lines.filter(belongs),
    expenses: snapshot.expenses.filter(belongs),
  };
}

export function assessmentYears(snapshot: Snapshot, today: string) {
  const current = taxYearFor(today);
  const years = new Set([current, current - 1]);
  for (let year = START_OF_TRADING_YEAR; year < current; year++) years.add(year);
  const data = activeInventory(workspaceRecords(snapshot));
  const days = [
    ...data.lots.map((lot) => lot.purchased_on),
    ...data.expenses.map((expense) => expense.spent_on),
    ...data.sales.flatMap((sale) => [sale.sold_on, sale.reversed_on, sale.payout_on]),
  ];
  for (const day of days) {
    if (validDay(day) && day <= today) years.add(taxYearFor(day));
  }
  return [...years].filter((year) => year >= 1).sort((a, b) => b - a);
}

export function selfAssessment(snapshot: Snapshot, year: number, now = new Date()) {
  const today = addedDay(now.toISOString());
  const tax = taxYear(year);
  if (!Number.isInteger(year) || year < 1 || year > taxYearFor(today))
    throw new RangeError('Choose a current or completed UK tax year.');
  const yearToDate = year === taxYearFor(today);
  const end = yearToDate ? today : tax.end;
  const raw = workspaceRecords(snapshot);
  const data = activeInventory(raw);
  if (!hasCompletePurchaseRecords(raw) || !hasCompleteSaleRecords(data)) return null;

  const dateIssues = { purchase: 0, expense: 0, sale: 0, reversal: 0, payout: 0 };
  const amounts = {
    sales: 0,
    reversals: 0,
    purchases: 0,
    acquisition: 0,
    fees: 0,
    postage: 0,
    packaging: 0,
    other: 0,
    expenses: 0,
    payouts: 0,
    cashRefunds: 0,
    awaiting: 0,
  };
  let hasActivity = false;
  let missingPlatform = 0;
  let crossYearReversals = 0;
  let crossYearPayouts = 0;
  let unpaidPeriodSales = 0;
  let balanceDateIssues = 0;
  const inPeriod = (day: string | null) => inRange(day, tax.start, end);
  function readDay(day: unknown, field: keyof typeof dateIssues) {
    if (validDay(day)) return day;
    dateIssues[field]++;
    return null;
  }

  for (const lot of data.lots) {
    if (!inPeriod(readDay(lot.purchased_on, 'purchase'))) continue;
    hasActivity = true;
    amounts.purchases += lot.purchase_pence;
    amounts.acquisition += lot.additional_pence;
  }
  for (const expense of data.expenses) {
    if (!inPeriod(readDay(expense.spent_on, 'expense'))) continue;
    hasActivity = true;
    amounts.expenses += expense.amount_pence;
  }

  const bySale = new Map<string, Snapshot['lines']>();
  for (const line of data.lines) {
    const lines = bySale.get(line.sale_id) ?? [];
    lines.push(line);
    bySale.set(line.sale_id, lines);
  }
  for (const sale of data.sales) {
    const sold = readDay(sale.sold_on, 'sale');
    const completed = sale.state === 'completed';
    const refunded = sale.state === 'refunded';
    const hasPayoutDate = sale.payout_on != null || refunded;
    let payout = hasPayoutDate ? readDay(sale.payout_on, 'payout') : null;
    let reversed = completed ? null : readDay(sale.reversed_on, 'reversal');
    if (sold && payout && payout < sold) {
      dateIssues.payout++;
      payout = null;
    }
    if (reversed && ((sold && reversed < sold) || (refunded && payout && reversed < payout))) {
      dateIssues.reversal++;
      reversed = null;
    }

    const saleIncluded = inPeriod(sold);
    const reversalIncluded = inPeriod(reversed);
    const payoutIncluded = inPeriod(payout);
    if (saleIncluded || reversalIncluded) hasActivity = true;
    if ((saleIncluded || reversalIncluded || payoutIncluded) && !sale.channel?.trim())
      missingPlatform++;
    if (
      sold &&
      reversed &&
      (saleIncluded || reversalIncluded) &&
      taxYearFor(reversed) !== taxYearFor(sold)
    )
      crossYearReversals++;
    if (
      sold &&
      payout &&
      (saleIncluded || payoutIncluded) &&
      taxYearFor(payout) !== taxYearFor(sold)
    )
      crossYearPayouts++;

    // A future-dated payout or reversal has yet to affect today's tracker balance.
    const soldByToday = sold !== null && sold <= today;
    const payoutPending = !hasPayoutDate || (payout !== null && payout > today);
    const stillOpen = completed || (reversed !== null && reversed > today);
    const awaiting = soldByToday && payoutPending && stillOpen;
    if (payoutPending && stillOpen && !sold) balanceDateIssues++;
    if (soldByToday && ((hasPayoutDate && !payout) || (!completed && !reversed)))
      balanceDateIssues++;
    if (awaiting && saleIncluded) unpaidPeriodSales++;

    for (const line of bySale.get(sale.id) ?? []) {
      if (saleIncluded) {
        amounts.sales += line.gross_pence;
        amounts.fees += line.fees_pence;
        amounts.postage += line.shipping_pence;
        amounts.packaging += line.packaging_pence;
        amounts.other += line.other_pence;
      }
      if (reversalIncluded) {
        amounts.reversals += line.gross_pence;
        if (refunded) amounts.cashRefunds += line.gross_pence;
      }
      if (payoutIncluded) amounts.payouts += line.gross_pence - line.fees_pence;
      if (awaiting) amounts.awaiting += line.gross_pence - line.fees_pence;
    }
  }

  const { sales, reversals, purchases, acquisition, fees, postage, packaging, other, expenses } =
    amounts;
  const netSales = sales - reversals;
  const totalCosts = purchases + acquisition + fees + postage + packaging + other + expenses;
  const profit = netSales - totalCosts;
  const incomplete =
    dateIssues.purchase + dateIssues.expense + dateIssues.sale + dateIssues.reversal > 0;
  const afterAllowance =
    hasActivity && !incomplete && !crossYearReversals && netSales > 0
      ? netSales - Math.min(netSales, ALLOWANCE)
      : null;
  const warnings: string[] = [];
  for (const [field, count] of Object.entries(dateIssues)) {
    if (count)
      warnings.push(
        `${count} ${field} date${count === 1 ? ' is' : 's are'} missing or invalid. Affected entries were left out and could belong to this period.`,
      );
  }
  if (missingPlatform)
    warnings.push(
      `${missingPlatform} sale${missingPlatform === 1 ? ' is' : 's are'} missing a marketplace. The amounts are included where the dates are valid.`,
    );
  if (crossYearReversals)
    warnings.push(
      'Some sales and their reversals fall in different tax years. Check the year each refund or cancellation belongs to before filing.',
    );
  if (crossYearPayouts)
    warnings.push(
      'Some sales and their payouts fall in different tax years. Check when the income was actually received.',
    );
  if (unpaidPeriodSales)
    warnings.push(
      'This period includes sales still awaiting payout. Confirm when you received the income.',
    );
  const allowanceUnavailable =
    incomplete || crossYearReversals
      ? 'A comparison is unavailable until the missing dates or cross-year reversals are resolved.'
      : 'A comparison needs positive recorded trading income.';

  return {
    year,
    tax,
    end,
    today,
    yearToDate,
    hasActivity,
    incomplete,
    warnings,
    figures: {
      ...amounts,
      netSales,
      totalCosts,
      profit,
      received: amounts.payouts - amounts.cashRefunds,
      afterAllowance,
    },
    allowanceUnavailable,
    paymentsIncomplete: dateIssues.payout + dateIssues.reversal > 0,
    balanceIncomplete: balanceDateIssues > 0,
  };
}

type Assessment = NonNullable<ReturnType<typeof selfAssessment>>;

export function selfAssessmentCSV(report: Assessment) {
  const { figures, tax, today, end, year, yearToDate, hasActivity, incomplete, warnings } = report;
  return csv(
    ['Description', 'Value'],
    [
      ['Tax year', taxYearLabel(year)],
      ['Tax year starts', tax.start],
      ['Tax year ends', tax.end],
      ['Reporting period starts', tax.start],
      ['Reporting period ends', end],
      ['Period type', yearToDate ? 'Year to date' : 'Completed tax year'],
      ['Generated on (Europe/London)', today],
      [
        'Status',
        incomplete
          ? 'Incomplete estimate'
          : hasActivity
            ? 'Provisional estimate'
            : assessmentGuidance.empty,
      ],
      ...[...incomeRows, ...expenseRows].map(([label, key]) => [label, exactPounds(figures[key])]),
      ['Provisional cash basis profit before tax', exactPounds(figures.profit)],
      ...(figures.afterAllowance === null
        ? [['Trading allowance comparison', report.allowanceUnavailable]]
        : [
            ...allowanceRows.map(([label, key]) => [label, exactPounds(figures[key]!)]),
            ['Trading allowance assumption', assessmentGuidance.allowance],
          ]),
      ['Calculation assumption', assessmentGuidance.estimate],
      ['Cash basis checks', assessmentGuidance.verify],
      ['Payment timing', assessmentGuidance.payments],
      ...warnings.map((warning) => ['Record quality', warning]),
    ],
  );
}
