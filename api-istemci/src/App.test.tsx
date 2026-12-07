import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from './App';

const jsonResponse = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

function setup(fetchImpl: typeof fetch = vi.fn(async () => jsonResponse([{ id: 1, title: 'Buy milk' }]))) {
  const user = userEvent.setup();
  const utils = render(<App fetchImpl={fetchImpl} />);
  return { user, fetchImpl: fetchImpl as ReturnType<typeof vi.fn>, ...utils };
}

const urlInput = () => screen.getByRole('textbox', { name: 'URL' });

async function setUrl(user: ReturnType<typeof userEvent.setup>, url: string) {
  await user.clear(urlInput());
  await user.click(urlInput());
  await user.paste(url);
}

describe('Pingbox', () => {
  it('sends the default request with variables filled in and shows the response', async () => {
    const { user, fetchImpl } = setup();
    await user.click(screen.getByRole('button', { name: /^send/i }));

    expect(await screen.findByText('200 OK')).toBeInTheDocument();
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://jsonplaceholder.typicode.com/todos?_limit=5&completed=false',
      expect.objectContaining({ method: 'GET' }),
    );
    const body = screen.getByLabelText('Response body');
    expect(body).toHaveTextContent('"title": "Buy milk"');
    expect(within(body).getByText('"title"')).toHaveClass('tok-key');

    // The request is saved in history, which survives a reload.
    await user.click(screen.getByRole('tab', { name: /history/i }));
    expect(screen.getByRole('button', { name: /^GET ?\{\{baseUrl\}\}\/todos/ })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('pingbox:history')!)).toHaveLength(1);
  });

  it('keeps the URL and the params table in sync', async () => {
    const { user } = setup();
    await setUrl(user, 'https://api.test/search?q=red+shoes&page=2');
    expect(screen.getByRole('textbox', { name: 'Param 1 value' })).toHaveValue('red shoes');
    expect(screen.getByRole('textbox', { name: 'Param 2 name' })).toHaveValue('page');

    await user.click(screen.getByRole('checkbox', { name: 'Use param 2' }));
    expect(urlInput()).toHaveValue('https://api.test/search?q=red%20shoes');

    await user.click(screen.getByRole('button', { name: '+ Add param' }));
    await user.type(screen.getByRole('textbox', { name: 'Param 3 name' }), 'sort');
    expect(urlInput()).toHaveValue('https://api.test/search?q=red%20shoes&sort=');
  });

  it('blocks invalid JSON, opens the Body tab and sends nothing', async () => {
    const { user, fetchImpl } = setup();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Method' }), 'POST');
    await user.click(screen.getByRole('tab', { name: /body/i }));
    await user.click(screen.getByRole('radio', { name: 'JSON' }));
    await user.click(screen.getByRole('textbox', { name: 'Request body' }));
    await user.paste('{"name": }');
    await user.click(screen.getByRole('tab', { name: /params/i }));
    await user.click(screen.getByRole('button', { name: /^send/i }));

    expect(await screen.findByText(/Invalid JSON/)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /body/i })).toHaveAttribute('aria-selected', 'true');
    expect(fetchImpl).not.toHaveBeenCalled();

    await user.clear(screen.getByRole('textbox', { name: 'Request body' }));
    await user.paste('{"name": "pen"}');
    await user.keyboard('{Control>}{Enter}{/Control}');
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));
    const [, init] = fetchImpl.mock.calls[0]!;
    expect(init).toMatchObject({ method: 'POST', body: '{"name": "pen"}' });
    expect(init.headers).toContainEqual(['Content-Type', 'application/json']);
  });

  it('names unknown variables and accepts them once they are added', async () => {
    const { user, fetchImpl } = setup();
    await setUrl(user, '{{api}}/users');
    await user.click(screen.getByRole('button', { name: /^send/i }));
    expect(await screen.findByText(/Unknown variable \{\{api\}\}/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /variables/i }));
    await user.click(screen.getByRole('button', { name: '+ Add variable' }));
    await user.type(screen.getByRole('textbox', { name: 'Variable 2 name' }), 'api');
    await user.type(screen.getByRole('textbox', { name: 'Variable 2 value' }), 'https://api.test');
    await user.click(screen.getByRole('button', { name: /^send/i }));
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledWith('https://api.test/users', expect.anything()));
  });

  it('explains network errors', async () => {
    const { user } = setup(vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    await user.click(screen.getByRole('button', { name: /^send/i }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Could not reach the server');
    expect(alert).toHaveTextContent('CORS');
  });

  it('imports a cURL command into the form and shows it back as code', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Import cURL' }));
    await user.click(screen.getByLabelText(/paste a curl command/i));
    await user.paste(`curl -X PUT 'https://api.test/items/7' -H 'Authorization: Bearer x' --data-raw '{"qty":2}'`);
    await user.click(screen.getByRole('button', { name: 'Import' }));

    expect(screen.getByRole('combobox', { name: 'Method' })).toHaveValue('PUT');
    expect(urlInput()).toHaveValue('https://api.test/items/7');
    await user.click(screen.getByRole('tab', { name: /code/i }));
    const code = screen.getByLabelText('Code snippet');
    expect(code).toHaveTextContent('curl -X PUT https://api.test/items/7');
    expect(code).toHaveTextContent("-H 'Authorization: Bearer x'");
  });

  it('loads a request from history and can clear it', async () => {
    const { user } = setup();
    await setUrl(user, 'https://api.test/a');
    await user.click(screen.getByRole('button', { name: /^send/i }));
    await screen.findByText('200 OK');
    await setUrl(user, 'https://api.test/b');

    await user.click(screen.getByRole('tab', { name: /history/i }));
    await user.click(screen.getByRole('button', { name: /^GET ?api\.test\/a/ }));
    expect(urlInput()).toHaveValue('https://api.test/a');

    await user.click(screen.getByRole('button', { name: 'Clear history' }));
    await user.click(screen.getByRole('button', { name: 'Delete all' }));
    expect(screen.getByText(/Requests you send appear here/)).toBeInTheDocument();
  });

  it('can cancel a slow request', async () => {
    const hanging: typeof fetch = (_u, init) =>
      new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
    const { user } = setup(hanging);
    await user.click(screen.getByRole('button', { name: /^send/i }));
    expect(await screen.findByText(/Waiting for response/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel request' }));
    expect(await screen.findByText('Request cancelled')).toBeInTheDocument();
    expect(localStorage.getItem('pingbox:history')).toBe('[]');
  });
});
