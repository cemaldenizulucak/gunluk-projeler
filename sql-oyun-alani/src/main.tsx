import { createRoot } from 'react-dom/client';
import App from './App';
import { WorkerClient } from './engine/client';
import './index.css';
import { indexedDbStore } from './lib/storage';
import { createAppStore } from './state/store';

const client = new WorkerClient(() => new Worker(new URL('./engine/worker.ts', import.meta.url), { type: 'module' }));
const store = createAppStore(client, indexedDbStore());

createRoot(document.getElementById('root')!).render(<App store={store} client={client} />);
