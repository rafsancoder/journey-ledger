// @vitest-environment node
import pngjs from 'pngjs';
import { describe, expect, it } from 'vitest';
import { COMPARISON_POLICY } from '../../shared/visual.ts';
import { makePng } from './fixtures.ts';
import {
  compareImages,
  decodePng,
  effectiveSettings,
  ImageProblem,
  MAX_IMAGE_BYTES,
  sha256,
} from './compare.ts';

const { PNG } = pngjs;

describe('comparison arithmetic (synthetic PNGs)', () => {
  it('counts zero differences for identical images and writes a diff of the same size', () => {
    const a = makePng(100, 100);
    const result = compareImages(a, Buffer.from(a));
    expect(result.kind).toBe('compared');
    if (result.kind !== 'compared') return;
    expect(result.differingPixels).toBe(0);
    expect(result.totalPixels).toBe(10_000);
    expect(result.differencePercent).toBe(0);
    const diff = PNG.sync.read(result.diffPng);
    expect([diff.width, diff.height]).toEqual([100, 100]);
  });

  it('counts exactly the pixels of a known changed region', () => {
    const base = makePng(100, 100);
    const changed = makePng(100, 100, [255, 255, 255, 255], {
      x: 10,
      y: 20,
      w: 10,
      h: 10,
      color: [255, 0, 0, 255],
    });
    const result = compareImages(base, changed);
    if (result.kind !== 'compared') throw new Error('expected a comparison');
    expect(result.differingPixels).toBe(100);
    // Percent of PIXELS (width × height), not of RGBA channel values: 100 / 10 000 = 1 %.
    expect(result.differencePercent).toBeCloseTo(1, 10);
    expect(result.totalPixels).toBe(100 * 100);
    // The difference image marks the changed area in red.
    const diff = PNG.sync.read(result.diffPng);
    const at = (x: number, y: number) => [
      ...diff.data.subarray((y * 100 + x) * 4, (y * 100 + x) * 4 + 3),
    ];
    expect(at(15, 25)).toEqual([255, 0, 0]);
    expect(at(80, 80)).not.toEqual([255, 0, 0]);
  });

  it('keeps per-pixel sensitivity separate from the allowed differing-pixel count', () => {
    const base = makePng(50, 50, [255, 255, 255, 255]);
    // A barely different grey over the whole image: below the 0.1 sensitivity, so not counted.
    const faint = makePng(50, 50, [250, 250, 250, 255]);
    const tolerant = compareImages(base, faint, { threshold: 0.1, includeAA: false });
    if (tolerant.kind !== 'compared') throw new Error('expected a comparison');
    expect(tolerant.differingPixels).toBe(0);
    // Same pair, maximum sensitivity: every pixel is now counted. The files are not identical,
    // so "zero counted differences" at 0.1 never proved the pixels were equal.
    const strict = compareImages(base, faint, { threshold: 0, includeAA: false });
    if (strict.kind !== 'compared') throw new Error('expected a comparison');
    expect(strict.differingPixels).toBe(2_500);
    expect(sha256(base)).not.toBe(sha256(faint));
    // The allowed count is a separate setting: it is applied by the caller to this number,
    // and the initial policy allows none.
    expect(COMPARISON_POLICY.allowedDifferingPixels).toBe(0);
    expect(COMPARISON_POLICY.threshold).toBe(0.1);
    expect(COMPARISON_POLICY.includeAA).toBe(false);
  });

  it('never resizes: different dimensions are reported, not compared', () => {
    const result = compareImages(makePng(100, 100), makePng(100, 101));
    expect(result).toEqual({
      kind: 'size-mismatch',
      baseline: { width: 100, height: 100 },
      current: { width: 100, height: 101 },
    });
  });

  it('refuses empty, corrupt, truncated and oversized files with a named reason', () => {
    const good = makePng(20, 20);
    const attempt = (bytes: Buffer, which: 'baseline' | 'current') =>
      which === 'baseline'
        ? () => compareImages(bytes, good)
        : () => compareImages(good, bytes);

    expect(attempt(Buffer.alloc(0), 'baseline')).toThrow(/baseline image file is empty/);
    expect(attempt(Buffer.from('definitely not a png file at all'), 'current')).toThrow(
      /current screenshot is not a valid PNG/,
    );
    const truncated = good.subarray(0, 40);
    expect(attempt(truncated, 'current')).toThrow(ImageProblem);
    expect(() => decodePng(Buffer.alloc(MAX_IMAGE_BYTES + 1), 'current')).toThrow(
      /larger than/,
    );
    // A header that claims an absurd size is refused before any decoding is attempted.
    const huge = Buffer.from(good);
    huge.writeUInt32BE(100_000, 16);
    huge.writeUInt32BE(100_000, 20);
    expect(() => decodePng(huge, 'baseline')).toThrow(/unsupported size/);
  });

  it('records the policy with the library versions that actually ran', () => {
    const settings = effectiveSettings();
    expect(settings).toMatchObject({
      comparator: 'pixelmatch',
      pngLibrary: 'pngjs',
      threshold: 0.1,
      includeAA: false,
      allowedDifferingPixels: 0,
    });
    expect(settings.comparatorVersion).toMatch(/^\d+\.\d+\.\d+/);
    expect(settings.pngLibraryVersion).toMatch(/^\d+\.\d+\.\d+/);
  });
});
