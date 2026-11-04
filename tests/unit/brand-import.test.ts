import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decodeEntities, parseBrandHtml } from "@/lib/brand-import/parse";
import { fetchPublicHtml, isPublicAddress, normalizePublicUrl } from "@/lib/security/safe-fetch";

describe("isPublicAddress", () => {
  it.each(["8.8.8.8", "1.1.1.1", "93.184.216.34", "2606:4700:4700::1111", "2a00:1450:4001:82a::200e"])("allows %s", (ip) => expect(isPublicAddress(ip)).toBe(true));
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "198.18.0.1",
    "::1",
    "::",
    "fe80::1",
    "fc00::1",
    "fd12:3456::1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "64:ff9b::a9fe:a9fe",
    "2001:db8::1",
    "2002:c0a8:0101::1",
    "not-an-ip",
  ])("blocks %s", (ip) => expect(isPublicAddress(ip)).toBe(false));
});

describe("normalizePublicUrl", () => {
  it("adds https and drops the fragment", () => expect(normalizePublicUrl("example.com/about#x").toString()).toBe("https://example.com/about"));
  it.each(["ftp://example.com", "javascript:alert(1)", "https://user:pw@example.com", "", "file:///etc/passwd"])("rejects %s as invalid", (u) =>
    expect(() => normalizePublicUrl(u)).toThrow("invalid_url"),
  );
  it.each(["http://localhost", "http://127.0.0.1", "http://[::1]/", "http://192.168.0.10", "http://printer.local", "http://intranet", "https://example.com:8443", "http://169.254.169.254/latest/meta-data"])(
    "blocks %s",
    (u) => expect(() => normalizePublicUrl(u)).toThrow("blocked"),
  );
});

describe("fetchPublicHtml", () => {
  let server: http.Server;
  let port = 0;
  beforeAll(async () => {
    server = http.createServer((_req, res) => res.end("<title>internal</title>"));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  it("never reaches a server on the local machine", async () => {
    await expect(fetchPublicHtml(`http://127.0.0.1:${port}/`)).rejects.toThrow(/blocked/);
    // A public-looking name that resolves to loopback is refused at connect time.
    await expect(fetchPublicHtml("http://localtest.me/")).rejects.toThrow(/blocked|unreachable/);
  });
});

describe("parseBrandHtml", () => {
  const url = new URL("https://www.nova-coffee.example/");
  const html = `<!doctype html><html lang="tr"><head>
    <title>Anasayfa | Nova Kahve &amp; Co</title>
    <meta name="description" content="Taze kavrulmuş kahve, kapına gelsin.">
    <meta property="og:site_name" content="Nova Kahve">
    <meta name="theme-color" content="#C2410C">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&amp;family=Inter:wght@400&display=swap">
    <style>:root{--brand-primary:#c2410c;--brand-secondary:#14532d} body{color:#111;background:#fff;font-family:"Inter",sans-serif} .x{color:#14532d} .y{border-color:#eeeeee}</style>
    </head><body><h1>Her sabah daha iyi</h1><script>document.write("<meta name=description content=evil>")</script></body></html>`;

  it("extracts name, description, language, colours and fonts", () => {
    const s = parseBrandHtml(html, url);
    expect(s.name).toBe("Nova Kahve");
    expect(s.description).toBe("Taze kavrulmuş kahve, kapına gelsin.");
    expect(s.language).toBe("Turkish");
    expect(s.colors.slice(0, 2)).toEqual(["#c2410c", "#14532d"]);
    expect(s.colors).not.toContain("#ffffff");
    expect(s.colors).not.toContain("#eeeeee");
    expect(s.typography).toBe("Playfair Display, Inter");
    expect(s.websiteUrl).toBe("https://www.nova-coffee.example");
  });

  it("falls back to the title and the first heading, and strips markup", () => {
    const s = parseBrandHtml(`<html><head><title>Acme Rockets — Home</title></head><body><h1>Rockets <b>for</b> everyone</h1></body></html>`, url);
    expect(s.name).toBe("Acme Rockets");
    expect(s.description).toBe("Rockets for everyone");
    expect(s.colors).toEqual([]);
    expect(s.language).toBeUndefined();
  });

  it("decodes entities safely", () => {
    expect(decodeEntities("Tom &amp; Jerry &#39;s &#x1F600; &bogus;")).toBe("Tom & Jerry 's 😀 &bogus;");
  });
});
