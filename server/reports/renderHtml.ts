import { describeTarget } from '../../shared/accessibility.ts';
import type {
  ReportComparison,
  ReportImage,
  ReportModel,
  ReportRuleFinding,
} from '../../shared/report.ts';
import { RUN_STATUS_LABELS } from '../../shared/report.ts';
import {
  COVERAGE_LABELS,
  HOW_TO_OPEN,
  IMAGE_STATE_LABELS,
  VISUAL_LABELS,
  comparisonFacts,
  environmentFacts,
  findingCounts,
  formatDuration,
  formatTime,
  impactText,
  orUnknown,
  provenanceFacts,
  summaryRows,
  accessibilityResultText,
} from './labels.ts';
import { escapeHtml as e, isPackageAssetPath, safeHttpsUrl } from './escape.ts';
import { NOT_SCANNED_TEXT, SCAN_STATUS_LABELS } from '../../shared/accessibility.ts';

/**
 * Static HTML for one report. No script, no remote resource, no form. The only external
 * references are ordinary documentation links (https, validated). Images are relative paths into
 * the package's `assets/` folder. Every stored string is escaped where it is printed.
 */

export const STYLE = `
:root { color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #1b1f24; background: #f6f7f9; }
a { color: #0b4fb3; }
a:focus-visible, summary:focus-visible { outline: 3px solid #b3500b; outline-offset: 2px; }
.skip { position: absolute; left: -999px; top: 0; background: #fff; padding: .5rem 1rem; z-index: 5; }
.skip:focus { left: .5rem; top: .5rem; }
header.top, main, footer { max-width: 62rem; margin: 0 auto; padding: 0 1rem; }
header.top { padding-top: 1.5rem; }
h1 { font-size: 1.6rem; margin: 0 0 .25rem; }
h2 { font-size: 1.3rem; margin: 2rem 0 .5rem; padding-top: .75rem; border-top: 2px solid #d5d9e0; }
h3 { font-size: 1.1rem; margin: 1.5rem 0 .5rem; }
h4 { font-size: 1rem; margin: 1rem 0 .25rem; }
nav.toc ul { columns: 2 14rem; padding-left: 1.2rem; margin: .5rem 0; }
.table-wrap { overflow-x: auto; max-width: 100%; }
.table-wrap:focus-visible { outline: 3px solid #b3500b; outline-offset: 2px; }
table { border-collapse: collapse; width: 100%; background: #fff; margin: .5rem 0 1rem; }
th, td { border: 1px solid #c9ced6; padding: .4rem .6rem; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
th { background: #eceff3; overflow-wrap: normal; }
caption { text-align: left; font-weight: 600; padding: .25rem 0; }
code, pre { font: .9rem/1.4 ui-monospace, SFMono-Regular, Consolas, monospace; }
code { background: #eceff3; padding: 0 .25rem; border-radius: 3px; overflow-wrap: anywhere; }
pre { background: #fff; border: 1px solid #c9ced6; padding: .6rem; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; }
figure { margin: .5rem 0 1rem; }
figure img { max-width: 100%; height: auto; border: 1px solid #c9ced6; background: #fff; }
figcaption { font-size: .9rem; color: #3a414a; }
.grid3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: 1rem; }
.note { background: #fff; border-left: 4px solid #3a414a; padding: .5rem .75rem; margin: .5rem 0; }
.warn { border-left-color: #b3500b; background: #fff6ec; }
.missing { border: 2px dashed #b3500b; padding: .75rem; background: #fff6ec; }
.tag { display: inline-block; padding: 0 .4rem; border: 1px solid #3a414a; border-radius: 3px; font-weight: 600; font-size: .9rem; }
@media (max-width: 40rem) { table, thead, tbody, tr, th, td { font-size: .9rem; } }
@media print { body { background: #fff; } a { color: inherit; } }
`;

const row = (label: string, value: string): string =>
  `<tr><th scope="row">${e(label)}</th><td>${e(value)}</td></tr>`;

const kv = (caption: string, facts: [string, string][]): string =>
  `<table><caption>${e(caption)}</caption><tbody>${facts.map(([k, v]) => row(k, v)).join('')}</tbody></table>`;

function image(img: ReportImage, alt: string, caption: string): string {
  if (img.state === 'present' && img.asset && isPackageAssetPath(img.asset)) {
    return `<figure><img src="${e(img.asset)}" alt="${e(alt)}"><figcaption>${e(caption)} (file: <code>${e(img.asset)}</code>)</figcaption></figure>`;
  }
  return `<figure><div class="missing" role="note"><strong>${e(IMAGE_STATE_LABELS[img.state])}.</strong> ${e(img.reason ?? 'No image.')}</div><figcaption>${e(caption)}</figcaption></figure>`;
}

