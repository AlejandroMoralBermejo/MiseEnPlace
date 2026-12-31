// The server sends requests to whatever endpoint a client registers, so only real push services pass (SSRF).
const EXACT_HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com'];
const HOST_SUFFIXES = ['.push.apple.com', '.notify.windows.com'];

export const MAX_ENDPOINT_LENGTH = 2000;

export function isAllowedPushEndpoint(endpoint: string): boolean {
  if (endpoint.length > MAX_ENDPOINT_LENGTH || !URL.canParse(endpoint)) return false;
  const url = new URL(endpoint);
  // web-push parses with the legacy url.parse: only the canonical form is read the same by both.
  if (url.href !== endpoint) return false;
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  return EXACT_HOSTS.includes(url.hostname) || HOST_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix));
}
