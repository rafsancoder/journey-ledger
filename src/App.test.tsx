import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

// Smoke test: proves the React + TypeScript + jsdom + Vitest toolchain works end to end.
// It deliberately asserts nothing about product features, because none exist yet.
describe('App', () => {
  it('renders the product heading', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('JourneyLedger');
  });
});
