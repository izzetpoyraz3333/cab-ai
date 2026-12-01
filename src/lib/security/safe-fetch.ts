import "server-only";
import { lookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";

/*
 * Fetch a user-supplied URL without letting it reach the server's own network (SSRF).
 *
 * - Only http(s) on the default ports; no credentials in the URL.
 * - Every address the host name resolves to must be public. The check runs inside the socket's
 *   own DNS lookup, so the address that is validated is the address that is connected to
 *   (no DNS-rebinding window). IP literals are checked before connecting.
 * - Redirects are followed manually (at most 3) and each hop is validated the same way.
 * - Hard limits on time and response size; only HTML is read.
 */

export class SafeFetchError extends Error {
  constructor(public readonly reason: "invalid_url" | "blocked" | "unreachable" | "too_large" | "not_html" | "http_error") {
    super(reason);
  }
}

const MAX_REDIRECTS = 3;

function parseV4(ip: string): number[] | null {
  const parts = ip.split(".").map(Number);
  return parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) ? parts : null;
}

function isPublicV4(ip: string): boolean {
  const p = parseV4(ip);
  if (!p) return false;
  const [a, b, c] = p;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false; // this network, private, loopback, multicast/reserved
  if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT
  if (a === 169 && b === 254) return false; // link-local (incl. cloud metadata 169.254.169.254)
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false; // IETF protocol assignments, TEST-NET-1
  if (a === 192 && b === 88 && c === 99) return false; // 6to4 relay
  if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
  if (a === 198 && b === 51 && c === 100) return false; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return false; // TEST-NET-3
  return true;
}

/** Expand an IPv6 address to eight 16-bit groups. */
function v6Groups(ip: string): number[] | null {
  let addr = ip.toLowerCase().split("%")[0];
  // Trailing embedded IPv4 (::ffff:1.2.3.4).
  const v4 = addr.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const p = parseV4(v4[1]);
    if (!p) return null;
    addr = addr.slice(0, -v4[1].length) + `${((p[0] << 8) | p[1]).toString(16)}:${((p[2] << 8) | p[3]).toString(16)}`;
  }
  const [head, tail] = addr.split("::");
  if (addr.split("::").length > 2) return null;
  const h = head ? head.split(":") : [];
  const t = tail !== undefined ? (tail ? tail.split(":") : []) : [];
  const fill = tail !== undefined ? 8 - h.length - t.length : 0;
  if (fill < 0) return null;
  const groups = [...h, ...Array(fill).fill("0"), ...t].map((g) => parseInt(g, 16));
  return groups.length === 8 && groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff) ? groups : null;
}

function isPublicV6(ip: string): boolean {
  const g = v6Groups(ip);
  if (!g) return false;
  const embeddedV4 = `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
  // IPv4-mapped (::ffff:a.b.c.d) and NAT64 (64:ff9b::a.b.c.d) carry an IPv4 address: judge that.
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return isPublicV4(embeddedV4);
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return isPublicV4(embeddedV4);
  // Otherwise only global unicast (2000::/3), minus documentation (2001:db8::/32) and 6to4 of private space.
  if ((g[0] & 0xe000) !== 0x2000) return false;
  if (g[0] === 0x2001 && g[1] === 0x0db8) return false;
  if (g[0] === 0x2002) return isPublicV4(`${g[1] >> 8}.${g[1] & 255}.${g[2] >> 8}.${g[2] & 255}`);
  return true;
}

export function isPublicAddress(ip: string): boolean {
  const family = net.isIP(ip);
  return family === 4 ? isPublicV4(ip) : family === 6 ? isPublicV6(ip) : false;
}

/** Normalise user input ("example.com" → https://example.com/) and enforce the URL rules. */
export function normalizePublicUrl(input: string): URL {
  const raw = input.trim();
  if (!raw || raw.length > 2000) throw new SafeFetchError("invalid_url");
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new SafeFetchError("invalid_url");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new SafeFetchError("invalid_url");
  if (url.username || url.password) throw new SafeFetchError("invalid_url");
  if (url.port && url.port !== "80" && url.port !== "443") throw new SafeFetchError("blocked");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new SafeFetchError("blocked");
  }
  if (net.isIP(host) && !isPublicAddress(host)) throw new SafeFetchError("blocked");
  if (!net.isIP(host) && !host.includes(".")) throw new SafeFetchError("blocked");
  url.hash = "";
  return url;
}

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

/** DNS lookup used by the socket itself: refuses to hand back any non-public address. */
function guardedLookup(hostname: string, options: { all?: boolean }, callback: LookupCallback) {
  lookup(hostname, { all: true }, (err, addresses) => {
    if (err) return callback(err, []);
    if (addresses.length === 0 || addresses.some((a) => !isPublicAddress(a.address))) {
      return callback(Object.assign(new Error("blocked address"), { code: "EBLOCKED" }), []);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

function requestOnce(url: URL, signal: AbortSignal, maxBytes: number): Promise<{ status: number; location?: string; contentType: string; body: string }> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.request(
      url,
      {
        method: "GET",
        lookup: guardedLookup as unknown as typeof lookup,
        signal,
        headers: {
          "user-agent": "CabAi-BrandImport/1.0",
          accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
          "accept-encoding": "identity",
          "accept-language": "en,tr;q=0.8",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const contentType = String(res.headers["content-type"] ?? "");
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location: res.headers.location, contentType, body: "" });
        }
        if (status >= 400) {
          res.resume();
          return reject(new SafeFetchError("http_error"));
        }
        if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
          res.resume();
          return reject(new SafeFetchError("not_html"));
        }
        const declared = Number(res.headers["content-length"] ?? 0);
        if (declared > maxBytes) {
          res.destroy();
          return reject(new SafeFetchError("too_large"));
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          // Keep what fits: the <head> is what matters, and it comes first.
          if (size > maxBytes) {
            res.destroy();
            resolve({ status, contentType, body: Buffer.concat(chunks).toString("utf8") });
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => resolve({ status, contentType, body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", () => reject(new SafeFetchError("unreachable")));
      },
    );
    req.on("error", (error: NodeJS.ErrnoException) => reject(new SafeFetchError(error.code === "EBLOCKED" || error.message === "blocked address" ? "blocked" : "unreachable")));
    req.end();
  });
}

/** GET an HTML page from the public internet. Returns the final URL and (possibly truncated) body. */
export async function fetchPublicHtml(input: string, { timeoutMs = 8000, maxBytes = 1_500_000 } = {}): Promise<{ url: URL; html: string }> {
  let url = normalizePublicUrl(input);
  const signal = AbortSignal.timeout(timeoutMs);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await requestOnce(url, signal, maxBytes).catch((error: unknown) => {
      if (error instanceof SafeFetchError) throw error;
      throw new SafeFetchError("unreachable");
    });
    if (!res.location) return { url, html: res.body };
    url = normalizePublicUrl(new URL(res.location, url).toString());
  }
  throw new SafeFetchError("unreachable");
}
