/** Database files go to IndexedDB (localStorage is too small and text-only); small settings go to localStorage. */
export interface FileStore {
  load(key: string): Promise<Uint8Array | null>;
  save(key: string, bytes: Uint8Array): Promise<void>;
  remove(key: string): Promise<void>;
}

const STORE = 'files';

export function indexedDbStore(name = 'rowlight'): FileStore {
  let connection: Promise<IDBDatabase> | null = null;
  const connect = () =>
    (connection ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        connection = null;
        reject(request.error ?? new Error('Storage is not available.'));
      };
    }));
  const transact = async <T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const transaction = (await connect()).transaction(STORE, mode);
    const request = action(transaction.objectStore(STORE));
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new Error('Storage is full.'));
    });
  };
  return {
    load: async (key) => {
      const value: unknown = await transact('readonly', (store) => store.get(key));
      return value instanceof Uint8Array ? value : null;
    },
    save: async (key, bytes) => void (await transact('readwrite', (store) => store.put(bytes, key))),
    remove: async (key) => void (await transact('readwrite', (store) => store.delete(key))),
  };
}

export function memoryStore(): FileStore {
  const files = new Map<string, Uint8Array>();
  return {
    load: async (key) => files.get(key) ?? null,
    save: async (key, bytes) => void files.set(key, bytes),
    remove: async (key) => void files.delete(key),
  };
}

export function readSetting<T>(key: string, parse: (value: unknown) => T | undefined, fallback: T): T {
  try {
    const raw = localStorage.getItem(`rowlight:${key}`);
    return raw === null ? fallback : (parse(JSON.parse(raw)) ?? fallback);
  } catch {
    return fallback;
  }
}

export function writeSetting(key: string, value: unknown): void {
  try {
    localStorage.setItem(`rowlight:${key}`, JSON.stringify(value));
  } catch {
    // Private mode or full storage: the app still works, it just forgets this setting.
  }
}
