import { CompletionContext } from '@codemirror/autocomplete';
import { EditorView } from '@codemirror/view';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { completeColumns } from './components/Editor';
import { memoryStore } from './lib/storage';
import { createAppStore } from './state/store';
import { directClient } from './test/direct';

async function setup() {
  const client = directClient();
  const store = createAppStore(client, memoryStore());
  render(<App store={store} client={client} />);
  await waitFor(() => expect(store.getState().status).toBe('idle'));
  const view = EditorView.findFromDOM(screen.getByLabelText('SQL editor'))!;
  const type = (text: string) => act(() => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor: text.length } }));
  return { user: userEvent.setup(), store, view, type };
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });

it('runs a query, sorts the result and moves through cells with the keyboard', async () => {
  const { user, type } = await setup();
  type("SELECT 'b' AS letter, 1 AS n UNION ALL SELECT 'a', NULL ORDER BY 2 DESC");
  await user.click(button('Run'));
  const grid = await screen.findByRole('grid');
  const first = () => within(grid).getAllByRole('row')[1]!;
  expect(first()).toHaveTextContent('1b1');
  await user.click(within(grid).getByRole('button', { name: 'letter' }));
  expect(first()).toHaveTextContent('1aNULL');
  expect(within(grid).getByRole('columnheader', { name: /letter/ })).toHaveAttribute('aria-sort', 'ascending');
  act(() => grid.focus());
  await user.keyboard('{ArrowDown}{ArrowRight}{ArrowDown}');
  expect(within(grid).getByRole('gridcell', { selected: true })).toHaveTextContent('1');
  expect(grid).toHaveAttribute('aria-activedescendant', 'cell-1-1');
});

it('draws only part of a large result', async () => {
  const { user, type } = await setup();
  type('SELECT * FROM order_items');
  await user.click(button('Run'));
  const grid = await screen.findByRole('grid');
  expect(Number(grid.getAttribute('aria-rowcount'))).toBeGreaterThan(2000);
  const drawn = within(grid).getAllByRole('row').length;
  expect(drawn).toBeGreaterThan(20);
  expect(drawn).toBeLessThan(80);
});

it('shows an error with a suggestion and marks it in the editor', async () => {
  const { user, type, view } = await setup();
  type('SELECT nmae FROM coffees');
  await user.click(button('Run'));
  expect(await screen.findByRole('alert')).toHaveTextContent('no such column: nmaeDid you mean name?');
  await user.click(button('Show in editor'));
  const { from, to } = view.state.selection.main;
  expect(view.state.sliceDoc(from, to)).toBe('nmae');
});

it('explains a query', async () => {
  const { user, type } = await setup();
  type('SELECT * FROM orders WHERE customer_id = 3');
  await user.click(button('Explain'));
  expect(await screen.findByText('SCAN orders')).toBeInTheDocument();
  expect(screen.getByText('Reads everything')).toBeInTheDocument();
});

it('shows a table from the schema and refreshes the schema after a change', async () => {
  const { user, type, view } = await setup();
  await user.click(button('Show rows of coffees'));
  expect(await screen.findByRole('grid')).toHaveAttribute('aria-rowcount', '15');
  expect(view.state.doc.toString()).toContain('SELECT * FROM coffees LIMIT 100;');
  type('CREATE TABLE fresh (a)');
  await user.click(button('Run'));
  expect(await screen.findByRole('button', { name: 'Show rows of fresh' })).toBeInTheDocument();
  await user.click(button('Reset'));
  await user.click(within(screen.getByRole('group', { name: 'Reset database' })).getByRole('button', { name: 'Reset' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Show rows of fresh' })).not.toBeInTheDocument());
});

it('imports a CSV with an edited column', async () => {
  const { user, store } = await setup();
  const file = new File(['City;Avg Temp\nIzmir;17,9\nOslo;5,7\n'], 'Weather 2025.csv');
  fireEvent.change(screen.getByTestId('file-input'), { target: { files: [file] } });
  const dialog = await screen.findByRole('dialog');
  expect(await within(dialog).findByLabelText('Table name')).toHaveValue('weather_2025');
  expect(within(dialog).getByLabelText('Type of column 2')).toHaveValue('REAL');
  const name = within(dialog).getByLabelText('Name of column 2');
  await user.clear(name);
  expect(within(dialog).getByRole('alert')).toHaveTextContent('Every column needs a name.');
  await user.type(name, 'temp');
  await user.click(within(dialog).getByRole('button', { name: 'Import' }));
  expect(await screen.findByText('Imported 2 rows into weather_2025.')).toBeInTheDocument();
  expect(store.getState().schema.tables.find((t) => t.name === 'weather_2025')!.columns.map((c) => c.name)).toEqual(['city', 'temp']);
});

it('rejects a file that is neither CSV nor SQLite', async () => {
  await setup();
  fireEvent.change(screen.getByTestId('file-input'), { target: { files: [new File([new Uint8Array([137, 80, 0, 1])], 'photo.png')] } });
  expect(await screen.findByRole('alert')).toHaveTextContent('photo.png is not a CSV or SQLite file.');
});

it('checks a practice answer', async () => {
  const { user, view } = await setup();
  await user.click(screen.getByRole('tab', { name: 'Practice' }));
  await user.click(button(/Light roasts/));
  const answer = (sql: string) => act(() => view.dispatch({ changes: { from: view.state.doc.length, insert: sql }, selection: { anchor: view.state.doc.length + sql.length } }));
  answer("SELECT name FROM coffees WHERE roast = 'light';");
  await user.click(button('Check answer'));
  expect(await screen.findByText('Expected 2 columns, your query returns 1.')).toBeInTheDocument();
  answer("\nSELECT name, price FROM coffees WHERE roast = 'light' ORDER BY price DESC;");
  await user.click(button('Check answer'));
  expect(await screen.findByText(/^Correct/)).toBeInTheDocument();
  expect(button(/Light roasts \(solved\)/)).toBeInTheDocument();
});

it('adds a query from history to the editor', async () => {
  const { user, type, view } = await setup();
  type('SELECT 41 + 1');
  await user.click(button('Run'));
  type('SELECT 2 -- note');
  await user.click(screen.getByRole('tab', { name: 'History' }));
  await user.click(button(/SELECT 41/));
  expect(view.state.doc.toString()).toBe('SELECT 2 -- note\n;\n\nSELECT 41 + 1;\n');
});

it('completes columns of the tables in the statement, even before FROM is reached', async () => {
  const { store, type, view } = await setup();
  type('SELECT 1 FROM reviews; SELECT ro FROM coffees');
  const complete = (at: string) => {
    const pos = view.state.doc.toString().indexOf(at) + at.length;
    return completeColumns(store.getState().schema, new CompletionContext(view.state, pos, false))?.options.map((o) => o.label);
  };
  expect(complete('SELECT ro')).toEqual(['id', 'name', 'origin', 'roast', 'price', 'stock_kg']);
  type('SELECT c.ro FROM coffees c');
  expect(complete('c.ro')).toBeUndefined(); // the SQL package handles this one
});
