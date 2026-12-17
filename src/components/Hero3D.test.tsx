import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Hero3D } from './Hero3D';

describe('Hero3D', () => {
  it('always shows its text, and draws no scene where WebGL is not available (jsdom)', () => {
    render(<Hero3D />);
    expect(
      screen.getByRole('heading', { name: 'Run it. Compare it. Keep the evidence.' }),
    ).toBeTruthy();
    expect(document.querySelector('canvas')).toBeNull();
  });
});
