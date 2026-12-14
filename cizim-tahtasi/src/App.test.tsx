import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from './App';
import { serialize, STORAGE_KEY } from './lib/storage';
import type { Shape } from './lib/shapes';

/** Drags across the board with pointer events. */
function drag(from: [number, number], to: [number, number], opts: { shiftKey?: boolean } = {}) {
  const board = screen.getByTestId('board');
  fireEvent.pointerDown(board, { clientX: from[0], clientY: from[1], pointerId: 1, button: 0, pointerType: 'mouse' });
  fireEvent.pointerMove(board, { clientX: (from[0] + to[0]) / 2, clientY: (from[1] + to[1]) / 2, pointerId: 1, ...opts });
  fireEvent.pointerMove(board, { clientX: to[0], clientY: to[1], pointerId: 1, ...opts });
  fireEvent.pointerUp(board, { clientX: to[0], clientY: to[1], pointerId: 1 });
}

const shapeList = () => screen.queryByRole('list', { name: 'Shapes on the board' });
const savedShapes = (): Shape[] => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{"shapes":[]}').shapes;

describe('Inkboard', () => {
  it('shows an empty state before anything is drawn', () => {
    render(<App />);
    expect(screen.getByText('Your board is empty')).toBeInTheDocument();
    expect(screen.getByText('Nothing drawn yet.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Export PNG' })).toBeDisabled();
  });

  it('draws a rectangle, then undoes and redoes it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Rectangle' }));
    drag([10, 10], [110, 60]);
    expect(within(shapeList()!).getByText('Rectangle 100×50')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Drawing board with 1 shape' })).toBeInTheDocument();
    expect(savedShapes()).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(shapeList()).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Redo' }));
    expect(within(shapeList()!).getByText('Rectangle 100×50')).toBeInTheDocument();
  });

  it('ignores accidental clicks with shape tools', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Line' }));
    drag([10, 10], [11, 11]);
    expect(shapeList()).toBeNull();
  });

  it('switches tools with keyboard shortcuts and supports Ctrl+Z / Ctrl+Shift+Z', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.keyboard('o');
    expect(screen.getByRole('button', { name: 'Ellipse' })).toHaveAttribute('aria-pressed', 'true');
    drag([0, 0], [40, 40], { shiftKey: true });
    expect(screen.getByText('Ellipse 40×40')).toBeInTheDocument();
    await user.keyboard('{Control>}z{/Control}');
    expect(shapeList()).toBeNull();
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(screen.getByText('Ellipse 40×40')).toBeInTheDocument();
  });

  it('erases a stroke in one undoable step', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Pen' }));
    drag([10, 10], [90, 10]);
    expect(screen.getByText('Freehand')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Eraser' }));
    drag([50, 0], [50, 20]);
    expect(shapeList()).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByText('Freehand')).toBeInTheDocument();
  });

  it('selects, recolours, nudges and deletes a shape with the keyboard', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Arrow' }));
    drag([0, 0], [100, 0]);
    await user.click(screen.getByRole('button', { name: 'Select & move' }));

    await user.click(within(shapeList()!).getByRole('button', { name: 'Arrow' }));
    expect(within(shapeList()!).getByRole('button', { name: 'Arrow' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('radio', { name: 'red' }));
    expect(savedShapes()[0]!.color).toBe('red');

    await user.keyboard('{Shift>}{ArrowDown}{/Shift}{ArrowRight}');
    expect(savedShapes()[0]).toMatchObject({ a: { x: 1, y: 10 } });

    await user.keyboard('{Delete}');
    expect(shapeList()).toBeNull();
    await user.keyboard('{Control>}z{/Control}');
    expect(savedShapes()).toHaveLength(1);
  });

  it('moves a shape by dragging it with the select tool', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Line' }));
    drag([0, 50], [100, 50]);
    await user.keyboard('v');
    drag([50, 50], [70, 80]);
    expect(savedShapes()[0]).toMatchObject({ a: { x: 20, y: 80 }, b: { x: 120, y: 80 } });
  });

  it('restores the saved board and clears it with an undo hint', async () => {
    const shape: Shape = { id: 'x', kind: 'rect', color: 'green', width: 4, a: { x: 0, y: 0 }, b: { x: 20, y: 30 }, fill: true };
    localStorage.setItem(STORAGE_KEY, serialize([shape]));
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByText('Rectangle 20×30')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByRole('status')).toHaveTextContent('Board cleared');
    await user.keyboard('{Control>}z{/Control}');
    expect(screen.getByText('Rectangle 20×30')).toBeInTheDocument();
  });

  it('opens a JSON board and reports invalid files', async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = screen.getByTestId('file-input');
    await user.upload(input, new File(['not json'], 'bad.json', { type: 'application/json' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not valid JSON');

    const shape: Shape = { id: 'y', kind: 'line', color: 'violet', width: 2, a: { x: 0, y: 0 }, b: { x: 5, y: 5 } };
    await user.upload(input, new File([serialize([shape])], 'board.json', { type: 'application/json' }));
    expect(await screen.findByText('Line')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Opened 1 shapes');
  });

  it('toggles the dark theme', async () => {
    const user = userEvent.setup();
    render(<App />);
    const before = document.documentElement.classList.contains('dark');
    await user.click(screen.getByRole('button', { name: /Switch to (dark|light) theme/ }));
    expect(document.documentElement.classList.contains('dark')).toBe(!before);
  });
});
