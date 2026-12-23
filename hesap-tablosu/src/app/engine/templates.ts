import { cellName, COLS } from './address';
import type { CellFormat } from './format';

/** A saved sheet. Cells and formats are keyed by name ("B3"), which keeps files readable. */
export interface SheetData {
  cells: Record<string, string>;
  formats: Record<string, CellFormat>;
  widths: number[];
}

export const DEFAULT_WIDTH = 96;

export interface Template {
  id: string;
  name: string;
  build(): SheetData;
}

function builder() {
  const cells: Record<string, string> = {};
  const formats: Record<string, CellFormat> = {};
  const widths = Array<number>(COLS).fill(DEFAULT_WIDTH);
  return {
    /** Writes a block of rows starting at a zero-based position. */
    put(r: number, c: number, rows: string[][]): void {
      rows.forEach((row, i) =>
        row.forEach((raw, j) => raw && (cells[cellName(r + i, c + j)] = raw)),
      );
    },
    format(r1: number, c1: number, r2: number, c2: number, format: CellFormat): void {
      for (let r = r1; r <= r2; r++) {
        for (let c = c1; c <= c2; c++)
          formats[cellName(r, c)] = { ...formats[cellName(r, c)], ...format };
      }
    },
    widths(...list: number[]): void {
      list.forEach((w, i) => (widths[i] = w));
    },
    done: (): SheetData => ({ cells, formats, widths }),
  };
}

function budget(): SheetData {
  const b = builder();
  b.widths(150, 104, 104, 104, 112, 24, 150, 112);
  b.put(0, 0, [
    ['Monthly budget'],
    ['Category', 'Planned', 'Actual', 'Left', 'Status'],
    ...[
      ['Rent', '1200', '1200'],
      ['Groceries', '450', '486.4'],
      ['Transport', '120', '94.5'],
      ['Eating out', '180', '231.75'],
      ['Utilities', '160', '148.2'],
      ['Phone & internet', '55', '55'],
      ['Fun', '140', '88'],
      ['Savings', '500', '500'],
    ].map((row, i) => [
      ...row,
      `=B${i + 3}-C${i + 3}`,
      `=IF(D${i + 3}<0,"Over",IF(D${i + 3}=0,"On plan","Under"))`,
    ]),
    ['Total', '=SUM(B3:B10)', '=SUM(C3:C10)', '=B11-C11', '=IF(D11<0,"Over","OK")'],
  ]);
  b.put(1, 6, [
    ['Income', '3200'],
    ['Left after spending', '=H2-C11'],
    ['Saving rate', '=C10/H2'],
    ['Over budget', '=COUNTIF(E3:E10,"Over")'],
    ['Biggest expense', '=INDEX(A3:A10,MATCH(MAX(C3:C10),C3:C10))'],
    ['Average expense', '=AVERAGE(C3:C10)'],
  ]);
  b.format(0, 0, 0, 0, { bold: true });
  b.format(1, 0, 1, 4, { bold: true });
  b.format(1, 1, 1, 3, { align: 'right' });
  b.format(10, 0, 10, 4, { bold: true });
  b.format(2, 1, 10, 3, { style: 'currency' });
  b.format(1, 7, 2, 7, { style: 'currency' });
  b.format(3, 7, 3, 7, { style: 'percent', decimals: 1 });
  b.format(5, 7, 5, 7, { align: 'right' });
  b.format(6, 7, 6, 7, { style: 'currency' });
  return b.done();
}

const LOAN_MONTHS = 60;

