// npm test (functions/) — «وزود الحماية في كل المنصات» (owner 2026-11-29): functions/_lib/shield.js through functions/_middleware.js,
// the same gate as the five Gulf platforms with this site's own decisions (SEO tools and archives welcome, the platform's own checks
// never slowed). Must pass: browsers, the app (MIGApp), search engines, AI search crawlers, link previews, migate-* checks, /api/* (the
// Worker's routes: Anam's tool calls, the payment webhooks) untouched. Stopped: secret-file probes, site copiers, scraping libraries,
// headless browsers, curl without Accept-Language, a fake Chrome, a flood of pages from one network. Read-only: nothing written to KV.
import test from "node:test";
import assert from "node:assert/strict";
import { onRequest } from "../_middleware.js";
import { resetEdgeMemos } from "../_lib/seo-edge.js";
import { _resetShield, welcome, LIMITS, PROBE } from "../_lib/shield.js";
import { KV, assets, pctx } from "./helpers.mjs";

const T = Date.UTC(2026, 10, 29, 10, 0, 5), AL = "ar,en;q=0.8";
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const PAGE = '<!doctype html><html lang="ar"><head><title>دليل المصانع</title></head><body><h1>دليل المصانع</h1></body></html>';
function site() {
  resetEdgeMemos(); _resetShield(() => T);
  const kv = new KV({});
  const env = { SEO_KV: kv, ASSETS: assets({ "/index.html": PAGE, "/factories/index.html": PAGE, "/admin/index.html": PAGE, "/login/index.html": PAGE, "/en/login/index.html": PAGE,
    "/dashboard/index.html": PAGE, "/404.html": { body: "<!doctype html><title>404</title>", type: "text/html; charset=utf-8" },
    "/_seo/redirects.json": { exact: {}, prefix: [], gone_rx: ["^/(ar/)?wp-(json|content|admin|includes)(/|$)", "^/xmlrpc\\.php$", "^/(ar/)?feed/?$"], gone_prefix_on_404: [] }, "/_seo/en-paths.json": {} }) };
  const get = async (path, { ua = CHROME, lang = AL, ip = "198.51.100.10", asn, method = "GET", headers = {} } = {}) => {
    const r = new Request("https://madeinegyptgate.com" + path, { method, headers: { "CF-Connecting-IP": ip, ...(ua ? { "User-Agent": ua } : {}), ...(lang ? { "Accept-Language": lang } : {}), ...headers } });
    if (asn) Object.defineProperty(r, "cf", { value: { asn } });
    return onRequest(pctx(r, env));
  };
  return { get, kv };
}

test("browsers, the app, search engines, AI search crawlers, SEO tools, link previews and the platform's own checks are served", async () => {
  const { get, kv } = site();
  for (const ua of [CHROME, "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 MIGApp/1.0 (android)"])
    assert.equal((await get("/factories/", { ua })).status, 200, ua);
  for (const ua of ["Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
    "Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)", "DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)",
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
    "Claude-SearchBot/1.0", "Claude-User/1.0", "CCBot/2.0 (https://commoncrawl.org/faq/)", "Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)",
    "Mozilla/5.0 (compatible; SemrushBot/7~bl; +http://www.semrush.com/bot.html)", "facebookexternalhit/1.1", "WhatsApp/2.24.25.78 A", "TelegramBot (like TwitterBot)",
    "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)",
    "migate-ci/1.0 (deploy check)", "migate-smoke/2.0 (deploy check)", "migate-intel-shell/1.0 (+https://madeinegyptgate.com/intel/)", ""])
    assert.equal((await get("/factories/", { ua, lang: "" })).status, 200, ua || "(no User-Agent)");
  assert.equal(kv.writes, 0);
});

