import test from "node:test";
import assert from "node:assert/strict";
import { normalizeCrawlUrl, parseHtmlDocument, contentFingerprint } from "../lib/riverssearch/crawler-core.js";
import { fetchAllowedHtml } from "../lib/riverssearch/fetcher.js";

test("crawler accepts only allowlisted HTTP(S) hosts and removes fragments", () => {
  assert.deepEqual(normalizeCrawlUrl("https://www.example.org/page#section", ["example.org"]), {
    ok: true,
    url: "https://example.org/page",
  });
});

test("crawler rejects unsafe schemes, credentials, local and non-allowlisted hosts", () => {
  assert.equal(normalizeCrawlUrl("file:///etc/passwd", ["example.org"]).ok, false);
  assert.equal(normalizeCrawlUrl("https://user:pass@example.org/", ["example.org"]).reason, "embedded_credentials");
  assert.equal(normalizeCrawlUrl("http://127.0.0.1/", ["127.0.0.1"]).reason, "blocked_host");
  assert.equal(normalizeCrawlUrl("https://other.example/", ["example.org"]).reason, "host_not_allowlisted");
  assert.equal(normalizeCrawlUrl("https://example.org:8443/", ["example.org"]).reason, "nonstandard_port");
});

test("HTML parser extracts title, description, canonical URL, language and visible text", () => {
  const html = `<!doctype html><html lang="it"><head><title>Pagina &amp; prova</title><meta name="description" content="Descrizione"><link rel="canonical" href="/canonica"></head><body><nav>Menu</nav><main><h1>Ciao mondo</h1><p>Testo utile</p><script>segreto()</script></main></body></html>`;
  const parsed = parseHtmlDocument(html, "https://example.org/pagina");
  assert.equal(parsed.title, "Pagina & prova");
  assert.equal(parsed.description, "Descrizione");
  assert.equal(parsed.canonicalUrl, "https://example.org/canonica");
  assert.equal(parsed.language, "it");
  assert.match(parsed.text, /Ciao mondo/);
  assert.doesNotMatch(parsed.text, /segreto/);
});

test("fingerprint normalizes whitespace and case", () => {
  assert.equal(contentFingerprint(" River  Spend\nSearch "), "river spend search");
});

test("fetcher blocks DNS answers that resolve to private addresses", async () => {
  const result = await fetchAllowedHtml("https://example.org/", ["example.org"], {
    resolver: async () => [{ address: "10.0.0.8", family: 4 }],
  });
  assert.deepEqual(result, { ok: false, reason: "dns_blocked_address" });
});

test("fetcher fails closed when DNS returns an IPv6 or mixed private address", async () => {
  const result = await fetchAllowedHtml("https://example.org/", ["example.org"], {
    resolver: async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "fd00::1", family: 6 },
    ],
  });
  assert.deepEqual(result, { ok: false, reason: "dns_blocked_address" });
});
