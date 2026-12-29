import '@fontsource-variable/ibm-plex-sans/wght.css';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { start } from './state/schema';
import { createAppStore } from './state/store';

const { work, note } = start(location.hash);
// The strategy is in the store now. Without this, a reload would bring the link's version back over later edits.
if (location.hash) history.replaceState(null, '', location.pathname);
createRoot(document.getElementById('root')!).render(<App store={createAppStore(work, note)} />);
