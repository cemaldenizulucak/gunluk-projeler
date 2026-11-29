import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { STORAGE_KEY } from './hooks/useBoard';

const column = (name: string) => screen.getByRole('region', { name });

describe('<App />', () => {
  it('renders the sample board with progress', () => {
    render(<App />);
    expect(within(column('To Do')).getAllByTestId('card')).toHaveLength(2);
    expect(screen.getByText('1/4 done · 25%')).toBeInTheDocument();
  });

  it('adds a card through the dialog and persists it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Add card to Done' }));
    await user.type(screen.getByLabelText('Title'), 'Ship v2');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(within(column('Done')).getByText('Ship v2')).toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEY)).toContain('Ship v2');
  });

  it('shows a validation error for an empty title', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Add card to To Do' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Card title is required');
  });

  it('moves a focused card with the arrow keys', async () => {
    const user = userEvent.setup();
    render(<App />);
    const card = screen.getByRole('button', { name: /Write project README/ });
    card.focus();
    await user.keyboard('{ArrowRight}');
    expect(within(column('In Progress')).getByText('Write project README')).toBeInTheDocument();
  });

  it('deletes with the keyboard and restores with undo', async () => {
    const user = userEvent.setup();
    render(<App />);
    screen.getByRole('button', { name: /Polish mobile layout/ }).focus();
    await user.keyboard('{Delete}');
    expect(screen.queryByText('Polish mobile layout')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByText('Polish mobile layout')).toBeInTheDocument();
  });

  it('filters by search text and shows an empty state', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText('Search cards'), 'readme');
    expect(screen.getAllByTestId('card')).toHaveLength(1);
    expect(screen.getAllByText('No matching cards')).toHaveLength(2);
  });

  it('falls back to the sample board when storage is corrupted', () => {
    localStorage.setItem(STORAGE_KEY, '{not json');
    render(<App />);
    expect(screen.getAllByTestId('card')).toHaveLength(4);
  });
});
