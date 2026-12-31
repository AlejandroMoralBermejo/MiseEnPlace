import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { PassThrough, Readable } from 'node:stream';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { isPublicAddress, safeFetch, type FetchOptions, type Network, type TransportResponse } from './safe-fetch';

describe('isPublicAddress', () => {
  it.each([
    '1.1.1.1', '8.8.8.8', '93.184.216.34', '100.63.255.255', '100.128.0.0', '172.15.255.255', '172.32.0.0',
    '192.169.0.1', '223.255.255.255', '2606:4700:4700::1111', '2a00:1450:4003:80f::200e', '::ffff:8.8.8.8',
    '::ffff:808:808',
  ])('allows %s', (address) => expect(isPublicAddress(address)).toBe(true));

  it.each([
    // IPv4
    '0.0.0.0', '0.1.2.3', '10.0.0.1', '10.255.255.255', '100.64.0.1', '100.127.255.255', '127.0.0.1',
    '127.255.255.254', '169.254.0.1', '169.254.169.254', '172.16.0.1', '172.31.255.255', '192.0.0.8',
    '192.0.2.1', '192.88.99.1', '192.168.0.1', '192.168.255.255', '198.18.0.1', '198.51.100.1',
    '203.0.113.1', '224.0.0.1', '239.255.255.255', '240.0.0.1', '255.255.255.255', '168.63.129.16',
    // IPv6
    '::', '::1', '0:0:0:0:0:0:0:1', 'fc00::1', 'fd00:ec2::254', 'fe80::1', 'fe80::1%eth0', 'fec0::1',
    'ff02::1', '100::1', '2001::1', '2001:db8::1', '2002:7f00:1::1', '3fff::1', '5f00::1',
    // IPv4-mapped, IPv4-compatible and NAT64
    '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:10.0.0.1', '::ffff:169.254.169.254', '::ffff:a9fe:a9fe',
    '0:0:0:0:0:ffff:192.168.1.1', '::127.0.0.1', '64:ff9b::7f00:1', '64:ff9b::808:808', '64:ff9b:1::1',
    // Not canonical addresses at all
    '', 'localhost', '127.1', '2130706433', '0x7f.0.0.1', '0177.0.0.1', '010.0.0.1', '1.2.3.4.5', '[::1]',
  ])('refuses %j', (address) => expect(isPublicAddress(address)).toBe(false));
});

const PUBLIC = { address: '93.184.216.34', family: 4 };
const resolvePublic = async () => [PUBLIC];
const options = { accept: '*/*', maxBytes: 1000 };

const reply = (status: number, headers: IncomingHttpHeaders = {}, body = ''): TransportResponse => ({
  status,
  headers,
  body: Readable.from([Buffer.from(body)]),
});

const fetchFake = (url: string, network: Network, extra: Partial<FetchOptions> = {}) =>
  safeFetch(url, { ...options, resolve: resolvePublic, ...network, ...extra });

