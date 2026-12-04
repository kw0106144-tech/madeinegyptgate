# Firewall & security — madeinegyptgate.com (applied 2026-11-18)

Honest note for the owner: no system can guarantee "zero breaches". These layers make attacks hard, block known
bad actors automatically and keep the protection current.

## Site-copying programs (2026-11-27, owner: «قافل أي نسخ»)
- `functions/_middleware.js` answers 403 to a page request from a site-copying program or scraping library (HTTrack, WebCopier,
  SiteSucker, Wget, WebZIP, Offline Explorer, Teleport, scrapy, python-requests / urllib, aiohttp, httpx, Go-http-client, libwww-perl,
  Java, okhttp, node-fetch, axios, PhantomJS, Bytespider), like Made in UAE / Saudi Gate. Search engines, SEO tools (Ahrefs, Semrush,
  Moz), the AI crawlers robots.txt allows, browsers, the app, curl and this site's own CI / smoke / Worker fetches (`migate-*`,
  `MIG-*`) are served as before; `/api/*`, `/data`, `/img`, `/assets` … are not affected. Tests: `functions/_tests/middleware.test.mjs`,
  `site-guard.test.mjs`. Honest limit: a copier that pretends to be a browser still gets the page — what a browser shows it has
  downloaded; `data/guard.js` makes copying from a browser harder and reports the attempts.

