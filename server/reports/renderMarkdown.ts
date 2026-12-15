import {
  describeTarget,
  NOT_SCANNED_TEXT,
  SCAN_STATUS_LABELS,
} from '../../shared/accessibility.ts';
import type {
  ReportComparison,
  ReportImage,
  ReportModel,
  ReportRuleFinding,
} from '../../shared/report.ts';
import {
  COVERAGE_LABELS,
  HOW_TO_OPEN,
  IMAGE_STATE_LABELS,
  VISUAL_LABELS,
  accessibilityResultText,
  comparisonFacts,
  environmentFacts,
  findingCounts,
  formatDuration,
  formatTime,
  impactText,
  orUnknown,
  provenanceFacts,
  summaryRows,
} from './labels.ts';
import {
  isPackageAssetPath,
  mdCell,
  mdCode,
  mdFence,
  mdLink,
  mdText,
  safeHttpsUrl,
} from './escape.ts';

/**
 * Markdown for one report, from the same model as the HTML. Stored text is escaped for the place
 * it appears (inline text, table cell, code span, fenced block). Images are relative links to
 * the package's `assets/` folder, built only from controlled file names.
 */

const table = (headers: string[], rows: string[][]): string =>
  [
    `| ${headers.map(mdCell).join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((r) => `| ${r.map(mdCell).join(' | ')} |`),
  ].join('\n');

const factsTable = (facts: [string, string][]): string =>
  table(
    ['Item', 'Value'],
    facts.map(([k, v]) => [k, v]),
  );

function imageMd(img: ReportImage, alt: string, caption: string): string {
  if (img.state === 'present' && img.asset && isPackageAssetPath(img.asset)) {
    // `alt` can contain user-controlled names; mdText makes it inert inside the brackets.
    return `![${mdText(alt)}](${img.asset})\n\n*${mdText(caption)}* (file: ${mdCode(img.asset)})`;
  }
  return `> **${mdText(IMAGE_STATE_LABELS[img.state])}.** ${mdText(img.reason ?? 'No image.')}\n>\n> *${mdText(caption)}*`;
}

function findingMd(f: ReportRuleFinding, kind: 'violation' | 'review'): string {
  const link = safeHttpsUrl(f.helpLink);
  const parts: string[] = [
    `#### ${mdText(f.help)} (${mdText(impactText(f.impact))})`,
    `Rule ${mdCode(f.id)}${kind === 'review' ? ' (needs human review: the engine could not decide)' : ''}. ${mdText(f.description)} ${mdText(findingCounts(f))}.`,
    `Tags: ${f.tags.map((t) => mdCode(t)).join(' ') || 'none'}`,
    link
      ? `${mdLink('Guidance for this rule', link)} (external, needs internet)`
      : 'No safe documentation link is available for this rule.',
  ];
  f.nodes.forEach((n, i) => {
    parts.push(`**Element ${i + 1}**, target: ${mdCode(describeTarget(n.target))}`);
    if (n.html) parts.push(mdFence(n.html, 'text'));
    if (n.failureSummary) parts.push(mdFence(n.failureSummary, 'text'));
  });
  if (f.nodeEntryCount > f.nodes.length) {
    parts.push(
      `*${f.nodeEntryCount - f.nodes.length} further node entries were reported by the engine but are not stored.*`,
    );
  }
  return parts.join('\n\n');
}

function comparisonMd(c: ReportComparison): string {
  return [
    `### ${c.ref}: step ${c.position}, ${mdText(VISUAL_LABELS[c.status])}`,
    factsTable(comparisonFacts(c)),
    `**Baseline v${c.baseline.version}**\n\n${imageMd(c.baseline.image, c.baseline.alt, `Baseline v${c.baseline.version}`)}`,
    `**Current screenshot${c.current.screenshotRef ? ` (${c.current.screenshotRef})` : ''}**\n\n${imageMd(c.current.image, c.current.alt, 'Current screenshot')}`,
    `**Difference**\n\n${imageMd(c.difference.image, c.difference.alt, 'Difference (changed pixels highlighted)')}`,
  ].join('\n\n');
}

