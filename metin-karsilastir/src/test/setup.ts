import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.className = '';
  vi.restoreAllMocks();
});

// jsdom has no layout. The scrolling area gets a size and every row in it is one line high.
Object.defineProperty(Element.prototype, 'clientHeight', { configurable: true, value: 2000 });
Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, value: 1000 });
Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 22 });
Element.prototype.scrollTo = () => undefined;
window.matchMedia = ((query: string) => ({
  matches: true, media: query, addEventListener() {}, removeEventListener() {},
})) as unknown as typeof window.matchMedia;
HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
