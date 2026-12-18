// Builds the public copy of the welcome page:  npm run build:site
//
// Output: dist-site/ (static files; upload that folder to any static host). It contains the
// welcome page and the demo video only: no application, no data, no link to the private repository.
// The build then checks its own output so a leak fails loudly instead of being published.
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = path.join(ROOT, 'dist-site');

rmSync(OUT, { recursive: true, force: true });
const build = spawnSync(
  process.execPath,
  ['node_modules/vite/bin/vite.js', 'build', '--mode', 'site', '--outDir', 'dist-site'],
  { cwd: ROOT, stdio: 'inherit' },
);
if (build.status !== 0) process.exit(build.status ?? 1);

// The raw capture without sound is a working file (git-ignored), not part of the site.
rmSync(path.join(OUT, 'media', 'journeyledger-demo-silent.webm'), { force: true });

// Optional: the address the site will have (`npm run build:site -- --url https://name.netlify.app`).
// Link previews need absolute addresses, so the preview image and the canonical address are only
// written when it is given.
const urlFlag = process.argv.indexOf('--url');
const SITE_URL =
  urlFlag >= 0 && process.argv[urlFlag + 1]
    ? process.argv[urlFlag + 1].replace(/\/+$/, '')
    : '';
if (SITE_URL && !/^https:\/\/[a-z0-9.-]+$/i.test(SITE_URL)) {
  console.error('[site] --url must look like https://name.netlify.app (no path)');
  process.exit(1);
}

