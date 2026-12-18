# Progress log

## After Day 33: easier install (2026-12-18)

The visitor question was "where is the working page?". The tool cannot run on a static page (it needs Node, Chromium and a data folder), so the owner chose an easier install over a demo or a hosted app. Checked from a fresh clone of the public repository on spare ports (the owner's stack on the usual ports untouched): clone 8 s, `npm ci` 6 s, Chromium already present on this machine (so the download time is not measured), service, demo site and web app started, the demo seeded, "Run journey" on the first demo journey showed "All 3 steps succeeded." with three screenshots, no page errors. `npm run quickstart` printed the ready message after seeding. A busy port now prints a plain message (tested against the owner's running stack). Not measured: a first Chromium download, macOS.

## After Day 33: repository made public, site updated (2026-12-18)

**Audit before publishing.** No secrets or keys in files or in all 64 commits; runtime data (data/, backups, reports) never tracked; all 63 documentation screenshots are synthetic; no Actions secrets, webhooks or release assets; history uses the GitHub noreply address. Found and removed: an account-handle fragment in the site build check (my own change) and a Windows user name path in PROGRESS. Both remain readable in two old commits; the owner chose to publish without rewriting history. The owner then made the repository public (checked as a signed-out visitor: page, raw README and API answer; licence MIT).

**Site changes.** `LINKS` are real in every build; the public site shows the clone and setup commands, "View the code", "Read the setup guide" and a footer "Source code" link; FAQ "Can I try it right now?" now says yes; Security gains "no independent security review"; About gains a Source fact. `scripts/build-site.mjs` strips exactly the repository address from the text before refusing repository, author and any other mail address.

**Not done.** The live site still has the older text until `dist-site` is uploaded again. Link previews on real messaging apps unchecked.

## Day 33: 2026-12-18

**Intended milestone.** Company site 5 of 5: final read-through, rebuild, owner uploads and decides.

**Done by me.** Read every visible line of the six inner pages (home was read on Day 28) against the README. Two fixes: About said "every page" states its limits (Contact does not), now it names Product, Security and FAQ; the About fact "Made by: An independent project" is now "Origin". Everything else matches the product: limits stated next to claims, no price, customer, review or team, one contact address chosen by the owner, no forms or analytics. Rebuilt `dist-site` with the Netlify address; its self-check passes (every page file has its own title and preview title; only the approved email appears). Final checklist in docs/PUBLIC_SITE.md.

**CI note.** The first CI run of this commit failed in an unrelated test, `src/features/visual/visual.test.tsx` ("says Functional checks passed ... opens the comparison viewer"): it waits on a real pixel comparison with the default 1 s wait, which a loaded CI machine exceeded (6 of 6 local repeats passed). That wait is now 15 s (test limit 30 s). No product code changed; this commit only touched docs and one About text.

**Left to the owner.** Upload `dist-site`, check it live on a phone and a computer, decide on "Make public". I do not change visibility. Link previews can be checked on real apps only after it is public.

**Known mismatch.** The demo video's last line says "Open the app, or follow the setup guide"; the public site has neither. Re-recording the outro would fix it (not done: it changes the video the owner already uploaded).

## Day 32: 2026-12-18

**Intended milestone.** Company site 4 of 5: per-page previews, polish, full re-audit.

**Done.** (1) `pages.json` is the single list of pages (title, description, hash, folder path), used by the app and by `scripts/build-site.mjs`. (2) The build writes `index.html` for home and `<folder>/index.html` for the other six pages, each with its own title, description, canonical and Open Graph tags; its self-check fails if a page file lacks its own title or preview title. (3) The router opens a page from its folder address when there is no hash (a hash wins, so in-site links work from any folder). (4) A short fade-in on each page, off for reduced motion. (5) The wording of the 404 page now says "site".

**Re-audit of the built site** (Chromium, served with folder addresses like Netlify does), all seven pages:

- Layout: no sideways scroll and exactly one h1 at 320, 390, 768, 1024, 1440 and 1920 px; no console errors or failed requests.
- axe-core (WCAG 2.x A/AA, best practice): no violations except the known skip-link "region" notice. Contrast hits appeared only when sampled while the new fade-in was still running (opacity was below 1) and disappeared once settled: after 1.5 s none; this is a measurement caveat, not a fix. Colour contrast stays "needs review" in axe because of the translucent header (my earlier own measure covers it).
- Keyboard: every tab stop on every page has a visible focus style.
- Reduced motion: no running animations on any page.
- Weight, first load per page: 329 to 419 KB (the video is not requested until played).
- Folder addresses show the right page, title and preview title; a hash link from `/product/` goes to the FAQ and Back returns to the product page.

**Not measured.** Real link previews on messaging apps (the site is private, so crawlers cannot fetch it), load time on a real network, screen readers, real phones. The video-poster contrast against the animated 3D hero is still unmeasured. Imagery: kept to the four real captures; no new images.

## Day 31: 2026-12-18

**Intended milestone.** Company site 3 of 5: FAQ, About, Contact.

**Owner decisions.** About: product-only (facts, no names or story). Contact: the owner typed one email address and asked for it to be shown publicly; it lives in one constant, `src/features/site/contact.ts`. The owner plans to replace it later with a mailbox named after the product: edit that line and rebuild.

**Done.** `FaqPage` (eleven expandable answers, each from the README), `AboutPage` (four facts, four principles; "made by" says only "an independent project"), `ContactPage` (the address as text and one mailto link, "no form, nothing collected", do not send passwords or private screenshots). Header: the page links show from 1024 px (seven pages), the menu button below that. `scripts/build-site.mjs` now refuses every mail address except the one in `contact.ts`, and the builder's account address; the approved one appears in a single bundle file. Tests: per-page checks allow only that mailto; contact has no form or input; FAQ items are expandable.

**Checked in a browser** (built site): FAQ, About, Contact at 1440, 1024, 768, 390 and 320 px: no sideways scroll, one h1, no console errors, nav fits at 1024, FAQ item opens.

**Not done.** Per-page link previews, motion and imagery polish, the full keyboard, contrast and weight re-audit (Day 32). No response time is promised on the Contact page.

## Day 30: 2026-12-18

**Intended milestone.** Company site 2 of 5: How it works, Security and privacy.

**Done.** `HowItWorksPage` (six stages, four real screenshots, four run outcomes, four parts, demo call to action) and `SecurityPage` (six protections, five stated limits), shared `PageHero`, `H2`, `DemoCta` in `parts.tsx`; both listed in the menu and footer. Every claim traces to the README "Security stance" and "How it runs". The page wording avoids addresses and ports (the build self-check refuses them). One overclaim caught while reading: "collects nothing" became "no forms and no tracking", because the host may keep ordinary server logs. Tests: each page has one h1, only in-site links, image alt text and no local address or author name.

**Checked in a browser** (built site): both pages at 1440, 768, 390 and 320 px: no sideways scroll, no console errors, all screenshots load, header fits with four links.

**CI note.** The first CI run of this day failed in an old, unrelated test (`cli/cli.test.ts`, "an interrupt stops all client activity"): a request already in flight when the interrupt arrived was sometimes logged by the fake server after the count was taken (failed about 1 in 5 locally, in isolation). The test now waits 150 ms before counting; 12 of 12 local repeats pass. No product code changed.

