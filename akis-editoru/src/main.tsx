import '@fontsource-variable/schibsted-grotesk/wght.css';
import { createRoot } from 'react-dom/client';
import App from './App';
import { EXAMPLES } from './data/examples';
import type { Flow } from './engine/graph';
import './index.css';
import { FONT } from './lib/measure';
import { loadFlow } from './lib/storage';
import { createFlowStore } from './state/store';

let saved: Flow | null = null;
let problem: string | null = null;
try {
  saved = loadFlow();
} catch {
  problem = 'Your saved flow could not be read, so an example was opened.';
}

const store = createFlowStore(saved ?? EXAMPLES[0]!.flow());
if (problem) store.getState().say(problem);

// Card texts are shortened by measuring them, so the font should be there first. After a second, go on without it.
const font = Promise.all([400, 650].map((weight) => document.fonts.load(`${weight} 13px ${FONT}`)));
await Promise.race([font.catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 1000))]);
createRoot(document.getElementById('root')!).render(<App store={store} />);
