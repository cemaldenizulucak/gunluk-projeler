import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.className = '';
  vi.restoreAllMocks();
});

// jsdom has no layout, so everything gets a fixed size.
Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, value: 1000 });
Object.defineProperty(Element.prototype, 'clientHeight', { configurable: true, value: 600 });
globalThis.ResizeObserver = class {
  constructor(private readonly callback: ResizeObserverCallback) {}
  observe() {
    this.callback([], this);
  }
  unobserve() {}
  disconnect() {}
};
