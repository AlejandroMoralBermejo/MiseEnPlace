import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// The only module that touches uploaded files. They live flat in one directory, each named
// after the id of its row, so nothing a user sends ever becomes part of a path.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Read on every call so tests can point it at a temporary directory. */
const uploadDir = () => process.env.UPLOAD_DIR || join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'uploads');

function filePath(id: string): string {
  if (!UUID.test(id)) throw new Error('Invalid upload id');
  return join(/*turbopackIgnore: true*/ uploadDir(), id.toLowerCase());
}

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';

export async function writeUpload(id: string, bytes: Uint8Array): Promise<void> {
  const path = filePath(id);
  await mkdir(uploadDir(), { recursive: true });
  await writeFile(path, bytes, { flag: 'wx' });
}

/** Null when the file is not there. */
export async function readUpload(id: string): Promise<Buffer | null> {
  try {
    return await readFile(filePath(id));
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

/**
 * Best effort, for after the rows are already gone: a failure is logged and never reaches
 * the request. scripts/cleanup-uploads.mjs picks up whatever stays behind.
 */
export async function removeFiles(ids: string[]): Promise<void> {
  await Promise.all(
    ids.map(async (id) => {
      try {
        await unlink(filePath(id));
      } catch (error) {
        if (!isMissing(error)) console.error(`Could not delete upload ${id}:`, error);
      }
    })
  );
}
