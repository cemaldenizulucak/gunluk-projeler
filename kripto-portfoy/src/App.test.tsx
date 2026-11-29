import { describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { STORAGE_KEY, usePortfolio } from './store/usePortfolio';
import { mockCoinGecko } from './test/fixtures';

function setup(holdings = usePortfolio.getInitialState().holdings) {
  usePortfolio.setState({ ...usePortfolio.getInitialState(), holdings });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  return { user };
}

const btc = { coinId: 'bitcoin', symbol: 'btc', name: 'Bitcoin', amount: 0.5, buyPrice: 50000, buyCurrency: 'usd' as const };
const summary = () => within(screen.getByRole('region', { name: 'Portfolio summary' }));

describe('<App />', () => {
  it('shows the empty state and loads the demo portfolio', async () => {
    mockCoinGecko();
    const { user } = setup();
    expect(screen.getByText('Your portfolio is empty')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load demo portfolio' }));
    expect(await screen.findAllByTestId('holding-row')).toHaveLength(5);
    // 0.15 BTC·100k + 2.4 ETH·4k + 30 SOL·200 + 120 LINK·20 + 2500 ADA·0.5
    expect(await summary().findByText('$34,250.00')).toBeInTheDocument();
  });

  it('shows value and profit from live prices', async () => {
    mockCoinGecko();
    setup([btc]);
    expect(await summary().findByText('$50,000.00')).toBeInTheDocument();
    expect(summary().getByText('+$25,000.00')).toBeInTheDocument();
    expect(summary().getByText(/\+100\.00% vs cost/)).toBeInTheDocument();
  });

  it('adds a coin through search and saves it to localStorage', async () => {
    mockCoinGecko();
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Add your first coin' }));
    await user.type(screen.getByRole('combobox', { name: 'Coin' }), 'sol');
    await user.click(await screen.findByRole('option', { name: /Solana/ }));
    await user.type(screen.getByLabelText('Amount'), '10');
    await user.type(screen.getByLabelText('Buy price (per coin)'), '150');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const row = await screen.findByTestId('holding-row');
    expect(within(row).getByText('Solana')).toBeInTheDocument();
    expect(await within(row).findByText('+$500.00')).toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEY)).toContain('"coinId":"solana"');
  });

  it('picks a search result with the keyboard and validates the amount', async () => {
    mockCoinGecko();
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: '+ Add coin' }));
    await user.type(screen.getByRole('combobox', { name: 'Coin' }), 'bit');
    await screen.findByRole('option', { name: /Bitcoin/ });
    await user.keyboard('{Enter}');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Amount must be a number greater than 0');
  });

  it('removes a coin and brings it back with undo', async () => {
    mockCoinGecko();
    const { user } = setup([btc]);
    await user.click(screen.getByRole('button', { name: 'Remove Bitcoin' }));
    expect(screen.getByText('Your portfolio is empty')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByTestId('holding-row')).toBeInTheDocument();
  });

  it('edits the amount of a holding', async () => {
    mockCoinGecko();
    const { user } = setup([btc]);
    await user.click(screen.getByRole('button', { name: 'Edit Bitcoin' }));
    const amount = screen.getByLabelText('Amount');
    await user.clear(amount);
    await user.type(amount, '1');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await summary().findByText('$100,000.00')).toBeInTheDocument();
  });

  it('switches the display currency', async () => {
    mockCoinGecko();
    const { user } = setup([btc]);
    await summary().findByText('$50,000.00');
    await user.selectOptions(screen.getByLabelText('Display currency'), 'eur');
    expect(await summary().findByText('€45,000.00')).toBeInTheDocument();
  });

  it('shows an error with a retry button when prices fail', async () => {
    mockCoinGecko({ marketsStatus: 429 });
    setup([btc]);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/rate limit/));
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
