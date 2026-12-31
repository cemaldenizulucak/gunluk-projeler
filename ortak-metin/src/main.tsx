import '@fontsource-variable/literata/wght.css';
import '@fontsource-variable/schibsted-grotesk/wght.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { GuestApp } from './GuestApp';
import './index.css';
import { openBrowserBus } from './net/bus';
import { newGuest } from './net/guest';
import { Room } from './net/room';

/** Only one window may save the document. A second one becomes a guest instead of overwriting it. */
function isMainWindow(): Promise<boolean> {
  if (location.hash === '#guest') return Promise.resolve(false);
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    void navigator.locks.request('meanwhile', { ifAvailable: true }, (lock) => {
      resolve(lock !== null);
      // Held until the window closes.
      return lock ? new Promise(() => {}) : undefined;
    });
  });
}

function storage() {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

const root = createRoot(document.getElementById('root')!);
if (await isMainWindow()) {
  const room = new Room(openBrowserBus, storage());
  addEventListener('pagehide', room.save);
  root.render(<App room={room} />);
} else {
  const guest = newGuest(openBrowserBus);
  addEventListener('pagehide', () => guest.close());
  root.render(<GuestApp peer={guest} />);
}