function loan(): SheetData {
  const b = builder();
  b.widths(130, 112, 112, 112, 112);
  b.put(0, 0, [
    ['Amount', '24000', '', 'Payment', '=-PMT(B2/12,B3,B1)'],
    ['Yearly rate', '6.5%', '', 'Total interest', `=SUM(C7:C${LOAN_MONTHS + 6})`],
    ['Months', '48', '', 'Paid off in', `=COUNTIF(B7:B${LOAN_MONTHS + 6},">0")`],
    [`Try changing B1 to B3 (up to ${LOAN_MONTHS} months): one edit recalculates the whole chain.`],
    [],
    ['Month', 'Payment', 'Interest', 'Principal', 'Balance'],
  ]);
  b.put(
    6,
    0,
    Array.from({ length: LOAN_MONTHS }, (_, i) => {
      const row = i + 7;
      const before = i === 0 ? '$B$1' : `E${row - 1}`;
      return [
        i === 0 ? '1' : `=A${row - 1}+1`,
        `=IF(A${row}<=$B$3,$E$1,0)`,
        `=${before}*$B$2/12`,
        `=B${row}-C${row}`,
        `=ROUND(${before}-D${row},6)`,
      ];
    }),
  );
  b.format(0, 0, 2, 0, { bold: true });
  b.format(0, 3, 2, 3, { bold: true });
  b.format(5, 0, 5, 4, { bold: true, align: 'right' });
  b.format(0, 1, 0, 1, { style: 'currency' });
  b.format(1, 1, 1, 1, { style: 'percent', decimals: 2 });
  b.format(0, 4, 1, 4, { style: 'currency' });
  b.format(6, 1, LOAN_MONTHS + 5, 4, { style: 'currency' });
  return b.done();
}

function grades(): SheetData {
  const b = builder();
  b.widths(130, 84, 84, 84, 92, 84, 24, 110, 84);
  const scores = [
    ['Ada', '92', '88', '95'],
    ['Bruno', '71', '64', '78'],
    ['Chen', '85', '91', '79'],
    ['Defne', '58', '66', '61'],
    ['Elif', '97', '94', '99'],
    ['Farid', '45', '52', '49'],
  ];
  b.put(0, 0, [
    ['Student', 'Quiz', 'Midterm', 'Final', 'Score', 'Grade'],
    ...scores.map((row, i) => {
      const n = i + 2;
      return [...row, `=B${n}*$I$9+C${n}*$I$10+D${n}*$I$11`, `=VLOOKUP(E${n},$H$2:$I$6,2,TRUE)`];
    }),
    [],
    ['Class average', '=AVERAGE(B2:B7)', '=AVERAGE(C2:C7)', '=AVERAGE(D2:D7)', '=AVERAGE(E2:E7)'],
    ['Best student', '=INDEX(A2:A7,MATCH(MAX(E2:E7),E2:E7))'],
    ['Passed', '=COUNTIF(E2:E7,">=60")'],
  ]);
  b.put(0, 7, [
    ['From score', 'Grade'],
    ['0', 'F'],
    ['60', 'D'],
    ['70', 'C'],
    ['80', 'B'],
    ['90', 'A'],
    [],
    ['Weights'],
    ['Quiz', '20%'],
    ['Midterm', '30%'],
    ['Final', '50%'],
  ]);
  b.format(0, 0, 0, 5, { bold: true });
  b.format(0, 1, 0, 4, { align: 'right' });
  b.format(0, 7, 0, 8, { bold: true });
  b.format(7, 7, 7, 7, { bold: true });
  b.format(1, 4, 8, 4, { style: 'number', decimals: 1 });
  b.format(8, 1, 8, 3, { style: 'number', decimals: 1 });
  b.format(8, 0, 10, 0, { bold: true });
  b.format(8, 8, 10, 8, { style: 'percent', decimals: 0 });
  b.format(0, 5, 6, 5, { align: 'center' });
  b.format(0, 8, 5, 8, { align: 'center' });
  return b.done();
}

export const TEMPLATES: Template[] = [
  { id: 'budget', name: 'Monthly budget', build: budget },
  { id: 'loan', name: 'Loan schedule', build: loan },
  { id: 'grades', name: 'Grade book', build: grades },
  { id: 'blank', name: 'Blank sheet', build: () => builder().done() },
];
