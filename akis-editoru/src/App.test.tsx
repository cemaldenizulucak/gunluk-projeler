import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { EXAMPLES } from './data/examples';
import type { Flow } from './engine/graph';
import { portPoint } from './flow/geometry';
import { createFlowStore } from './state/store';
import { flowOf, node } from './test/flow';

function start(flow: Flow = EXAMPLES[0]!.flow()) {
  const store = createFlowStore(flow);
  render(<App store={store} />);
  // World and screen coordinates are the same in these tests.
  act(() => store.getState().setView({ x: 0, y: 0, zoom: 1 }));
  return { store, user: userEvent.setup(), canvas: screen.getByRole('application', { name: 'Flow canvas' }) };
}
const card = (name: RegExp) => screen.getByRole('group', { name });
const settings = () => within(screen.getByRole('complementary', { name: 'Settings' }));
const small = () => flowOf([node('d', 'sample'), node('n', 'number', {}, { x: 0, y: 240 }), node('s', 'sort', {}, { x: 400, y: 0 })]);
const at = (point: { x: number; y: number }) => ({ clientX: point.x, clientY: point.y, pointerId: 1, button: 0 });
const port = (id: string, side: string, name: string) => document.querySelector(`[data-node="${id}"][data-port="${name}"][data-side="${side}"]`)!;

describe('App', () => {
  it('shows results on the cards and updates them when a setting changes', async () => {
    const { user } = start();
    expect(card(/^Only wet days/)).toHaveAccessibleName(/37 of 91 rows match/);
    fireEvent.pointerDown(card(/^Rain limit/), at({ x: 5, y: 5 }));
    const value = settings().getByLabelText('Value');
    await user.clear(value);
    await user.type(value, '8');
    expect(card(/^Only wet days/)).not.toHaveAccessibleName(/37 of 91/);
    expect(screen.getByText('Last change calculated 7 of 11 nodes')).toBeInTheDocument();
  });

  it('connects ports by dragging', () => {
    const { store, canvas } = start(small());
    const [data, , sort] = store.getState().flow.nodes;
    fireEvent.pointerDown(port('d', 'out', 'out'), at(portPoint(data!, 'out', 'out')));
    fireEvent.pointerMove(canvas, at(portPoint(sort!, 'in', 'in')));
    fireEvent.pointerUp(canvas, at(portPoint(sort!, 'in', 'in')));
    expect(store.getState().flow.edges).toMatchObject([{ source: 'd', target: 's', targetPort: 'in' }]);
    expect(card(/^Sort and limit/)).toHaveAccessibleName(/1,036 rows/);
  });

  it('says why a wire does not fit while it is dragged', () => {
    const { store, canvas } = start(small());
    const [, number, sort] = store.getState().flow.nodes;
    fireEvent.pointerDown(port('n', 'out', 'out'), at(portPoint(number!, 'out', 'out')));
    fireEvent.pointerMove(canvas, at(portPoint(sort!, 'in', 'in')));
    expect(screen.getByText('“Table” needs a table, this is a number')).toBeInTheDocument();
    fireEvent.pointerUp(canvas, at(portPoint(sort!, 'in', 'in')));
    expect(store.getState().flow.edges).toHaveLength(0);
  });

  it('offers fitting nodes when a wire is dropped on empty space', async () => {
    const { store, user, canvas } = start(small());
    fireEvent.pointerDown(port('n', 'out', 'out'), at(portPoint(store.getState().flow.nodes[1]!, 'out', 'out')));
    fireEvent.pointerMove(canvas, at({ x: 420, y: 420 }));
    fireEvent.pointerUp(canvas, at({ x: 420, y: 420 }));
    const picker = within(screen.getByRole('dialog', { name: 'Add a connected node' }));
    expect(picker.queryByRole('option', { name: /Chart/ })).not.toBeInTheDocument();
    await user.keyboard('big{Enter}');
    expect(store.getState().flow.edges).toMatchObject([{ source: 'n' }]);
    expect(card(/^Big number/)).toBeInTheDocument();
  });

  it('picks up a wire at its end and removes it on empty space', () => {
    const flow = small();
    const { store, canvas } = start({ ...flow, edges: [{ id: 'e1', source: 'd', sourcePort: 'out', target: 's', targetPort: 'in' }] });
    fireEvent.pointerDown(port('s', 'in', 'in'), at(portPoint(flow.nodes[2]!, 'in', 'in')));
    fireEvent.pointerMove(canvas, at({ x: 300, y: 600 }));
    fireEvent.pointerUp(canvas, at({ x: 300, y: 600 }));
    expect(store.getState().flow.edges).toHaveLength(0);
  });

  it('works with the keyboard alone: select, connect, move, delete, undo', async () => {
    const { store, user } = start(small());
    act(() => card(/^Sort and limit/).focus());
    await user.selectOptions(settings().getByLabelText('Table'), 'Sample data');
    expect(settings().getByLabelText('Sort by')).toHaveValue('qty');
    expect(within(settings().getByLabelText('Limit')).queryByText('Sample data')).not.toBeInTheDocument();
    act(() => card(/^Sort and limit/).focus());
    await user.keyboard('{ArrowRight}{ArrowDown}');
    expect(store.getState().flow.nodes[2]).toMatchObject({ x: 408, y: 8 });
    await user.keyboard('{Delete}');
    expect(screen.queryByRole('group', { name: /^Sort and limit/ })).not.toBeInTheDocument();
    await user.keyboard('{Control>}z{/Control}');
    expect(card(/^Sort and limit/)).toBeInTheDocument();
  });

  it('drags the slider on a number card', () => {
    const { store, canvas } = start(small());
    const slider = document.querySelector('[data-slider][data-node="n"]')!;
    fireEvent.pointerDown(slider, at({ x: 12, y: 300 }));
    fireEvent.pointerMove(canvas, at({ x: 104, y: 300 }));
    fireEvent.pointerUp(canvas, at({ x: 104, y: 300 }));
    expect(store.getState().flow.nodes[1]!.params.value).toBe(50);
    expect(store.getState().past).toHaveLength(1);
  });

  it('shows a formula mistake where it is typed and on the card', async () => {
    const { user } = start(flowOf([node('d', 'sample'), node('f', 'formula', {}, { x: 400, y: 0 })], 'd > f'));
    act(() => card(/^Add column/).focus());
    await user.type(settings().getByLabelText('Formula'), 'qty * nope');
    expect(card(/^Add column/)).toHaveAccessibleName(/No column “nope”/);
    await user.clear(settings().getByLabelText('Formula'));
    await user.click(settings().getByRole('button', { name: 'qty' }));
    expect(settings().getByLabelText('Formula')).toHaveValue('qty');
  });

  it('saves changes for the next visit', async () => {
    const { user } = start(small());
    await user.click(screen.getByRole('button', { name: 'Chart' }));
    await waitFor(() => expect(localStorage.getItem('millrace:flow')).toContain('"chart"'), { timeout: 2000 });
  });

  it('starts a new flow, shows the empty state and refuses a wrong file', async () => {
    const { user } = start(small());
    await user.click(screen.getByRole('button', { name: 'File' }));
    await user.click(screen.getByRole('menuitem', { name: /New flow/ }));
    expect(screen.getByRole('heading', { name: 'Empty canvas' })).toBeInTheDocument();
    await user.upload(screen.getByLabelText('Open a flow file'), new File(['{}'], 'x.json', { type: 'application/json' }));
    expect(await screen.findByText('This is not a Millrace flow.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(card(/^Sort and limit/)).toBeInTheDocument();
  });
});
