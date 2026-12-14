// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  describeTarget,
  impactLabel,
  safeGuidanceUrl,
} from '../../shared/accessibility.ts';
import { MAX_NODE_ENTRIES_PER_RULE, normaliseAxeResults } from './normalise.ts';

/**
 * SYNTHETIC fixtures. These are hand-written engine-shaped objects used to exercise rare result
 * shapes (nested shadow-DOM targets, unspecified impact, needs-review items, huge results). They
 * are NOT findings from a real browser; the real-browser findings are tested elsewhere.
 */

const rule = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  impact: 'serious',
  description: `Description of ${id}`,
  help: `Help for ${id}`,
  helpUrl: `https://dequeuniversity.com/rules/axe/4.14/${id}?application=axeAPI`,
  tags: ['cat.forms', 'wcag2a'],
  nodes: [
    {
      target: ['#a'],
      html: '<input id="a">',
      impact: 'serious',
      failureSummary: 'Fix any of the following:\n  something',
    },
  ],
  ...extra,
});

const raw = (extra: Record<string, unknown> = {}) => ({
  violations: [],
  incomplete: [],
  passes: [],
  inapplicable: [],
  ...extra,
});

describe('normaliseAxeResults (synthetic engine results)', () => {
  it('keeps violations, needs-review, passes and inapplicable apart', () => {
    const result = normaliseAxeResults(
      raw({
        violations: [rule('label')],
        incomplete: [rule('color-contrast', { impact: 'serious' })],
        passes: [rule('image-alt')],
        inapplicable: [rule('video-caption'), rule('audio-caption')],
      }),
    );
    expect(result?.violations.map((r) => r.id)).toEqual(['label']);
    expect(result?.needsReview.map((r) => r.id)).toEqual(['color-contrast']);
    expect(result?.passes.map((r) => r.id)).toEqual(['image-alt']);
    expect(result?.inapplicable.map((r) => r.id)).toEqual([
      'video-caption',
      'audio-caption',
    ]);
    // Passes are summaries only: no elements are kept for them.
    expect(result?.passes[0]).not.toHaveProperty('nodes');
    expect(result?.counts).toMatchObject({
      violationRules: 1,
      needsReviewRules: 1,
      passedRules: 1,
      inapplicableRules: 2,
    });
  });

  it('preserves nested (shadow DOM) targets instead of flattening them', () => {
    const result = normaliseAxeResults(
      raw({
        violations: [
          rule('label', {
            nodes: [
              { target: [['#host', '.inner input']], html: '<input>', impact: 'serious' },
              {
                target: ['iframe', ['#shadow-host', 'button']],
                html: '<b>',
                impact: 'serious',
              },
            ],
          }),
        ],
      }),
    );
    const nodes = result?.violations[0]?.nodes;
    expect(nodes?.[0]?.target).toEqual([['#host', '.inner input']]);
    expect(nodes?.[1]?.target).toEqual(['iframe', ['#shadow-host', 'button']]);
    expect(describeTarget(nodes?.[0]?.target ?? [])).toBe('[#host >> .inner input]');
    expect(describeTarget(nodes?.[1]?.target ?? [])).toBe(
      'iframe → [#shadow-host >> button]',
    );
  });

  it('keeps an unspecified impact as null and never invents one', () => {
    const result = normaliseAxeResults(
      raw({
        incomplete: [
          rule('aria-valid-attr-value', {
            impact: null,
            nodes: [{ target: ['#x'], html: '<div>', impact: null }],
          }),
        ],
        violations: [rule('weird', { impact: 'catastrophic' })],
      }),
    );
    expect(result?.needsReview[0]?.impact).toBeNull();
    expect(result?.needsReview[0]?.nodes[0]?.impact).toBeNull();
    // An impact the engine never defines is treated as unspecified, not guessed.
    expect(result?.violations[0]?.impact).toBeNull();
    expect(impactLabel(null)).toBe('Not specified');
    expect(impactLabel('serious')).toBe('Serious');
  });

  it('counts rules, node entries and distinct targets separately', () => {
    const shared = { target: ['#same'], html: '<x>', impact: 'serious' };
    const result = normaliseAxeResults(
      raw({
        violations: [
          rule('label', { nodes: [shared, { ...shared, target: ['#other'] }] }),
          rule('button-name', { nodes: [shared] }),
        ],
      }),
    );
    expect(result?.counts.violationRules).toBe(2);
    expect(result?.counts.violationNodeEntries).toBe(3);
    // `#same` appears under two rules: three entries, but only two distinct elements.
    expect(result?.counts.violationUniqueTargets).toBe(2);
  });

  it('keeps hostile snippets as plain strings, unchanged', () => {
    const html = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
    const result = normaliseAxeResults(
      raw({
        violations: [
          rule('image-alt', { nodes: [{ target: ['img'], html, impact: 'critical' }] }),
        ],
      }),
    );
    expect(result?.violations[0]?.nodes[0]?.html).toBe(html);
  });

  it('caps stored node entries but still reports how many the engine found', () => {
    const many = Array.from({ length: MAX_NODE_ENTRIES_PER_RULE + 25 }, (_, i) => ({
      target: [`#n${i}`],
      html: '<p>',
      impact: 'minor',
    }));
    const result = normaliseAxeResults(raw({ violations: [rule('x', { nodes: many })] }));
    const found = result?.violations[0];
    expect(found?.nodes).toHaveLength(MAX_NODE_ENTRIES_PER_RULE);
    expect(found?.nodeEntryCount).toBe(MAX_NODE_ENTRIES_PER_RULE + 25);
    expect(result?.counts.violationNodeEntries).toBe(MAX_NODE_ENTRIES_PER_RULE + 25);
    expect(result?.counts.omittedNodeEntries).toBe(25);
  });

  it('refuses anything that is not a complete engine result, instead of returning an empty one', () => {
    expect(normaliseAxeResults(null)).toBeNull();
    expect(normaliseAxeResults('nope')).toBeNull();
    expect(normaliseAxeResults({})).toBeNull();
    expect(normaliseAxeResults({ violations: [] })).toBeNull();
    expect(normaliseAxeResults(raw({ incomplete: 'x' }))).toBeNull();
    // A genuinely empty but well-formed result is accepted, and says so with zero counts.
    expect(normaliseAxeResults(raw())?.counts.violationRules).toBe(0);
  });

  it('drops malformed entries without inventing replacements', () => {
    const result = normaliseAxeResults(
      raw({ violations: [null, 7, { nope: true }, rule('label'), { id: '' }] }),
    );
    expect(result?.violations.map((r) => r.id)).toEqual(['label']);
  });
});

describe('safeGuidanceUrl', () => {
  it('links only https addresses on the documentation host', () => {
    expect(safeGuidanceUrl('https://dequeuniversity.com/rules/axe/4.14/label')).toBe(
      'https://dequeuniversity.com/rules/axe/4.14/label',
    );
    for (const bad of [
      'http://dequeuniversity.com/rules/axe/4.14/label',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'https://evil.example/rules/axe/4.14/label',
      'https://dequeuniversity.com.evil.example/x',
      'https://user:pw@dequeuniversity.com/x',
      'https://dequeuniversity.com:8443/x',
      '//dequeuniversity.com/x',
      '',
      'not a url',
      undefined,
      42,
    ]) {
      expect(safeGuidanceUrl(bad)).toBeNull();
    }
  });
});
