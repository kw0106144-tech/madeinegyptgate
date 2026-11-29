/* «وزود الحماية في كل المنصات» (owner 2026-11-29): who is asking, and how fast — the same gate as the five Gulf platforms
   (madeinuaegate … functions/_lib/shield.js), with this site's own decisions: the SEO tools (Ahrefs, Semrush, Moz …) and the archives stay
   welcome here (docs/janna/SECURITY.md), the platform's own checks (migate-ci, migate-smoke, migate-intel-shell, MIG-*) are never slowed.
   functions/_middleware.js asks screen() for every GET / HEAD that is not /api/ (the Worker's routes) and stays read-only: no KV, no D1;
   the speed counters live in this isolate's memory only (soft limits; the zone's rules of docs/janna/SECURITY.md are the hard ones) and
   no IP address is kept longer than its counting window.

   Never stopped: the search engines and AI search / answer crawlers the robots.txt names (WELCOME: Googlebot, Bingbot, Applebot,
   DuckDuckBot, YandexBot, GPTBot, OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User, ClaudeBot, Claude-SearchBot, Claude-User,
   CCBot, Google-Extended …), link previews, uptime monitors, the owner's app (MIGApp) and the platform's own fetchers. A crawler whose
   network (request.cf.asn) is its company's own is "verified" (no speed limit); one that only says so gets the high crawler limit.
   Stopped on pages:
   - secret-file and exploit probes (.env, .git, wp-config, phpmyadmin, backups …) → 403 "probe" (the WordPress leftovers keep their
     410 of the build's gone rules);
   - site-copying programs, scraping libraries and headless / automated browsers (COPIER) → 403;
   - curl without Accept-Language asking for a page → 403;
   - a "Chrome" that sends neither Accept-Language nor Sec-Fetch-Mode (every real Chrome sends both on a page) → 403;
   - more than LIMITS.page pages a minute (or LIMITS.page10 in ten minutes) from one network → 429 with Retry-After. */

export const WELCOME = /(Googlebot|Google-InspectionTool|GoogleOther|Google-Extended|Storebot-Google|AdsBot-Google|Mediapartners-Google|APIs-Google|FeedFetcher-Google|Google-Read-Aloud|Chrome-Lighthouse|bingbot|BingPreview|msnbot|adidxbot|Applebot|DuckDuckBot|DuckAssistBot|YandexBot|YandexImages|YandexMobileBot|YandexAccessibilityBot|GPTBot|OAI-SearchBot|ChatGPT-User|PerplexityBot|Perplexity-User|ClaudeBot|Claude-SearchBot|Claude-User|Claude-Web|CCBot|facebookexternalhit|Facebot|WhatsApp|Twitterbot|LinkedInBot|Slackbot|TelegramBot|Discordbot|SkypeUriPreview|Pinterestbot|redditbot|Iframely|Embedly|Viber|UptimeRobot|Pingdom|StatusCake|AhrefsBot|SemrushBot|rogerbot|dotbot|MJ12bot|ia_archiver|archive\.org_bot|MIGApp|migate-|MIG-)/i;
export const COPIER = /(HTTrack|WebCopier|WebCopy|Cyotek|SiteSucker|\bWget2?\b|WebZIP|Offline Explorer|Offline ?Downloader|SurfOffline|Teleport ?Pro|WebReaper|BlackWidow|WebStripper|SiteSnagger|WebWhacker|Website ?Extractor|Website ?Downloader|Web ?Downloader|Website Ripper|grab-site|wpull|scrapy|python-requests|python-urllib|aiohttp|httpx|PycURL|Go-http-client|colly|libwww-perl|lwp-trivial|WWW-Mechanize|\bJava\/|Apache-HttpClient|okhttp|GuzzleHttp|node-fetch|axios\/|undici|PhantomJS|SlimerJS|HeadlessChrome|\bHeadless|Puppeteer|Playwright|Selenium|Cypress|Bytespider)/i;
const HEADLESS = /(HeadlessChrome|\bHeadless|Puppeteer|Playwright|Selenium|Cypress|PhantomJS|SlimerJS)/i;
/* the companies' own networks: a crawler named here and coming from one of them is verified (no speed limit) */
const VERIFY = [
  [/Googlebot|Google-InspectionTool|GoogleOther|Storebot-Google|AdsBot-Google|Mediapartners-Google|APIs-Google|FeedFetcher-Google|Google-Read-Aloud/i, [15169]],
  [/bingbot|BingPreview|msnbot|adidxbot/i, [8075]],
  [/Applebot/i, [714, 6185]],
  [/YandexBot|YandexImages|YandexMobileBot|YandexAccessibilityBot/i, [13238, 208722]],
];
export const LIMITS = Object.freeze({ page: 90, page10: 400, bot: 600, bot10: 3000 });
const ASSET = /\.(js|mjs|css|json|xml|txt|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|pdf|webmanifest|map|mp4|webm|mp3|m4a|wav)$/i;

/* the program's name for the owner's digest (never the full User-Agent), or "" for a browser */
export function botName(ua) {
  ua = String(ua || "");
  const m = COPIER.exec(ua) || WELCOME.exec(ua) || /\b(curl)\//i.exec(ua);
  return m ? m[1].replace(/\/$/, "") : "";
}

/* "verified" (the crawler's own network) · "claimed" (a welcome name, any network) · "" (not a welcome crawler) */
export function welcome(ua, asn) {
  ua = String(ua || "");
  if (!WELCOME.test(ua)) return "";
  const a = Number(asn) || 0;
  for (const [rx, nets] of VERIFY) if (rx.test(ua)) return a && nets.includes(a) ? "verified" : "claimed";
  return "claimed";
}

