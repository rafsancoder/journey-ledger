# Validation

What has actually been verified, and how. Update only with things that were run or read.

## Day 1: commands run (2026-12-12, Windows 11, Node 26.15.0, npm 11.21.3)

| Command                    | Result                                                                                                               |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `npm install`              | 215 packages added, 0 vulnerabilities reported                                                                       |
| `npm run typecheck`        | exit 0                                                                                                               |
| `npm run lint`             | exit 0                                                                                                               |
| `npm run format:check`     | exit 0, all files formatted                                                                                          |
| `npm test`                 | 1 file, 1 test passed (App smoke test)                                                                               |
| `npm run build`            | exit 0, `dist/` produced (219 kB JS, 68.6 kB gzip)                                                                   |
| `npm run dev` + HTTP probe | `GET http://127.0.0.1:5173/` returned 200 with `#root`; listener bound to 127.0.0.1 only; process stopped afterwards |

**Limits of this evidence.** The only test is a render smoke test; it proves the toolchain,
not product behaviour. The page was fetched over HTTP, not inspected in a browser.
No cross-OS or CI run has happened.

## Research notes (web search, 2026-12-12; not independently verified)

- Playwright visual comparisons: <https://playwright.dev/docs/test-snapshots>. Search
  results were mostly third-party mirrors; **read the official page and confirm the
  default `threshold` and snapshot-naming behaviour on Day 6** before relying on them.
  Playwright itself warns rendering varies by OS, hardware and headless mode.
- Argos: <https://argos-ci.com/> describes MIT-licensed SDKs and a Playwright SDK
  (`@argos-ci/playwright`). Paid pricing figures conflict across sources; not used.
- Chromatic: <https://chromatic.com/pricing> lists a free tier (reported 5,000
  snapshots/month) and Playwright support. Paid prices unconfirmed.
- Vendor comparison pages are marketing; treat their claims as such.

## Dependency facts checked with `npm view` (2026-12-12)

Peer/engine ranges for typescript-eslint, Vite, Vitest, `@vitejs/plugin-react`,
`@tailwindcss/vite`, Playwright and `@axe-core/playwright`; licences: Playwright
Apache-2.0, `@axe-core/playwright` MPL-2.0, Vite/Vitest/React MIT.

## Not yet validated

Everything about the product hypothesis. Plan: Day 10 write-up comparing the workflow
with plain Playwright, and if possible feedback from 2 or 3 students or small-team devs.
