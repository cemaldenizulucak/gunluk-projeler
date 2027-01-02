import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import { createRoot } from 'react-dom/client';
import App from './App';
import { EXAMPLES } from './data/examples';
import './index.css';
import { FileError, fromLink } from './lib/file';
import { load, type Saved } from './lib/storage';
import { createLatchStore } from './state/store';

let saved: Saved | null = null;
let problem: string | null = null;
try {
  const shared = await fromLink(location.hash);
  if (shared) {
    saved = { design: shared, levels: new Map() };
    // From now on the saved copy counts, so a reload does not bring back the original.
    history.replaceState(null, '', location.pathname);
  }
} catch (error) {
  problem = error instanceof FileError ? error.message : 'This link could not be opened.';
}
try {
  saved ??= load();
} catch {
  problem ??= 'Your saved circuit could not be read, so an example was opened.';
}

const [first] = EXAMPLES;
const store = createLatchStore(saved ?? { design: first!.design, levels: new Map() });
if (!saved) store.getState().openExample(first!);
if (problem) store.getState().say(problem);
createRoot(document.getElementById('root')!).render(<App store={store} />);