/* the network a counter is kept for: an IPv4 address, or the /64 of an IPv6 one (a phone's address changes inside it) */
export function netKey(request) {
  const ip = String(request.headers.get("CF-Connecting-IP") || "").trim();
  if (!ip) return "";
  if (ip.includes(":")) return ip.toLowerCase().split(":").slice(0, 4).join(":") + "::/64";
  return ip;
}

/* fixed-window counters in this isolate: [minute window, n, ten-minute window, n10]; at most MAX networks, the oldest dropped first */
const MEM = new Map(), MAX = 20000;
let clock = () => Date.now();
export function _resetShield(fixedClock) { MEM.clear(); clock = fixedClock || (() => Date.now()); }   // tests only
function count(key, nowMs) {
  const w = Math.floor(nowMs / 60000), w10 = Math.floor(nowMs / 600000);
  let c = MEM.get(key);
  if (!c) { if (MEM.size >= MAX) MEM.delete(MEM.keys().next().value); c = [w, 0, w10, 0]; MEM.set(key, c); }
  if (c[0] !== w) { c[0] = w; c[1] = 0; }
  if (c[2] !== w10) { c[2] = w10; c[3] = 0; }
  c[1]++; c[3]++;
  return { n: c[1], n10: c[3], retry1: 60 - Math.floor(nowMs / 1000) % 60, retry10: 600 - Math.floor(nowMs / 1000) % 600 };
}

/* a page request (not /api/) → null (serve it) or {status, kind, name, retry?} */
export function screen(request, { path = new URL(request.url).pathname, nowMs = clock() } = {}) {
  const h = request.headers, ua = h.get("User-Agent") || "", cf = request.cf || {};
  if (PROBE.test(path)) return { status: 403, kind: "probe", name: botName(ua) };
  const wel = welcome(ua, cf.asn);
  if (!wel) {
    if (COPIER.test(ua)) return { status: 403, kind: HEADLESS.test(ua) ? "headless" : "copier", name: botName(ua) };
    const page = !ASSET.test(path);
    if (page && /^curl\//i.test(ua) && !h.get("Accept-Language")) return { status: 403, kind: "copier", name: "curl" };
    if (page && /\bChrome\/\d/.test(ua) && !/compatible;|bot\b|crawl|spider|preview/i.test(ua) && !h.get("Accept-Language") && !h.get("Sec-Fetch-Mode"))
      return { status: 403, kind: "headless", name: "Chrome without browser headers" };
  }
  if (wel === "verified") return null;
  const net = netKey(request);
  if (!net) return null;
  const c = count("p|" + net, nowMs), bot = wel === "claimed";
  const lim = bot ? LIMITS.bot : LIMITS.page, lim10 = bot ? LIMITS.bot10 : LIMITS.page10;
  if (c.n > lim) return { status: 429, kind: "burst", name: botName(ua), retry: c.retry1, first: c.n === lim + 1 };
  if (c.n10 > lim10) return { status: 429, kind: "burst", name: botName(ua), retry: c.retry10, first: c.n10 === lim10 + 1 };
  return null;
}

/* secret files and exploit scanners (→ 403): nothing on this site keeps a dot-folder, a key or a backup. Not *.php: the old system's own
   addresses (deploy/legacy-live.txt) and the WordPress leftovers keep their routes and the build's 410 gone rules */
export const PROBE = /(^|\/)(wp-config|\.env|\.git|\.svn|\.hg|\.DS_Store|\.vscode|\.idea|phpmyadmin|pma|adminer|phpunit|phpinfo|cgi-bin|\.aws|\.ssh|\.docker|server-status|server-info|configuration\.php|web\.config|composer\.(json|lock)|package(-lock)?\.json|yarn\.lock|\.npmrc|\.htaccess|\.htpasswd|id_rsa|id_ed25519|actuator|boaform|HNAP1|telescope|_profiler)($|[\/?#.])|(^|\/)vendor\/phpunit\/|\.(sql|sqlite3?|bak|old|orig|swp|tar|tgz|7z|rar|log|ini|pem|key|asp|aspx|jsp|cgi)$/i;

/* the small pages of these answers (bilingual, never cached, never indexed) */
export function stopPage(status, retry) {
  const busy = status === 429;
  const ar = busy ? "طلبات كتير من نفس الشبكة في وقت قصير. استنّى دقيقة وجرّب تاني." : status === 410 ? "الصفحة دي مبقتش موجودة." : "الطلب ده مش مسموح.";
  const en = busy ? "Too many requests from your network in a short time. Please wait a minute and try again." : status === 410 ? "This page is gone." : "This request is not allowed.";
  const body = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>' + status + '</title>'
    + '<style>body{font-family:Tahoma,Arial,sans-serif;max-width:560px;margin:48px auto;padding:0 16px;line-height:1.8;color:#222;background:#fff}a{color:#8E0B20}</style></head><body>'
    + '<h1>' + ar + '</h1><p><a href="/">الصفحة الرئيسية</a></p><p lang="en" dir="ltr">' + en + ' <a href="/?lang=en">Home</a></p></body></html>';
  const headers = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": status === 410 ? "public, max-age=3600" : "no-store", "X-Robots-Tag": "noindex, nofollow" };
  if (busy && retry) headers["Retry-After"] = String(retry);
  return { body, headers };
}