test("probes, copiers, scraping libraries, headless browsers, curl without Accept-Language and a fake Chrome → 403 with the security headers", async () => {
  const { get } = site();
  for (const p of ["/.env", "/.git/config", "/wp-config.php", "/backup.sql", "/phpmyadmin/", "/.aws/credentials", "/server-status", "/vendor/phpunit/phpunit/src/Util/PHP/eval-stdin.php", "/db.bak"]) {
    const r = await get(p);
    assert.equal(r.status, 403, p); assert.ok(PROBE.test(p), p);
  }
  for (const p of ["/factories/", "/xmlrpc.php", "/wp-json/oembed/1.0/embed", "/api/index.php", "/panel.html"]) assert.ok(!PROBE.test(p), p + " (the build's gone rules / the old system)");
  assert.equal((await get("/xmlrpc.php")).status, 410, "WordPress leftovers keep the build's 410");
  for (const ua of ["Mozilla/4.5 (compatible; HTTrack 3.0x; Windows 98)", "Wget/1.21.4", "Wget2/2.1.0", "python-requests/2.32.3", "Python-urllib/3.12", "Scrapy/2.11", "Go-http-client/2.0",
    "node-fetch/1.0", "axios/1.7.7", "okhttp/4.12.0", "SiteSucker/4.0", "Teleport Pro/1.72", "Mozilla/5.0 (compatible; Cyotek WebCopy/1.9)", "Offline Explorer/8.5",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36", "Mozilla/5.0 Playwright/1.48", "Mozilla/5.0 (compatible; Bytespider)"]) {
    const r = await get("/factories/", { ua });
    assert.equal(r.status, 403, ua); assert.equal(r.headers.get("X-Content-Type-Options"), "nosniff"); assert.equal(r.headers.get("X-Robots-Tag"), "noindex, nofollow");
  }
  assert.equal((await get("/factories/", { ua: "curl/8.5.0", lang: "" })).status, 403, "curl without Accept-Language");
  assert.equal((await get("/factories/", { ua: "curl/8.5.0" })).status, 200, "curl with Accept-Language");
  assert.equal((await get("/factories/", { lang: "" })).status, 403, "a Chrome without Accept-Language and Sec-Fetch-Mode");
  assert.equal((await get("/factories/", { lang: "", headers: { "Sec-Fetch-Mode": "navigate" } })).status, 200);
  assert.equal((await get("/api/janna/health", { ua: "python-requests/2.31.0", lang: "" })).status !== 403, true, "/api/* untouched (Worker routes)");
});

test("a flood of pages from one network → 429 with Retry-After; a claimed crawler only past LIMITS.bot; a verified one never", async () => {
  const { get } = site();
  let r; for (let i = 0; i <= LIMITS.page; i++) r = await get("/factories/?i=" + i, { ip: "198.51.100.30" });
  assert.equal(r.status, 429); assert.ok(+r.headers.get("Retry-After") > 0); assert.equal(r.headers.get("Cache-Control"), "no-store");
  assert.equal((await get("/factories/", { ip: "198.51.100.31" })).status, 200, "another network");
  const gb = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
  for (let i = 0; i < LIMITS.bot + 10; i++) r = await get("/factories/", { ua: gb, lang: "", ip: "66.249.66.2", asn: 15169 });
  assert.equal(r.status, 200, "Googlebot from Google's network: no limit");
  for (let i = 0; i <= LIMITS.bot; i++) r = await get("/factories/", { ua: gb, lang: "", ip: "203.0.113.99", asn: 16509 });
  assert.equal(r.status, 429, "a «Googlebot» from a cloud network is slowed past the crawler limit");
  for (let i = 0; i < LIMITS.page + 20; i++) r = await get("/factories/", { ua: "migate-smoke/2.0 (deploy check)", lang: "", ip: "198.51.100.40" });
  assert.equal(r.status, 200, "the deploy's smoke test (many pages in a minute) is held to the crawler limit only");
  assert.equal(welcome(gb, 15169), "verified"); assert.equal(welcome(gb, 16509), "claimed");
});

test("the members' and the team's pages: no-store and noindex; public pages keep their caching; the new security headers on HTML", async () => {
  const { get } = site();
  for (const p of ["/admin/", "/login/", "/en/login/", "/dashboard/"]) {
    const r = await get(p);
    assert.equal(r.status, 200, p); assert.equal(r.headers.get("Cache-Control"), "no-store", p); assert.equal(r.headers.get("X-Robots-Tag"), "noindex, nofollow", p);
  }
  const pub = await get("/factories/");
  assert.notEqual(pub.headers.get("Cache-Control"), "no-store");
  assert.equal(pub.headers.get("Cross-Origin-Opener-Policy"), "same-origin-allow-popups");
  assert.match(pub.headers.get("Permissions-Policy"), /camera=\(\).*browsing-topics=\(\)/);
  assert.ok(!/microphone/.test(pub.headers.get("Permissions-Policy")), "Janna's and Bassem's live calls need the microphone");
  assert.equal(pub.headers.get("X-Permitted-Cross-Domain-Policies"), "none");
});
