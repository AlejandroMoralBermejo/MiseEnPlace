import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, buildUrl } from './api';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const assign = vi.fn();

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => expect.unreachable('the call should have failed'),
    (error: unknown) => error as ApiError,
  );

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('window', { location: { assign } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe('buildUrl', () => {
  it('adds only the given query parameters, encoded', () => {
    expect(buildUrl('/api/shopping')).toBe('/api/shopping');
    expect(buildUrl('/api/shopping', {})).toBe('/api/shopping');
    expect(buildUrl('/api/shopping', { purchased: false })).toBe('/api/shopping?purchased=false');
    expect(buildUrl('/api/meals', { from: 'a&b', to: '2026-01-02' })).toBe('/api/meals?from=a%26b&to=2026-01-02');
  });
});

describe('requests', () => {
  it('sends a same-origin, uncached JSON request and returns the body', async () => {
    fetchMock.mockResolvedValue(json(201, [{ id: 1 }]));
    const item = { ingredient_name: 'sal', quantity: 1, unit: 'kg', store_id: null, notes: '', date: null };

    await expect(api.shopping.add([item])).resolves.toEqual([{ id: 1 }]);
    expect(fetchMock).toHaveBeenCalledWith('/api/shopping', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [item] }),
    });
  });

  it('accepts an empty 204 answer', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(api.meals.remove('m1')).resolves.toBeUndefined();
  });
});

describe('errors', () => {
  it('carries the status and the server message', async () => {
    fetchMock.mockResolvedValue(json(404, { error: 'La comida no existe.' }));

    const error = await failure(api.meals.remove('m1'));

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(404);
    expect(error.message).toBe('La comida no existe.');
    expect(assign).not.toHaveBeenCalled();
  });

  it('reports a network failure with status 0', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    const error = await failure(api.shopping.list());

    expect(error.status).toBe(0);
    expect(error.message).toBe('No se pudo conectar con el servidor. Revisa tu conexión.');
  });

  it.each([
    ['an HTML error page', new Response('<html>Bad gateway</html>', { status: 502 })],
    ['a JSON body without error text', json(500, { detail: 'x' })],
    ['a successful answer that is not JSON', new Response('<html></html>', { status: 200 })],
  ])('falls back to a generic message for %s', async (_case, response) => {
    fetchMock.mockResolvedValue(response);

    const error = await failure(api.shopping.list());

    expect(error.status).toBe(response.status);
    expect(error.message).toBe('El servidor no respondió correctamente. Inténtalo de nuevo.');
  });

  it('sends the user to /login when the session is gone', async () => {
    fetchMock.mockResolvedValue(json(401, { error: 'Sesión caducada.' }));

    await failure(api.auth.me());

    expect(assign).toHaveBeenCalledWith('/login');
  });

  it('does not redirect on wrong credentials', async () => {
    fetchMock.mockResolvedValue(json(401, { error: 'Credenciales incorrectas.' }));

    const error = await failure(api.auth.login('a@b.es', 'x'));

    expect(error.status).toBe(401);
    expect(assign).not.toHaveBeenCalled();
  });
});
