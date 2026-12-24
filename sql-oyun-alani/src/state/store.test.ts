import { CHALLENGES } from '../data/challenges';
import { STARTERS } from '../data/starters';
import { CancelledError, type DbClient } from '../engine/types';
import { encodeShare } from '../lib/share';
import { memoryStore } from '../lib/storage';
import { directClient } from '../test/direct';
import { createAppStore } from './store';

async function setup(overrides: Partial<DbClient> = {}, hash = '') {
  const client = { ...directClient(), ...overrides };
  const files = memoryStore();
  const store = createAppStore(client, files);
  await store.getState().start(hash);
  const run = async (sql: string) => {
    store.getState().setDraft(sql);
    await store.getState().run({});
    return store.getState().output;
  };
  return { client, files, store, run, state: () => store.getState() };
}

it('saves changes and brings them back in a new session', async () => {
  const { files, run, state } = await setup();
  expect(state().modified).toBe(false);
  await run('DELETE FROM reviews');
  expect(state().modified).toBe(true);
  const next = createAppStore(directClient(), files);
  await next.getState().start('');
  expect(next.getState().schema.tables.find((t) => t.name === 'reviews')!.rowCount).toBe(0);
  await next.getState().resetDb();
  expect(next.getState().schema.tables.find((t) => t.name === 'reviews')!.rowCount).toBeGreaterThan(0);
  expect(await files.load('coffee')).toBeNull();
});

it('stop restores the last committed state, not the original', async () => {
  const direct = directClient();
  let reject: (error: Error) => void = () => undefined;
  let hang = false;
  const { run, state } = await setup({
    ...direct,
    run: (statements) => (hang ? new Promise((_, r) => (reject = r)) : direct.run(statements)),
    cancel: () => reject(new CancelledError()),
  });
  await run('DELETE FROM reviews');
  hang = true;
  const pending = run('SELECT forever');
  expect(state().status).toBe('running');
  state().stop();
  await pending;
  expect(state()).toMatchObject({ status: 'idle', modified: true, history: [{ status: 'stopped' }, { status: 'ok' }] });
  expect(state().schema.tables.find((t) => t.name === 'reviews')!.rowCount).toBe(0);
});

it('runs the statement at the cursor or the selected part, with positions in the full text', async () => {
  const { store, state } = await setup();
  store.getState().setDraft('SELECT 1; SELECT nope');
  await state().run({ cursor: 3 });
  expect(state().output).toMatchObject({ results: [{ rows: [[1]] }], error: null });
  await state().run({ selection: { from: 10, to: 21 } });
  expect(state().output).toMatchObject({ error: { from: 17, to: 21 } });
});

it('a shared link fills the editor but never runs, and keeps the old text in history', async () => {
  localStorage.setItem('rowlight:drafts', JSON.stringify({ bikes: 'SELECT my_work' }));
  const { state } = await setup({}, encodeShare('bikes', 'DROP TABLE trips'));
  expect(state()).toMatchObject({ db: 'bikes', output: null, drafts: { bikes: 'DROP TABLE trips' }, history: [{ status: 'draft', sql: 'SELECT my_work' }] });
  expect(state().schema.tables.some((t) => t.name === 'trips')).toBe(true);
});

it('asks before a file replaces My database', async () => {
  const { client, state, run, files } = await setup();
  await run('CREATE TABLE mine (a)');
  const bytes = await client.exportFile();
  await state().openFile(bytes, 'one.sqlite');
  expect(state()).toMatchObject({ db: 'own', pendingFile: null });
  await state().openFile(bytes, 'two.sqlite');
  expect(state().pendingFile?.name).toBe('two.sqlite');
  await state().answerPendingFile(false);
  expect(state().pendingFile).toBeNull();
  await state().openFile(new Uint8Array(4096).fill(65), 'broken.db', true);
  expect(state()).toMatchObject({ db: 'own', status: 'idle', notice: { tone: 'error' } });
  expect(await files.load('own')).toEqual(bytes);
});

it('falls back to the original when the saved copy is damaged', async () => {
  const files = memoryStore();
  await files.save('coffee', new Uint8Array(4096).fill(65));
  const store = createAppStore(directClient(), files);
  await store.getState().start('');
  expect(store.getState()).toMatchObject({ status: 'idle', notice: { tone: 'error' } });
  expect(store.getState().schema.tables.length).toBeGreaterThan(0);
});

it('reports an engine that does not start', async () => {
  const { state } = await setup({ open: () => Promise.reject(new Error('no wasm')) });
  expect(state()).toMatchObject({ status: 'failed', notice: { text: expect.stringContaining('no wasm') } });
});

it('choosing a task opens its database, and a correct answer is remembered', async () => {
  const { state } = await setup();
  const task = CHALLENGES.find((c) => c.db === 'bikes')!;
  await state().chooseChallenge(task);
  expect(state().db).toBe('bikes');
  state().setDraft('SELECT 1, 2, 3');
  await state().check(0);
  expect(state().solved).toEqual([]);
  state().setDraft(task.solution);
  await state().check(0);
  expect(state().solved).toEqual([task.id]);
  expect(createAppStore(directClient(), memoryStore()).getState().solved).toEqual([task.id]);
});

it('ignores damaged settings', () => {
  localStorage.setItem('rowlight:history', '[{"id":"x"},null]');
  localStorage.setItem('rowlight:drafts', '{"coffee":5}');
  const state = createAppStore(directClient(), memoryStore()).getState();
  expect(state.history).toEqual([]);
  expect(state.drafts.coffee).toBe(STARTERS.coffee);
});
