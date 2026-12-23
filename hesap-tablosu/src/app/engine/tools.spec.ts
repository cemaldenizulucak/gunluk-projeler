import { closeBrackets } from '../edit-session';
import { readSheet } from '../storage';
import { assist, canPoint, formulaParts } from './assist';
import { keyOf, parseRef } from './address';
import { detectSeparator, parseTable, toTable } from './csv';
import { displayValue, impliedFormat } from './format';
import { adjustForLines, followMove, shiftFormula } from './rewrite';
import { Sheet } from './sheet';
import { TEMPLATES } from './templates';
import { CellError } from './values';

describe('copying formulas', () => {
  it('moves relative references and keeps anchored ones', () => {
    expect(shiftFormula('=A1+$A1+A$1+$A$1', 2, 1)).toBe('=B3+$A3+B$1+$A$1');
    expect(shiftFormula('=SUM(A1:B2)', 1, 0)).toBe('=SUM(A2:B3)');
  });

  it('leaves text, function names and plain values alone', () => {
    expect(shiftFormula('=CONCAT("A1", b1)', 1, 0)).toBe('=CONCAT("A1", B2)');
    expect(shiftFormula('A1', 1, 1)).toBe('A1');
  });

  it('gives #REF! when a reference leaves the sheet', () => {
    expect(shiftFormula('=A1*2', -1, 0)).toBe('=#REF!*2');
    expect(shiftFormula('=SUM(A1:A3)', 0, -1)).toBe('=SUM(#REF!)');
  });

  it('follows cells that were cut and pasted', () => {
    const from = { r1: 0, c1: 0, r2: 1, c2: 0 };
    expect(followMove('=A1+B1+SUM(A1:A2)+SUM(A1:A5)', from, 3, 1)).toBe(
      '=B4+B1+SUM(B4:B5)+SUM(A1:A5)',
    );
  });
});

describe('inserting and deleting lines', () => {
  it('shifts references below inserted rows and grows ranges around them', () => {
    expect(adjustForLines('=A1+A3+$A$3', 'row', 2, 2)).toBe('=A1+A5+$A$5');
    expect(adjustForLines('=SUM(A1:A3)', 'row', 1, 1)).toBe('=SUM(A1:A4)');
  });

  it('shrinks ranges and breaks references to deleted rows', () => {
    expect(adjustForLines('=SUM(A1:A5)', 'row', 1, -2)).toBe('=SUM(A1:A3)');
    expect(adjustForLines('=SUM(A2:A5)', 'row', 0, -2)).toBe('=SUM(A1:A3)');
    expect(adjustForLines('=SUM(A2:A3)', 'row', 1, -2)).toBe('=SUM(#REF!)');
    expect(adjustForLines('=A2+A4', 'row', 1, -1)).toBe('=#REF!+A3');
  });

  it('works for columns, and for ranges typed backwards', () => {
    expect(adjustForLines('=C1+$B2', 'col', 1, 1)).toBe('=D1+$C2');
    expect(adjustForLines('=SUM(D1:B1)', 'col', 2, -1)).toBe('=SUM(C1:B1)');
  });
});

describe('typing help', () => {
  it('suggests functions for the word at the caret', () => {
    const a = assist('=1+su', 5);
    expect(a.suggestions.map((s) => s.name)).toEqual(['SUM', 'SUMIF']);
    expect(a.from).toBe(3);
    expect(assist('su', 2).suggestions).toEqual([]);
    expect(assist('="su', 4).suggestions).toEqual([]);
  });

  it('shows the innermost function and the current argument', () => {
    expect(assist('=IF(A1>2,ROUND(B1,', 18).call).toMatchObject({ name: 'ROUND', active: 1 });
    expect(assist('=IF(ROUND(B1,2),', 16).call).toMatchObject({ name: 'IF', active: 1 });
    expect(assist('=SUM(1,2,3,', 11).call).toMatchObject({ name: 'SUM', active: 1 });
  });

  it('knows when a clicked cell belongs in the formula', () => {
    expect(canPoint('=', 1)).toBe(true);
    expect(canPoint('=SUM(', 5)).toBe(true);
    expect(canPoint('=A1 + ', 6)).toBe(true);
    expect(canPoint('=A1', 3)).toBe(false);
    expect(canPoint('=(A1)', 5)).toBe(false);
    expect(canPoint('text+', 5)).toBe(false);
    expect(canPoint('="a+', 4)).toBe(false);
  });

  it('colours references, the same cell always alike', () => {
    const parts = formulaParts('=A1+SUM(B1:B2)*a1');
    expect(parts.filter((p) => p.rect).map((p) => [p.text, p.color])).toEqual([
      ['A1', 0],
      ['B1:B2', 1],
      ['a1', 0],
    ]);
    expect(parts.map((p) => p.text).join('')).toBe('=A1+SUM(B1:B2)*a1');
  });

  it('adds missing closing brackets', () => {
    expect(closeBrackets('=SUM(A1,ROUND(2')).toBe('=SUM(A1,ROUND(2))');
    expect(closeBrackets('=LEN("(")')).toBe('=LEN("(")');
    expect(closeBrackets('(note')).toBe('(note');
  });
});

