import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from './App';
import { NotesDB } from './lib/db';
import { createNote } from './lib/notes';

let database: NotesDB;
let n = 0;

beforeEach(() => {
  database = new NotesDB(`test-${++n}`);
});
afterEach(async () => {
  await database.delete();
});

const list = () => screen.getByRole('navigation', { name: 'Notes' });

describe('App', () => {
  it('seeds a welcome note on the first visit and renders its Markdown', async () => {
    const user = userEvent.setup();
    render(<App database={database} />);
    await screen.findByRole('navigation', { name: 'Notes' });
    const item = await within(list()).findByRole('button', { name: /Welcome to Margin/ });
    await user.click(item);
    const preview = await screen.findByRole('region', { name: 'Preview' });
    expect(within(preview).getByRole('heading', { level: 1, name: /Welcome to Margin/ })).toBeInTheDocument();
    expect(within(preview).getByRole('table')).toBeInTheDocument();
    expect(await database.notes.count()).toBe(1);
  });

  it('creates a note, saves it to IndexedDB and shows it in the list', async () => {
    localStorage.setItem('margin-notes:seeded', '1');
    const user = userEvent.setup();
    render(<App database={database} />);
    await screen.findByText('No notes yet');
    await user.click(screen.getByRole('button', { name: /^New$/ }));
    const area = await screen.findByRole('textbox', { name: /Note text/ });
    await user.type(area, '# Shopping list{Enter}{Enter}- milk #home{Enter}eggs');

    expect(area).toHaveValue('# Shopping list\n\n- milk #home\n- eggs');
    await waitFor(async () => expect((await database.notes.toArray())[0]?.tags).toEqual(['home']));
    expect(await within(list()).findByRole('button', { name: /Shopping list/ })).toBeInTheDocument();
    expect(within(list()).getByRole('button', { name: /#home 1/ })).toBeInTheDocument();
  });

  it('searches by text and by tag, with an empty state', async () => {
    localStorage.setItem('margin-notes:seeded', '1');
    await database.notes.bulkAdd([createNote('# Trip to Izmir\npack #travel'), createNote('# Sprint notes\nreview #work'), createNote('# Recipe\nlentil soup')]);
    const user = userEvent.setup();
    render(<App database={database} />);
    await screen.findByRole('navigation', { name: 'Notes' });
    await within(list()).findByRole('button', { name: /Trip to Izmir/ });

    await user.click(within(list()).getByRole('button', { name: /#work 1/ }));
    expect(screen.getByRole('searchbox', { name: 'Search notes' })).toHaveValue('#work');
    expect(within(list()).getAllByRole('button', { name: /notes|Izmir|Recipe/ }).map((b) => b.textContent)).toEqual([expect.stringContaining('Sprint notes')]);

    const search = screen.getByRole('searchbox', { name: 'Search notes' });
    await user.clear(search);
    await user.type(search, 'lentil');
    expect(within(list()).getByRole('button', { name: /Recipe/ })).toBeInTheDocument();
    expect(within(list()).queryByRole('button', { name: /Izmir/ })).not.toBeInTheDocument();

    await user.type(search, 'xyz');
    expect(screen.getByText(/No notes match/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(within(list()).getAllByRole('button', { name: /Izmir|Sprint|Recipe/ })).toHaveLength(3);
  });

  it('formats with the toolbar and Ctrl+B, and toggles tasks from the preview', async () => {
    localStorage.setItem('margin-notes:seeded', '1');
    const note = createNote('- [ ] write tests');
    await database.notes.add(note);
    localStorage.setItem('margin-notes:selected', note.id);
    const user = userEvent.setup();
    render(<App database={database} />);

    const area = await screen.findByRole('textbox', { name: /Note text/ });
    const box = within(screen.getByRole('region', { name: 'Preview' })).getByRole('checkbox');
    await user.click(box);
    expect(area).toHaveValue('- [x] write tests');
    await waitFor(async () => expect((await database.notes.get(note.id))?.body).toBe('- [x] write tests'));

    (area as HTMLTextAreaElement).setSelectionRange(6, 11);
    await user.click(screen.getByRole('button', { name: 'Italic' }));
    expect(area).toHaveValue('- [x] _write_ tests');
    await user.keyboard('{Control>}b{/Control}');
    expect(area).toHaveValue('- [x] _**write**_ tests');
    expect(screen.getByText('1/1 tasks')).toBeInTheDocument();
  });

  it('deletes a note and restores it with undo', async () => {
    localStorage.setItem('margin-notes:seeded', '1');
    const note = createNote('# Keep me\ntext');
    await database.notes.add(note);
    localStorage.setItem('margin-notes:selected', note.id);
    const user = userEvent.setup();
    render(<App database={database} />);

    await user.click(await screen.findByRole('button', { name: 'Delete note' }));
    await waitFor(async () => expect(await database.notes.count()).toBe(0));
    expect(await screen.findByText(/Deleted “Keep me”/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await database.notes.get(note.id)).toBeTruthy());
    expect(await screen.findByRole('textbox', { name: /Note text/ })).toHaveValue('# Keep me\ntext');
  });

  it('pins a note to the top and switches to preview with Ctrl+E', async () => {
    localStorage.setItem('margin-notes:seeded', '1');
    const older = { ...createNote('# Older', 1000), id: 'older' };
    const newer = { ...createNote('# Newer', 2000), id: 'newer' };
    await database.notes.bulkAdd([older, newer]);
    localStorage.setItem('margin-notes:selected', 'older');
    localStorage.setItem('margin-notes:view', 'write');
    const user = userEvent.setup();
    render(<App database={database} />);

    await user.click(await screen.findByRole('button', { name: 'Pin note' }));
    await waitFor(() => {
      const titles = within(list()).getAllByRole('button', { name: /Older|Newer/ }).map((b) => b.textContent);
      expect(titles[0]).toContain('Older');
    });
    expect(screen.getByRole('button', { name: 'Unpin note' })).toHaveAttribute('aria-pressed', 'true');

    await user.keyboard('{Control>}e{/Control}');
    expect(screen.queryByRole('textbox', { name: /Note text/ })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Preview' })).toHaveAttribute('aria-checked', 'true');
  });

  it('imports Markdown files and backups, and reports invalid files', async () => {
    localStorage.setItem('margin-notes:seeded', '1');
    const user = userEvent.setup();
    render(<App database={database} />);
    await screen.findByText('No notes yet');
    const input = screen.getByTestId('import-input');

    const md = new File(['# From disk\nhello #imported'], 'disk.md', { type: 'text/markdown' });
    const backup = new File([JSON.stringify({ notes: [{ id: 'b1', body: '# Backup note' }, { nope: true }] })], 'backup.json', { type: 'application/json' });
    await user.upload(input, [md, backup]);
    expect(await screen.findByText('Imported 2 notes, skipped 1 invalid')).toBeInTheDocument();
    expect(await within(list()).findByRole('button', { name: /From disk/ })).toBeInTheDocument();
    expect(within(list()).getByRole('button', { name: /Backup note/ })).toBeInTheDocument();

    await user.upload(input, new File(['{not json'], 'broken.json', { type: 'application/json' }));
    expect(await screen.findByText(/Import failed: the file is not valid JSON/)).toBeInTheDocument();
  });

  it('never renders raw HTML or javascript: links from a note', async () => {
    localStorage.setItem('margin-notes:seeded', '1');
    const note = createNote('<img src=x onerror="alert(1)">\n\n[click](javascript:alert(1))');
    await database.notes.add(note);
    localStorage.setItem('margin-notes:selected', note.id);
    render(<App database={database} />);
    const preview = await screen.findByRole('region', { name: 'Preview' });
    expect(preview.querySelector('img')).toBeNull();
    expect(within(preview).getByText('click').getAttribute('href') ?? '').not.toMatch(/javascript/i);
  });
});