describe('safeFetch checks', () => {
  it.each([
    'ftp://shop.example/x',
    'file:///etc/passwd',
    'gopher://shop.example/',
    'data:text/html,hi',
    'javascript:alert(1)',
    'not a url',
    'http://user:pass@shop.example/',
    'http://user@shop.example/',
    'http://shop.example:8080/',
    'https://shop.example:80/',
    'http://shop.example:443/',
    'http://localhost/',
    'http://LOCALHOST./',
    'http://db/',
    'http://dokploy:80/',
    'http://db./',
    'http://api.localhost/',
    'http://postgres.internal/',
    'http://printer.local/',
    'http://shop.example../',
    'http://127.0.0.1/',
    'http://127.0.0.1./',
    'http://127.1/',
    'http://2130706433/',
    'http://0x7f000001/',
    'http://0x7f.0.0.1/',
    'http://0177.0.0.1/',
    'http://017700000001/',
    'http://0/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[fd00::1]/',
    'http://169.254.169.254/latest/meta-data/',
    'http://１２７.０.０.１/',
    `http://${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(63)}.com/`,
    `http://shop.example/${'a'.repeat(2048)}`,
  ])('refuses %s without opening a connection', async (url) => {
    const transport = vi.fn();
    await expect(fetchFake(url, { transport })).rejects.toThrow('Refused or failed fetch');
    expect(transport).not.toHaveBeenCalled();
  });

  it.each([
    ['a private address', [{ address: '10.0.0.5', family: 4 }]],
    ['one private address among public ones', [PUBLIC, { address: '127.0.0.1', family: 4 }]],
    ['a mapped loopback', [{ address: '::ffff:127.0.0.1', family: 6 }]],
    ['nothing', []],
  ])('refuses a name that resolves to %s', async (_label, addresses) => {
    const transport = vi.fn();
    await expect(
      fetchFake('https://shop.example/', { transport, resolve: async () => addresses })
    ).rejects.toThrow('address not public');
    expect(transport).not.toHaveBeenCalled();
  });

  it('hands the checked addresses to the transport', async () => {
    const resolve = vi.fn(resolvePublic);
    const transport = vi.fn(async () => reply(200, {}, 'ok'));
    const result = await fetchFake('https://shop.example:443/p?x=1', { resolve, transport });
    expect(result.url).toBe('https://shop.example/p?x=1');
    expect(result.body.toString()).toBe('ok');
    expect(resolve).toHaveBeenCalledExactlyOnceWith('shop.example');
    expect(transport).toHaveBeenCalledExactlyOnceWith(expect.any(URL), [PUBLIC], '*/*', expect.any(AbortSignal));
  });
});