## More protection, the same on all six platforms (2026-11-29, owner: «وزود الحماية في كل المنصات»)
- Edge (`functions/_lib/shield.js` via `functions/_middleware.js`, the same gate as the five Gulf platforms; read-only, no KV / D1):
  - 403 for secret-file and exploit probes (`.env`, `.git`, `wp-config`, `phpmyadmin`, `.aws`, `server-status`, backups `*.sql|bak|tar|…`);
    the WordPress leftovers keep the build's 410 (`gone_rx`), the old system's `.php` addresses are not touched;
  - 403 for site copiers / scraping libraries (list above + Wget2, Cyotek WebCopy, Offline Downloader, wpull, PycURL, colly,
    Apache-HttpClient, GuzzleHttp, undici) and headless / automated browsers (HeadlessChrome, Puppeteer, Playwright, Selenium, Cypress,
    PhantomJS); for `curl` without `Accept-Language` on a page (this site's CI and smoke test use their own `migate-*` user agents);
    for a "Chrome" that sends neither `Accept-Language` nor `Sec-Fetch-Mode` (every real Chrome sends both on a page);
  - 429 + `Retry-After` past 90 pages a minute / 400 in ten minutes from one network (IPv4 address or IPv6 /64), counted in the isolate's
    memory only (a soft limit; no IP is stored). A crawler that only names itself gets 600 a minute; Googlebot, Bingbot, Applebot and
    YandexBot from their companies' own networks (`request.cf.asn`) are never limited. Never refused: the search engines and AI search
    crawlers robots.txt names (Googlebot, Bingbot, Applebot, DuckDuckBot, YandexBot, GPTBot, OAI-SearchBot, ChatGPT-User, PerplexityBot,
    Perplexity-User, ClaudeBot, Claude-SearchBot, Claude-User, CCBot, Google-Extended), the SEO tools, link previews (WhatsApp, Facebook,
    X, LinkedIn, Telegram …), the app (MIGApp) and the platform's own `migate-*` / `MIG-*` checks; `/api/*` (Worker routes) is untouched;
  - the members' and team's pages (`/admin/`, `/login/`, `/dashboard/`, `/inbox/`, `/seo-admin/`, `/seo-team/`, `/data-desk/`, `/pay/`,
    `/meeting/`, `/advisor/`, `/delete-account/`, + `/en/`) get `Cache-Control: no-store` and `X-Robots-Tag: noindex, nofollow`;
  - every HTML answer also gets `Permissions-Policy: camera=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), midi=(),
    browsing-topics=()` (the microphone of the live calls stays allowed), `Cross-Origin-Opener-Policy: same-origin-allow-popups` and
    `X-Permitted-Cross-Domain-Policies: none` (`functions/_lib/seo-edge.js` SECURITY_HEADERS).
  Tests: `functions/_tests/shield.test.mjs`, `middleware.test.mjs`, `site-guard.test.mjs`.
- The owner's «تنبيه حماية الموقع» (`worker/src/guard.js` guardCron): a digest of each 6-hour block (Cairo 00/06/12/18 in winter) at
  most, and within the hour only during an attack spike: ≥ 300 recorded attempts in one hour, or ≥ 100 by tools (copying tools,
  headless browsers, mass views). Tests: `worker/test/site-guard.test.mjs`.
- `migate-shield`: one more public feed, the SANS ISC DShield top 20 attacking /24 networks (`feeds.dshield.org/block.txt`). The list
  is shared with the five Gulf zones (their `deploy/firewall.py` rule 1). Reaches Cloudflare only when the owner deploys the Worker
  (`cd worker-shield && npx wrangler deploy`; not by CI).
- Zone rules of this zone: since 2026-12-04 in code, `deploy/firewall.py` (next section).

## Zone rules in code: `deploy/firewall.py` + `.github/workflows/firewall.yml` (2026-12-04, owner: «طبعااااا»)
The same weekly workflow as the Gulf platforms. The hand rules of 2026-11-18 (below) are the floor: every rule keeps its 2026-11-18
expression as a fallback, sent when Cloudflare refuses the wider one, so a refusal never leaves the zone with less than before.
- **When it runs:** a push to `main` that changes `deploy/firewall.py` or the workflow (`apply`, so the first run after the merge sets
  the rules); every Monday 04:23 UTC (`apply`: the zone goes back to the rules written in the file); «Run workflow» with `check` (read
  only) or `apply`. Every run first lints the set offline (`MODE=lint python3 deploy/firewall.py`, no token: Free-plan limits, expression
  length, the old system's paths exempt, the payment webhooks outside MIG-4 and the rate limit).
- **Token:** `CLOUDFLARE_API_TOKEN`, given to `refs/heads/main` only (a branch or tag run only lints; the script also refuses `apply`
  outside `main`), taken out of the process environment at once like `deploy/ci/ci-lib.sh`, never printed. It needs Zone WAF: Edit and
  Zone Settings: Edit on madeinegyptgate.com and Account Filter Lists: Read. `permissions: contents: read`. A refused call is an
  `::error::` and the run exits non-zero; the zone keeps what it had.
- **Never touched:** DNS, routes, Workers (`mis-egypt` included), KV, R2, D1, Pages, and the list `migate_blocklist` (read only; the
  Worker `migate-shield` fills it). Other rules on the zone whose description does not start with «MIG» are kept as they are.
- **Rules** (ours = description starting with «MIG»; 5 = the Free plan's limit):
  - MIG-1 — block the IPs of the shared account list `migate_blocklist` (the Gulf zones use the same list).
  - MIG-2 — block exploit scanners and secret-file probes: wp-login, xmlrpc, wp-admin, wp-config, `.env`, `.git`, `.svn`, `.aws`, `.ssh`,
    `.htaccess`, phpmyadmin, adminer, phpunit, phpinfo, cgi-bin, server-status, `/vendor/`, actuator, `id_rsa`, `package.json`,
    `web.config` …, and paths ending `.php` `.asp(x)` `.jsp` `.cgi` `.sql` `.sqlite` `.bak` `.old` `.orig` `.swp` `.tar` `.tgz` `.7z` `.rar`
    `.log` `.ini` `.pem` `.key`, `.zip` outside `/media/`. **Exempt:** the six paths of `deploy/legacy-live.txt` (`/api/index.php*`,
    `/panel.html`, `/login.html`, `/data/auth.js`, `/data/me.js`, `/data/egadm.js`: the old system, Worker `mis-egypt`; the lint compares
    the list with that file). Not here: `/wp-content`, `/wp-json`, `/wp-includes`, `/feed` (the build answers them 410 Gone).
  - MIG-3 — block unusual HTTP methods (anything but GET HEAD POST OPTIONS PUT PATCH DELETE), and site copiers, scraping libraries and
    headless / automated browsers (the `functions/_lib/shield.js` COPIER list: HTTrack, WebCopier, Wget, scrapy, python-requests, Go-http-client,
    okhttp, node-fetch, HeadlessChrome, Puppeteer, Playwright, Selenium, Bytespider …) on the pages AND the data files `/data/*`.
    Never `/api/*`, never a crawler Cloudflare verifies (`cf.client.bot`), never `migate-*` / `MIG-*` (this platform's CI and checks),
    LinkedInBot, the archives or the app, never the old system's paths. The SEO tools (Ahrefs, Semrush, Moz) stay welcome.
  - MIG-4 — block `/api/*` requests without a User-Agent (as on 2026-11-18: this covers the form / payment families `/api/auth`,
    `/api/inquiries`, `/api/pay`, `/api/me`, `/api/ev`, `/api/meetings` and the old `/api/index.php`), except the payment providers'
    webhooks `/api/pay/webhook/*` (README-DEPLOY 11.3); and other websites hot-linking `/data/*` (a Referer that is not this site or
    Google Translate; never a verified crawler, never the old system's data files).
  - MIG-5 — managed challenge on the staff pages `/admin/`, `/login/`, `/inbox/`, `/seo-admin/`, `/seo-team/`, `/data-desk/` (+ `/en/`)
    and the old `/panel.html`, `/login.html`, `/inbox.html`, `/seo-admin.html`, `/admin.html` for cloud-hosting networks (AWS, Azure, GCP,
    DigitalOcean, OVH, Hetzner, Linode, Vultr, Contabo, Alibaba, Tencent, Huawei, Oracle, Scaleway …); and on pages / data files asked
    from a hosting network without `Accept-Language` (a script, not a person). Never `/api/*`, images, `/media/`, `/.well-known/`, `/_seo/`,
    `/downloads/`, robots / sitemaps / manifests / `sw.js`; never verified crawlers, the welcome search / AI / SEO crawlers and link
    previews (shield.js WELCOME), the app (MIGApp) or `migate-*` (GitHub's runners are on Azure: CI's overlay pull and smoke checks).
    The old «bad reputation» condition: Cloudflare has deprecated the threat score; MIG-1 and the managed rules cover known bad IPs.
  - MIG-RL (rate limit, the Free plan's one rule; it replaces the hand rule) — at most 15 POST requests per 10 s per IP (and Cloudflare
    location) on `/api/auth`, `/api/index.php`, `/api/inquiries`, `/api/me` (+ `/api/me/*`), `/api/pay` (not the webhooks), `/api/ev`
    (+ `/api/ev/*`) and `/api/meetings`; blocked for 10 s.
  - MIG-M — the Cloudflare Free Managed Ruleset (added only when it is not deployed yet).
  - Zone settings: Always Use HTTPS on, minimum TLS 1.2, TLS 1.3 on (HSTS stays as below).
- **Roll back:** «Run workflow» → `check` shows what the zone has; to undo a change, revert the commit (GitHub «Revert»), merge, and the
  push run applies the previous rules. To take ours off completely: revert or delete the workflow first (else Monday's run puts the
  rules back), then `MODE=remove python3 deploy/firewall.py` with the owner's token (it removes the «MIG» custom and rate-limit rules,
  leaves the managed ruleset and the settings), or the one-call rollbacks at the end of this file, and re-enter the hand rules of
  2026-11-18 below in the dashboard if wanted.

## Cloudflare zone (394786ba84adf85eca52354fa2ffd7da)
- **TLS / HTTPS**
  - Always Use HTTPS = on; minimum TLS = 1.2; TLS 1.3 = on.
  - HSTS: max-age 180 days, nosniff. includeSubDomains and preload are OFF, so mail/webmail subdomains are not affected.
  - A snapshot of the settings before the change is in scratchpad/shield/settings-before.json.
- **Managed transforms:** "Add security headers" adds X-Content-Type-Options, X-Frame-Options SAMEORIGIN, Referrer-Policy and X-XSS-Protection. "Remove X-Powered-By" = on.
- **WAF managed rules:** the Cloudflare Managed Free Ruleset is deployed. Cloudflare updates it continuously; entrypoint ruleset c82ceb7174d54602934b48516da832d9.
- **WAF custom rules, set by hand on 2026-11-18** (entrypoint 7c73d671306844da83da768488f1c416; since 2026-12-04 written by
  `deploy/firewall.py`, above, which keeps each of them as its fallback):
  - MIG-1 — block IPs in the list `migate_blocklist`.
  - MIG-2 — block exploit scanners and secret-file probes: wp-login, xmlrpc, wp-admin, .env, .git, phpmyadmin, phpunit, cgi-bin, .aws, server-status, *.sql, *.bak, *.zip outside /media/.
  - MIG-3 — block unusual HTTP methods.
  - MIG-4 — block /api/* requests that have no User-Agent.
  - MIG-5 — managed challenge on panel.html / login.html / inbox.html / seo-admin.html / admin.html for cloud-hosting networks (AWS, GCP, Azure, DigitalOcean, OVH, Hetzner, Linode, Vultr, Contabo, Alibaba, Tencent …) or a bad reputation.
- **Rate limiting, by hand on 2026-11-18** (ac9fa5a47d9144bda7ddaff17fcccfb1; since 2026-12-04 MIG-RL of `deploy/firewall.py`): at most 15 POST requests per 10 s per IP on /api/auth/*, /api/index.php and /api/inquiries*. Over the limit → blocked for 10 s.
- **IP list** `migate_blocklist` (d185cb2d0ddb4fed98550f025541f096)
  - Holds 2,320 entries: Spamhaus DROP, abuse.ch Feodo, Emerging Threats compromised IPs. Public IPv4 only, /8 to /32.
  - It is refreshed every 15 minutes by the Worker `migate-shield` (worker-shield/) once the owner adds its secret CF_LISTS_TOKEN (permission "Account Filter Lists: Edit").
  - Safeguards: it never wipes the list when feeds fail or return fewer than 50 entries; it caps the list at 9,500 items; it skips the update when nothing changed (that check needs the BANS KV). Auto-bans come from KV keys "ban:<ip>" with a TTL.
- **Not enabled, on purpose**
  - Bot Fight Mode: on the Free plan it cannot be bypassed for webhooks (respond.io, payment gateways), so it could break them.
  - DNSSEC: needs a DS record at the domain registrar — owner action, optional.

## Application layer (code)
- Worker:
  - strict CORS to the site origins, rate limits on login codes, codes stored only as keyed hashes, 30-day tokens that logout revokes;
  - role checks on admin endpoints, HMAC-signed links, no raw IPs stored, PII never rendered publicly.
- Next: deploy 2
  - CSP headers in Pages _headers: frame-ancestors 'self', object-src 'none', base-uri 'self', form-action 'self', upgrade-insecure-requests;
  - the main Worker writes auto-bans to KV for repeated abuse (failed codes, honeypot paths);
  - Turnstile on the public forms;
  - an optional Cloudflare Access (Zero Trust, free up to 50 users) layer in front of the admin pages.

## Rollback (one command each; token = the deploy token; first stop `firewall.yml`, or its next run puts the rules back)
- Custom rules off: PUT zones/<zone>/rulesets/phases/http_request_firewall_custom/entrypoint with {"rules":[]}.
- Rate limit off: the same with the http_ratelimit phase.
- Managed WAF off: the same with the http_request_firewall_managed phase.
- HSTS off: PATCH settings/security_header with enabled:false. Browsers that already saw HSTS keep it for max-age, so keep HTTPS working.
