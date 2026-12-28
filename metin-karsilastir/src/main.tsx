import '@fontsource-variable/instrument-sans/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import { createRoot } from 'react-dom/client';
import App from './App';
import { SAMPLES } from './data/samples';
import './index.css';
import { load } from './state/storage';
import { createAppStore } from './state/store';

const [before, after] = SAMPLES[0]!.make();
const start = load() ?? { old: before, new: after, options: { ignoreSpaces: false, ignoreCase: false }, choices: {} };
createRoot(document.getElementById('root')!).render(<App store={createAppStore(start)} />);
