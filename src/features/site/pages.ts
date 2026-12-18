/**
 * The pages of the public site. A page is listed here only when it exists, so the menu never
 * points at something that is not there. The hash is the router (no server rules needed on a
 * static host); `#/` and `#/welcome` are the home page.
 */
export interface SitePage {
  id: 'home' | 'product' | 'how' | 'security' | 'faq' | 'about' | 'contact';
  label: string;
  hash: string;
  title: string;
}

export const SITE_PAGES: readonly SitePage[] = [
  {
    id: 'home',
    label: 'Home',
    hash: '#/',
    title: 'JourneyLedger: turn every user journey into evidence',
  },
  {
    id: 'product',
    label: 'Product',
    hash: '#/product',
    title: 'Product: what JourneyLedger does and where it stops',
  },
  {
    id: 'how',
    label: 'How it works',
    hash: '#/how-it-works',
    title: 'How it works: from a few steps to reviewable evidence',
  },
  {
    id: 'security',
    label: 'Security',
    hash: '#/security',
    title: 'Security and privacy: what stays on your computer',
  },
  {
    id: 'faq',
    label: 'FAQ',
    hash: '#/faq',
    title: 'FAQ: plain answers about JourneyLedger',
  },
  {
    id: 'about',
    label: 'About',
    hash: '#/about',
    title: 'About JourneyLedger: evidence, not a verdict',
  },
  {
    id: 'contact',
    label: 'Contact',
    hash: '#/contact',
    title: 'Contact: questions about JourneyLedger',
  },
];

/** Resolves a location hash to a page; anything unknown shows the home page. */
/** The hash that opens the home page at the demo video. */
export const DEMO_HASH = '#/demo';

export function resolvePage(hash: string): SitePage {
  const clean = hash.replace(/[?].*$/, '').replace(/\/+$/, '');
  // `#/demo` is the home page, scrolled to the demo video.
  if (clean === '#/demo') return SITE_PAGES[0] as SitePage;
  const found = SITE_PAGES.find((p) => p.hash.replace(/\/+$/, '') === clean);
  return found ?? (SITE_PAGES[0] as SitePage);
}