function findingHtml(f: ReportRuleFinding, kind: 'violation' | 'review'): string {
  const link = safeHttpsUrl(f.helpLink);
  const nodes = f.nodes
    .map(
      (n, i) =>
        `<li><p><strong>Element ${i + 1}</strong> (target: <code>${e(
          describeTarget(n.target),
        )}</code>)</p>${n.html ? `<pre>${e(n.html)}</pre>` : ''}${
          n.failureSummary ? `<pre>${e(n.failureSummary)}</pre>` : ''
        }</li>`,
    )
    .join('');
  const omitted =
    f.nodeEntryCount > f.nodes.length
      ? `<p class="note warn">${f.nodeEntryCount - f.nodes.length} further node entries were reported by the engine but are not stored.</p>`
      : '';
  return `<article><h4>${e(f.help)} <span class="tag">${e(impactText(f.impact))}</span></h4>
<p>Rule <code>${e(f.id)}</code>${kind === 'review' ? ' (needs human review: the engine could not decide)' : ''}. ${e(f.description)} ${e(findingCounts(f))}.</p>
<p>Tags: ${f.tags.map((t) => `<code>${e(t)}</code>`).join(' ') || 'none'}</p>
${link ? `<p><a href="${e(link)}" rel="noopener noreferrer">Guidance for this rule</a> (external, needs internet)</p>` : '<p>No safe documentation link is available for this rule.</p>'}
<ol>${nodes}</ol>${omitted}</article>`;
}

function comparisonHtml(c: ReportComparison): string {
  return `<section aria-labelledby="${c.ref}"><h3 id="${c.ref}">${e(c.ref)}: step ${c.position}, ${e(VISUAL_LABELS[c.status])}</h3>
${kv(`Facts for ${c.ref}`, comparisonFacts(c))}
<div class="grid3">
${image(c.baseline.image, c.baseline.alt, `Baseline v${c.baseline.version}`)}
${image(c.current.image, c.current.alt, `Current screenshot${c.current.screenshotRef ? ` (${c.current.screenshotRef})` : ''}`)}
${image(c.difference.image, c.difference.alt, 'Difference (changed pixels highlighted)')}
</div></section>`;
}

/**
 * Every table sits in its own scrollable, keyboard-focusable box, so a wide table scrolls
 * inside the page on a phone instead of widening the whole page. Stored text is escaped, so a
 * literal `<table>` can only come from this renderer.
 */
function wrapTables(html: string): string {
  return html
    .replaceAll('<table>', '<div class="table-wrap" tabindex="0"><table>')
    .replaceAll('</table>', '</table></div>');
}

export function renderHtml(model: ReportModel): string {
  return wrapTables(renderDocument(model));
}

