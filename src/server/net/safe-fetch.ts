import { lookup } from 'node:dns/promises';
import { request as httpRequest, type IncomingHttpHeaders } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { addAbortSignal, pipeline, type Readable } from 'node:stream';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';

// The only way the server fetches a URL chosen by a user. It must never reach anything that is
// not on the public internet: the database, cloud metadata, admin panels of the host.

const MAX_URL_LENGTH = 2048;
const MAX_HOSTNAME_LENGTH = 253;
const MAX_REDIRECTS = 3;
const TOTAL_TIMEOUT_MS = 8_000;
const CONNECT_TIMEOUT_MS = 4_000;

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  'Accept-Language': 'es-ES,es;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
};

export class UnsafeFetchError extends Error {
  constructor(readonly reason: string) {
    super(`Refused or failed fetch: ${reason}`);
    this.name = 'UnsafeFetchError';
  }
}

const blockList = (type: 'ipv4' | 'ipv6', subnets: [string, number][]) => {
  const list = new BlockList();
  for (const [network, prefix] of subnets) list.addSubnet(network, prefix, type);
  return list;
};

// BlockList also applies IPv4 rules to IPv4-mapped IPv6 addresses (::ffff:a.b.c.d).
const forbiddenV4 = blockList('ipv4', [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10], // CGNAT
  ['127.0.0.0', 8],
  ['169.254.0.0', 16], // link-local, cloud metadata
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved and broadcast
  ['168.63.129.16', 32], // Azure's internal service address, inside public space
]);

const mappedV4 = blockList('ipv6', [['::ffff:0:0', 96]]);
// Allow-list for IPv6: only global unicast, which leaves out ::1, ::, fc00::/7, fe80::/10,
// multicast, NAT64 (64:ff9b::/96) and anything else outside it.
const globalV6 = blockList('ipv6', [['2000::', 3]]);
const forbiddenV6 = blockList('ipv6', [
  ['2001::', 23], // protocol assignments, Teredo
  ['2001:db8::', 32],
  ['2002::', 16], // 6to4 embeds an arbitrary IPv4 address
  ['3fff::', 20],
]);

/** True only for an IP address, in text form, that lives on the public internet. */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !forbiddenV4.check(address, 'ipv4');
  // A zone id (fe80::1%eth0) only makes sense for local addresses.
  if (family !== 6 || address.includes('%')) return false;
  if (mappedV4.check(address, 'ipv6')) return !forbiddenV4.check(address, 'ipv6');
  return globalV6.check(address, 'ipv6') && !forbiddenV6.check(address, 'ipv6');
}

export interface Address {
  address: string;
  family: number;
}

export interface TransportResponse {
  status: number;
  headers: IncomingHttpHeaders;
  body: Readable;
}

export interface Network {
  resolve?: (hostname: string) => Promise<Address[]>;
  /** Must connect to one of `addresses` and never resolve the name again. */
  transport?: (url: URL, addresses: Address[], accept: string, signal: AbortSignal) => Promise<TransportResponse>;
  /** Lets tests reach their own server. Only a caller can pass it: nothing in the environment can. */
  unsafeAllowForTests?: { address: string; port: number };
}

export interface FetchOptions extends Network {
  accept: string;
  /** Media types to take; any when omitted. */
  contentTypes?: string[];
  /** Cap on the decompressed body. */
  maxBytes: number;
  /** Keep the first `maxBytes` of a larger body instead of failing. */
  truncate?: boolean;
  timeoutMs?: number;
}

const resolveAll = (hostname: string) => lookup(hostname, { all: true, verbatim: true });

/** The transport used outside tests: connects to the addresses that were already checked. */
const connect: NonNullable<Network['transport']> = (url, addresses, accept, signal) =>
  new Promise((resolve, reject) => {
    const pinned: LookupFunction = (_hostname, options, callback) => {
      if (options.all) callback(null, addresses);
      else callback(null, addresses[0].address, addresses[0].family);
    };
    const secure = url.protocol === 'https:';
    const request = (secure ? httpsRequest : httpRequest)({
      protocol: url.protocol,
      hostname: bareHostname(url),
      port: url.port || (secure ? 443 : 80),
      path: url.pathname + url.search,
      method: 'GET',
      headers: { ...HEADERS, Accept: accept, Host: url.host },
      lookup: pinned,
      // A fresh connection every time: a pooled one would skip the checks.
      agent: false,
      maxHeaderSize: 64 * 1024,
      signal,
    });
    const connectTimer = setTimeout(() => request.destroy(new UnsafeFetchError('connect timeout')), CONNECT_TIMEOUT_MS);
    const connected = () => clearTimeout(connectTimer);
    request.once('socket', (socket) => socket.once(secure ? 'secureConnect' : 'connect', connected));
    request.once('close', connected);
    request.once('response', (response) =>
      resolve({ status: response.statusCode ?? 0, headers: response.headers, body: response })
    );
    request.on('error', reject);
    request.end();
  });

