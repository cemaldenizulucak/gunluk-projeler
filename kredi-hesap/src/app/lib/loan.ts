/** Pure amortization maths. No Angular imports: everything here is unit-tested on its own. */

export type ExtraMode = 'shorten' | 'lower';

export interface LumpSum {
  /** Payment number (1 = first month) after which the lump sum is paid. */
  month: number;
  amount: number;
}

export interface LoanInput {
  principal: number;
  /** Nominal annual interest rate in percent, e.g. 6.5. */
  annualRate: number;
  years: number;
  /** First payment month, `YYYY-MM`. */
  startMonth: string;
  monthlyExtra: number;
  /** Payment number from which the monthly extra starts. */
  extraFrom: number;
  lumpSums: LumpSum[];
  /** shorten: keep the payment, finish earlier. lower: keep the end date, pay less each month. */
  mode: ExtraMode;
}

export interface Row {
  n: number;
  /** `YYYY-MM` */
  month: string;
  payment: number;
  interest: number;
  principal: number;
  extra: number;
  balance: number;
}

export interface Schedule {
  rows: Row[];
  /** Regular monthly payment at the start of the loan. */
  firstPayment: number;
  /** Regular monthly payment in the last full month (differs from firstPayment in `lower` mode). */
  lastPayment: number;
  totalInterest: number;
  totalExtra: number;
  totalPaid: number;
  months: number;
  payoffMonth: string;
}

export interface YearTotal {
  year: number;
  interest: number;
  principal: number;
  extra: number;
  endBalance: number;
  rows: Row[];
}

export const round2 = (x: number): number => Math.round((x + Number.EPSILON) * 100) / 100;

/** Standard annuity formula: the fixed payment that repays `principal` in `months` payments. */
export function monthlyPayment(principal: number, annualRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const i = annualRate / 1200;
  if (i === 0) return principal / months;
  return (principal * i) / (1 - Math.pow(1 + i, -months));
}

export function addMonths(yyyyMm: string, add: number): string {
  const [y, m] = yyyyMm.split('-').map(Number);
  const total = y * 12 + (m - 1) + add;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * Builds the month-by-month schedule. Every amount is rounded to cents each month (as a bank
 * statement would be) and the final payment absorbs the rounding so the balance ends at exactly 0.
 */
export function amortize(input: LoanInput): Schedule {
  const n = Math.round(input.years * 12);
  const i = input.annualRate / 1200;
  const lumps = new Map<number, number>();
  for (const l of input.lumpSums) lumps.set(l.month, (lumps.get(l.month) ?? 0) + l.amount);

  let payment = round2(monthlyPayment(input.principal, input.annualRate, n));
  const firstPayment = payment;
  let balance = round2(input.principal);
  const rows: Row[] = [];
  let totalInterest = 0;
  let totalExtra = 0;
  let totalPaid = 0;

  for (let k = 1; k <= n && balance > 0; k++) {
    const interest = round2(balance * i);
    let principal = round2(payment - interest);
    if (k === n || principal >= balance) principal = balance;
    balance = round2(balance - principal);

    let extra = (k >= input.extraFrom ? input.monthlyExtra : 0) + (lumps.get(k) ?? 0);
    extra = round2(Math.min(Math.max(extra, 0), balance));
    balance = round2(balance - extra);

    const paid = round2(interest + principal);
    rows.push({
      n: k,
      month: addMonths(input.startMonth, k - 1),
      payment: paid,
      interest,
      principal,
      extra,
      balance,
    });
    totalInterest += interest;
    totalExtra += extra;
    totalPaid += paid + extra;

    if (input.mode === 'lower' && extra > 0 && balance > 0) {
      payment = round2(monthlyPayment(balance, input.annualRate, n - k));
    }
  }

  const last = rows.at(-1);
  return {
    rows,
    firstPayment,
    lastPayment: payment,
    totalInterest: round2(totalInterest),
    totalExtra: round2(totalExtra),
    totalPaid: round2(totalPaid),
    months: rows.length,
    payoffMonth: last ? last.month : input.startMonth,
  };
}

export function withoutExtras(input: LoanInput): LoanInput {
  return { ...input, monthlyExtra: 0, lumpSums: [] };
}

export function hasExtras(input: LoanInput): boolean {
  return input.monthlyExtra > 0 || input.lumpSums.some((l) => l.amount > 0);
}

export interface Savings {
  interest: number;
  months: number;
  paymentDrop: number;
}

export function savings(base: Schedule, withExtra: Schedule): Savings {
  return {
    interest: round2(base.totalInterest - withExtra.totalInterest),
    months: base.months - withExtra.months,
    paymentDrop: round2(base.firstPayment - withExtra.lastPayment),
  };
}

/** Groups rows by calendar year (a loan starting in October has a short first year). */
export function byYear(rows: Row[]): YearTotal[] {
  const out: YearTotal[] = [];
  for (const r of rows) {
    const year = Number(r.month.slice(0, 4));
    let g = out.at(-1);
    if (!g || g.year !== year) {
      g = { year, interest: 0, principal: 0, extra: 0, endBalance: 0, rows: [] };
      out.push(g);
    }
    g.interest = round2(g.interest + r.interest);
    g.principal = round2(g.principal + r.principal);
    g.extra = round2(g.extra + r.extra);
    g.endBalance = r.balance;
    g.rows.push(r);
  }
  return out;
}

/** Monthly payment at nearby rates: how exposed is the borrower to a rate change? */
export function rateSensitivity(
  principal: number,
  annualRate: number,
  years: number,
  steps = [-1, -0.5, 0, 0.5, 1],
) {
  return steps
    .map((d) => ({ delta: d, rate: round2(annualRate + d) }))
    .filter((s) => s.rate >= 0)
    .map((s) => ({
      ...s,
      payment: round2(monthlyPayment(principal, s.rate, Math.round(years * 12))),
    }));
}

export function toCsv(rows: Row[]): string {
  const head = 'Payment,Month,Payment amount,Interest,Principal,Extra,Balance';
  const lines = rows.map((r) =>
    [
      String(r.n),
      r.month,
      ...[r.payment, r.interest, r.principal, r.extra, r.balance].map((v) => v.toFixed(2)),
    ].join(','),
  );
  return [head, ...lines].join('\n') + '\n';
}
