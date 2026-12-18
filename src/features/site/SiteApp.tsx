import { useEffect, useState } from 'react';
import { LandingPage } from '../landing/LandingPage';
import { AboutPage } from './AboutPage';
import { ContactPage } from './ContactPage';
import { FaqPage } from './FaqPage';
import { GetStartedPage } from './GetStartedPage';
import { HowItWorksPage } from './HowItWorksPage';
import { ProductPage } from './ProductPage';
import { SecurityPage } from './SecurityPage';
import { SiteChrome } from './SiteChrome';
import { DEMO_HASH, resolveLocation } from './pages';

/** The public, multi-page site. There is no application behind it. */
export function SiteApp() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const page = resolveLocation(window.location.pathname, hash);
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
      ) : page.id === 'start' ? (
        <GetStartedPage />
      ) : page.id === 'security' ? (
        <SecurityPage />
      ) : page.id === 'faq' ? (
        <FaqPage />
      ) : page.id === 'about' ? (
        <AboutPage />
      ) : page.id === 'contact' ? (
        <ContactPage />
      ) : (
        <LandingPage chrome={false} />
      )}
    </SiteChrome>
  );
}
