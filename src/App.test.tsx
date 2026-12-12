import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { ROUTES } from './app/routes';
import { demoFindings, demoJourneys, demoRuns } from './data/demoData';
import { summarise } from './data/summarise';

/** Navigate like a user would: change the hash and let the hashchange listener fire. */
function goTo(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

const mainNav = () => screen.getByRole('navigation', { name: 'Main' });

describe('App shell', () => {
  it('renders the overview by default with one h1 and a skip link', () => {
    render(<App />);
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]?.textContent).toBe('Overview');
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeTruthy();
    expect(document.title).toBe('Overview · JourneyLedger');
  });

  it('shows all eight navigation links and marks only the current one', () => {
    render(<App />);
    const links = within(mainNav()).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(ROUTES.map((r) => r.label));
    const current = links.filter((l) => l.getAttribute('aria-current') === 'page');
    expect(current.map((l) => l.textContent)).toEqual(['Overview']);
  });

  it('every nav link leads to a real page, never a broken one', () => {
    render(<App />);
    for (const route of ROUTES) {
      goTo(`#${route.path}`);
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(route.title);
      expect(screen.queryByText('This page does not exist')).toBeNull();
      const link = within(mainNav()).getByRole('link', { name: route.label });
      expect(link.getAttribute('aria-current')).toBe('page');
    }
  });

  it('shows an honest placeholder, with a working link home, for unbuilt sections', () => {
    render(<App />);
    goTo('#/runs');
    expect(screen.getByText(/planned for a later milestone/i)).toBeTruthy();
    expect(screen.getByText(/Day 4/)).toBeTruthy();
    const back = screen.getByRole('link', { name: 'Back to Overview' });
    expect(back.getAttribute('href')).toBe('#/');
  });

  it('shows a not-found page for an unknown address', () => {
    render(<App />);
    goTo('#/does-not-exist');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Page not found');
    expect(screen.getByRole('link', { name: 'Go to Overview' })).toBeTruthy();
  });

  it('moves focus to the page heading after navigation, but not on first load', () => {
    render(<App />);
    expect(document.activeElement).toBe(document.body);
    goTo('#/projects');
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
  });
});

describe('Mobile navigation drawer', () => {
  it('opens, traps the page behind it as inert, and closes with Escape returning focus', () => {
    render(<App />);
    const menu = screen.getByRole('button', { name: 'Open navigation menu' });
    expect(menu.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(menu);
    expect(menu.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('main').closest('[inert]')).not.toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Close navigation menu' }),
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('main').closest('[inert]')).toBeNull();
    expect(document.activeElement).toBe(menu);
  });

  it('closes when a navigation link is chosen and lands on the new page', () => {
    render(<App />);
    const menu = screen.getByRole('button', { name: 'Open navigation menu' });
    fireEvent.click(menu);
    const link = within(mainNav()).getByRole('link', { name: 'Reports' });
    fireEvent.click(link);
    goTo('#/reports');
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
  });

  it('closes with the close button', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close navigation menu' }));
    expect(
      screen
        .getByRole('button', { name: 'Open navigation menu' })
        .getAttribute('aria-expanded'),
    ).toBe('false');
  });
});

describe('Overview page', () => {
  it('labels everything as demonstration data', () => {
    render(<App />);
    expect(
      screen.getByText(/Everything on this page is demonstration data/),
    ).toBeTruthy();
    // Header indicator + one badge on each of the three panels.
    expect(screen.getAllByText('Demo data')).toHaveLength(1);
    expect(screen.getAllByText('Demonstration data')).toHaveLength(3);
  });

  it('shows summary cards whose values match the demo data', () => {
    render(<App />);
    const totals = summarise(demoJourneys, demoFindings);
    const expected: Record<string, number> = {
      'Total test journeys': totals.totalJourneys,
      'Passed journeys': totals.passedJourneys,
      'Failed journeys': totals.failedJourneys,
      'Accessibility findings': totals.accessibilityFindings,
    };
    for (const [label, value] of Object.entries(expected)) {
      const dt = screen.getByText(label);
      expect(dt.tagName).toBe('DT');
      const card = dt.parentElement?.parentElement;
      expect(card?.querySelector('dd')?.textContent).toContain(String(value));
    }
  });

  it('renders the recent runs table with headers, one row per run and text statuses', () => {
    render(<App />);
    const table = screen.getByRole('table');
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent);
    expect(headers).toEqual([
      'Test name',
      'Project',
      'Status',
      'Browser',
      'Executed',
      'Duration',
    ]);
    expect(within(table).getAllByRole('row')).toHaveLength(demoRuns.length + 1);
    expect(within(table).getAllByText('Failed').length).toBeGreaterThan(0);
    expect(within(table).getAllByText('Not run').length).toBeGreaterThan(0);
    expect(within(table).getAllByText('Passed').length).toBeGreaterThan(0);
  });

  it('makes the table scroll region keyboard-focusable and named', () => {
    render(<App />);
    const region = screen.getByRole('region', { name: /Recent test runs table/ });
    expect(region.getAttribute('tabindex')).toBe('0');
  });

  it('states plainly that visual changes and accessibility findings are not real', () => {
    render(<App />);
    expect(screen.getByText(/No screenshots were captured/)).toBeTruthy();
    expect(screen.getByText(/No accessibility scan has been run/)).toBeTruthy();
  });

  it('shows each example finding with title, severity, page and status', () => {
    render(<App />);
    const panel = screen.getByRole('region', { name: 'Accessibility overview' });
    for (const finding of demoFindings) {
      expect(within(panel).getByText(finding.title)).toBeTruthy();
      expect(within(panel).getAllByText(finding.page).length).toBeGreaterThan(0);
    }
    expect(within(panel).getAllByText('Severity')).toHaveLength(demoFindings.length);
  });

  it('has no interactive controls that do nothing: every button is a real menu control', () => {
    render(<App />);
    const buttons = screen
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label'));
    expect(buttons).toEqual(['Close navigation menu', 'Open navigation menu']);
  });
});