// One HTML file per page: the home page is index.html, every other page is <folder>/index.html with
// its own title, description and preview tags, so a shared link shows that page and not the home
// page (the pages are still switched in the browser; these files only matter to link previews).
const PAGES = JSON.parse(
  readFileSync(path.join(ROOT, 'src/features/site/pages.json'), 'utf8'),
);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const baseHtml = readFileSync(path.join(OUT, 'index.html'), 'utf8');
for (const page of PAGES) {
  const address = SITE_URL ? `${SITE_URL}${page.path}` : '';
  const tags = [
    '<meta name="robots" content="index, follow" />',
    '<meta property="og:type" content="website" />',
    `<meta property="og:title" content="${esc(page.title)}" />`,
    `<meta property="og:description" content="${esc(page.description)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    ...(SITE_URL
      ? [
          `<link rel="canonical" href="${address}" />`,
          `<meta property="og:url" content="${address}" />`,
          `<meta property="og:image" content="${SITE_URL}/media/journeyledger-social.png" />`,
          '<meta property="og:image:width" content="1200" />',
          '<meta property="og:image:height" content="630" />',
          `<meta name="twitter:image" content="${SITE_URL}/media/journeyledger-social.png" />`,
        ]
      : []),
  ].join('\n    ');
  const html = baseHtml
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(page.title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
      () => `<meta name="description" content="${esc(page.description)}" />`,
    )
    .replace('</head>', () => `    ${tags}\n  </head>`);
  if (page.path === '/') {
    writeFileSync(path.join(OUT, 'index.html'), html);
  } else {
    const dir = path.join(OUT, page.path);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'index.html'), html);
  }
}
const indexPath = path.join(OUT, 'index.html');

// Search engines: a robots.txt that allows everything and (with an address) a sitemap of every page.
// Both are public pages with nothing private in them. Without --url the sitemap would need
// invented addresses, so it is left out.
writeFileSync(
  path.join(OUT, 'robots.txt'),
  [
    'User-agent: *',
    'Allow: /',
    ...(SITE_URL ? [`Sitemap: ${SITE_URL}/sitemap.xml`] : []),
    '',
  ].join('\n'),
);
if (SITE_URL) {
  writeFileSync(
    path.join(OUT, 'sitemap.xml'),
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...PAGES.map((page) => `  <url><loc>${SITE_URL}${page.path}</loc></url>`),
      '</urlset>',
      '',
    ].join('\n'),
  );
}

// A plain page for addresses that do not exist (Netlify and Cloudflare serve /404.html on its own).
writeFileSync(
  path.join(OUT, '404.html'),
  `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Page not found · JourneyLedger</title>
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #faf9f6; color: #171717; font-family: "Segoe UI", system-ui, sans-serif; text-align: center; padding: 24px; }
      h1 { font-size: 1.75rem; margin: 0 0 8px; }
      p { color: #525252; margin: 0 0 20px; }
      a { display: inline-flex; min-height: 44px; align-items: center; padding: 0 22px; border-radius: 999px; background: #171717; color: #fff; text-decoration: none; font-weight: 600; }
      a:focus-visible { outline: 2px solid #1d4ed8; outline-offset: 3px; }
    </style>
  </head>
  <body>
    <main>
      <h1>Page not found</h1>
      <p>This address does not exist. The JourneyLedger site is on the home page.</p>
      <a href="/">Go to the welcome page</a>
    </main>
  </body>
</html>
`,
);

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else files.push(full);
  }
})(OUT);

const problems = [];
for (const required of [
  'index.html',
  '404.html',
  'robots.txt',
  ...(SITE_URL ? ['sitemap.xml'] : []),
  'favicon.svg',
  'media/journeyledger-demo.webm',
  'media/journeyledger-demo-poster.jpg',
  'media/journeyledger-social.png',
]) {
  if (!existsSync(path.join(OUT, required))) problems.push(`missing ${required}`);
}
// Text files must not name the author, point anywhere but the one public repository address, or give a local address. (The one
// allowed address is the decorative label "localhost:4180" drawn inside the 3D scene.)
const forbidden = [
  /rafsancoder/i,
  /github\.com\/[^"'\s]*journey-ledger/i,
  /127\.0\.0\.1/,
  /localhost:(?!4180\b)\d+/,
  // any mail address at all (the one approved address is removed from the text before this test)
  /[\w.+-]+@[\w-]+\.[a-z]{2,}/i,
];
// The only mail address allowed on the page is the one in src/features/site/contact.ts.
// The repository is public; its one address (src/features/landing/media.ts) is allowed, no other.
const approvedRepo = /REPO_URL = '([^']+)'/.exec(
  readFileSync('src/features/landing/media.ts', 'utf8'),
)?.[1];
const approvedEmail = /CONTACT_EMAIL = '([^']+)'/.exec(
  readFileSync('src/features/site/contact.ts', 'utf8'),
)?.[1];
for (const file of files.filter((f) => /\.(html|js|css|json|vtt|svg|txt)$/.test(f))) {
  let text = readFileSync(file, 'utf8');
  if (approvedEmail) text = text.split(approvedEmail).join('');
  if (approvedRepo) text = text.split(approvedRepo).join('');
  for (const pattern of forbidden) {
    if (pattern.test(text))
      problems.push(`${path.relative(OUT, file)} matches ${pattern}`);
  }
}
for (const page of PAGES) {
  const file = page.path === '/' ? 'index.html' : path.join(page.path, 'index.html');
  const html = existsSync(path.join(OUT, file))
    ? readFileSync(path.join(OUT, file), 'utf8')
    : '';
  if (!html.includes(`<title>${esc(page.title)}</title>`))
    problems.push(`${file} lacks its own title`);
  if (!html.includes(`og:title" content="${esc(page.title)}"`))
    problems.push(`${file} lacks its own preview title`);
}
const home = readFileSync(indexPath, 'utf8');
for (const needle of ['<title>', 'name="description"', 'rel="icon"', 'og:title']) {
  if (!home.includes(needle)) problems.push(`index.html lacks ${needle}`);
}
if (SITE_URL && !home.includes(`${SITE_URL}/media/journeyledger-social.png`)) {
  problems.push('the preview image address was not written');
}
const bytes = files.reduce((sum, f) => sum + statSync(f).size, 0);
console.log(`[site] ${files.length} files, ${(bytes / 1e6).toFixed(2)} MB in dist-site/`);
if (problems.length > 0) {
  console.error('[site] NOT SAFE TO PUBLISH:\n - ' + problems.join('\n - '));
  process.exit(1);
}
console.log(
  '[site] checks passed: required files present, no repository, author or local address in the text files',
);
