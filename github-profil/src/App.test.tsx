import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { makeQueryClient, routes } from './App';
import { json, fakeGitHub } from './test/fixtures';

function renderApp(path = '/', overrides?: Parameters<typeof fakeGitHub>[0]) {
  const fetchMock = vi.fn(fakeGitHub(overrides));
  vi.stubGlobal('fetch', fetchMock);
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const client = makeQueryClient();
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retry: false } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, fetchMock, user: userEvent.setup() };
}

describe('GitHub Profile Viewer', () => {
  it('searches a user from the home page and shows their profile', async () => {
    const { user, router } = renderApp('/');
    await user.type(screen.getByRole('textbox', { name: /github username/i }), '@ada-dev');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/u/ada-dev'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Ada Example' })).toBeInTheDocument();
    expect(screen.getByText('Builds small, fast web apps.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ada.example.com' })).toHaveAttribute('href', 'https://ada.example.com/');
    expect(await screen.findByText('Total stars')).toBeInTheDocument();
    expect(screen.getByText('167')).toBeInTheDocument();
  });

  it('validates the username before calling the API', async () => {
    const { user, fetchMock, router } = renderApp('/');
    await user.type(screen.getByRole('textbox', { name: /github username/i }), 'bad name');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/letters, numbers and single hyphens/i);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/');
  });

  it('lists repos, hides forks by default and filters by text', async () => {
    const { user } = renderApp('/u/ada-dev');
    const list = await screen.findByRole('region', { name: /repositories/i });
    expect(within(list).getAllByRole('article')).toHaveLength(4);
    expect(within(list).queryByRole('link', { name: 'react' })).not.toBeInTheDocument();

    await user.click(within(list).getByRole('checkbox', { name: 'Include forks' }));
    expect(within(list).getAllByRole('article')).toHaveLength(5);

    await user.type(within(list).getByRole('searchbox'), 'graph');
    expect(within(list).getAllByRole('article')).toHaveLength(1);
    expect(within(list).getByRole('link', { name: 'pathfinder' })).toBeInTheDocument();
  });

  it('shows an empty state and clears filters', async () => {
    const { user } = renderApp('/u/ada-dev?q=zzz');
    const list = await screen.findByRole('region', { name: /repositories/i });
    expect(within(list).getByText(/no repositories match/i)).toBeInTheDocument();
    await user.click(within(list).getByRole('button', { name: 'Clear filters' }));
    expect(within(list).getAllByRole('article')).toHaveLength(4);
  });

  it('filters the list when a language in the chart is clicked', async () => {
    Element.prototype.scrollIntoView = vi.fn();
    const { user, router } = renderApp('/u/ada-dev');
    const langs = await screen.findByRole('list', { name: 'Language breakdown' });
    await user.click(within(langs).getByRole('button', { name: /python/i }));
    expect(router.state.location.search).toBe('?lang=Python');
    const list = screen.getByRole('region', { name: /repositories/i });
    expect(within(list).getAllByRole('article')).toHaveLength(1);
    expect(within(list).getByRole('combobox', { name: 'Language' })).toHaveValue('Python');
  });

  it('shows most-starred repos without forks', async () => {
    renderApp('/u/ada-dev');
    const top = await screen.findByRole('region', { name: 'Most starred' });
    expect(within(top).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('kanban'),
      expect.stringContaining('pathfinder'),
      expect.stringContaining('scraper'),
    ]);
  });

  it('explains when a user does not exist', async () => {
    renderApp('/u/nobody-here');
    expect(await screen.findByRole('heading', { name: 'User not found' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('@nobody-here');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('explains the rate limit and offers a retry', async () => {
    renderApp('/u/ada-dev', {
      '/users/ada-dev': () => json({ message: 'API rate limit exceeded' }, 403, { 'x-ratelimit-remaining': '0' }),
    });
    expect(await screen.findByRole('heading', { name: 'Rate limit reached' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('remembers recent searches on the home page', async () => {
    const { user } = renderApp('/u/ada-dev');
    await screen.findByRole('heading', { level: 1, name: 'Ada Example' });
    await user.click(screen.getByRole('link', { name: /profile viewer/i }));
    const recent = await screen.findByRole('link', { name: '@ada-dev' });
    expect(recent).toHaveAttribute('href', '/u/ada-dev');
    await user.click(screen.getByRole('button', { name: /remove ada-dev/i }));
    expect(screen.queryByRole('link', { name: '@ada-dev' })).not.toBeInTheDocument();
  });

  it('focuses search with the "/" key', async () => {
    const { user } = renderApp('/');
    await user.keyboard('/');
    expect(screen.getByRole('textbox', { name: /github username/i })).toHaveFocus();
  });

  it('shows a not-found page for unknown routes', async () => {
    renderApp('/nope');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });

  it('switches between light and dark theme', async () => {
    const { user } = renderApp('/');
    const btn = screen.getByRole('button', { name: /switch to dark theme/i });
    await user.click(btn);
    await waitFor(() => expect(document.documentElement).toHaveClass('dark'));
    expect(localStorage.getItem('gh-profile:theme')).toBe('dark');
  });
});
