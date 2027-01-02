import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { EMPTY } from './components/Header';
import { EXAMPLES } from './data/examples';
import { MAIN } from './engine/circuit';
import { load } from './lib/storage';
import { createLatchStore } from './state/store';

function start(id?: string) {
  const store = createLatchStore({ design: EMPTY, levels: new Map() });
  const view = render(<App store={store} />);
  const example = EXAMPLES.find((entry) => entry.id === id);
  if (example) act(() => store.getState().openExample(example));
  const settle = () => act(() => store.setState((state) => (state.simulator.run(500), { version: state.version + 1 })));
  return { store, user: userEvent.setup(), view, settle };
}
const details = () => within(screen.getByRole('complementary', { name: 'Details' }));

it('builds a working circuit without a mouse', async () => {
  const { store, user, settle } = start();
  expect(screen.getByText('Nothing here yet')).toBeInTheDocument();
  for (const item of ['Switch', 'NOT', 'Lamp']) await user.click(screen.getByRole('button', { name: `Add ${item}` }));
  await user.selectOptions(details().getByRole('combobox', { name: 'Input' }), 'NOT');
  act(() => store.getState().select({ nodes: [store.getState().circuit().nodes[1]!.id] }));
  await user.selectOptions(details().getByRole('combobox', { name: 'Input' }), 'A');
  settle();
  expect(screen.getByRole('img', { name: 'Lamp Z, on' })).toBeInTheDocument();
  screen.getByRole('switch', { name: 'Switch A' }).focus();
  await user.keyboard('{Enter}');
  settle();
  expect(screen.getByRole('switch', { name: 'Switch A' })).toBeChecked();
  expect(screen.getByRole('img', { name: 'Lamp Z, off' })).toBeInTheDocument();
  expect(
    details()
      .getAllByRole('row')
      .map((row) => row.textContent),
  ).toEqual(['AZ', '01', '10']);
  await waitFor(() => expect(load()?.design.circuits[MAIN]!.nodes).toHaveLength(3));
});

it('shows a glitch, explains it and returns to the present', async () => {
  const { user, settle } = start('glitch');
  settle();
  await user.click(details().getByRole('button', { name: 'Show' }));
  expect(details().getByText(/S turns off while A, B are on: Z changes 2 times and is wrong for up to 1 tick/)).toBeInTheDocument();
  const why = screen.getByRole('heading', { name: /Why is Z off at tick/ }).closest<HTMLElement>('[aria-live]')!;
  expect(
    within(why)
      .getAllByRole('listitem')
      .map((item) => item.textContent?.replace(/\d+$/, '')),
  ).toEqual(['1S turned off', '2AND turned off', '3OR turned off']);
  expect(screen.getByRole('img', { name: 'Lamp Z, off' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Back to now' }));
  expect(screen.getByRole('img', { name: 'Lamp Z, on' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: /Why is/ })).not.toBeInTheDocument();
});

it('steps through the past and sets switches from the truth table', async () => {
  const { store, user, settle } = start('glitch');
  settle();
  await user.keyboard(',,');
  expect(store.getState().cursor).toBe(2);
  await user.keyboard('...');
  expect(store.getState().cursor).toBeNull();
  await user.click(details().getByRole('button', { name: 'Set A off, S on, B off' }));
  settle();
  expect(screen.getByRole('switch', { name: 'Switch A' })).not.toBeChecked();
  expect(screen.getByRole('switch', { name: 'Switch S' })).toBeChecked();
  expect(screen.getByRole('img', { name: 'Lamp Z, off' })).toBeInTheDocument();
});

it('opens parts inside parts with the levels of that copy', async () => {
  const { user, settle } = start('adder');
  settle();
  const second = screen.getAllByRole('img', { name: /^Full adder/ })[0]!;
  second.focus();
  await user.keyboard('{Enter}');
  expect(screen.getByRole('textbox', { name: 'Name of this circuit' })).toHaveValue('Full adder');
  // 7 + 1: the second digit gets a carry and adds 1 + 0.
  expect(screen.getByRole('img', { name: 'Switch In, on' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Lamp Out, on' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '4-bit adder' }));
  expect(screen.getByRole('img', { name: 'Digit Sum, 8' })).toBeInTheDocument();
});

it('makes a part from a selection, and undo leaves the switches alone', async () => {
  const { store, user, settle } = start('glitch');
  settle();
  act(() => store.getState().select({ nodes: ['not', 'low', 'high', 'or'] }));
  await user.type(details().getByRole('textbox', { name: /Turn these 4 gates/ }), 'Mux');
  await user.click(details().getByRole('button', { name: 'Make part' }));
  expect(screen.getByRole('button', { name: 'Add Mux' })).toBeInTheDocument();
  act(() => store.getState().toggle('a'));
  settle();
  expect(screen.getByRole('img', { name: 'Lamp Z, off' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(store.getState().circuit().nodes).toHaveLength(8);
  expect(screen.getByRole('switch', { name: 'Switch A' })).not.toBeChecked();
  expect(screen.getByRole('img', { name: 'Lamp Z, off' })).toBeInTheDocument();
});

it('says why a file cannot be opened and keeps the circuit', async () => {
  const { store, user } = start('glitch');
  await user.upload(screen.getByLabelText('Circuit file'), new File(['{}'], 'x.json', { type: 'application/json' }));
  expect(await screen.findByText(/not a Latchwork circuit/)).toBeInTheDocument();
  expect(store.getState().circuit().nodes).toHaveLength(8);
});
