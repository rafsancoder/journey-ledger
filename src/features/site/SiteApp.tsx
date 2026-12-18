import { useEffect, useState } from 'react';
import { LandingPage } from '../landing/LandingPage';
import { HowItWorksPage } from './HowItWorksPage';
import { ProductPage } from './ProductPage';
import { SecurityPage } from './SecurityPage';
import { SiteChrome } from './SiteChrome';
import { DEMO_HASH, resolvePage } from './pages';

/** The public, multi-page site. There is no application behind it. */
export function SiteApp() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const page = resolvePage(hash);
  useEffect(() => {
    document.title = page.title;
    if (hash === DEMO_HASH) {
      document.getElementById('demo')?.scrollIntoView({ block: 'start' });
    } else {
      window.scrollTo(0, 0);
    }
  }, [page.id, page.title, hash]);

  return (
    <SiteChrome current={page}>
      {page.id === 'product' ? (
        <ProductPage />
      ) : page.id === 'how' ? (
        <HowItWorksPage />
      ) : page.id === 'security' ? (
        <SecurityPage />
      ) : (
        <LandingPage chrome={false} />
      )}
    </SiteChrome>
  );
}