function renderDocument(model: ReportModel): string {
  const o = model.overview;
  const rows = summaryRows(model);
  const acc = model.accessibility;
  const accText = accessibilityResultText(model);

  const toc: [string, string][] = [
    ['overview', 'Overview'],
    ['summary', 'Results summary'],
    ['steps', 'Functional steps'],
    ['screenshots', 'Screenshot evidence'],
    ['visual', 'Visual comparisons'],
    ['accessibility', 'Accessibility'],
    ['environment', 'Environment and provenance'],
    ['limitations', 'Evidence limitations'],
    ['open', 'How to open this package'],
  ];

  const stepsTable = `<table><caption>Steps in the order they were defined when the run started</caption>
<thead><tr><th scope="col">#</th><th scope="col">Type</th><th scope="col">Saved input</th><th scope="col">Status</th><th scope="col">Duration</th><th scope="col">Explanation</th><th scope="col">Screenshot</th></tr></thead><tbody>
${model.steps
  .map(
    (s) =>
      `<tr><td>${s.position}</td><td>${e(s.typeLabel)}</td><td>${s.input.map((i) => `${e(i.label)}: <code>${e(i.value)}</code>`).join('<br>')}</td><td>${e(s.status)}</td><td>${e(formatDuration(s.durationMs))}</td><td>${e(s.message ?? (s.status === 'skipped' ? 'Not run.' : 'No message recorded.'))}</td><td>${
        s.screenshotRefs.length > 0
          ? s.screenshotRefs.map((r) => `<a href="#shot-${e(r)}">${e(r)}</a>`).join(', ')
          : e(s.screenshotNote ?? 'None')
      }</td></tr>`,
  )
  .join('')}</tbody></table>`;

  const shots = model.screenshots
    .map(
      (s) =>
        `<section aria-labelledby="shot-${e(s.ref)}"><h3 id="shot-${e(s.ref)}">${e(s.ref)}: step ${s.position}, ${s.kind === 'failure' ? 'failure screenshot' : 'after the step'}</h3>
${kv(`Facts for ${s.ref}`, [
  ['Capture status', s.status],
  ['Captured at', formatTime(s.capturedAt)],
  [
    'Image size',
    s.width !== undefined ? `${s.width} × ${s.height ?? '?'} pixels` : 'Not recorded',
  ],
  ['Page address when captured', orUnknown(s.pageUrl)],
  ['Viewport', `${o.viewport} (${o.viewportSize.width} × ${o.viewportSize.height})`],
])}
${image(s.image, s.alt, `${s.ref}, step ${s.position}`)}</section>`,
    )
    .join('');

  const visualRows = `<table><caption>Visual state of each comparable screenshot</caption><thead><tr><th scope="col">Step</th><th scope="col">State</th><th scope="col">Explanation</th><th scope="col">Details</th></tr></thead><tbody>${model.visualRows
    .map(
      (r) =>
        `<tr><td>${r.position}</td><td>${e(VISUAL_LABELS[r.state])}</td><td>${e(r.explanation)}</td><td>${
          r.comparisonRef
            ? `<a href="#${e(r.comparisonRef)}">${e(r.comparisonRef)}</a>`
            : 'No comparison'
        }</td></tr>`,
    )
    .join('')}</tbody></table>`;

  let accessibilityBody: string;
  if (!acc.requested || !acc.scan) {
    accessibilityBody = `<p class="note">${e(NOT_SCANNED_TEXT)} Accessibility scanning was not requested when this run started, so nothing is known about accessibility from this report.</p>`;
  } else {
    const s = acc.scan;
    const facts: [string, string][] = [
      ['Scan status', SCAN_STATUS_LABELS[s.status] ?? s.status],
      ['Engine', `${s.engine.name} ${s.engine.version}`],
      ['Rule profile', `${s.profile.id}: tags ${s.profile.tags.join(', ')}`],
      [
        'Checkpoint',
        s.checkpoint
          ? `After the final step (step ${s.checkpoint.position}), on the live page`
          : 'Not reached',
      ],
      [
        'Scope',
        'The main document only. Frames and iframes are not scanned; no rule was disabled and no element excluded.',
      ],
      ['Page address', orUnknown(s.pageUrl)],
      ['Viewport', `${s.viewport.name}, ${s.viewport.width} × ${s.viewport.height}`],
      ['Scan started', formatTime(s.startedAt)],
      ['Scan finished', formatTime(s.completedAt)],
      [
        'Time budget',
        s.budgetMs !== undefined ? formatDuration(s.budgetMs) : 'Not recorded',
      ],
      [
        'Nearby screenshot',
        s.nearbyScreenshotRef
          ? `${s.nearbyScreenshotRef} (taken just before the scan, not at the same instant)`
          : 'None',
      ],
    ];
    if (s.reason) facts.push(['Recorded reason', s.reason]);
    const c = acc.counts;
    const counts = c
      ? kv(
          'Counts (rules and node entries are different things; one element can appear under several rules)',
          [
            ['Rules with violations', String(c.violationRules)],
            ['Violation node entries', String(c.violationNodeEntries)],
            ['Rules needing review', String(c.needsReviewRules)],
            ['Needs-review node entries', String(c.needsReviewNodeEntries)],
            ['Rules passed', String(c.passedRules)],
            ['Rules not applicable', String(c.inapplicableRules)],
            ['Node entries not stored (size cap)', String(c.omittedNodeEntries)],
          ],
        )
      : '';
    accessibilityBody = `${kv('Scan details', facts)}
<p class="note"><strong>${e(accText.result)}.</strong> ${e(accText.detail)}</p>
${counts}
${
  c
    ? `<h3>Violations</h3>${acc.violations.length === 0 ? '<p>No rule reported violations in this scanned state.</p>' : acc.violations.map((f) => findingHtml(f, 'violation')).join('')}
<h3>Needs review</h3>${acc.needsReview.length === 0 ? '<p>No rule asked for human review.</p>' : acc.needsReview.map((f) => findingHtml(f, 'review')).join('')}
<details><summary>Rules that passed (${acc.passedRuleIds.length}) and rules not applicable (${acc.inapplicableRuleIds.length})</summary><p>Passed: ${acc.passedRuleIds.map((r) => `<code>${e(r)}</code>`).join(' ') || 'none'}</p><p>Not applicable: ${acc.inapplicableRuleIds.map((r) => `<code>${e(r)}</code>`).join(' ') || 'none'}</p></details>`
    : ''
}`;
  }

  const gaps =
    model.summary.gaps.length === 0
      ? '<p>No evidence gaps were found when the report was generated.</p>'
      : `<ul>${model.summary.gaps.map((g) => `<li>${e(g)}</li>`).join('')}</ul>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: file:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>${e(`Evidence report: ${o.journeyName} (${RUN_STATUS_LABELS[o.runStatus]})`)}</title>
<style>${STYLE}</style>
</head>
<body>
<a class="skip" href="#overview">Skip to the report</a>
<header class="top">
<h1>Evidence report: ${e(o.journeyName)}</h1>
<p>Project ${e(o.projectName)}. Run <code>${e(o.runId)}</code>. Report <code>${e(o.reportId)}</code>, generated ${e(formatTime(o.generatedAt))}.</p>
<p class="note">Built from evidence recorded earlier. Generating it did not run the journey, take screenshots, compare images, scan a page or approve a baseline. It is a record, not a certification.</p>
<nav class="toc" aria-label="Report sections"><ul>${toc.map(([id, t]) => `<li><a href="#${id}">${e(t)}</a></li>`).join('')}</ul></nav>
</header>
<main>
<h2 id="overview">Overview</h2>
${kv('Run', [
  ['Report ID', o.reportId],
  ['Report generated', formatTime(o.generatedAt)],
  ['Run ID', o.runId],
  ['Project (as saved with the run)', o.projectName],
  ['Journey (as saved with the run)', o.journeyName],
  ['Target URL', o.baseUrl],
  [
    'Viewport',
    `${o.viewport}, ${o.viewportSize.width} × ${o.viewportSize.height} CSS pixels`,
  ],
  ['Run started', formatTime(o.runStartedAt)],
  ['Run finished', formatTime(o.runFinishedAt)],
  ['Run duration', formatDuration(o.runDurationMs)],
])}

<h2 id="summary">Results summary</h2>
<p>These four results are separate. None of them implies another.</p>
<table><caption>Results by area</caption><thead><tr><th scope="col">Area</th><th scope="col">Result</th><th scope="col">Detail</th></tr></thead><tbody>${rows
    .map(
      (r) =>
        `<tr><th scope="row">${e(r.area)}</th><td><strong>${e(r.result)}</strong></td><td>${e(r.detail)}</td></tr>`,
    )
    .join('')}</tbody></table>
<p><strong>Evidence coverage:</strong> ${e(COVERAGE_LABELS[model.summary.evidenceCoverage])}</p>
${model.summary.evidenceCoverage === 'incomplete' ? gaps : ''}
${model.runError ? `<p class="note warn"><strong>Run error</strong> (<code>${e(model.runError.code)}</code>): ${e(model.runError.message)}</p>` : ''}
${model.runNotes.length > 0 ? `<h3>Notes recorded during the run</h3><ul>${model.runNotes.map((n) => `<li>${e(n)}</li>`).join('')}</ul>` : ''}

<h2 id="steps">Functional steps</h2>
${stepsTable}

<h2 id="screenshots">Screenshot evidence</h2>
${model.screenshots.length === 0 ? `<p class="note">${e(model.steps.find((s) => s.screenshotNote)?.screenshotNote ?? 'No screenshot records exist for this run.')}</p>` : shots}

<h2 id="visual">Visual comparisons</h2>
<p>A comparison reports pixel differences against an approved baseline. A difference is not necessarily a defect, and a match does not prove the page is correct.</p>
${model.visualRows.length === 0 ? '<p>No screenshot of this run could take part in a visual comparison.</p>' : visualRows}
${model.comparisons.length === 0 ? '' : model.comparisons.map(comparisonHtml).join('')}

<h2 id="accessibility">Accessibility</h2>
${accessibilityBody}

<h2 id="environment">Environment and provenance</h2>
${kv('Recorded environment', environmentFacts(model))}
${kv('Revisions (kept distinct)', provenanceFacts(model))}
${kv('Times (all UTC)', [
  [
    'Run started / finished',
    `${formatTime(o.runStartedAt)} / ${formatTime(o.runFinishedAt)}`,
  ],
  ['Report generated', formatTime(o.generatedAt)],
  ['Screenshots', 'Each screenshot lists its own capture time'],
  ['Comparisons', 'Each comparison lists its own time'],
  [
    'Accessibility scan',
    acc.scan
      ? `${formatTime(acc.scan.startedAt)} to ${formatTime(acc.scan.completedAt)}`
      : 'Not scanned',
  ],
])}

<h2 id="limitations">Evidence limitations</h2>
<ul>${model.limitations.map((l) => `<li>${e(l)}</li>`).join('')}</ul>

<h2 id="open">How to open this package</h2>
<p>${e(HOW_TO_OPEN)}</p>
</main>
<footer><p>Report schema ${model.schemaVersion}. Files in this package: index.html, report.md, manifest.json, assets/.</p></footer>
</body>
</html>
`;
}
