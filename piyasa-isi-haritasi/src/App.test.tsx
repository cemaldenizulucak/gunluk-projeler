import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { COINS } from './test/fixtures';

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
}

const ok = () => vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(COINS), { status: 200 }));

describe('App', () => {
  it('draws one tile per coin and hides stablecoins by default', async () => {
    ok();
    renderApp();
    expect(await screen.findByRole('button', { name: /^Bitcoin \(BTC\)/ })).toBeInTheDocument();
    const map = screen.getByRole('group', { name: /Heatmap of 5 coins/ });
    expect(map).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Tether/ })).not.toBeInTheDocument();
    expect(screen.getByText('Top gainer').parentElement).toHaveTextContent('SOL');
  });

  it('shows stablecoins when the filter is turned off and remembers it', async () => {
    ok();
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole('group', { name: /Heatmap of 5 coins/ });
    await user.click(screen.getByLabelText('Hide stablecoins'));
    expect(screen.getByRole('group', { name: /Heatmap of 6 coins/ })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('heatfield:settings')!).hideStable).toBe(false);
  });

  it('switches the colour period and size metric', async () => {
    ok();
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole('group', { name: /24h change/ });
    await user.click(screen.getByLabelText('7d'));
    await user.click(screen.getByLabelText('Market cap'));
    expect(screen.getByRole('group', { name: /sized by market cap, coloured by 7d change/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Solana \(SOL\), −4\.00% in 7d/ })).toBeInTheDocument();
  });

  it('opens details on click and closes them with Escape', async () => {
    ok();
    const user = userEvent.setup();
    renderApp();
    await user.click(await screen.findByRole('button', { name: /^Ethereum/ }));
    const panel = screen.getByRole('complementary', { name: 'Ethereum details' });
    expect(panel).toHaveTextContent('$4,000');
    expect(panel).toHaveTextContent('Rank #2');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('moves between tiles with arrow keys and opens one with Enter', async () => {
    ok();
    const user = userEvent.setup();
    renderApp();
    const btc = await screen.findByRole('button', { name: /^Bitcoin/ });
    expect(btc).toHaveAttribute('tabindex', '0');
    btc.focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).not.toBe(btc);
    expect(document.activeElement).toHaveAttribute('tabindex', '0');
    await user.keyboard('{Enter}');
    expect(screen.getByRole('complementary')).toBeInTheDocument();
  });

  it('search dims other tiles and Enter opens the first match', async () => {
    ok();
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole('group', { name: /Heatmap/ });
    await user.type(screen.getByLabelText('Find a coin'), 'doge');
    expect(screen.getByText(/1 match/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Bitcoin/ })).toHaveClass('opacity-20');
    await user.keyboard('{Enter}');
    expect(screen.getByRole('complementary', { name: 'Dogecoin details' })).toBeInTheDocument();
  });

  it('shows an error with retry when there is no data', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 429 }));
    const user = userEvent.setup();
    renderApp();
    expect(await screen.findByRole('alert')).toHaveTextContent('rate limit');
    spy.mockResolvedValueOnce(new Response(JSON.stringify(COINS), { status: 200 }));
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('group', { name: /Heatmap/ })).toBeInTheDocument();
  });

  it('starts from the saved snapshot and warns when the refresh fails', async () => {
    localStorage.setItem('heatfield:snapshot:usd', JSON.stringify({ currency: 'usd', savedAt: Date.now() - 10 * 60_000, coins: COINS }));
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
    renderApp();
    expect(screen.getByRole('button', { name: /^Bitcoin/ })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Could not refresh'));
  });
});
