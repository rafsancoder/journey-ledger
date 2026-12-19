import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { LandingPage } from './LandingPage';
import { existsSync } from 'node:fs';
import { CHECKS, DEMO, GALLERY, LINKS } from './media';

beforeEach(() => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  window.HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
});
afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('welcome page', () => {
  it('shows the promise and real destinations before any media loads', () => {
    render(<LandingPage />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Turn every user journey into evidence.',
    );
    const open = screen.getAllByRole('link', { name: 'Open app' });
    expect(open.length).toBeGreaterThan(0);
    for (const link of open) expect(link.getAttribute('href')).toBe('#/');
    expect(
      screen.getAllByRole('link', { name: /Documentation|setup guide/ }).length,
    ).toBeGreaterThan(0);
    // No video element and no download of the video until someone asks for it.
    expect(document.querySelector('video')).toBeNull();
  });

  it('Watch demo reveals the real video with controls and keeps the URL hash', () => {
    window.location.hash = '#/welcome';
    render(<LandingPage />);
    fireEvent.click(screen.getByRole('link', { name: 'Watch demo' }));
    const video = document.querySelector('video');
    expect(video).not.toBeNull();
    expect(video?.getAttribute('src')).toBe(DEMO.src);
    expect(video?.hasAttribute('controls')).toBe(true);
    expect(video?.hasAttribute('autoplay')).toBe(false);
    expect(window.location.hash).toBe('#/welcome');
  });

  it('falls back to a download link and the written walkthrough if playback fails', () => {
    render(<LandingPage />);
    fireEvent.click(screen.getByRole('button', { name: /Play the demo video/ }));
    const video = document.querySelector('video');
    expect(video).not.toBeNull();
    fireEvent.error(video as HTMLVideoElement);
    expect(screen.getByText('The video could not be played here.')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Download the video' }).getAttribute('href'),
    ).toBe(DEMO.src);
    expect(screen.getByText('Read the walkthrough')).toBeTruthy();
  });

  it('has a pause control for the decorative motion', () => {
    render(<LandingPage />);
    const pause = screen.getByRole('button', { name: 'Pause motion' });
    fireEvent.click(pause);
    expect(
      screen.getByRole('button', { name: 'Resume motion' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('is served at #/welcome while every other hash is still the application', () => {
    window.location.hash = '#/welcome';
    const welcome = render(<App />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(
      /Turn every user journey/,
    );
    welcome.unmount();
    window.location.hash = '#/projects';
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Projects');
  });
});

describe('public site copy', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('links to the public code and setup guide, never to the app, when built for the public site', () => {
    vi.stubEnv('VITE_PUBLIC_SITE', 'true');
    render(<LandingPage />);
    expect(screen.queryByText('Open app')).toBeNull();
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '');
    // In-page links, full-size gallery images, and exactly the public repository and its guide.
    expect(
      hrefs.every(
        (h) =>
          h === '#/welcome' ||
          h === '#/get-started' ||
          h.startsWith('/media/gallery/') ||
          h === LINKS.repository ||
          h === LINKS.docs ||
          h === LINKS.zip,
      ),
    ).toBe(true);
    expect(hrefs).toContain(LINKS.repository);
    expect(screen.getByText(/git clone/)).toBeTruthy();
    expect(screen.getByText(/npm run quickstart/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Play the demo video/ })).toBeTruthy();
  });
});

describe('screenshot gallery', () => {
  it('shows four real captures with descriptions, lazy loading and a full-size link', () => {
    render(<LandingPage />);
    const images = screen
      .getAllByRole('img')
      .filter((img) => (img.getAttribute('src') ?? '').startsWith('/media/gallery/'));
    expect(images).toHaveLength(4);
    for (const img of images) {
      expect(img.getAttribute('alt')?.length ?? 0).toBeGreaterThan(30);
      expect(img.getAttribute('loading')).toBe('lazy');
    }
    expect(
      screen.getByRole('link', { name: /Open the Overview screenshot/ }),
    ).toBeTruthy();
  });

  it('only lists files that exist in public/', () => {
    for (const shot of GALLERY) {
      expect(existsSync(`public${shot.src}`), shot.src).toBe(true);
    }
  });
});

describe('what it checks', () => {
  it('lists four results, each with what it does not say', () => {
    render(<LandingPage />);
    for (const c of CHECKS) expect(screen.getByText(c.title)).toBeTruthy();
    expect(screen.getAllByText(/It does not say:/)).toHaveLength(4);
  });
});
