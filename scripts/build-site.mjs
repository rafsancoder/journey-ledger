// Builds the public copy of the welcome page:  npm run build:site
//
// Output: dist-site/ (static files; upload that folder to any static host). It contains the
// welcome page and the demo video only: no application, no data, no link to the private repository.
// The build then checks its own output so a leak fails loudly instead of being published.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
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
  'media/journeyledger-demo.webm',
  'media/journeyledger-demo-poster.jpg',
]) {
  if (!existsSync(path.join(OUT, required))) problems.push(`missing ${required}`);
}
// Text files must not point at the private repository, the author, or a local address. (The one
// allowed address is the decorative label "localhost:4180" drawn inside the 3D scene.)
const forbidden = [
  /rafsancoder/i,
  /github\.com\/[^"'\s]*journey-ledger/i,
  /127\.0\.0\.1/,
  /localhost:(?!4180\b)\d+/,
  /@gmail\./i,
];
for (const file of files.filter((f) => /\.(html|js|css|json|vtt|svg|txt)$/.test(f))) {
  const text = readFileSync(file, 'utf8');
  for (const pattern of forbidden) {
    if (pattern.test(text))
      problems.push(`${path.relative(OUT, file)} matches ${pattern}`);
  }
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
