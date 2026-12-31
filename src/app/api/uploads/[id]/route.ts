import { notFound } from '@/server/errors';
import { authRoute, noContent } from '@/server/http/route';
import { discardUpload, getUpload } from '@/server/repos/uploads';
import { readUpload } from '@/server/storage/uploads';

export const dynamic = 'force-dynamic';

const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;

export const GET = authRoute<never, { id: string }>({ id: 'uuid' }, async ({ db, user, params }) => {
  const upload = await getUpload(db, user.tenant_id, params.id);
  const bytes = upload && (await readUpload(upload.id));
  if (!upload || !bytes) throw notFound();

  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': upload.mime,
      'Content-Length': String(bytes.byteLength),
      'Content-Disposition': `inline; filename="foto.${EXTENSIONS[upload.mime]}"`,
      'X-Content-Type-Options': 'nosniff',
      // An id never changes content. Private: only the signed-in browser may keep it.
      'Cache-Control': 'private, max-age=31536000, immutable',
    },
  });
});

export const DELETE = authRoute<never, { id: string }>({ id: 'uuid' }, async ({ db, user, params }) => {
  if (!(await discardUpload(db, user.tenant_id, user.id, params.id))) throw notFound();
  return noContent();
});
