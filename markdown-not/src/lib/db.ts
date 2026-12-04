import Dexie, { type EntityTable } from 'dexie';
import { createNote, extractTags, WELCOME_NOTE, type Note } from './notes';

/** IndexedDB through Dexie. `*tags` is a multi-entry index, so tag lookups are indexed. */
export class NotesDB extends Dexie {
  notes!: EntityTable<Note, 'id'>;

  constructor(name = 'margin-notes') {
    super(name);
    this.version(1).stores({ notes: 'id, updatedAt, pinned, *tags' });
  }
}

export const db = new NotesDB();

const SEEDED_KEY = 'margin-notes:seeded';

/** Adds the welcome note once, on the very first visit. */
export async function seedIfFirstRun(database: NotesDB = db): Promise<void> {
  if (localStorage.getItem(SEEDED_KEY)) return;
  localStorage.setItem(SEEDED_KEY, '1');
  if ((await database.notes.count()) === 0) {
    await database.notes.add({ ...createNote(WELCOME_NOTE), pinned: true });
  }
}

export async function addNote(body = '', database: NotesDB = db): Promise<Note> {
  const note = createNote(body);
  await database.notes.add(note);
  return note;
}

export async function saveBody(id: string, body: string, database: NotesDB = db): Promise<void> {
  await database.notes.update(id, { body, tags: extractTags(body), updatedAt: Date.now() });
}

export async function setPinned(id: string, pinned: boolean, database: NotesDB = db): Promise<void> {
  await database.notes.update(id, { pinned });
}

export async function removeNote(id: string, database: NotesDB = db): Promise<Note | undefined> {
  return database.transaction('rw', database.notes, async () => {
    const note = await database.notes.get(id);
    await database.notes.delete(id);
    return note;
  });
}

/** Puts notes back exactly as they were (undo / import). */
export async function putNotes(notes: Note[], database: NotesDB = db): Promise<void> {
  await database.notes.bulkPut(notes);
}

export async function allNotes(database: NotesDB = db): Promise<Note[]> {
  return database.notes.toArray();
}