describe('safeFetch redirects', () => {
  it('follows three relative redirects and reports the final URL', async () => {
    let hop = 0;
    const result = await fetchFake('http://shop.example/0', {
      transport: async () => (hop < 3 ? reply(302, { location: `/${++hop}` }) : reply(200, {}, 'end')),
    });
    expect(result.url).toBe('http://shop.example/3');
  });

  it('gives up on a fourth redirect', async () => {
    const transport = vi.fn(async () => reply(301, { location: '/again' }));
    await expect(fetchFake('http://shop.example/', { transport })).rejects.toThrow('too many redirects');
    expect(transport).toHaveBeenCalledTimes(4);
  });

  it.each([
    'http://127.0.0.1/admin',
    'http://[::1]/',
    'http://2852039166/latest',
    'file:///etc/passwd',
    'http://shop.example:5432/',
    'http://user:pw@shop.example/',
    '//localhost/x',
  ])('checks the target %s of a redirect', async (location) => {
    const transport = vi.fn(async () => reply(302, { location }));
    await expect(fetchFake('https://shop.example/', { transport })).rejects.toThrow('Refused or failed fetch');
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('resolves again on every hop and refuses a name that turns private', async () => {
    const answers = [[PUBLIC], [{ address: '192.168.1.1', family: 4 }]];
    const transport = vi.fn(async () => reply(307, { location: '/next' }));
    await expect(
      fetchFake('https://shop.example/', { transport, resolve: async () => answers.shift()! })
    ).rejects.toThrow('address not public');
    expect(transport).toHaveBeenCalledTimes(1);
  });
});

describe('safeFetch responses', () => {
  const get = (response: TransportResponse, extra: Partial<FetchOptions> = {}) =>
    fetchFake('https://shop.example/', { transport: async () => response }, extra);

  it.each([204, 404, 500, 503])('refuses status %i', async (status) => {
    await expect(get(reply(status))).rejects.toThrow(`status ${status}`);
  });

  it('takes only the accepted media types', async () => {
    const contentTypes = ['text/html'];
    await expect(get(reply(200, { 'content-type': 'application/json' }), { contentTypes })).rejects.toThrow(
      'content type'
    );
    await expect(get(reply(200), { contentTypes })).rejects.toThrow('content type');
    await expect(get(reply(200, { 'content-type': 'Text/HTML; charset=utf-8' }), { contentTypes })).resolves.toBeDefined();
  });

  const endless = () => {
    let sent = 0;
    const body = new Readable({
      read() {
        sent += 100;
        this.push(Buffer.alloc(100, 'a'));
      },
    });
    return { response: { status: 200, headers: {}, body }, sent: () => sent };
  };

  it('stops reading a body that passes the cap', async () => {
    const { response, sent } = endless();
    await expect(get(response)).rejects.toThrow('too large');
    expect(response.body.destroyed).toBe(true);
    expect(sent()).toBeLessThan(100_000);
  });

  it('keeps the first bytes when truncating', async () => {
    const { response } = endless();
    expect((await get(response, { truncate: true })).body.length).toBe(1000);
    expect(response.body.destroyed).toBe(true);
  });

  it.each([
    ['gzip', gzipSync],
    ['br', brotliCompressSync],
  ])('decodes %s and caps the decompressed size', async (encoding, compress) => {
    const headers = { 'content-encoding': encoding };
    const packed = (text: string) => ({ status: 200, headers, body: Readable.from([compress(text)]) });
    expect((await get(packed('hola'))).body.toString()).toBe('hola');
    await expect(get(packed('a'.repeat(1_000_000)))).rejects.toThrow('too large');
  });

  it('refuses an encoding it cannot decode', async () => {
    await expect(get(reply(200, { 'content-encoding': 'zstd' }))).rejects.toThrow('content encoding');
  });

  it('times out a body that never ends', async () => {
    await expect(get({ status: 200, headers: {}, body: new PassThrough() }, { timeoutMs: 50 })).rejects.toThrow();
  });

  it('times out a resolver that never answers', async () => {
    await expect(
      fetchFake('https://shop.example/', { resolve: () => new Promise(() => {}) }, { timeoutMs: 50 })
    ).rejects.toThrow('timeout');
  });
});

// The real transport against a local server. "shop.test" does not exist in DNS, so reaching
// the server proves the connection used the vetted address instead of resolving again.
describe('safeFetch over a socket', () => {
  let server: Server;
  let port: number;
  let seen: IncomingHttpHeaders;
  let hits = 0;
  const network = (): Network => ({
    resolve: async () => [{ address: '127.0.0.1', family: 4 }],
    unsafeAllowForTests: { address: '127.0.0.1', port },
  });
  const get = (path: string, extra: Partial<FetchOptions> = {}, host = 'shop.test') =>
    safeFetch(`http://${host}:${port}${path}`, { ...options, ...network(), ...extra });

  beforeAll(async () => {
    server = createServer((request, response) => {
      hits++;
      seen = request.headers;
      if (request.url === '/slow') return;
      if (request.url === '/metadata') {
        return void response.writeHead(302, { location: 'http://169.254.169.254/' }).end();
      }
      if (request.url === '/big') return void response.end('a'.repeat(5000));
      response.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' }).end(gzipSync('<p>hola</p>'));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  it('connects to the vetted address and sends nothing personal', async () => {
    expect((await get('/')).body.toString()).toBe('<p>hola</p>');
    expect(seen.host).toBe(`shop.test:${port}`);
    expect(seen['user-agent']).toMatch(/^Mozilla/);
    expect(seen['accept-language']).toMatch(/^es-ES/);
    expect(seen.cookie).toBeUndefined();
    expect(seen.authorization).toBeUndefined();
    expect(seen.referer).toBeUndefined();
  });

  it('refuses the same server without the test hook', async () => {
    const before = hits;
    await expect(safeFetch(`http://shop.test:${port}/`, { ...options, resolve: network().resolve })).rejects.toThrow(
      'port'
    );
    await expect(safeFetch('http://shop.test/', { ...options, resolve: network().resolve })).rejects.toThrow(
      'address not public'
    );
    expect(hits).toBe(before);
  });

  it('refuses a redirect to the metadata address', async () => {
    await expect(get('/metadata')).rejects.toThrow('address not public');
  });

  it('caps the size', async () => {
    await expect(get('/big')).rejects.toThrow('too large');
  });

  it('times out', async () => {
    await expect(get('/slow', { timeoutMs: 100 })).rejects.toThrow();
  });
});
