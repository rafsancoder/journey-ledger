import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element #root not found in index.html');
}
const root = createRoot(container);

// `npm run build:site` makes a public copy of the welcome page. That build must not contain the
// application, so the application is only imported in the other branch (the constant is replaced
// at build time and the unused import is dropped).
if (import.meta.env.VITE_PUBLIC_SITE === 'true') {
  void import('./features/landing/LandingPage').then(({ LandingPage }) => {
    root.render(
      <StrictMode>
        <LandingPage />
      </StrictMode>,
    );
  });
} else {
  void import('./App').then(({ App }) => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
}
