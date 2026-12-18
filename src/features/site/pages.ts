import data from './pages.json';

/**
 * The pages of the public site (the list lives in pages.json so the site build can read it too).
 * A page is listed only when it exists, so the menu never points at something that is not there.
 * Inside the site the hash is the router; each page also has a folder address (`/product/`) that
 * the build writes as its own HTML file, so a shared link shows that page's own title and preview.
 */
export interface SitePage {
  id: 'home' | 'product' | 'how' | 'start' | 'security' | 'faq' | 'about' | 'contact';
  label: string;
  hash: string;
  path: string;
  title: string;
  description: string;
}

export const SITE_PAGES = data as readonly SitePage[];

/** The hash that opens the home page at the demo video. */
export const DEMO_HASH = '#/demo';

const HOME = SITE_PAGES[0] as SitePage;
const trim = (s: string) => s.replace(/\/+$/, '');

/** Resolves a location hash to a page; anything unknown shows the home page. */
export function resolvePage(hash: string): SitePage {
  const clean = trim(hash.replace(/[?].*$/, ''));
  // `#/demo` is the home page, scrolled to the demo video.
  if (clean === DEMO_HASH) return HOME;
  return SITE_PAGES.find((p) => trim(p.hash) === clean) ?? HOME;
}

/**
 * Resolves the whole location. A hash wins (it is what in-site links set); with no hash at all the
 * folder address decides, which is how a shared `/product/` link opens the product page.
 */
export function resolveLocation(pathname: string, hash: string): SitePage {
  if (hash === '' || hash === '#') {
    return (
      SITE_PAGES.find((p) => p.path !== '/' && trim(p.path) === trim(pathname)) ?? HOME
    );
  }
  return resolvePage(hash);
}
