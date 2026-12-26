import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.className = '';
  vi.restoreAllMocks();
});

// jsdom has no layout and no canvas. The app gets a fixed size, and text widths fall back to an estimate.
HTMLCanvasElement.prototype.getContext = (() => null) as HTMLCanvasElement['getContext'];
Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, value: 1000 });
Object.defineProperty(Element.prototype, 'clientHeight', { configurable: true, value: 700 });
globalThis.ResizeObserver = class {
  constructor(private readonly callback: ResizeObserverCallback) {}
  observe() {
    this.callback([], this);
  }
  unobserve() {}
  disconnect() {}
};
