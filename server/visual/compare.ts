import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pixelmatch from 'pixelmatch';
import pngjs from 'pngjs';
import type { ComparisonSettings } from '../../shared/visual.ts';
import { COMPARISON_POLICY } from '../../shared/visual.ts';
import { readPngSize } from '../artifacts.ts';

const { PNG } = pngjs;

/**
 * Pixel comparison of two PNG files that already exist. It never captures, resizes, crops, pads
 * or stretches anything: images of different sizes are reported as incompatible, not forced
 * to fit. It does one job on two buffers and has no access to the store or the disk.
 */

/** Work bounds: viewport screenshots are about 1 megapixel; anything far bigger is refused. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 8_000_000;

/** An image that cannot be used. `which` says whose it is, so the message can name it. */
export class ImageProblem extends Error {
  readonly which: 'baseline' | 'current';
  constructor(which: 'baseline' | 'current', message: string) {
    super(message);
    this.name = 'ImageProblem';
    this.which = which;
  }
}

export const sha256 = (bytes: Buffer): string =>
  createHash('sha256').update(bytes).digest('hex');

/** Version of an installed package, found from its entry point (some packages hide package.json). */
function installedVersion(name: string): string {
  try {
    let dir = path.dirname(fileURLToPath(import.meta.resolve(name)));
    for (let depth = 0; depth < 6; depth += 1) {
      try {
        const info = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')) as {
          name?: string;
          version?: string;
        };
        if (info.name === name && info.version) return info.version;
      } catch {
        // no package.json at this level
      }
      dir = path.dirname(dir);
    }
  } catch {
    // fall through
  }
  return 'unknown';
}

/** The policy plus the library versions that actually run. Saved with every result. */
export function effectiveSettings(): ComparisonSettings {
  return {
    comparator: COMPARISON_POLICY.comparator,
    comparatorVersion: installedVersion('pixelmatch'),
    pngLibrary: 'pngjs',
    pngLibraryVersion: installedVersion('pngjs'),
    threshold: COMPARISON_POLICY.threshold,
    includeAA: COMPARISON_POLICY.includeAA,
    allowedDifferingPixels: COMPARISON_POLICY.allowedDifferingPixels,
  };
}

export interface Decoded {
  width: number;
  height: number;
  data: Buffer;
}

/** Check the header first (cheap, bounded), then decode. Throws ImageProblem. */
export function decodePng(bytes: Buffer, which: 'baseline' | 'current'): Decoded {
  const name = which === 'baseline' ? 'The baseline image' : 'The current screenshot';
  if (bytes.length === 0) throw new ImageProblem(which, `${name} file is empty.`);
  if (bytes.length > MAX_IMAGE_BYTES) {
    throw new ImageProblem(
      which,
      `${name} is larger than the ${MAX_IMAGE_BYTES / 1024 / 1024} MB limit.`,
    );
  }
  let size: { width: number; height: number };
  try {
    size = readPngSize(bytes);
  } catch {
    throw new ImageProblem(which, `${name} is not a valid PNG file.`);
  }
  if (size.width < 1 || size.height < 1 || size.width * size.height > MAX_IMAGE_PIXELS) {
    throw new ImageProblem(
      which,
      `${name} has an unsupported size (${size.width}×${size.height} px).`,
    );
  }
  try {
    const png = PNG.sync.read(bytes);
    return { width: png.width, height: png.height, data: png.data };
  } catch (error) {
    throw new ImageProblem(
      which,
      `${name} could not be decoded: ${(error as Error).message.split('\n')[0]}`,
    );
  }
}

export type ImageComparison =
  | {
      kind: 'size-mismatch';
      baseline: { width: number; height: number };
      current: { width: number; height: number };
    }
  | {
      kind: 'compared';
      width: number;
      height: number;
      totalPixels: number;
      differingPixels: number;
      /** differing / (width × height) × 100. Not divided by the RGBA channel count. */
      differencePercent: number;
      /** PNG: red = counted difference, yellow = anti-aliasing ignored, faint = unchanged. */
      diffPng: Buffer;
    };

/**
 * Compare two PNG files pixel by pixel. `matched` is decided by the caller from
 * `differingPixels <= settings.allowedDifferingPixels`; this only measures.
 */
export function compareImages(
  baseline: Buffer,
  current: Buffer,
  settings: Pick<ComparisonSettings, 'threshold' | 'includeAA'> = COMPARISON_POLICY,
): ImageComparison {
  const a = decodePng(baseline, 'baseline');
  const b = decodePng(current, 'current');
  if (a.width !== b.width || a.height !== b.height) {
    return {
      kind: 'size-mismatch',
      baseline: { width: a.width, height: a.height },
      current: { width: b.width, height: b.height },
    };
  }
  const { width, height } = a;
  const diff = new PNG({ width, height });
  const differingPixels = pixelmatch(a.data, b.data, diff.data, width, height, {
    threshold: settings.threshold,
    includeAA: settings.includeAA,
  });
  const totalPixels = width * height;
  return {
    kind: 'compared',
    width,
    height,
    totalPixels,
    differingPixels,
    differencePercent: (differingPixels / totalPixels) * 100,
    diffPng: PNG.sync.write(diff),
  };
}
