import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SiteApp } from './SiteApp';
import { resolvePage, SITE_PAGES } from './pages';

beforeEach(() => {
  window.scrollTo = () => undefined;
  window.location.hash = '';
});
afterEach(() => {
  window.location.hash = '';
  vi.unstubAllEnvs();
});

describe('resolvePage', () => {
  it('maps hashes to pages and falls back to home', () => {
    expect(resolvePage('').id).toBe('home');
    expect(resolvePage('#/').id).toBe('home');
    expect(resolvePage('#/welcome').id).toBe('home');
    expect(resolvePage('#/product').id).toBe('product');
    expect(resolvePage('#/product/').id).toBe('product');
    expect(resolvePage('#/demo').id).toBe('home');
    expect(resolvePage('#/how-it-works').id).toBe('how');
    expect(resolvePage('#/security').id).toBe('security');
    expect(resolvePage('#/nonsense').id).toBe('home');
  });
});

describe('SiteApp', () => {
  it('shows the home page with the shared menu and footer', () => {
    render(<SiteApp />);
    const nav = screen.getByRole('navigation', { name: 'Pages' });
    expect(within(nav).getAllByRole('link')).toHaveLength(SITE_PAGES.length);
    expect(
      within(nav).getByRole('link', { name: 'Home' }).getAttribute('aria-current'),
    ).toBe('page');
    expect(screen.getByRole('navigation', { name: 'Footer pages' })).toBeTruthy();
    // one h1, from the home page, and only one banner/contentinfo
    expect(screen.getAllByRole('banner')).toHaveLength(1);
    expect(screen.getAllByRole('contentinfo')).toHaveLength(1);
  });

  it('switches to the product page on hash change and sets the title', async () => {
    render(<SiteApp />);
    await act(async () => {
      window.location.hash = '#/product';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(
      /Everything a journey leaves behind/,
    );
    expect(document.title).toMatch(/^Product/);
    const nav = screen.getByRole('navigation', { name: 'Pages' });
    expect(
      within(nav).getByRole('link', { name: 'Product' }).getAttribute('aria-current'),
    ).toBe('page');
  });

  it('states limits next to every capability and links nowhere outside the site', async () => {
    window.location.hash = '#/product';
    render(<SiteApp />);
    expect(screen.getAllByText(/^Limit:/).length).toBeGreaterThanOrEqual(6);
    for (const a of screen.getAllByRole('link')) {
      const href = a.getAttribute('href') ?? '';
      expect(href.startsWith('#') || href.startsWith('/media/gallery/'), href).toBe(true);
    }
  });
});

describe('every page', () => {
  it.each(SITE_PAGES.map((p) => [p.id, p.hash] as const))(
    '%s has one h1, only site links and no local address',
    async (_id, hash) => {
      vi.stubEnv('VITE_PUBLIC_SITE', 'true');
      window.location.hash = hash;
      const { container } = render(<SiteApp />);
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      for (const a of screen.getAllByRole('link')) {
        const href = a.getAttribute('href') ?? '';
        expect(href.startsWith('#') || href.startsWith('/media/gallery/'), href).toBe(
          true,
        );
      }
      const text = container.textContent ?? '';
      expect(text).not.toMatch(/127\.0\.0\.1|localhost:(?!4180)\d|rafsancoder|@gmail/);
      for (const img of container.querySelectorAll('img')) {
        expect(img.getAttribute('alt')?.length ?? 0).toBeGreaterThan(10);
      }
    },
  );
});