export function renderMarkdown(model: ReportModel): string {
  const o = model.overview;
  const acc = model.accessibility;
  const accText = accessibilityResultText(model);
  const out: string[] = [];

  out.push(`# Evidence report: ${mdText(o.journeyName)}`);
  out.push(
    `Project ${mdText(o.projectName)}. Run ${mdCode(o.runId)}. Report ${mdCode(o.reportId)}, generated ${mdText(formatTime(o.generatedAt))}.`,
  );
  out.push(
    '> Built from evidence recorded earlier. Generating it did not run the journey, take screenshots, compare images, scan a page or approve a baseline. It is a record, not a certification.',
  );
  out.push(`> ${mdText(HOW_TO_OPEN)}`);

  out.push('## Overview');
  out.push(
    factsTable([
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
    ]),
  );

  out.push('## Results summary');
  out.push('These four results are separate. None of them implies another.');
  out.push(
    table(
      ['Area', 'Result', 'Detail'],
      summaryRows(model).map((r) => [r.area, r.result, r.detail]),
    ),
  );
  out.push(
    `**Evidence coverage:** ${mdText(COVERAGE_LABELS[model.summary.evidenceCoverage])}`,
  );
  if (model.summary.evidenceCoverage === 'incomplete') {
    out.push(model.summary.gaps.map((g) => `- ${mdText(g)}`).join('\n'));
  }
  if (model.runError) {
    out.push(
      `> **Run error** (${mdCode(model.runError.code)}): ${mdText(model.runError.message)}`,
    );
  }
  if (model.runNotes.length > 0) {
    out.push('### Notes recorded during the run');
    out.push(model.runNotes.map((n) => `- ${mdText(n)}`).join('\n'));
  }

  out.push('## Functional steps');
  out.push(
    table(
      ['#', 'Type', 'Saved input', 'Status', 'Duration', 'Explanation', 'Screenshot'],
      model.steps.map((s) => [
        String(s.position),
        s.typeLabel,
        s.input.map((i) => `${i.label}: ${i.value}`).join('; '),
        s.status,
        formatDuration(s.durationMs),
        s.message ?? (s.status === 'skipped' ? 'Not run.' : 'No message recorded.'),
        s.screenshotRefs.length > 0
          ? s.screenshotRefs.join(', ')
          : (s.screenshotNote ?? 'None'),
      ]),
    ),
  );

  out.push('## Screenshot evidence');
  if (model.screenshots.length === 0) {
    out.push(
      `> ${mdText(model.steps.find((s) => s.screenshotNote)?.screenshotNote ?? 'No screenshot records exist for this run.')}`,
    );
  }
  for (const s of model.screenshots) {
    out.push(
      `### ${s.ref}: step ${s.position}, ${s.kind === 'failure' ? 'failure screenshot' : 'after the step'}`,
    );
    out.push(
      factsTable([
        ['Capture status', s.status],
        ['Captured at', formatTime(s.capturedAt)],
        [
          'Image size',
          s.width !== undefined
            ? `${s.width} × ${s.height ?? '?'} pixels`
            : 'Not recorded',
        ],
        ['Page address when captured', orUnknown(s.pageUrl)],
        [
          'Viewport',
          `${o.viewport} (${o.viewportSize.width} × ${o.viewportSize.height})`,
        ],
      ]),
    );
    out.push(imageMd(s.image, s.alt, `${s.ref}, step ${s.position}`));
  }

  out.push('## Visual comparisons');
  out.push(
    'A comparison reports pixel differences against an approved baseline. A difference is not necessarily a defect, and a match does not prove the page is correct.',
  );
  if (model.visualRows.length === 0) {
    out.push('No screenshot of this run could take part in a visual comparison.');
  } else {
    out.push(
      table(
        ['Step', 'State', 'Explanation', 'Details'],
        model.visualRows.map((r) => [
          String(r.position),
          VISUAL_LABELS[r.state],
          r.explanation,
          r.comparisonRef ?? 'No comparison',
        ]),
      ),
    );
  }
  for (const c of model.comparisons) out.push(comparisonMd(c));

  out.push('## Accessibility');
  if (!acc.requested || !acc.scan) {
    out.push(
      `> ${mdText(NOT_SCANNED_TEXT)} Accessibility scanning was not requested when this run started, so nothing is known about accessibility from this report.`,
    );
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
    out.push(factsTable(facts));
    out.push(`> **${mdText(accText.result)}.** ${mdText(accText.detail)}`);
    const c = acc.counts;
    if (c) {
      out.push(
        factsTable([
          ['Rules with violations', String(c.violationRules)],
          ['Violation node entries', String(c.violationNodeEntries)],
          ['Rules needing review', String(c.needsReviewRules)],
          ['Needs-review node entries', String(c.needsReviewNodeEntries)],
          ['Rules passed', String(c.passedRules)],
          ['Rules not applicable', String(c.inapplicableRules)],
          ['Node entries not stored (size cap)', String(c.omittedNodeEntries)],
        ]),
      );
      out.push('### Violations');
      out.push(
        acc.violations.length === 0
          ? 'No rule reported violations in this scanned state.'
          : acc.violations.map((f) => findingMd(f, 'violation')).join('\n\n'),
      );
      out.push('### Needs review');
      out.push(
        acc.needsReview.length === 0
          ? 'No rule asked for human review.'
          : acc.needsReview.map((f) => findingMd(f, 'review')).join('\n\n'),
      );
      out.push(
        `Rules that passed (${acc.passedRuleIds.length}): ${acc.passedRuleIds.map((r) => mdCode(r)).join(' ') || 'none'}\n\nRules not applicable (${acc.inapplicableRuleIds.length}): ${acc.inapplicableRuleIds.map((r) => mdCode(r)).join(' ') || 'none'}`,
      );
    }
  }

  out.push('## Environment and provenance');
  out.push(factsTable(environmentFacts(model)));
  out.push('### Revisions (kept distinct)');
  out.push(factsTable(provenanceFacts(model)));

  out.push('## Evidence limitations');
  out.push(model.limitations.map((l) => `- ${mdText(l)}`).join('\n'));

  out.push('## How to open this package');
  out.push(mdText(HOW_TO_OPEN));
  out.push(
    `*Report schema ${model.schemaVersion}. Files in this package: index.html, report.md, manifest.json, assets/.*`,
  );

  return `${out.join('\n\n')}\n`;
}
