import { formatCell, isNumericColumn, type Table } from '../../engine/values';
import { fitText, textWidth } from '../../lib/measure';

const ROW = 23;
const GAP = 14;
const MAX_COLUMN = 130;
/** Space for the "+3" that stands for columns that do not fit. */
const MORE = 26;

/** The first rows and columns, drawn as SVG so that they are part of the export. */
export function TableView({ table, width, height }: { table: Table; width: number; height: number }) {
  const rows = table.rows.slice(0, Math.floor(height / ROW) - 1);
  const columns = placeColumns(table, rows, width);
  const more = table.columns.length - columns.length;
  return (
    <g fontSize={12} fill="var(--ink)">
      {columns.map(({ index, x, width: space, right }) => (
        <text key={index} x={right ? x + space : x} y={15} textAnchor={right ? 'end' : 'start'} fontWeight={650}>
          {fitText(table.columns[index]!, space, 12, 650)}
        </text>
      ))}
      {more > 0 && (
        <text x={width} y={15} textAnchor="end" fill="var(--muted)">
          +{more}
        </text>
      )}
      {rows.map((row, rowIndex) => (
        <g key={rowIndex}>
          <line x1={0} x2={width} y1={(rowIndex + 1) * ROW} y2={(rowIndex + 1) * ROW} stroke="var(--line)" />
          {columns.map(({ index, x, width: space, right }) => (
            <text key={index} x={right ? x + space : x} y={(rowIndex + 1) * ROW + 16} textAnchor={right ? 'end' : 'start'}>
              {fitText(formatCell(row[index] ?? null), space, 12)}
            </text>
          ))}
        </g>
      ))}
      {rows.length === 0 && (
        <text x={0} y={ROW + 16} fill="var(--muted)">
          No rows
        </text>
      )}
    </g>
  );
}

interface Column {
  index: number;
  x: number;
  width: number;
  right: boolean;
}

/** Gives each column the width of its content, and stops at the first one that does not fit. */
export function placeColumns(table: Table, rows: Table['rows'], width: number): Column[] {
  const columns: Column[] = [];
  let x = 0;
  for (const [index, name] of table.columns.entries()) {
    const widest = Math.max(textWidth(name, 12, 650), ...rows.map((row) => textWidth(formatCell(row[index] ?? null), 12)));
    const wanted = Math.ceil(Math.min(MAX_COLUMN, widest)) + 1;
    const room = index === table.columns.length - 1 ? width : width - MORE;
    if (x + wanted > room) break;
    columns.push({ index, x, width: wanted, right: isNumericColumn(table, index) });
    x += wanted + GAP;
  }
  return columns;
}