**Not done.** FAQ, About, Contact (Day 31, needs the owner's text); per-page link previews and a full audit (Day 32). No independent security audit is claimed or exists; the Security page says what the design does, not that it is certified.

## Day 29: 2026-12-18

**Intended milestone.** Company site 1 of 5: structure, navigation, visual system, Product page.

**Done.** `src/features/site/`: `SiteApp` (hash router: `#/`, `#/welcome`, `#/demo` = home, `#/product`), `SiteChrome` (header, mobile menu with Escape, footer, skip link, current page marked), `pages.ts` (a page is listed only when it exists), `ProductPage`. `LandingPage` takes `chrome={false}` so the home page reuses the shared header and footer; the app-side welcome page is unchanged. The public build now loads `SiteApp`. Product copy comes from the README "What works today" and "Known limitations": six capabilities each with a Limit line, three step types, CLI and journey files, seven limits. No prices, customers, team or contact detail. 4 new tests (routing, menu, product page, no outside links).

**Checked in a browser** (built site, Chromium): switching pages, Back, the demo jump, the lazy screenshot, and no sideways scroll at 1440, 390 and 320 px; one h1 per page; no console errors. A cramped phone header was found and fixed.

**Not done.** Pages for How it works, Security, FAQ, About and Contact (Days 30 and 31); a per-page link preview (Day 32: the preview still shows the home page for every address); keyboard, contrast and weight were not re-audited after the restructure (Day 32).

## Day 28: 2026-12-18

**Intended milestone.** Public site 5 of 5: final read-through, rebuild, owner upload, live check, owner decides.

**Done by me.** Read every visible line of the built page and its link-preview tags: claims match the product (no feature overstated, "not scanned" never "zero", source stated as not public, no contact detail, no repository or author name). One change: the public closing heading. Rebuilt `dist-site` with the Netlify address; its self-check passes.

**Left to the owner.** (1) Upload the rebuilt `dist-site` folder. (2) Check the live address on a phone. (3) Decide on "Make public" in Netlify; I never change visibility. The link preview on real messaging apps remains untested until it is public.

## Day 27: 2026-12-18

**Intended milestone.** Public site 4 of 5: phone, tablet, keyboard, contrast, reduced motion, weight.

**Measured on the built site** (served locally, Chromium 160, Playwright):

- Layout: no sideways scroll at 360, 390, 768, 1280 and 1920 px, no console errors or failed requests. At 320 px there WAS a 13 px sideways scroll (step cards in "How it works"); fixed with `min-w-0`, rechecked at 320 and 640 px.
- Keyboard: Tab reaches the menu links, demo controls, the four gallery links and "Watch the demo" in order, each with a visible focus ring; a skip link is first.
- Contrast: every visible text node at or above 4.5:1 (3:1 for large text) by my own measure with the page background composited; axe-core reported 0 violations of WCAG 2.x A/AA and best-practice except one "region" notice for the skip link, and listed colour contrast as "needs review" because of the translucent header, which my measure covers.
- Reduced motion: with the preference on, no animation runs and the video does not autoplay.
- Weight: first load about 353 KB transferred (the 3 MB video is not requested until played); scrolling through the page raises it to about 680 KB (gallery images, lazy).

**Not measured.** Load time over a real network (only local, 31 ms, which says nothing about the internet), screen readers, real phones, and a contrast check against the animated 3D hero. One inline link ("How to try it") is 19 px tall; WCAG exempts inline links in text.

## Day 26: 2026-12-18

**Intended milestone.** Public site 3 of 5: what it checks, and a visitor next step.

**Done.** A "What it checks" section with four separate results, each with the question it answers and what it does not say. The owner chose the next step: **Watch the demo**, with no contact detail; the closing text no longer says "ask the author". Test added.

**Not done or limited.** No way to contact the author or request access exists on the page, by the owner's choice. Wording is mine; the owner should read it before Day 28.

## Day 25: 2026-12-17

**Intended milestone.** Public site 2 of 5: a gallery of real screenshots.

**Done.** Four real captures (Overview, Visual Changes, Accessibility, Reports; 1440x900, synthetic demo data, from an isolated stack) in `docs/images/day25/` with provenance, JPEG copies in `public/media/gallery/`, and a "Screens" section with captions, alt text, lazy loading and full-size links. Checked in a browser at 1440 and 390 px: all four images load, no overflow, no console errors, the "Screens" nav link keeps the address unchanged. Tests: gallery has four described, lazy images; every listed file exists. The public-site test now also allows the full-size image links.

**Not done or limited.** Page weight is 3.9 MB with the video (the images add about 330 KB, loaded lazily); a speed measurement is Day 27. Screenshots are viewport captures, not the editors or run details.

## Day 24: 2026-12-17

**Intended milestone.** Public site 1 of 5: link preview, title, favicon, 404 page. The site stays private until Day 28.

**Done.** Title and description in `index.html`; `public/favicon.svg`; `public/media/journeyledger-social.png` (1200x630, real demo frame, 218 KB); `build:site` writes the Open Graph and Twitter tags and `404.html` and now fails if a required file or tag is missing; `--url` writes absolute preview addresses. The five-day plan is in ROADMAP.md.

**Not done or limited.** Link previews were not tested on a real messaging app (they need the site to be public or the address reachable by the app's crawler). The 404 page was checked as a local file only, not served by the real host.

## Day 23: 2026-12-17

**Intended milestone.** Carry the Overview standards to every page: one design system, real evidence visible, honest result meanings.

**Observed problems (before screenshots, `docs/images/day23/before-*`).** Projects: very wide cards with little information, URL not copyable, only an Edit action. Journeys: tall repeated cards, the scan checkbox and its hint repeated on each, the unapproved-target sentence as raw small text, no search or project filter. Runs: tall cards, no run id or viewport. Visual Changes: a text-only list with no screenshots. Accessibility: "Scan completed" was green, which read as good news, and findings were buried in prose. Reports: long ids and a verbose layout. Settings: an unbuilt placeholder in the main navigation. Sidebar: a dense storage paragraph. Terminology: "Test Journeys / Test Runs" against "journeys / runs" elsewhere.

**Phases and status.**

1. Inspect and plan: done (before captures at 1440x900 and 390x844, viewport only).
2. Shared design system: done. New `CopyButton`, `ShortId`, `Timestamp`, `ContextHelp`, `PageToolbar`, `Tabs`; `RunList` (shared by Overview and Runs). Sidebar uses "Journeys" and "Runs", a short "Local workspace" footer with "About data storage"; Settings is out of the sidebar (route kept).
3. Projects and Journeys: done. Project grid with copy URL, real journey count, View journeys. Journeys have search and a project filter (`#/journeys?project=<id>`), step summary, last result, and one Run control. "Target not approved" is explained, with the technical sentence in a details block; Run stays disabled; no origin rule changed.
4. Runs and Overview: done. Runs reuse the Overview list, with search and a result filter and the existing Compare runs link.
5. Evidence visible: done. Visual Changes has Screenshots to review, Saved comparisons and Approved baselines tabs with real counts and thumbnails of the exact saved artifacts (lazy, with a missing-image state). `GET /api/visual` gained an additive `shots` array per run. Accessibility: neutral "Scan completed", findings in their own labelled cells (rules, node entries, manual review), "View findings" and "Open run" separate.
6. Reports and Settings: done. Report records with a type, short ids (full id on hover and copy), Preview and Download of the saved package. Settings is an honest placeholder; real settings stay a future milestone.
7. Welcome page and demo: routing re-checked; the demo video was re-recorded against the new screens (see VALIDATION.md).
8. Verify: see VALIDATION.md.

**Blockers.** None.

**Commit and CI.** `ade9014a76b2d053fd6c96f22aebeaab01ad250c` on `origin/main`; GitHub Actions run 50125367538 (event push, headSha `ade9014`, conclusion success) inspected after the push.

## Day 22: 2026-12-17

**Intended milestone.** Refine the dashboard and the welcome page as one product; improve the demo video.

**Diagnosis (observed in the running app).** (1) Overview: small heading offset from the content, no primary action, a dominant paragraph of capabilities; replaced by an aligned 28 px heading, **New journey**, **Watch the demo** and an expandable explanation. (2) Summary cards repeated "saved on this computer" and hid the scope of the accessibility number; now one local-workspace line and a "Latest accessibility scan: 2 rules with violations" card. (3) Recent runs were a bare list of identical names; now a list with project, short run id, journey result, scan state, UTC time and Details. (4) The empty Visual changes card had no next step; now it explains baselines and links to Review screenshots. (5) Welcome page: at 1280×720 the 3D scene was below the fold and the page was a stack; now a two-column hero (headline, actions, setup hint and scene together) and a mobile bug where the hero grid grew wider than the screen was found and fixed. (6) The video showed no dashboard and had no captions; re-recorded with an Overview chapter, a Piper voice and WebVTT captions.

**Done.** See CHANGELOG. 514 frontend and server tests pass (five new model tests); `workflow:check` passes on the redesigned UI.

**Not done or limited.** Not tested in Firefox or Safari or on real devices; contrast was sampled by script (see VALIDATION.md), text over gradient images was not measured; the 3D scene is CSS only, so "WebGL unavailable" does not apply; the voice is synthetic.

## Day 21: 2026-12-17

**Intended milestone.** Redesign inspired by lovable.dev (light theme, 3D product scene) and a real demo video.

**Reference.** lovable.dev was opened and looked at (warm off-white page, centred headline, blue-pink-coral glow, pill buttons, minimal navigation). Only the general direction was taken; all copy, marks and the illustration are JourneyLedger's own.

**Done.** Theme tokens and the application surface (`src/index.css`, `src/components/styles.ts`, sidebar, header); `src/features/landing/` (page, CSS 3D scene, video player, media constants); route `#/welcome` (everything else unchanged); `scripts/demo-video.mjs` (`npm run demo:video`); `public/media/` (video, poster, JSON); [docs/DEMO_VIDEO.md](DEMO_VIDEO.md); D-043; five tests. The Day 20 three.js banner and its dependency were removed (CSS 3D is lighter and clearer).

**Not done or limited.** WebM only (no MP4 encoder available); the repository links 404 for anyone but the owner (private repository); not checked in Firefox, Safari or on a real phone; contrast ratios of the main text pairs were computed (see VALIDATION.md) but not every pair in every page; the demo shows the Overview and landing in the dashboard theme but not every page.

## Day 20: 2026-12-17

**Intended milestone.** A 3D look for the dashboard and a "how it works" video, requested by the owner after the Day 19 handoff.

**Done.** CSS depth for every card and primary button (`src/index.css`); `Hero3D` and `HeroScene` (three.js, lazy chunk) on the Overview page; `scripts/record-walkthrough.mjs` (`npm run walkthrough:record`) records the real dashboard; one component test; D-042. New dependencies: `three`, `@types/three` (dev); `npm audit`: 0 vulnerabilities.

**Checked in a real browser (Chromium via Playwright, dashboard on the demo data).** The scene renders; frames differ over time normally and do not under `prefers-reduced-motion`; no scene and no horizontal overflow at 390 px; no console errors from the page. The recorded video (39 s, 1280×720) was played back and frames inspected: captions and screens match the steps.

**Not done or not verified.** The 3D scene exists on Overview only (CSS depth on the other pages), a decision recorded in D-042. No new contrast measurements: text colours were not changed, but shadows and the tinted background were not re-measured. Not tested in Firefox or Safari or on a real phone or GPU-less machine. The AI-generated video was not made (cost 72 credits, 4 available). The Day 11 participant session is still pending; the application version is still 0.2.0.

## Day 19: 2026-12-16

**Intended milestone.** A small, reliable local recovery workflow, proven by restoring into a separate location and running a second service on it.

**Inspected first.** No backup tooling existed. The service owns exactly: `journeyledger.json`, `artifacts/<run>/*.png`, `artifacts/baselines|comparisons/*.png` and `reports/<id>/` (all beside the data file). Stored records hold no absolute filesystem paths (searched the drill data), so a restore to any location works. There is no lock or writer coordination, so only a **cold** backup is supported; the guide says so.

**Added.** `server/backup/backup.ts` (create, verify, preview, restore) and `server/backup/main.ts` (`npm run backup -- create|verify|restore`, offline, never contacts the service); manifest with format 1, store schema 3, application version and revision (dirty or unknown stated), SHA-256 per file, completion state written last; restore only into a new folder through staging; `scripts/recovery-drill.mjs` (`npm run recovery:drill`, CI step); 21 tests in `server/backup/backup.test.ts`; `docs/RECOVERY.md`; D-041. No data schema, report, CLI or portable file version changed.

**Problems found.** (1) My first drill script hashed parsed JSON instead of response bytes (fixed before any claim). (2) CI run 49851121793 on the first Day 19 commit `2909206` **failed**: one existing test, `accessibility.test.ts` "refuses a data file whose completed scan has no results...", timed out at the 5 s default. It runs a real browser scan, unlike its siblings it had no explicit timeout, and the full run took 119.7 s on CI. It is not related to backup code; I gave it the same 90 s timeout as its siblings (no retry, no assertion changed). **Interrupted-record behavior** was not re-implemented: the existing startup recovery and its test ("recovers an unfinished scan as interrupted on the next startup") are unchanged; a backup keeps such a run as saved and counts it.

**Status.** Complete locally; see VALIDATION.md for the CI result of the final commit. Day 11 participant feedback is still pending. The Day 18 draft release `v0.2.0` was not touched.

## Day 18: 2026-12-16

**Intended milestone.** Show that Days 12 to 17 work together at one revision, and prepare a reviewable release candidate.

**Starting point (inspected).** `main` at `8bb6f98`, version 0.1.0, one draft release (`v0.1.0`, target `81ba93e`, no tags). Days 12 to 17 were each verified in CI on their own commit, but no single pass used them together. The Day 15 example imports and runs once; nothing ran a journey twice, compared the pair in the dashboard and opened the exported report offline in one go.

**Added.** `scripts/workflow.mjs` (`npm run workflow:check`, also a CI step): start demo, service and dashboard on free ports with temporary data; create a destination project; preview the committed journey file (verified nothing is saved) and apply it once; run it with the CLI (Run A); switch the demo look; run the same saved journey again (Run B); open the exact pair in the dashboard (selectors, both screenshots checked to be each run's own capture of the selected step, missing scan stated); press Export comparison; download, extract and verify the ZIP against the checksum, the manifest and the stored images; stop what it started; open `index.html` offline. Store regression tests for report records across versions. Version 0.2.0 (D-040), README compatibility table, release notes.

**Problems found.** No product defect was found in the connected workflow. Two defects in my first draft of the check itself were fixed (a dashboard port refused by Vite's single-instance lock when another dev server ran in the same project, now `--bypass-lock`; and a wrong assumption that screenshot URLs contain the run id, which they do not: they use the artifact id, so the check compares them with each run's own saved capture). Finding recorded as a limitation: the CLI cannot request an accessibility scan, so a CLI-only workflow shows "not scanned". A 0.1.x build cannot read a data file that holds a comparison report (documented).

**Status:** complete as a verified candidate. Candidate commit `8dd4597` (0.2.0), CI run 49841915358 (push, success), draft prerelease `v0.2.0` targeting that commit; `v0.1.0` draft untouched. The Day 11 participant feedback session is still pending.

## Day 17: 2026-12-16

**Intended milestone.** An explicit "Export comparison" action that packages the Day 16 comparison of an ordered pair of runs as an offline report.

**Status:** complete. Source commit `c5e2d90` passed GitHub Actions run 49837575272 (see VALIDATION.md). Day 11 external feedback is still pending.

**Starting point (inspected).** Reports were single-run (`runId` everywhere; one `buildReport`, `renderHtml`, `renderMarkdown`; synchronous `POST /api/reports`; staging folder, ZIP verified by reading back, rename, record last). The comparison model (`shared/runComparison.ts`) was already pure and usable on the server. There is no pending/polling state: generation is synchronous, so the UI shows "Exporting…" then done, refused or unconfirmed.

**Added.** `shared/comparisonReport.ts`; `server/reports/comparisonReport.ts` (model, manifest, neutral document), `comparisonRender.ts` (HTML, Markdown), `ReportManager.generateComparison` (shared publish step), the route, record fields (`kind`, `runIds`, `comparison`; `summary` optional), `ExportComparison` button, comparison-aware Reports list and detail page, tests, README section, D-039, a real screenshot.

**Real demonstration.** Two real runs of one synthetic journey (journey id and step ids kept; step 3's expected text changed between them): Run A `0fc4c812-91f4-4691-b264-3e6c855a2097` passed, Run B `e7c3519e-ba11-401c-ad05-37da64a8020b` failed at step 3. Exported through the real API, downloaded over HTTP (82,590 bytes, 6 images), extracted into an independent folder, the service and demo stopped, then `index.html` opened in Chromium with the context offline and every non-file request aborted: 6 of 6 images loaded, 0 scripts, 0 non-file requests, 0 console errors. Manifest and report.md carry the same ordered ids and outcomes.

**Remaining gaps.** Not opened in other browsers or by double-click; Markdown not rendered in other viewers; no screen-reader check; baseline comparisons and pixel differences are intentionally not exported.

## Day 16: 2026-12-16

**Intended milestone.** A read-only dashboard view that compares two explicitly selected finished runs of the same journey.

**Status:** complete. Source commit `9ecdba6` passed GitHub Actions run 49670944368 (see VALIDATION.md). Day 11 external feedback is still pending.

**Starting point (inspected).** No comparison existed. A saved run already stores everything needed: `project` and `journey` snapshots, per-step results with stable step ids and a copy of each step, screenshot records keyed by run and step id, the capture environment (browser, OS, locale and so on; the tested application's revision is always `unknown`) and the accessibility scan record (engine, profile, checkpoint, counts). `GET /api/runs` and `GET /api/runs/:id` therefore suffice and no endpoint was added. `shared/visual.ts` already has the canonical definition text, which was reused. Terminal means any status except `running`.

**What was added.** `shared/runComparison.ts` (pure model), the `#/runs/compare` route and query parsing, `CompareRunsPage` (selectors, link validation, stale-answer protection), `RunComparisonView`, entry links on Test Runs and on a run's page, tests, README section, D-038, a real screenshot (`docs/images/06-compare-runs.png`).

**Real demonstration.** One synthetic journey on the demo site, run twice with its journey and step ids kept, with one documented change between the runs (step 3's expected text "Task complete" to "Task NOT complete"): Run A `a5699834-2917-406e-838d-8364762172b9` passed, Run B `ecc15789-dbf0-4e8a-adbc-300c2fa447c0` failed at step 3 (the page still said "Task complete"). Run B's accessibility scan was recorded as skipped (the final page state was not reached), so no counts were compared. The page showed exactly this, including each run's own screenshot.

**Remaining gaps.** Side-by-side only (no calculated image difference); no cross-journey comparison; not verified with a screen reader; the active-run case is covered by the pure model test, not by a UI test (a run cannot be held in "running" deterministically).

## Day 15: 2026-12-16

**Intended milestone.** One documented command (`npm run example:ci`) that a developer can run from a fresh checkout to import a
committed journey file into a new project and run it, using only the public CLI and API, with a saved summary, diagnostics and cleanup.

**Status:** complete. Source commit `a7548bf` passed GitHub Actions run 49664375694 (see VALIDATION.md). Day 11 external feedback is still pending.

**Starting point.** `scripts/smoke.mjs` already starts the processes and exercises the CLI, but it is an internal assertion script (no
summary, no ownership proof of the ports, no report, no documented failure semantics) and it creates its journey over the API, not from the
committed file. No developer-facing example existed, so a new one was added rather than extending smoke.

**What was added.** `examples/ci-import-run/run.mjs`, its tests (`run.test.mjs`, plus a deliberately misbehaving stand-in CLI in
`test-support/` used only by tests), `docs/EXAMPLE_CI.md`, the `example:ci` script, a CI step with an always-uploaded 7-day artifact,
D-037. The example reuses `docs/examples/start-task.journey.json` from Day 14.

**Remaining gaps.** Only the synthetic demo is covered; adapting needs a small edit of the script; not verified on macOS or from a Windows console Ctrl+C.

## Day 14: 2026-12-16

**Intended milestone.** Export one saved journey to a portable JSON file; preview an import into an explicitly
chosen project without saving anything; apply it to create one new journey; run that journey separately.

**Status:** complete. Source commit `08e7c41` passed GitHub Actions run 49661987414 (details in [VALIDATION.md](VALIDATION.md)). Day 11 status is unchanged: internal walkthrough completed; external feedback pending.

**Starting point (inspected, not assumed).** No export or import existed. The editor's validation
(`shared/validation.ts`) **trims** text before saving, journey names are **not unique**, `createJourney` already
runs inside the store's serialized read-modify-write and writes atomically (temp file, flush, rename), step ids are
generated by the store, and the API body limit is 256 KiB. Project creation does not require an approved run target.
Those facts decided the design: strict rejection of text that trimming would change, no renaming, and reuse of
`createJourney`.

**What was added.**

- `shared/journeyFile.ts`: the format (`journeyledger.journey`, version 1), strict validation (unknown fields, actions
  and untrimmed text are errors; the editor's own validator supplies the length, path and selector rules) and the
  export builder, which refuses a journey it cannot represent exactly.
- `server/journeyImport.ts` and three routes: `GET /api/journeys/:id/export`, `POST /api/journey-imports/preview`
  (reads only) and `/apply` (revalidates, then creates through the store, with a destination check inside the lock).
  `JsonStore.createJourney` gained an optional `checkProject` callback.
- CLI: `journeys export`, `journeys import`, `journeys import --apply` (`cli/commands.ts`, `cli/files.ts`,
  `cli/api.ts`). Export writes a new file only (temp file, flush, hard link: an existing file is never replaced and a
  failed write leaves nothing). Import reads at most 192 KiB of strict UTF-8, checks the file locally, then sends it.
  `--apply` is sent once; a lost answer is exit 3.
- `docs/JOURNEY_FILE.md`, `docs/examples/start-task.journey.json` (a real export of a synthetic demo journey),
  README section, D-036, 49 new tests, and four more CLI steps in the CI smoke test.

**Release candidate.** The `v0.1.0` draft still targets `81ba93e` and does not contain Days 12, 13 or 14. Nothing was
published or retargeted.

**Remaining gaps.** One journey per file; no bulk import and no update/overwrite; selectors are checked for form but
not against the destination page, so an imported journey can fail on a different application; the file is plain text
with no signature or checksum; the web interface has no import or export button (CLI only); there is no run-history
command, so an uncertain `--apply` is resolved by listing the project's journeys.

## Day 13: 2026-12-15

**Intended milestone.** A small local command-line client for the running service: list projects and journeys,
start one saved journey and wait, and read an existing run, with human and JSON output, exit codes and bounded
waiting, tested and covered by the existing CI.

**Status:** implemented and verified locally and on GitHub Actions (run 49649569734 on commit `1a2db28`, details in
[VALIDATION.md](VALIDATION.md)). Day 11 status is unchanged: internal walkthrough completed; external feedback pending.

**Starting point.** No CLI existed (only `scripts/dev.mjs` and the seed/theme helpers). The API already provided
everything needed: `GET /api/projects`, `/api/journeys?projectId=`, `/api/runner` (limits, including `runMs`),
`POST /api/runs` (202 with the full run, 409 `run_busy`, 422 for a target that is not approved, 404, 400),
`GET /api/runs/:id` (full record) and `GET /api/visual/runs/:id` (comparison summary). Day 12 CI was green on
`2815c17`. `npm test` already includes any `*.test.ts` under the include globs, so the CLI tests needed only a new glob.

**What was added.** `cli/` (`args.ts`, `api.ts`, `commands.ts`, `format.ts`, `help.ts`, `main.ts`), the `cli` npm script,
`cli/cli.test.ts` (33 tests), three CLI steps in `scripts/smoke.mjs`, a README section, D-035. One shared helper
(`summariseEvidence`) now accepts a smaller structure; nothing else outside `cli/` changed in behaviour.

**Design notes.** The CLI reads, then sends one start request, then polls. Names and server text are printed as
plain text. The visual-comparison line is read after a run finishes and is "unavailable" (with the reason) if that
read fails, never "no differences". The accessibility line is "not requested" unless the service recorded a scan.

**Release candidate.** The `v0.1.0` draft still targets `81ba93e` and does not contain Day 12 or Day 13. Nothing was
published or retargeted.

**Remaining gaps.** Ctrl+C was tested in-process everywhere and against a real child process on Linux (CI, passed);
on Windows a real console Ctrl+C was not exercised. There is no run-history command, so recovery after an unconfirmed
start uses the web interface. No cancellation exists on the service side. Only the default Windows and Linux/Node 24
setups were run.

## Day 12: 2026-12-15

**Intended milestone.** Check relevant changes automatically on GitHub Actions: reproducible install,
the existing quality checks, tests, build, and a bounded Chromium smoke test, with failure diagnostics and
documentation. No deployment, release or repository-rule changes.

**Status: CI verified on GitHub for commit `be90bb2`** (the workflow's first run, below). Day 11 status is
unchanged: internal walkthrough completed; external feedback pending.

**Starting point.** No `.github` folder existed, so there was no CI to reuse. `main` was `81ba93e`. The
repository uses npm with a committed `package-lock.json` (`npm ci` applies), Node `engines`
`^22.18.0 || ^24.0.0 || >=26.0.0` and no `.nvmrc`. Scripts: `typecheck`, `lint`, `format:check`, `test`
(`vitest run`, not watch mode), `build`. Tests use temporary folders and port 0, so they do not collide.
Actions are enabled on the private repository (`allowed_actions: all`).

**What was added.**

- `.github/workflows/ci.yml` (workflow CI, job Checks): triggers `push` to `main`, `pull_request`,
  `workflow_dispatch`; `contents: read`; per-branch/PR concurrency; `ubuntu-24.04`, Node 24; steps as in the
  README table; failure-only upload of `test-results/` and `smoke-out/` for 7 days. Actions are pinned to full
  commit SHAs resolved from the release tags (`actions/checkout` v7.0.1, `actions/setup-node` v7.2.0,
  `actions/upload-artifact` v7.0.2).
- `scripts/smoke.mjs` and `npm run smoke`: starts the real service and demo site as child processes on free
  loopback ports with a temporary data file, then over HTTP creates a project and a 3-step journey, runs it,
  and asserts a terminal `passed` result, 3 passed steps, 3 captured screenshots with real sizes, a fetchable PNG
  of the recorded size, and a refused run for an origin that was not approved. It stops its processes by id.
- README "Continuous integration" section; D-034; CLAUDE.md rule; changelog line.

**Why a new smoke script and not more tests.** The Vitest suite (326 tests) already runs real Chromium for runs,
baselines, comparisons, accessibility and the offline report, so those were reused as they are. What no test
covered is the real start-up path: `server/main.ts` and `server/demo/main.ts` as separate processes with
environment variables and an approved origin.

**Observed results.** Local and remote results are in [VALIDATION.md](VALIDATION.md) (Day 12). The first run on
GitHub passed every step on the first attempt: nothing was fixed after the push, and no retries were added.

**Release candidate.** The draft prerelease `v0.1.0` was retargeted to `81ba93e` (Day 11) at the owner's
request. It does **not** contain Day 12. It is still a draft and no tag exists; nothing was published or
retargeted today.

**Remaining gaps.** The failure-diagnostics upload has not run on GitHub (it only runs on failure and no
failing commit was pushed on purpose); only Linux and Node 24 are checked; no browser-binary cache (each run
downloads Chromium, about 5 seconds here); the smoke test covers one passing journey, not a failing one.

## Day 11: 2026-12-15

**Intended milestone.** Evaluate the first-use experience, fix up to three demonstrated usability
problems, and prepare a feedback session. No new product features.

**Status: internal walkthrough completed; external feedback pending.** No human session has
happened. Nothing here shows that a new person finds the interface intuitive.

### Evaluation set-up

- Starting point: `main` at `d1020cf` (the Day 10 candidate; the draft release `v0.1.0` still targets
  it and **does not contain today's changes**).
- **Internal engineering walkthrough** by the AI that built the product, so it is _not_ an unfamiliar
  participant. A fresh browser context, an empty isolated data file (`data/demo/...`, git-ignored),
  synthetic demo data only, the documented commands. The user's real `data/journeyledger.json` was
  checked before and after (same size and modified date).
- Working assumption for the audience (not validated): a developer or testing student who has never
  used JourneyLedger.
- Environment: Windows 11, Node 26.15.0, Chromium 160.0.8195.19 headless, 1280 x 900 window.

### Assistance log (internal walkthrough)

| Need                                                                                         | Where                                                                                                                                           |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Prior knowledge of the product, its routes (`#/visual-changes`), test ids and the demo steps | Throughout. The reviewer is not a newcomer; this limits what the walkthrough can show.                                                          |
| A guessed URL (`#/visual`)                                                                   | One guess that was a 404; the sidebar link was the real path. Not counted as a defect.                                                          |
| Source and log inspection                                                                    | **Only after** F-01 failed, to find why (Vite's log showed it watching the report folder). Everything else was observed without reading source. |
| An undocumented command                                                                      | None. The README and demo guide commands worked as written (see F-01 for the one failing step).                                                 |

### Task outcomes (internal walkthrough only)

| Scenario                        | Outcome                                                                                                                                                                                                                                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A. Run and understand a journey | Completed with assistance (prior product knowledge). Starting action, validation messages, result, failure explanation and per-step screenshots were all present. Progress: the run page opened on "Loading the run…" and showed the finished result after 2.4 s for the demo journey (measured once). |
| B. Understand a visual change   | Completed with assistance (prior knowledge). Approval is a deliberate review-and-confirm step naming project, journey, step and viewport; baseline version is shown (`v1`); functional and visual results are separate. One unexplained disabled button (F-03).                                        |
| C. Review and share evidence    | **Not completed** at first: report export failed (F-01). Completed with assistance after the fix: findings, ZIP, extraction and offline opening worked (9 images, 0 scripts, 0 external requests in the Day 10 check).                                                                                 |

### Findings

Evidence source for all rows: **internal walkthrough observation** unless marked. "Why" is stated
separately and is the reviewer's explanation, not a user's.

| ID   | Scenario | Observed (what happened)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Reproduce                                                                                                                                         | Consequence                                                                            | Severity | Correction                                                                                                                                        | After the correction                                                                                                                                                                                                               |
| ---- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-01 | C        | **Generate report failed**: "The report could not be written (EPERM: operation not permitted, rename …/reports/.tmp-… -> …)" (HTTP 500), and the open page reloaded. Reproduced 2 of 2 times before the fix, with the data folder inside the repository as the demo guide documents (`data/demo/...`) and `npm run dev` on Windows. Day 10's check used a data file _outside_ the repository and missed it. Why (explained after inspecting the log): Vite's dev server watches the repository, including `data/`, and Windows will not rename a watched folder. | `$env:JOURNEYLEDGER_DATA_FILE="data/demo/journeyledger.json"`, `npm run dev`, `npm run demo:seed`, run a journey, open it, press Generate report. | The export task could not be completed with the documented set-up. Blocker.            | High     | `server.watch.ignored` for `data`, `.journeyledger` and `evidence` in `vite.config.ts`.                                                           | Same steps: report created (HTTP 201) 4 of 4 times; the full demo workflow (approve, compare, change, scan, report) passed from the in-repository data folder. Not covered by an automated test (needs a running Vite on Windows). |
| F-02 | A        | The project form's own example, `http://localhost:3000`, creates a project that **cannot be run**; the reason ("not an approved target") first appears on the journey list, after also creating a journey. The form said nothing about approved addresses.                                                                                                                                                                                                                                                                                                       | Test Journeys is empty: Create your first project, use the example URL, create a journey, open the list.                                          | A person following the form's example reaches a disabled Run button two steps later.   | Medium   | The form lists the addresses the service can run, and after saving shows "This project cannot be run yet" with the reason and the README pointer. | Both verified in the real app; regression test added (workflow test, both cases).                                                                                                                                                  |
| F-03 | B        | **"Compare run with baselines"** is a prominent, disabled button with no explanation when no baseline exists (it gave no hint and no way to ask why).                                                                                                                                                                                                                                                                                                                                                                                                            | Run a journey for the first time, open the run, read the Visual comparison section.                                                               | Reader cannot tell if comparison is broken or not yet possible.                        | Medium   | A line under the button says what is missing and the next step; the button points to it with `aria-describedby`.                                  | Verified in the real app; regression test added.                                                                                                                                                                                   |
| F-04 | C        | The **Generate report** button is 3,503 px down a 3,684 px page (about four screens at 900 px) with no way to jump. Whether people miss it is **untested**.                                                                                                                                                                                                                                                                                                                                                                                                      | Run any journey with an accessibility scan, measure.                                                                                              | Evidence export depends on scrolling to the bottom.                                    | Low      | "Jump to" buttons (Steps, Visual comparison, Accessibility, Evidence report) that scroll and move keyboard focus to the heading.                  | Verified in the real app (focus lands on the report heading); regression test added. Does it help a real person? Still a **hypothesis**.                                                                                           |
| F-05 | B        | After approving, a step reads "Cannot be approved: This screenshot is already the active baseline (v1)", which sounds like an error.                                                                                                                                                                                                                                                                                                                                                                                                                             | Approve step 1, read the step.                                                                                                                    | Possible misreading.                                                                   | Low      | Not changed: backlog.                                                                                                                             | –                                                                                                                                                                                                                                  |
| F-06 | C        | The findings page shows about a screen of scan metadata (page, checkpoint, tags, scope, budget) before the summary and the violations list.                                                                                                                                                                                                                                                                                                                                                                                                                      | Open any findings page.                                                                                                                           | The finding itself is below the fold at 900 px. Whether that matters is **untested**.  | Low      | Not changed: backlog.                                                                                                                             | –                                                                                                                                                                                                                                  |
| F-07 | B        | The controlled visual change (`npm run demo:theme -- changed`) is a terminal command; there is no control in the application.                                                                                                                                                                                                                                                                                                                                                                                                                                    | –                                                                                                                                                 | A participant cannot trigger it; the facilitator must. By design for a synthetic demo. | Info     | Documented in the user-testing guide (facilitator step).                                                                                          | –                                                                                                                                                                                                                                  |

Not a finding: the empty states on every page named a clear next action, validation messages kept
the input and said what to fix, a failed run named the failing step and the text actually found, and
the "functional checks passed · visual review incomplete" wording kept the categories apart.
These observations come from one reviewer who knows the product.

### What changed

- `vite.config.ts`: do not watch the runtime data folders (F-01).
- Project form: runnable-address hint and "cannot be run yet" notice (F-02).
- Run page: reason for the unavailable compare button (F-03); "Jump to" section buttons (F-04).
- Three regression tests (326 tests in all). New [USER_TESTING.md](USER_TESTING.md).
- Count: three usability improvements (F-02 to F-04) plus one prerequisite defect (F-01), which
  blocked the walkthrough and is therefore outside the "up to three" limit.

### Correction to Day 10

The Day 10 handoff said the demo workflow was verified and that no defect was found. It was
verified with data **outside** the repository, so the in-repository default (and the documented
demo path) failed at report generation (F-01). The draft release `v0.1.0` targets `d1020cf`,
which has that defect: update the draft before publishing it.

### Backlog (prioritised, none started)

1. Run the feedback session with real participants ([USER_TESTING.md](USER_TESTING.md)); re-rank this list.
2. F-05 and F-06 wording and layout.
3. Report generation should survive a watched or briefly locked folder on its own (retry or copy
   fallback), so a data folder placed anywhere under a watcher cannot break export.
4. The remaining Day 10 backlog (CI on more than one OS, more step types, deletion, run cancel, Git revision).

### Remaining questions

Whether the audience assumption holds; whether people find the scan checkbox and the report button
unaided; whether "unreviewed" and "visual change" mean to a newcomer what the interface intends.

## Day 10: 2026-12-15

**Intended milestone.** Final documentation, real screenshots, a repeatable demo and a first
release candidate (0.1.0). No new product features.

**Status: implemented and verified on a clean clone; results are in [VALIDATION.md](VALIDATION.md) (Day 10).** The
tested commit SHA is recorded in the draft release and the handoff, not in a tracked file.

### Starting assessment

- Evidence from Day 9: 323 tests, a clean `npm ci` copy, the full workflow in real Chromium.
- Repository facts checked: branch `main`, remote `https://github.com/rafsancoder/journey-ledger.git`
  (private, MIT shown by GitHub), no tags, no releases, no CI configuration, `package.json` version
  `0.0.1` and `private: true`, `LICENSE` is MIT with copyright holder `rafsancoder`.
- No release-blocking defect was known. The documented limitations from Day 9 stay as limitations.

### What changed

- Version `0.0.1` to `0.1.0` with `npm version 0.1.0 --no-git-tag-version` (`package.json` and
  both version fields in `package-lock.json`). `private: true` stays (the package is not meant for npm).
- README rewritten at the top: what the tool is for, a concrete example, a screenshot, and honest
  status; added "How it runs" (architecture diagram, stop/restart, updating and keeping data,
  tested environment) and a troubleshooting table of problems that were actually reproduced.
  A garbled status paragraph (control characters from an earlier edit) was removed.
- New [DEMO.md](DEMO.md) with the eleven-step walk-through; every expected observation was taken
  from a real run, and the facts that differ between runs (scan counts, pixel counts) were
  re-read from the saved data.
- Five real screenshots in `docs/images/` with a provenance note
  ([images/README.md](images/README.md)).
- `CHANGELOG.md`, [RELEASE_NOTES_0.1.0.md](RELEASE_NOTES_0.1.0.md) and
  [PORTFOLIO.md](PORTFOLIO.md).

### How the screenshots were captured

A script in the scratch folder (not in the repository) drove the real web app in headless
Chromium through the demo guide on an empty, isolated data file, so every image is from a run
made that day. One image (the comparison page) was re-taken from the same saved state because
the first capture was taken before the three images had finished loading; the saved data and the
run were the same. The exported-report image was taken by opening the extracted ZIP from disk
with network requests blocked: 9 images loaded, 0 scripts, 0 external requests.

### Findings

- No defect that blocks install, the demo or truthful reporting was found, so no source code was
  changed. History survived a restart (3 runs, 1 report, visual state) when the service was
  started again on the same data file.
- Not fixed, documented: CI does not exist; macOS and Linux are untested; licence is still
  "proposed".

### Remaining work (not started)

See [PORTFOLIO.md](PORTFOLIO.md) for the five prioritised improvements.

## Day 9: 2026-12-15

**Intended milestone.** Integration testing, reliability fixes and usability repairs for the existing
local MVP. No new product features.

**Status: implemented, verified, approved by owner and pushed** to `origin/main`.

**Readiness verdict: ready for Day 10 with clearly documented minor limitations.** No blocking
defect remains open. This is not a claim that the application is production-ready, fully secure or
fully accessible.

**Starting state.** `main` equal to `origin/main` at `d8f4fff`, tree clean, 318 tests green. `AGENTS.md`
does not exist.

### Issues found, fixes and verification

| #   | Issue                                                                                                                                                                                                                                                                                                                                                                                                       | Impact                                                                                   | Reproduction evidence                                                                          | Fix / status                                                                                                                                                  | Verification                                                                                                   |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1   | UI text from earlier days was false: the journey editor said "Nothing runs yet: running journeys is planned for Day 4", the post-save notice said the journey "has not been run: … planned for Day 4", the viewport hint said "only saved for now", and **Overview** said "Accessibility scans are not available yet", "No scans run yet" and "Scanning is planned for Day 7" even when saved scans existed | Misleading: a user is told features do not exist, and the Overview hid real scan results | Seen in the real browser during the first journey save and on the Overview after scans existed | **Fixed.** Texts corrected; Overview lists scanned runs with their real status, shows a number only for a completed scan, and says "none completed" otherwise | New test (Overview with a skipped scan), updated workflow test, browser check                                  |
| 2   | Keyboard focus fell to `<body>` when the baseline review opened (its button is replaced) and again when it was cancelled                                                                                                                                                                                                                                                                                    | A keyboard user lost their place and had to tab from the top of the page                 | Focus read as `BODY` after pressing Enter on "Review to approve as baseline"                   | **Fixed.** Focus moves into the review; on close it returns to the opening button (or the section heading after an approval)                                  | Extended cancel test asserts both moves; browser check                                                         |
| 3   | Final save of a finished run was tried only twice (about 0.2 s apart)                                                                                                                                                                                                                                                                                                                                       | Three transient write failures left a finished run "Running" in the list until restart   | New test with a store that fails the first 3 saves of a finished run: record stayed `running`  | **Fixed.** Up to 6 attempts over about 8 s                                                                                                                    | `server/integration.test.ts` (retry succeeds; persistent failure frees the slot and restart recovers)          |
| 4   | Long unbroken names, selectors and error text widened the whole page at 360 px (Overview, Runs, Accessibility, Visual changes lists, Projects, run detail failure message)                                                                                                                                                                                                                                  | Horizontal page scroll and clipped headings on a phone                                   | Page width 518–836 px at a 360 px window with a 70-character journey name and a long selector  | **Fixed** with `overflow-wrap: anywhere` on `body` plus link/heading classes                                                                                  | Re-measured all main routes at 360 and 768 px in the browser pane. **No automated test** (jsdom has no layout) |
| 5   | Tables in the exported `index.html` made the page about 496 px wide in a 360 px window                                                                                                                                                                                                                                                                                                                      | A report opened on a phone needed whole-page sideways scrolling                          | Measured with Chromium on the extracted package                                                | **Fixed.** Each table sits in a focusable scrolling box                                                                                                       | New assertion in the offline test (page width ≤ window at 360 px)                                              |
| 6   | "Review to replace baseline" was offered for the very screenshot that already was the active baseline                                                                                                                                                                                                                                                                                                       | Pointless identical version could be created                                             | Seen after approving step 1                                                                    | **Fixed.** Not offered; reason shown                                                                                                                          | Extended approval test                                                                                         |
| 7   | README: seed adds four journeys (docs said two and three), `demo:a11y` missing from the commands table, setup used `npm install` instead of the lockfile; sidebar footer said "Day 8 build"                                                                                                                                                                                                                 | Wrong setup expectations                                                                 | Followed the README in a clean copy                                                            | **Fixed** (`npm ci`, correct counts)                                                                                                                          | Clean-copy run below                                                                                           |

Reviewed with **no defect reproduced**: simultaneous start requests (also over HTTP: one 202, one 409 `run_busy`); a real kill of the service mid-run (run became Interrupted, no browser process left); malformed JSON (every read and write answered `store_corrupt`, file byte-identical); path traversal and encoded-path probes on artifact and report URLs (all 404); non-loopback Host and Origin (403); unapproved port (422), `file:`, remote, protocol-relative and absolute-URL targets (400); unknown record URLs (clear "not found" panels); polling (stops on unmount, key change and completion; read, not stress-tested); mobile menu (focus in, background inert, Escape returns focus); screenshot proportions (1.59 shown vs 1.60 natural at 360 px); editing a journey (baseline not reused, old runs unchanged); a refresh during a run (only reads; a second start is refused).

Concerns **measured and not changed**: image comparison and ZIP work is synchronous. A worst-case permitted 8-megapixel comparison blocked about 2.5 s in a script (decode 0.64 s, compare 1.76 s, diff encode 0.39 s) and a 150 MB ZIP 0.33 s. Screenshots come only from the runner's 1280×800 or 390×844 windows (about 1 megapixel, roughly a tenth of that), so the realistic block is a fraction of a second; the limits (10 MB, 8 MP, 150 MB) are enforced. Not moved to a worker. The store rereads the whole JSON file per request: 25 ms for a synthetic 200-run, 6 MB file.

### Full workflow, in the real UI and real Chromium (isolated data folder)

Created a project (keyboard only: typed the name, Tab, typed the URL, Enter) and a journey
(Navigate, Click, Assert text); a deliberately incomplete save kept every typed value and named the
two empty fields; saved; refreshed; ran it with the accessibility scan (a double Enter started one
run); saw 3 passed steps, 3 screenshots and a completed scan with 2 rules with violations;
screenshots showed **Unreviewed** (not "passed"); approved step 1 as a baseline from the keyboard (Tab to the button, Enter) and step 3 with a click;
re-ran and compared (2 matched, step 2 still unreviewed); switched the demo look and re-ran:
**functional Passed with 2 visual changes (6,574 differing pixels each)**; generated a report from the
run page, downloaded the ZIP, extracted it, **stopped the service, demo site and web app**, opened
`index.html` with the network blocked (9 images loaded, 0 scripts, 0 external requests, 0 console
errors); restarted the service and found the project, journey, 3 runs, 4 comparisons and the report.

### Limitations that remain

- Single process, single user: two services on one data folder are not detected.
- If the final save of a run fails for about 8 s, the list shows it as running until restart.
- Other journeys' Run buttons stay enabled while a run is active; pressing one shows the 409 message.
- The responsive fixes (issue 4) have no automated test; the executable check was a script in the browser pane.
- Keyboard and layout were checked in one Chromium-based pane on Windows only; no screen reader.
- Comparison and ZIP work is synchronous (see measurements); fine at the sizes the runner produces.
- Only Windows 11 and Node 26.15.0 were run (see VALIDATION).

### Commit SHA

`3a9d7008f9742dbfed4196697a8d3c64852bb962` (`day-09: fix integration issues and verify core workflows`).

### Next planned milestone

Day 10: final documentation, screenshots, demo and release. Not started.

## Day 8: 2026-12-15

**Intended milestone.** From a finished run, generate an evidence report built only from recorded
evidence; preview it; download a ZIP with `index.html`, `report.md`, `manifest.json` and the exact
images; open it offline; reopen older reports unchanged.

**Status: implemented, verified, approved by owner and pushed** to `origin/main`.

**Day 7 review.** `main` equal to `origin/main` at `18e6de0`, tree clean at the start. Run
snapshots, screenshot records, baseline versions, comparison records, scan results, the existing
Reports placeholder and the demo fixtures were read, and the existing 291 tests were still green
before changes. `AGENTS.md` does not exist. No earlier feature was rebuilt.

### What was done

- `shared/report.ts`: the typed `ReportModel`, record, manifest and limits.
- `server/reports/buildModel.ts`: one pure function that freezes a store snapshot plus read image
  bytes into the model (four separate results, steps, screenshots, visual rows, comparisons with
  their exact baseline versions, scan, environment, three kinds of revision, limitations, gaps).
- `renderHtml.ts`, `renderMarkdown.ts`, `labels.ts` (shared wording and counts), `escape.ts`
  (HTML and Markdown escaping, https-only links, generated asset paths).
- `reportManager.ts`: validation (a run id and optional comparison ids only), eligibility (finished
  runs; refuses an active run), selection and cross-run checks, image probing (missing, unusable,
  size or checksum mismatch are gaps, not errors), limits, ZIP via `fflate` (read back and verified),
  temp folder then rename, then record in the existing serialised store, startup cleanup.
- Store: additive `reports` array (no schema bump; older files read as no reports).
- API: `POST/GET /api/reports`, `GET /api/reports/:id`, `GET /api/reports/:id/files/<fixed name>`.
- UI: Reports page (list with ready / evidence-incomplete / package-missing states), report page
  (record, warnings, download, extraction steps, sandboxed HTML preview, Markdown text), and a
  "Generate report" section on every run page.
- Demo: `/a11y` now also honours the demo look switch so one real report can contain a real scan
  and a real visual change (the default look is byte-for-byte what Day 7 served).
- Fix to an older test: the placeholder test used Reports; it now uses Settings.
- Decisions D-027 to D-030.

### Files changed

New: `shared/report.ts`, `server/reports/{buildModel,renderHtml,renderMarkdown,labels,escape,reportManager}.ts`,
`server/reports/reports.test.ts`, `src/features/reports/{labels,GenerateReportButton,ReportSection,ReportsPage,ReportDetailPage}.tsx`,
`src/features/reports/reports.test.tsx`.
Changed: `shared/types.ts`, `server/{app,main,store}.ts`, `server/demo/demoServer.ts`,
`src/App.tsx`, `src/App.test.tsx`, `src/api/client.ts`, `src/app/{routes.ts,Sidebar.tsx}`,
`src/features/runs/RunDetailPage.tsx`, `package.json`, lockfile, README, CLAUDE.md and docs.

### Tests executed and actual results

`npm run check` exit 0: 23 files, **318 tests passed** (291 before: 27 new, 19 real-browser/service
and 8 UI). `npm run build` exit 0. `npm audit`: 0 vulnerabilities. A manual walkthrough with real
runs, a real baseline, a real visual change and a real scan, then a ZIP opened offline with
JourneyLedger stopped; see `docs/VALIDATION.md`.

### Known issues and limitations

- One run per report; no PDF, sharing, email, hosting or report-to-report diff.
- The repository address, working-tree dirty flag and tested application's revision are not
  recorded by any version, so reports say "Not recorded" / "Unknown" and make no commit links.
- A report and its unpacked copy use about twice the disk space of the ZIP; nothing deletes reports.
- Markdown was rendered with one renderer (`marked`, outside the repo); other viewers differ and
  some auto-link plain URLs in text.
- The preview iframe uses `sandbox="allow-same-origin"` (no scripts); see D-028.
- A disk-full or crash in the middle of a write was simulated (a failing write function), not
  provoked for real. Windows and one Chromium only.

### Commit SHA

`930d44054078762b86b1d3f71b614aea9ee64826` (`day-08: add portable HTML and Markdown evidence reports`).

### Next planned milestone

Day 9: integration testing, security hardening and reliability improvements. Not started.

## Day 7: 2026-12-14

**Intended milestone.** Optional automated accessibility scan of a journey's final page state,
with findings, guidance and saved results, kept separate from the functional result, screenshot
availability and visual comparison.

**Status: implemented, verified, approved by owner and pushed** to `origin/main`.

**Day 6 review.** `main` equal to `origin/main` at `b33d083`, tree clean at the start. The
existing suite passed against the Day 7 changes (249 tests) before new tests were added. Popup
and origin guards, deadlines, cleanup, snapshots and JSON persistence were read, not assumed.
`AGENTS.md` does not exist.

### What was done

- Dependency: `axe-core` 4.14.1 (MPL-2.0, unmodified), loaded from `node_modules`. Used directly,
  not through `@axe-core/playwright`, because that wrapper opens an auxiliary page that the popup
  guard rightly rejects (D-023).
- `shared/accessibility.ts`: scan types, the central rule profile (`wcag2a`, `wcag2aa`, `wcag21a`,
  `wcag21aa`, `wcag22aa`, all verified present), statuses, safe documentation-link check, wording.
- `server/accessibility/engine.ts` (inject, run, record, profile check) and `normalise.ts`
  (engine result → stored findings; violations / needs review / passes / inapplicable kept apart,
  nested targets and `null` impact preserved, size caps with counted omissions).
- Runner: `executeRun` scans once after all steps passed and the last screenshot attempt, before
  the context closes; budget min(10 s, remaining − 1.5 s), skipped when too little; at the budget
  the page is closed so the browser really stops; outcome only on `run.accessibility`. Statuses
  `skipped`, `timeout`, `error`, `interrupted` carry no results. `runManager` saves the scan
  configuration with the run at start; the active slot is still released only after cleanup and
  save. Startup recovery marks an unfinished scan `interrupted`. New limit
  `JOURNEYLEDGER_ACCESSIBILITY_TIMEOUT_MS`.
- API: `POST /api/runs` accepts optional `accessibility` (real boolean only). No schema bump:
  older runs have no record and read as "not scanned".
- UI: the Accessibility item is real (list of scanned runs; findings page with scope, engine,
  checkpoint, counts, impact filter, violations and needs-review, passed / not applicable lists);
  an "Accessibility scan" section on the run page; an unticked "Include accessibility scan"
  checkbox beside Run journey; a "New run with accessibility scan" button on unscanned runs; scan
  badge on the runs list. Snippets render as text; help links are validated.
- Demo: `/a11y` page with two deliberate problems, `npm run demo:a11y -- fixed|broken`, a fourth
  example journey. The main demo page is unchanged.
- Decisions D-023 to D-026.

### Files changed

New: `shared/accessibility.ts`, `server/accessibility/{engine,normalise}.ts`,
`server/accessibility/{accessibility,normalise}.test.ts`, `server/demo/a11yCli.ts`,
`src/features/accessibility/{labels,AccessibilityPage,AccessibilitySection,FindingsPage}.tsx`,
`src/features/accessibility/accessibility.test.tsx`.
Changed: `shared/types.ts`, `server/{app,store}.ts`, `server/runner/{config,executeRun,runManager}.ts`,
`server/demo/{demoServer,main,seed}.ts`, `src/api/client.ts`, `src/App.tsx`,
`src/app/{routes,Sidebar}.ts(x)`, `src/features/runs/{RunDetailPage,RunJourneyButton,RunsPage}.tsx`,
`package.json`, lockfile, README, CLAUDE.md and docs.

### Tests executed and actual results

`npm run check` exit 0: 21 files, **291 tests passed** (249 before: 42 new — 16 real-browser, 9
synthetic-shape and link-safety, 17 UI). `npm run build` exit 0. `npm audit`: 0 vulnerabilities.
Manual walkthrough of the failing and corrected demo in the browser pane with a temporary data
file; see `docs/VALIDATION.md`.

### Known issues and limitations

- One scan, main document only, final state of a successful journey. No iframe contents, per-step
  scans, crawl, rule selection, suppression, assignment, fixes or reports.
- Automated results are partial and the profile is a subset of WCAG; best-practice rules are not
  included. Manual assessment is still needed.
- The engine shares the page's JavaScript world; use only on pages you run locally.
- Real needs-review output was not produced by the demo; that shape is covered by synthetic
  fixtures only. The new screens were not scanned or tested with a screen reader.
- Windows and one Chromium only.

### Commit SHA

`ff7ecf2d85643c2bc6f91711429109b92ba18152` on `origin/main` (verified with `git ls-remote`). Recorded in a follow-up commit.

### Next planned milestone

Day 8: local HTML and Markdown evidence reports with Git commit association. Not started.

## Day 6: 2026-12-14

**Intended milestone.** Explicit baseline approval and visual comparison: review a screenshot
from a passed run, approve it as a baseline, run again, compare, inspect baseline / current /
difference, approve an intended change as a new version, and reopen older comparisons
unchanged. Functional result, screenshot availability and visual result stay separate.

**Status: implemented, verified, approved by owner and pushed** to `origin/main`.

**Day 5 review.** `main` equal to `origin/main` at `15f76b1`, tree clean. `npm run check`
passed (202 tests) before any Day 6 change; Day 5 screenshots surviving a restart is covered by
its restart tests and was also seen in the browser on Day 5. `AGENTS.md` does not exist.

### What was done

- Dependencies (licences and versions checked with `npm view`, `npm audit` 0 vulnerabilities):
  `pixelmatch` 8.0.0 (ISC), `pngjs` 7.0.0 (MIT), dev `@types/pngjs` 6.0.5. D-018.
- `shared/visual.ts`: comparison policy, execution fingerprint definition (versioned `fp1`),
  match scope key, capture-context extraction and compatibility rules, baseline and comparison
  types, visual states, run-level summary. Store schema 3 (versions 1 and 2 still read).
- `server/visual/compare.ts`: bounded PNG decode, pixelmatch, never resizes; settings and
  library versions recorded. `visualManager.ts`: approval eligibility, immutable image copy,
  expected-active-version conflict check, sequential comparison flow, per-run state.
- `server/store.ts`: baselines (append-only), `activeBaselines` (separate pointer), comparisons
  (append-only), shape validation, runs used by a comparison are not dropped by the 200-run cap.
  `app.ts`: baseline, comparison and visual routes; artifact route also serves baseline and
  difference images; 409 `baseline_conflict`.
- Demo fixture: the demo site has a `changed` look (button and heading colour; same selectors
  and texts), switched with `npm run demo:theme` or `JOURNEYLEDGER_DEMO_THEME`.
- UI: per-step review-and-approve panel, compare actions, run-level "Functional checks passed ·
  visual changes detected" with coverage, a real Visual Changes page, a comparison viewer
  (`#/visual-changes/<id>`) with baseline, current, difference, colour legend, settings and
  original-resolution links, and a replace-baseline action. Overview panel and sidebar text
  updated.
- Decisions D-018 to D-022.

### Files changed

New: `shared/visual.ts`, `server/visual/{compare,visualManager,fixtures}.ts`,
`server/visual/{compare,baselines,endToEnd}.test.ts`, `server/demo/themeCli.ts`,
`src/features/visual/{labels,ApprovalReview,VisualSection,ComparisonDetailPage,VisualChangesPage}.tsx`,
`src/features/visual/visual.test.tsx`.
Changed: `shared/types.ts`, `server/{store,app,artifacts}.ts`, `server/runner/runManager.ts`,
`server/demo/{demoServer,main}.ts`, `src/api/client.ts`, `src/App.tsx`, `src/app/{routes,Sidebar}.ts(x)`,
`src/features/{overview/OverviewPage,runs/RunDetailPage,runs/Evidence}.tsx`, three existing
tests (schema version 3, two wording changes), `package.json`, lockfile, README and docs.

### Tests executed and actual results

`npm run check` exit 0: 18 files, **249 tests passed** (202 before: 47 new — 6 comparison
arithmetic, 28 baseline/comparison workflow, 10 UI, 3 real-browser). `npm run build` exit 0.
`npm audit`: 0 vulnerabilities. Real-browser A to G (automated, real Chromium) and a manual
walkthrough in the browser pane with a temporary data file; see `docs/VALIDATION.md`.

### Known issues and limitations

- Pixel comparison only: no ignore regions, masks, sliders or auto-tolerance. A step-2
  screenshot taken right after a click can legitimately differ run to run.
- One Chromium on one Windows machine was exercised; cross-machine rendering differences are
  documented, not measured. No reviewer identity exists (no accounts).
- No way to retire or delete a baseline, comparison or image (by design for now); storage grows.
- Comparison runs in the service process (bounded, one at a time); very large images are
  refused rather than processed.
- Baselines are not scoped by the tested application's revision (it is unknown).
- Windows and one Chromium-based browser pane only.

### Commit SHA

`1e50cc9c6aab16e8e6a5b61bcb1d8df6e50c9ec6` on `origin/main` (verified with `git ls-remote`). Recorded in a follow-up commit.

### Next planned milestone

Day 7: accessibility scanning with axe-core on the same pages, kept separate from functional
and visual results. Not started.

## Day 5: 2026-12-14

**Intended milestone.** Screenshot evidence and capture metadata: a run keeps a PNG after
each successful step and a best-effort one of a failed step, with the capture settings and
environment, viewable, openable and downloadable, and still there after a restart.

**Status: implemented, verified, approved by owner and pushed** to `origin/main`.

**Day 4 review.** `main` equal to `origin/main` at `0d8f39d`, tree clean. `npm run check`
passed (181 tests, including real Chromium runs) before any Day 5 change, so Day 4 was not
assumed.

### What was done

- `shared/types.ts`: `RunEvidence`, `ScreenshotRecord`, `CaptureEnvironment`,
  `SCREENSHOT_PROFILE`, `summariseEvidence`; `RunSummary` carries evidence completeness.
  Schema stays 2; `evidence` is optional so Day 4 runs still load.
- `server/artifacts.ts`: `ArtifactStore` (safe ids, atomic write, PNG size, cleanup of
  dropped runs).
- `server/runner/executeRun.ts`: `capture()` after each successful step and after a failed
  step; skips (with reasons) near the deadline or if the page is closed; never changes the
  step result. `runManager.ts` records the environment (OS, Playwright, revision, settings)
  and persists evidence with progress. `main.ts` reads the JourneyLedger revision once.
- `server/app.ts`: `GET /api/artifacts/:id` (`?download=1`).
- UI (`src/features/runs/Evidence.tsx`): screenshot beside each step, failure label, capture
  errors and skips, open original, download PNG, "Passed · screenshots incomplete" note on
  the run page and list, collapsible capture settings and environment, "not captured for
  this run" for older runs, missing-file message.
- Demo seed gains a mobile passing journey (desktop pass, mobile pass, mobile fail).
- Decisions D-016 and D-017.

### Files changed

New: `server/artifacts.ts`, `server/runner/evidence.test.ts`,
`src/features/runs/Evidence.tsx`, `src/features/runs/evidence.test.tsx`.
Changed: `shared/types.ts`, `server/store.ts`, `server/app.ts`, `server/main.ts`,
`server/runner/{executeRun,runManager}.ts`, `server/demo/seed.ts`, `src/api/client.ts`,
`src/features/runs/{RunDetailPage,RunsPage}.tsx`, `src/app/Sidebar.tsx`,
`src/features/overview/OverviewPage.tsx`, README and docs.

### Tests executed and actual results

`npm run check` exit 0: 14 files, **202 tests passed** (181 before; 13 new backend tests with
real Chromium, 8 new viewer tests). `npm run build` exit 0. Real runs in the browser pane:
desktop pass, mobile pass, mobile fail; the PNGs were opened and looked at. See
`docs/VALIDATION.md`.

### Known issues and limitations

- Viewport-only images, not compared with anything; may differ between computers.
- The "too little time left" skip path and a real disk-full are not exercised by a test
  (write failure is simulated; see VALIDATION).
- A thumbnail is capped in height, so on a phone-sized screen it is small; the original is one
  click away.
- No size limit on `data/artifacts` beyond the 200-run retention.
- Windows and one Chromium-based browser pane only.

### Commit SHA

`75aa49c0b53c5c7fa54c223ee1a1b240a7c1ca7e` on `origin/main` (verified with `git ls-remote`). Recorded in a follow-up commit.

### Next planned milestone

Day 6: baseline approval and visual comparison. Choose a saved screenshot as an approved
baseline for a journey step and viewport, compare later runs against it, and show differences.
Day 5 already stores the step id, viewport, real pixel size and capture profile that a
comparison needs. Not started; nothing of it exists.

## Day 4: 2026-12-14

**Intended milestone.** The first working local Playwright runner: run a saved journey in
Chromium, see per-step results, and find them again after a restart.

**Status: implemented, verified, approved by owner and pushed** to `origin/main`.

**Day 3 review.** `main` equal to `origin/main` at `9cf894a`, working tree clean, Day 3
data model, store, API and UI all present as documented. No Day 3 gaps blocked this work.

### What was done

- Added `playwright` 1.66.0 (Apache-2.0) and `npm run browser:install` (Chromium only).
- Runner (`server/runner/`): `config.ts` (limits, approved origins), `executeRun.ts`
  (launch, isolated context, request guard, setup visit, steps, guaranteed cleanup),
  `runManager.ts` (single active-run slot, persistence, startup recovery). D-013 to D-015.
- Run records: status model `running | passed | failed | error | interrupted`, per-step
  `pending | running | passed | failed | skipped`, snapshots of the project and journey,
  viewport, timings, run-level error, notes. Store `schemaVersion` 2, still reads Day 3 files.
- API: `POST /api/runs` (202, returns the run at once), `GET /api/runs`, `GET /api/runs/:id`,
  `GET /api/runner`. 409 when busy, 422 for unapproved target or too many steps.
- Request guard: only approved origins; every request is fetched by the service and every
  redirect hop is checked before the browser follows it. A test showed plain
  `route.continue()` would have let an off-origin redirect through; this was fixed (D-015).
- Demo website (`npm run demo`, 127.0.0.1:4180): button, status that changes 600 ms later,
  plus `/hang`, `/redirect-away`, `/server-error` for tests. `npm run demo:seed` adds an
  example project and a passing and a deliberately failing journey, only if missing.
- UI: Run journey button (journeys list and edit page, locks on click, explains when
  disabled), Test Runs list, run detail page that polls once a second while running,
  status badges, real run counts and recent runs on the Overview.
- `npm run dev` now also starts the demo site.

### Files changed

New: `server/runner/*`, `server/demo/*`, `server/runStore.test.ts`,
`src/api/usePolledLoad.ts`, `src/features/runs/*`.
Changed: `shared/types.ts`, `server/store.ts`, `server/app.ts`, `server/main.ts`,
`src/App.tsx`, `src/app/{routes,Sidebar}`, `src/api/client.ts`, `StatusBadge`,
`src/data/types.ts`, journeys and overview pages, tests, `package.json`, `scripts/dev.mjs`,
README and docs.

### Tests executed and actual results

`npm run check` exit 0: 12 files, **181 tests passed** (Day 3 had 151). `npm run build`
exit 0. `npm audit`: 0 vulnerabilities. 13 integration tests drive real Chromium against the
demo site. Manual walkthrough in the browser pane, including killing the app mid-run.
Details and what was not checked: `docs/VALIDATION.md`.

### Known issues and limitations

- Chromium only; no cancel button; one run at a time; no screenshots yet.
- The request guard is not a sandbox for hostile sites (WebSockets uncovered, responses
  buffered). Popup, download and multi-hop redirect handling exist but have no dedicated
  test (see VALIDATION).
- Chromium takes about 1 GB on disk; `npm test` now launches real browsers (about 24 s).
- Windows and one Chromium-based browser pane only.

### Commit SHA

`b38ed16603e2d30dee429b77f0108c003fc20495` on `origin/main` (verified with `git ls-remote`). This SHA was recorded in a follow-up commit.

### Next planned milestone

Day 5: capture desktop and mobile screenshots during a run and store them with the run's
metadata, locally and git-ignored. The runner already has the page and the per-step
structure, so a screenshot becomes one more piece of evidence on a step result. Not started.

## Day 3: 2026-12-13

**Intended milestone.** Project and test-journey management with reliable local JSON
persistence, replacing the Day 2 demonstration data.

**Status: implemented, verified, approved by owner and pushed** to `origin/main`.

**Day 2 review.** `main` equal to `origin/main` at `9762266`; `npm run check` passed (48
tests) before any change.

### What was done

- Data model and validation shared by browser and service (`shared/`): `Project`,
  `TestJourney`, three step types as a discriminated union with stable ids, a
  `schemaVersion`. Loopback-only base URLs, relative navigate paths, CSS-only selectors,
  literal "contains" text assertions, length limits (D-012).
- Local service (`server/`, plain `node:http`, 127.0.0.1:8787) with a JSON file store:
  serialised read-modify-write, temp-file + fsync + rename, retry on Windows file locks,
  missing file = empty app, malformed file = clear error and never overwritten (D-010,
  D-011).
- Projects: list, create, edit, empty/loading/saving/success/error states, field errors
  beside fields, input kept on failure, no delete.
- Journeys: list (project, viewport, step summary, "Not run"), create, edit, project select,
  viewport, ordered step editor (add, choose type, move up/down, remove) with plain controls
  and a live-region announcement; server re-validates everything.
- Overview now shows persisted counts; runs, comparisons and scans say "none yet". Demo
  data, the `DemoBadge` and the demo panels were deleted (supersedes D-009).
- Hash router extended with `#/projects/<id>` style routes (resolves the D-008 "revisit").
- `npm run dev` starts service and web app together. Docs updated.

### Files changed

New: `shared/*`, `server/*`, `scripts/dev.mjs`, `src/api/*`, `src/features/projects/*`,
`src/features/journeys/*`, `src/components/{Field,Notice,LoadStates,styles}`,
`src/test/{apiHarness,helpers}.ts`, `src/features/workflow.test.tsx`.
Rewritten: `src/App.tsx`, `src/App.test.tsx`, `src/app/routes.ts(+test)`, `AppShell`,
`OverviewPage`, `README.md`, docs. Deleted: `src/data/{demoData,summarise}(+test)`,
`RecentRunsTable`, `VisualChangesPanel`, `AccessibilityPanel`, `DemoBadge`.
Config: `package.json` (scripts, engines), `tsconfig.json`, `vite.config.ts`,
`eslint.config.js`, `.gitignore` (`data/`, `*.tmp`).

### Tests executed and actual results

`npm run check`: exit 0, 9 files, **151 tests passed**. `npm run build` exit 0. Manual
browser walkthrough including a real restart of the application. Details and what was
_not_ checked: `docs/VALIDATION.md`.

### Known issues and limitations

- Nothing can run yet; journeys have no results.
- No delete; a journey's project cannot change; last save wins across two tabs.
- Selectors are screened for unsupported syntax, not validated as CSS; Day 4 must handle
  selector errors at run time.
- Tightening a validation rule later can make old saved data unreadable (strict read
  validation); that needs a `schemaVersion` bump (D-012).
- Windows and one Chromium-based browser only. Node must be 22.18+ (type stripping).

### Commit SHA

`d5df87c7002805ea89b2538440eb0c62b5736b3f` on `origin/main` (verified with `git ls-remote`). This SHA was recorded in a follow-up commit.

### Next planned milestone

Day 4: a Playwright runner that executes a saved journey's steps against the project's
local base URL. It reads the journeys saved today and must keep the loopback allowlist.
Not started.

## Day 2: 2026-12-12

**Intended milestone.** Responsive frontend foundation and dashboard shell, using clearly
labelled demonstration data.

**Status: implemented, verified, approved by owner and pushed** to `origin/main`.

**Day 1 review.** Repository clean at `f73a34d`, `main` equal to `origin/main`, and
`npm run check` passed before any change. No Day 1 blockers. Tailwind was not yet
installed, as planned in D-003.

### Changes made

- Added Tailwind CSS 4.3.5 (dev dependencies) and design tokens in `src/index.css`.
- Replaced the placeholder `App` with an `AppShell` (sidebar, header, main), a hash router
  and eight routes. Overview is complete; the other seven are honest placeholders that
  cite the roadmap day. Unknown addresses show a not-found page.
- Mobile navigation drawer with Escape/close button, focus management and `inert` page.
- Overview: four summary cards (derived from demo data), recent-runs table, example visual
  changes panel (drawn wireframes), example accessibility panel. Everything labelled as
  demonstration data.
- Reusable components: `SummaryCard`, `StatusBadge`, `SeverityBadge`, `DemoBadge`,
  `EmptyState`, `Panel`, `Icon`.
- Demo data separated into `src/data/` with TypeScript types and two tested pure helpers.
- Documentation: README rewritten; D-008 and D-009 added; VALIDATION updated.

### Files changed

New: `src/index.css`, `src/app/{AppShell,Header,Sidebar,routes,routes.test,useHash}`,
`src/components/{DemoBadge,EmptyState,Icon,Panel,SeverityBadge,StatusBadge,SummaryCard,badges.test}`,
`src/data/{demoData,format,format.test,summarise,summarise.test,types}`,
`src/features/overview/{AccessibilityPanel,OverviewPage,RecentRunsTable,VisualChangesPanel}`,
`src/pages/{NotFoundPage,PlaceholderPage}`, `src/test/setup.ts`.
Modified: `package.json`, `package-lock.json`, `vite.config.ts` (Tailwind plugin, test
setup file), `src/App.tsx`, `src/App.test.tsx`, `src/main.tsx`, `README.md`,
`docs/{DECISIONS,PROGRESS,ROADMAP,VALIDATION}.md`.

### Tests executed and actual results

Typecheck, lint, format check, build: all exit 0. Vitest: 5 files, 48 tests passed.
Browser inspection at 1440, 768 and 375px: no page overflow, drawer and navigation work,
no console errors. Details, and what was not verified, are in `docs/VALIDATION.md`.

### Known issues and limitations

- All data is static demo data; no execution, capture, comparison or scanning exists.
- Light theme only. Dark mode deferred (D-008).
- One browser engine, emulated viewports, no screen reader, no automated a11y scan.
- Drawer backdrop click and hover states not manually verified.
- Phones scroll the runs table sideways within its box instead of reflowing it.
- Demo data types are placeholders; Day 3 will replace them with the real journey model.
- Hash router may need replacing if Day 3 needs nested routes (D-008).

### Commit SHA

`c7fb04c918cffd3701da83384bf35fab58aff31d` on `origin/main` (verified with `git ls-remote`). Recorded in a follow-up commit.

### Next planned milestone

Day 3: local project and journey definitions (schema and validation). Not started.

## Day 1: 2026-12-12

**Intended milestone.** Research, architecture, repository and project foundation.

**Status: complete, approved by owner, pushed.** Private repo https://github.com/rafsancoder/journey-ledger (branch `main`).

### Changes made

- Verified environment. Node.js was missing; installed Node 26.15.0 LTS via `winget`
  (with your approval). npm 11.21.3, Git 2.56.0, `gh` 2.106.1 (authenticated as
  `rafsancoder`, scopes `repo`, `workflow`).
- Created `<project folder>` (kept separate from the folder of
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
