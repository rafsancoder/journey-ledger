import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { ROUTES } from './app/routes';
import { goTo, settle } from './test/helpers';
import { startTestApi, type TestApi } from './test/apiHarness';

const mainNav = () => screen.getByRole('navigation', { name: 'Main' });

let api: TestApi;
beforeEach(async () => {
  api = await startTestApi();
});
afterEach(async () => {
  await settle();
  await api.dispose();
});

describe('App shell', () => {
  it('renders one h1, a skip link and an honest first-run welcome when nothing is saved', async () => {
    render(<App />);
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]?.textContent).toBe('Overview');
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeTruthy();
    expect(document.title).toBe('Overview · JourneyLedger');
    expect(await screen.findByText('Welcome to JourneyLedger')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Create your first project' })).toBeTruthy();
  });

  it('shows the seven navigation links (Settings is reachable but not listed) and marks only the current one', () => {
    render(<App />);
    const links = within(mainNav()).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(
      ROUTES.filter((r) => r.nav !== false).map((r) => r.label),
    );
    const current = links.filter((l) => l.getAttribute('aria-current') === 'page');
    expect(current.map((l) => l.textContent)).toEqual(['Overview']);
  });

  it('every nav link leads to a real page, never a broken one', async () => {
    render(<App />);
    for (const route of ROUTES) {
      goTo(`#${route.path}`);
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(route.title);
      expect(screen.queryByText('This page does not exist')).toBeNull();
      if (route.nav !== false) {
        const link = within(mainNav()).getByRole('link', { name: route.label });
        expect(link.getAttribute('aria-current')).toBe('page');
      } else {
        expect(within(mainNav()).queryByRole('link', { name: route.label })).toBeNull();
      }
      await settle();
    }
  });

  it('keeps the parent section highlighted on its create and edit pages', async () => {
    render(<App />);
    goTo('#/projects/new');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('New project');
    expect(
      within(mainNav())
        .getByRole('link', { name: 'Projects' })
        .getAttribute('aria-current'),
    ).toBe('page');
    await settle();
  });

  it('shows an honest placeholder, with a working link home, for sections not built yet', () => {
    render(<App />);
    goTo('#/settings'); // Reports became real on Day 8; Settings is the section still not built
    expect(screen.getByText(/Settings is not available yet/)).toBeTruthy();
    expect(screen.getByText(/older links still work/)).toBeTruthy();
    expect(screen.getByText(/Not yet scheduled in the roadmap/)).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Back to Overview' }).getAttribute('href'),
    ).toBe('#/');
  });

  it('shows a not-found page for an unknown address', () => {
    render(<App />);
    goTo('#/does-not-exist');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Page not found');
    expect(screen.getByRole('link', { name: 'Go to Overview' })).toBeTruthy();
  });

  it('moves focus to the page heading after navigation, but not on first load', async () => {
    render(<App />);
    expect(document.activeElement).toBe(document.body);
    goTo('#/projects');
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
    await settle();
  });
});

describe('Local service unavailable', () => {
  it('shows a clear error with a retry instead of an empty list', async () => {
    await api.stop();
    render(<App />);
    goTo('#/projects');
    expect(await screen.findByText('Could not load projects')).toBeTruthy();
    expect(screen.getByText(/Cannot reach the JourneyLedger local service/)).toBeTruthy();
    expect(screen.queryByText('No projects yet')).toBeNull();

    await api.restart();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No projects yet')).toBeTruthy();
  });
});

describe('Mobile navigation drawer', () => {
  it('opens, makes the page behind it inert, and closes with Escape returning focus', () => {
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

  it('closes when a navigation link is chosen and lands on the new page', async () => {
    render(<App />);
    const menu = screen.getByRole('button', { name: 'Open navigation menu' });
    fireEvent.click(menu);
    fireEvent.click(within(mainNav()).getByRole('link', { name: 'Reports' }));
    goTo('#/reports');
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
    await settle();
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
