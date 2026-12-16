import type { ComparisonReportModel } from '../../shared/comparisonReport.ts';
import type { ReportImage } from '../../shared/report.ts';
import { buildDocument } from './comparisonReport.ts';
import type { Block } from './comparisonReport.ts';
import { escapeHtml as e, isPackageAssetPath, mdCell, mdCode, mdText } from './escape.ts';
import { IMAGE_STATE_LABELS } from './labels.ts';
import { STYLE } from './renderHtml.ts';

/**
 * HTML and Markdown for a comparison report. Both only print the neutral document built from the
 * one frozen model, with the escaping each format needs. No script, remote resource or form.
 */

// ------------------------------------------------------------------------------------- HTML

function imageHtml(img: ReportImage, alt: string, caption: string): string {
  if (img.state === 'present' && img.asset && isPackageAssetPath(img.asset)) {
    return `<figure><img src="${e(img.asset)}" alt="${e(alt)}"><figcaption>${e(caption)} (file: <code>${e(img.asset)}</code>)</figcaption></figure>`;
  }
  return `<figure><div class="missing" role="note"><strong>${e(IMAGE_STATE_LABELS[img.state])}.</strong> ${e(img.reason ?? 'No image.')}</div><figcaption>${e(caption)}</figcaption></figure>`;
}

function blockHtml(block: Block): string {
  switch (block.t) {
    case 'h':
      return `<h${block.level}${block.id ? ` id="${e(block.id)}"` : ''}>${e(block.text)}</h${block.level}>`;
    case 'p':
      return `<p>${e(block.text)}</p>`;
    case 'note':
      return `<p class="note${block.warn ? ' warn' : ''}">${e(block.text)}</p>`;
    case 'list':
      return `<ul>${block.items.map((i) => `<li>${e(i)}</li>`).join('')}</ul>`;
    case 'table':
      return `<div class="table-wrap" tabindex="0"><table><caption>${e(block.caption)}</caption><thead><tr>${block.head.map((h) => `<th scope="col">${e(h)}</th>`).join('')}</tr></thead><tbody>${block.rows
        .map(
          (r) =>
            `<tr>${r.map((cell, i) => (i === 0 ? `<th scope="row">${e(cell)}</th>` : `<td>${e(cell)}</td>`)).join('')}</tr>`,
        )
        .join('')}</tbody></table></div>`;
    case 'image':
      return imageHtml(block.image, block.alt, block.caption);
    case 'pair':
      return `<div class="grid2"><div>${block.left.map(blockHtml).join('')}</div><div>${block.right.map(blockHtml).join('')}</div></div>`;
  }
}

export function renderComparisonHtml(model: ComparisonReportModel): string {
  const blocks = buildDocument(model);
  const toc = blocks.filter(
    (b): b is Extract<Block, { t: 'h' }> => b.t === 'h' && b.level === 2 && !!b.id,
  );
  const title = `Run comparison report: ${model.overview.journeyName}`;
  const [first, ...rest] = blocks;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: file:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>${e(title)}</title>
<style>${STYLE}
.grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr)); gap: 1rem; align-items: start; }
</style>
</head>
<body>
<a class="skip" href="#overview">Skip to the report</a>
<header class="top">
${first ? blockHtml(first) : ''}
<nav class="toc" aria-label="Report sections"><ul>${toc.map((h) => `<li><a href="#${e(h.id ?? '')}">${e(h.text)}</a></li>`).join('')}</ul></nav>
</header>
<main>
${rest.map(blockHtml).join('\n')}
</main>
<footer><p>Comparison report schema ${model.schemaVersion}. Files in this package: index.html, report.md, manifest.json, assets/.</p></footer>
</body>
</html>
`;
}

// ---------------------------------------------------------------------------------- Markdown

function imageMd(img: ReportImage, alt: string, caption: string): string {
  if (img.state === 'present' && img.asset && isPackageAssetPath(img.asset)) {
    return `![${mdText(alt)}](${img.asset})\n\n*${mdText(caption)}* (file: ${mdCode(img.asset)})`;
  }
  return `> **${mdText(IMAGE_STATE_LABELS[img.state])}.** ${mdText(img.reason ?? 'No image.')}\n>\n> *${mdText(caption)}*`;
}

function blockMd(block: Block): string {
  switch (block.t) {
    case 'h':
      return `${'#'.repeat(block.level)} ${mdText(block.text)}`;
    case 'p':
      return mdText(block.text);
    case 'note':
      return `> ${block.warn ? '**Warning.** ' : ''}${mdText(block.text)}`;
    case 'list':
      return block.items.map((i) => `- ${mdText(i)}`).join('\n');
    case 'table':
      return `**${mdText(block.caption)}**\n\n${[
        `| ${block.head.map(mdCell).join(' | ')} |`,
        `| ${block.head.map(() => '---').join(' | ')} |`,
        ...block.rows.map((r) => `| ${r.map(mdCell).join(' | ')} |`),
      ].join('\n')}`;
    case 'image':
      return imageMd(block.image, block.alt, block.caption);
    case 'pair':
      return [...block.left, ...block.right].map(blockMd).join('\n\n');
  }
}

export function renderComparisonMarkdown(model: ComparisonReportModel): string {
  return `${buildDocument(model).map(blockMd).join('\n\n')}\n`;
}
