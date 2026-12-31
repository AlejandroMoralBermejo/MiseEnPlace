import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../db/client';
import type { Network } from '../net/safe-fetch';
import { createUpload } from '../repos/uploads';
import { buildLinkPreview } from './preview';

vi.mock('../repos/uploads', () => ({ createUpload: vi.fn() }));

const db = {} as Db;
const PHOTO_ID = '11111111-1111-4111-8111-111111111111';
const PAGE = `<meta property="og:title" content="Sartén">
  <meta property="og:price:amount" content="12,50">
  <meta property="og:image" content="/a.jpg">`;

/** A shop that serves `html` and, for any other path, `image`. */
const shop = (html: string, image: { status: number; body: string } = { status: 200, body: 'bytes' }): Network => ({
  resolve: async () => [{ address: '93.184.216.34', family: 4 }],
  transport: async (url) =>
    url.pathname === '/p'
      ? { status: 200, headers: { 'content-type': 'text/html' }, body: Readable.from([Buffer.from(html)]) }
      : { status: image.status, headers: {}, body: Readable.from([Buffer.from(image.body)]) },
});

const preview = (network: Network, url = 'https://shop.example/p') => buildLinkPreview(db, 't', 'u', url, network);

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.mocked(createUpload).mockReset().mockResolvedValue({ id: PHOTO_ID, mime: 'image/jpeg', size: 5 });
});
afterEach(() => vi.restoreAllMocks());

describe('buildLinkPreview', () => {
  it('returns the data and stores the photo', async () => {
    await expect(preview(shop(PAGE))).resolves.toEqual({
      title: 'Sartén',
      price: 12.5,
      currency: null,
      photo_id: PHOTO_ID,
    });
    expect(createUpload).toHaveBeenCalledExactlyOnceWith(db, 't', 'u', Buffer.from('bytes'));
  });

  it('keeps the data when the image cannot be downloaded', async () => {
    await expect(preview(shop(PAGE, { status: 403, body: '' }))).resolves.toMatchObject({ photo_id: null });
    expect(createUpload).not.toHaveBeenCalled();
  });

  it('keeps the data when the image is not one', async () => {
    vi.mocked(createUpload).mockRejectedValue(new Error('unsupported'));
    await expect(preview(shop(PAGE))).resolves.toMatchObject({ title: 'Sartén', photo_id: null });
  });

  it('does not fetch an image from an internal address', async () => {
    const html = '<title>X</title><meta property="og:image" content="http://169.254.169.254/x.jpg">';
    await expect(preview(shop(html))).resolves.toMatchObject({ title: 'X', photo_id: null });
    expect(createUpload).not.toHaveBeenCalled();
  });

  it.each([
    ['there is nothing to read', shop('<p>hola</p>'), 'https://shop.example/p'],
    ['the address is internal', shop(PAGE), 'http://127.0.0.1/p'],
  ])('fails with PREVIEW_FAILED when %s', async (_label, network, url) => {
    await expect(preview(network, url)).rejects.toMatchObject({ status: 422, code: 'PREVIEW_FAILED' });
    expect(createUpload).not.toHaveBeenCalled();
  });
});