describe('formats', () => {
  it('shows numbers the way the cell asks', () => {
    expect(displayValue(1234.5)).toBe('1234.5');
    expect(displayValue(0.1 + 0.2)).toBe('0.3');
    expect(displayValue(1234.5, { style: 'number', decimals: 1 })).toBe('1,234.5');
    expect(displayValue(-3, { style: 'currency' })).toBe('-$3.00');
    expect(displayValue(0.125, { style: 'percent', decimals: 1 })).toBe('12.5%');
    expect(displayValue('x', { style: 'currency' })).toBe('x');
    expect(displayValue(new CellError('#N/A'))).toBe('#N/A');
    expect(displayValue(1e15)).toBe('1e+15');
  });

  it('takes a hint from typed input', () => {
    expect(impliedFormat('6.25%')).toEqual({ style: 'percent', decimals: 2 });
    expect(impliedFormat('$40')).toEqual({ style: 'currency' });
    expect(impliedFormat('40')).toBeNull();
  });
});

describe('CSV', () => {
  it('reads quotes, line breaks and doubled quotes', () => {
    expect(parseTable('a,"b, ""c""\nd"\r\n,2\n', ',')).toEqual([
      ['a', 'b, "c"\nd'],
      ['', '2'],
    ]);
  });

  it('writes what it can read back', () => {
    const rows = [
      ['a,b', 'say "hi"'],
      ['line\nbreak', ''],
      ['', 'x'],
    ];
    expect(parseTable(toTable(rows, ','), ',')).toEqual(rows);
  });

  it('detects the separator', () => {
    expect(detectSeparator('a;b;"1,5,6"')).toBe(';');
    expect(detectSeparator('a\tb,c')).toBe('\t');
    expect(detectSeparator('a,b')).toBe(',');
  });
});

describe('saved data', () => {
  it('drops anything that does not belong', () => {
    const data = readSheet({
      cells: { A1: '1', b2: '=A1', ZZ9: 'x', A999: 'x', A2: 5 },
      formats: { A1: { bold: true, style: 'evil', decimals: 99 }, B2: 'nope' },
      widths: [50, -4, 'x'],
    });
    expect(data?.cells).toEqual({ A1: '1', B2: '=A1' });
    expect(data?.formats).toEqual({ A1: { bold: true } });
    expect(data?.widths.slice(0, 3)).toEqual([50, 96, 96]);
    expect(readSheet([])).toBeNull();
    expect(readSheet({ cells: null })).toBeNull();
  });
});

describe('examples', () => {
  it.each(TEMPLATES.map((t) => [t.name, t] as const))('%s has no errors', (_, template) => {
    const { cells } = template.build();
    const sheet = new Sheet();
    const at = (name: string): number => {
      const { r, c } = parseRef(name)!;
      return keyOf(r, c);
    };
    sheet.set(Object.entries(cells).map(([name, raw]) => [at(name), raw] as const));
    for (const name of Object.keys(cells))
      expect(sheet.value(at(name)), name).not.toBeInstanceOf(CellError);
    if (template.id === 'loan') {
      expect(sheet.value(at('E54'))).toBeCloseTo(0, 4); // paid off in month 48
      expect(sheet.value(at('E3'))).toBe(48);
    }
    if (template.id === 'grades') expect(sheet.value(at('F6'))).toBe('A');
  });
});
