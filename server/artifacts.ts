import { randomUUID } from 'node:crypto';
import {
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  unlink,
} from 'node:fs/promises';
import path from 'node:path';

/**
 * Server-owned storage for screenshot images: `<artifact root>/<run id>/<artifact id>.png`.
 *
 * Rules that keep it safe:
 * - The root is fixed by the operator (next to the data file); no request can change it.
 * - File names come only from server-generated ids. Ids are checked against a strict pattern
 *   (letters, digits, `_`, `-`), so `..`, slashes, dots and drive letters can never appear,
 *   and the final path is checked to still be inside the root as a second line of defence.
 * - An image is written to a temporary name and renamed into place, so a half-written file is
 *   never visible under its real name (and never published in the JSON record).
 */

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export class ArtifactIdError extends Error {}

export function isSafeArtifactId(id: unknown): id is string {
  return typeof id === 'string' && SAFE_ID.test(id);
}

/** Read the pixel size from a PNG header (IHDR). Throws if the bytes are not a PNG. */
export function readPngSize(png: Buffer): { width: number; height: number } {
  if (png.length < 24 || !png.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('The captured image is not a valid PNG.');
  }
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

export class ArtifactStore {
  readonly root: string;

  constructor(root: string) {
    this.root = path.resolve(root);
  }

  /** Absolute path for an image. Throws ArtifactIdError for anything that is not a safe id. */
  resolve(runId: string, artifactId: string): string {
    if (!isSafeArtifactId(runId) || !isSafeArtifactId(artifactId)) {
      throw new ArtifactIdError('Invalid artifact identifier.');
    }
    const file = path.resolve(this.root, runId, `${artifactId}.png`);
    if (!file.startsWith(this.root + path.sep)) {
      throw new ArtifactIdError('Invalid artifact identifier.');
    }
    return file;
  }

  /** Save PNG bytes. The file exists under its final name only once fully written. */
  async write(runId: string, artifactId: string, png: Buffer): Promise<void> {
    const finalPath = this.resolve(runId, artifactId);
    await mkdir(path.dirname(finalPath), { recursive: true });
    const tempPath = `${finalPath}.${process.pid}.${randomUUID()}.tmp`;
    try {
      const handle = await open(tempPath, 'w');
      try {
        await handle.writeFile(png);
        await handle.sync();
      } finally {
        await handle.close();
      }
      await rename(tempPath, finalPath);
    } catch (error) {
      await unlink(tempPath).catch(() => undefined);
      throw error;
    }
  }

  /** Read a whole image. Rejects with ENOENT when the file is missing. */
  async read(runId: string, artifactId: string): Promise<Buffer> {
    return readFile(this.resolve(runId, artifactId));
  }

  /** Delete ONE image. Used only to undo a file written moments ago when its record failed. */
  async remove(runId: string, artifactId: string): Promise<void> {
    await unlink(this.resolve(runId, artifactId)).catch(() => undefined);
  }

  /** Size in bytes, or null when the file is missing. */
  async sizeOf(runId: string, artifactId: string): Promise<number | null> {
    try {
      const info = await stat(this.resolve(runId, artifactId));
      return info.isFile() ? info.size : null;
    } catch (error) {
      if (error instanceof ArtifactIdError) throw error;
      return null;
    }
  }

  /**
   * Delete image folders of runs that are no longer in the store (the store keeps only the
   * newest runs). Only direct children of the root with safe names are touched.
   */
  async removeRunsExcept(keepRunIds: ReadonlySet<string>): Promise<void> {
    let entries: string[];
    try {
      entries = await readdir(this.root);
    } catch {
      return; // no artifact folder yet
    }
    for (const name of entries) {
      if (!isSafeArtifactId(name) || keepRunIds.has(name)) continue;
      const dir = path.resolve(this.root, name);
      if (!dir.startsWith(this.root + path.sep)) continue;
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}
