import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SeverityBadge } from './SeverityBadge';
import { StatusBadge } from './StatusBadge';
import { SummaryCard } from './SummaryCard';

describe('StatusBadge', () => {
  it.each([
    ['passed', 'Passed'],
    ['failed', 'Failed'],
    ['not-run', 'Not run'],
  ] as const)(
    'shows the text label for %s (status is not colour alone)',
    (status, label) => {
      render(<StatusBadge status={status} />);
      expect(screen.getByText(label)).toBeTruthy();
    },
  );

  it('hides its decorative icon from assistive technology', () => {
    const { container } = render(<StatusBadge status="passed" />);
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('SeverityBadge', () => {
  it.each([
    ['critical', 'Critical'],
    ['serious', 'Serious'],
    ['moderate', 'Moderate'],
    ['minor', 'Minor'],
  ] as const)('spells out %s', (severity, label) => {
    render(<SeverityBadge severity={severity} />);
    expect(screen.getByText(label)).toBeTruthy();
  });
});

describe('SummaryCard', () => {
  it('pairs the label (dt) with its value and caption (dd)', () => {
    render(
      <dl>
        <SummaryCard
          label="Failed journeys"
          value={2}
          caption="of 8 journeys"
          icon="close"
        />
      </dl>,
    );
    const term = screen.getByText('Failed journeys');
    expect(term.tagName).toBe('DT');
    const description = term.closest('div')?.parentElement?.querySelector('dd');
    expect(description?.textContent).toContain('2');
    expect(description?.textContent).toContain('of 8 journeys');
  });
});
