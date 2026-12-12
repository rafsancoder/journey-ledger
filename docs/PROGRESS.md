# Progress log

## Day 1: 2026-12-12

**Intended milestone.** Research, architecture, repository and project foundation.

**Status: complete, approved by owner, pushed.** Private repo https://github.com/rafsancoder/journey-ledger (branch `main`).

### Changes made

- Verified environment. Node.js was missing; installed Node 26.15.0 LTS via `winget`
  (with your approval). npm 11.21.3, Git 2.56.0, `gh` 2.106.1 (authenticated as
  `rafsancoder`, scopes `repo`, `workflow`).
- Created `C:\Users\ahnaf\Claude Code\journey-ledger` (kept separate from the folder of
  personal CVs), `git init -b main`, repo-local identity set to `rafsancoder` with the
  GitHub noreply email.
- Compared the MVP with Playwright, Argos and Chromatic; defined the smallest useful MVP
  and architecture (`ROADMAP.md`, `DECISIONS.md`).
- Scaffolded Vite + React 19 + strict TypeScript, ESLint, Prettier, Vitest, with a
  placeholder `App` and one smoke test.
- Wrote `CLAUDE.md`, `README.md`, `LICENSE` (MIT, proposed) and `docs/*`.

### Files changed (all new)

`.gitattributes`, `.gitignore`, `.prettierignore`, `.prettierrc.json`, `CLAUDE.md`,
`LICENSE`, `README.md`, `docs/{ROADMAP,PROGRESS,DECISIONS,VALIDATION}.md`,
`eslint.config.js`, `index.html`, `package.json`, `package-lock.json`, `tsconfig.json`,
`vite.config.ts`, `src/main.tsx`, `src/App.tsx`, `src/App.test.tsx`.

### Tests executed and actual results

See `docs/VALIDATION.md`. Typecheck, lint, format check, test (1/1) and build all exit 0;
dev server answered HTTP 200 on 127.0.0.1:5173.

### Known issues and limitations

- Only a smoke test exists; no product logic to test yet.
- TypeScript pinned to 6.0.x because typescript-eslint does not yet support 7 (D-003).
- Tailwind, Playwright and axe-core are intentionally not installed yet.
- Licence (D-006) and repo visibility (private) need your confirmation.
- Playwright default threshold and snapshot naming come from third-party summaries; to
  be confirmed in official docs on Day 6.
- Windows only so far; the PATH had to be refreshed in the shell after the Node install.

### Commit SHA

`95ed029d404083ce7e7e55cbe157e14057d3e676` on `origin/main` (verified with `git ls-remote`). This SHA was recorded in a follow-up commit.


### Next planned milestone

Day 2: responsive frontend foundation and dashboard shell. Add Tailwind, layout,
navigation, accessible keyboard focus, placeholder pages. Not started.