/** Without the brackets of an IPv6 literal or the trailing dot of a fully qualified name. */
const bareHostname = (url: URL) => url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');

/** Parses and checks everything that can be checked without the network. */
function safeUrl(raw: string, allow: Network['unsafeAllowForTests']): URL {
  if (raw.length > MAX_URL_LENGTH || !URL.canParse(raw)) throw new UnsafeFetchError('invalid URL');
  // URL rewrites decimal, octal and hex IPv4 hosts to dotted form, so they are checked as such.
  const url = new URL(raw);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new UnsafeFetchError('protocol');
  if (url.username || url.password) throw new UnsafeFetchError('credentials');
  // `port` is empty when it is the default one of the protocol.
  if (url.port && Number(url.port) !== allow?.port) throw new UnsafeFetchError('port');

  const host = bareHostname(url);
  if (!host || host.length > MAX_HOSTNAME_LENGTH) throw new UnsafeFetchError('hostname');
  if (isIP(host)) return url;
  // Single-label names are containers and LAN machines, never shops.
  if (!host.includes('.') || host.endsWith('.') || /\.(localhost|local|internal|home\.arpa)$/.test(host)) {
    throw new UnsafeFetchError('local hostname');
  }
  return url;
}

/** DNS cannot be aborted, so the wait for it is. */
function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(new UnsafeFetchError('timeout'));
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
    // Attached even when already aborted, so a late rejection is never left unhandled.
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

async function vettedAddresses(url: URL, options: Network, signal: AbortSignal): Promise<Address[]> {
  const host = bareHostname(url);
  const addresses = isIP(host)
    ? [{ address: host, family: isIP(host) }]
    : await abortable((options.resolve ?? resolveAll)(host), signal);
  const allowed = ({ address }: Address) =>
    isPublicAddress(address) || address === options.unsafeAllowForTests?.address;
  // One private answer condemns the name: which one gets used must not be left to chance.
  if (addresses.length === 0 || !addresses.every(allowed)) throw new UnsafeFetchError('address not public');
  return addresses;
}

const decoders = { gzip: createGunzip, 'x-gzip': createGunzip, deflate: createInflate, br: createBrotliDecompress };

async function readBody(response: TransportResponse, options: FetchOptions, signal: AbortSignal): Promise<Buffer> {
  const encoding = response.headers['content-encoding']?.trim().toLowerCase();
  let stream = response.body;
  if (encoding && encoding !== 'identity') {
    if (!Object.hasOwn(decoders, encoding)) throw new UnsafeFetchError('content encoding');
    const decoder = decoders[encoding as keyof typeof decoders]();
    // Errors surface when reading the decoder.
    pipeline(response.body, decoder, () => {});
    stream = decoder;
  }
  addAbortSignal(signal, stream);

  const chunks: Buffer[] = [];
  let size = 0;
  // Leaving the loop early destroys the stream.
  for await (const chunk of stream as AsyncIterable<Buffer>) {
    chunks.push(chunk);
    size += chunk.length;
    if (size > options.maxBytes) {
      if (!options.truncate) throw new UnsafeFetchError('too large');
      break;
    }
  }
  return Buffer.concat(chunks).subarray(0, options.maxBytes);
}

/**
 * GET with every hop checked. Returns the body of a 200 and the URL it came from; anything
 * else throws. The time limit covers the whole chain.
 */
export async function safeFetch(rawUrl: string, options: FetchOptions) {
  const signal = AbortSignal.timeout(options.timeoutMs ?? TOTAL_TIMEOUT_MS);
  const transport = options.transport ?? connect;
  let url = safeUrl(rawUrl, options.unsafeAllowForTests);

  for (let redirects = 0; ; redirects++) {
    const addresses = await vettedAddresses(url, options, signal);
    const response = await abortable(transport(url, addresses, options.accept, signal), signal);
    // Destroying an unread body can emit an error nobody else listens for.
    response.body.on('error', () => {});
    try {
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const { location } = response.headers;
        if (redirects >= MAX_REDIRECTS) throw new UnsafeFetchError('too many redirects');
        if (!location || !URL.canParse(location, url)) throw new UnsafeFetchError('bad redirect');
        url = safeUrl(new URL(location, url).href, options.unsafeAllowForTests);
        continue;
      }
      if (response.status !== 200) throw new UnsafeFetchError(`status ${response.status}`);

      const contentType = response.headers['content-type'] ?? '';
      const mediaType = contentType.split(';')[0].trim().toLowerCase();
      if (options.contentTypes && !options.contentTypes.includes(mediaType)) {
        throw new UnsafeFetchError('content type');
      }
      return { url: url.href, contentType, body: await readBody(response, options, signal) };
    } finally {
      response.body.destroy();
    }
  }
}
