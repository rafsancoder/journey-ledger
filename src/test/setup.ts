import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest globals are off, so Testing Library cannot register its own cleanup.
// Server tests run in the Node environment, where there is no DOM to reset.
afterEach(() => {
  if (typeof window === 'undefined') return;
  cleanup();
  window.location.hash = '';
  document.title = '';
});
