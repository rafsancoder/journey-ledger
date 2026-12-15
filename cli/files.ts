import { randomUUID } from 'node:crypto';
import { link, open, stat, unlink } from 'node:fs/promises';
import path from 'node:path';

/**
 * The only local file operations of the CLI: read one bounded file, and create one NEW file.
 * Both report a definite failure with a plain message; neither throws for ordinary problems.
 */

export type FileRead = { ok: true; text: string } | { ok: false; message: string };
export type FileWrite =
  { ok: true } | { ok: false; code: 'exists' | 'failed'; message: string };

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Read a regular file of at most `maxBytes` bytes as strict UTF-8 (invalid bytes are an error). */
export async function readBoundedFile(file: string, maxBytes: number): Promise<FileRead> {
  try {
    const info = await stat(file);
    if (!info.isFile()) return { ok: false, message: `${file} is not a regular file.` };
    if (info.size > maxBytes) {
      return {
        ok: false,
        message: `${file} is ${info.size} bytes; the limit is ${maxBytes} bytes (${maxBytes / 1024} KiB).`,
      };
    }
    const handle = await open(file, 'r');
    try {
      // Read one byte more than allowed, so a file that grew after stat() is still caught.
      const buffer = Buffer.alloc(maxBytes + 1);
      const { bytesRead } = await handle.read(buffer, 0, maxBytes + 1, 0);
      if (bytesRead > maxBytes) {
        return { ok: false, message: `${file} is larger than ${maxBytes} bytes.` };
      }
      try {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(
          buffer.subarray(0, bytesRead),
        );
        return { ok: true, text };
      } catch {
        return { ok: false, message: `${file} is not valid UTF-8 text.` };
      }
    } finally {
      await handle.close();
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return { ok: false, message: `${file} does not exist.` };
    return { ok: false, message: `Could not read ${file}: ${messageOf(error)}` };
  }
}

export async function exists(file: string): Promise<boolean> {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

/**
 * Create `file` with `content` only if nothing is there. The text is first written and flushed to a
 * temporary file in the same folder, then linked to its final name (a link never replaces an
 * existing file), so the final name never holds a partial export. The temporary file is always removed.
 */
export async function writeNewFile(file: string, content: string): Promise<FileWrite> {
  const target = path.resolve(file);
  const temporary = path.join(
    path.dirname(target),
    `.${path.basename(target)}.${process.pid}.${randomUUID()}.tmp`,
  );
  let created = false;
  try {
    const handle = await open(temporary, 'wx');
    created = true;
    try {
      await handle.writeFile(content, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await link(temporary, target);
    return { ok: true };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      return {
        ok: false,
        code: 'exists',
        message: `${file} already exists; it was not changed.`,
      };
    }
    return {
      ok: false,
      code: 'failed',
      message: `Could not write ${file}: ${messageOf(error)}`,
    };
  } finally {
    if (created) await unlink(temporary).catch(() => undefined);
  }
}
