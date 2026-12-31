import { z } from 'zod';
import { getCurrentSession, renewSessionIfDue } from '../auth/session';
import type { SessionUser } from '../auth/types';
import { getDb, type Db } from '../db/client';
import { AppError, notFound } from '../errors';

// Generous for the largest legitimate body (100 shopping items with full notes).
const MAX_BODY_BYTES = 2 * 1024 * 1024;

type Params = Record<string, string>;

interface Options<S extends z.ZodType> {
  body?: S;
  /** Validates the `[id]` path segment; anything else is a 404. */
  id?: 'uuid' | 'int';
  /** When it returns false the route does not exist: checked before anything else is read. */
  enabled?: () => boolean;
}

interface Context<S extends z.ZodType> {
  request: Request;
  db: Db;
  body: z.output<S>;
  params: Params;
}

interface AuthContext<S extends z.ZodType> extends Context<S> {
  user: SessionUser;
  sessionId: string;
}

type RouteHandler<P> = (request: Request, context: { params: Promise<P> }) => Promise<Response>;

export const errorResponse = (status: number, message: string) =>
  Response.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

export const noContent = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

/** CSRF defence on top of SameSite: a browser-sent Origin must match the requested host. */
function assertSameOrigin(request: Request) {
  if (request.method === 'GET' || request.method === 'HEAD') return;
  const origin = request.headers.get('origin');
  if (origin === null) return;

  const host = (
    request.headers.get('x-forwarded-host')?.split(',')[0] ??
    request.headers.get('host') ??
    new URL(request.url).host
  )
    .trim()
    .toLowerCase();

  if (!URL.canParse(origin) || new URL(origin).host !== host) {
    throw new AppError(403, 'BAD_ORIGIN', 'Origen no permitido');
  }
}

/** Reads the body up to `maxBytes`, giving up as soon as it grows past it. */
export async function readBytes(request: Request, maxBytes: number, tooLarge: string): Promise<Buffer> {
  const rejected = () => new AppError(413, 'BODY_TOO_LARGE', tooLarge);
  // A declared size over the limit is refused without reading; the count below is what enforces it.
  if (Number(request.headers.get('content-length')) > maxBytes) throw rejected();
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw rejected();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export function parse<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  // Messages set on the schema itself take precedence over this fallback.
  const result = schema.safeParse(data, {
    error: (issue) => (issue.path?.length ? `Campo no válido: ${issue.path.join('.')}` : 'Datos no válidos'),
  });
  if (!result.success) throw new AppError(400, 'VALIDATION', result.error.issues[0].message);
  return result.data;
}

async function parseBody<S extends z.ZodType>(request: Request, schema: S): Promise<z.output<S>> {
  const text = (await readBytes(request, MAX_BODY_BYTES, 'La petición es demasiado grande')).toString('utf8');
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new AppError(400, 'INVALID_JSON', 'El cuerpo no es un JSON válido');
  }
  return parse(schema, data);
}

function assertId(kind: 'uuid' | 'int', value: string | undefined) {
  const valid =
    kind === 'uuid'
      ? z.guid().safeParse(value).success
      : /^[1-9]\d{0,9}$/.test(value ?? '') && Number(value) <= 2_147_483_647;
  if (!valid) throw notFound();
}

/** Never logs query parameters: they can carry password or token hashes. */
function logUnexpected(request: Request, error: unknown) {
  const { pathname } = new URL(request.url);
  const detail =
    error instanceof Error && 'query' in error
      ? { query: error.query, cause: (error.cause as Error | undefined)?.message }
      : error;
  console.error(`${request.method} ${pathname} failed:`, detail);
}

async function respond(request: Request, run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AppError) return errorResponse(error.status, error.message);
    logUnexpected(request, error);
    return errorResponse(500, 'Error interno');
  }
}

export function publicRoute<S extends z.ZodType = z.ZodUndefined, P extends object = object>(
  options: Options<S>,
  handler: (context: Context<S>) => Promise<Response>
): RouteHandler<P> {
  return (request) =>
    respond(request, async () => {
      if (options.enabled && !options.enabled()) throw notFound();
      assertSameOrigin(request);
      const body = (options.body ? await parseBody(request, options.body) : undefined) as z.output<S>;
      return handler({ request, db: getDb(), body, params: {} });
    });
}

export function authRoute<S extends z.ZodType = z.ZodUndefined, P extends object = object>(
  options: Options<S>,
  handler: (context: AuthContext<S>) => Promise<Response>
): RouteHandler<P> {
  return (request, context) =>
    respond(request, async () => {
      if (options.enabled && !options.enabled()) throw notFound();
      assertSameOrigin(request);
      const session = await getCurrentSession();
      if (!session) throw new AppError(401, 'UNAUTHENTICATED', 'No autenticado');
      const params = (await context.params) as Params;
      if (options.id) assertId(options.id, params.id);
      const body = (options.body ? await parseBody(request, options.body) : undefined) as z.output<S>;
      // Before the handler, so a logout or password change that follows has the last word on the cookie.
      await renewSessionIfDue(session);
      return handler({ request, db: getDb(), body, params, user: session.user, sessionId: session.sessionId });
    });
}
