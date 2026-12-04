#!/usr/bin/env python3
"""Cloudflare firewall of madeinegyptgate.com, kept in code (owner 2026-12-04 «طبعااااا»: the same weekly workflow as the Gulf platforms).
   The rules MIG-1 … MIG-5 and the rate limit were set by hand on 2026-11-18 (docs/janna/SECURITY.md); this script writes the same
   layers, widened like the Gulf zones' deploy/firewall.py (owner 2026-11-29 «وزود الحماية في كل المنصات»), and keeps every one of them
   as written here. Run by .github/workflows/firewall.yml (main only).

   MODE=lint (offline, no token, nothing sent) checks the rule set; MODE=check (default) reads the zone and prints it, changes nothing;
   MODE=apply sets the layers below; MODE=remove takes OUR rules (description "MIG…") away again (the managed ruleset and the zone
   settings stay).
   - zone settings: Always Use HTTPS on, minimum TLS 1.2, TLS 1.3 on (HSTS stays as the owner set it);
   - WAF managed rules: the Cloudflare Free Managed Ruleset (updated by Cloudflare), added only when it is not deployed yet;
   - WAF custom rules (ours start with "MIG"; any other rule on the zone is kept as it is; 5 = the Free plan's limit, so each rule holds
     several conditions):
       MIG-1 block the IPs of the account's list migate_blocklist (kept current by the Worker migate-shield; READ ONLY here: this
             script never creates, fills or empties a list);
       MIG-2 block exploit scanners and secret-file probes (wp-login, xmlrpc, wp-admin, .env, .git, phpmyadmin, *.php / *.asp, backups …),
             never the old system's own paths (deploy/legacy-live.txt: /api/index.php*, /panel.html, /login.html, /data/auth.js,
             /data/me.js, /data/egadm.js, answered by the Worker mis-egypt) and never the WordPress leftovers the build answers 410;
       MIG-3 block unusual HTTP methods (as on 2026-11-18), and site copiers / scraping libraries / headless browsers (the list of
             functions/_lib/shield.js COPIER) on the pages AND the data files: never /api/, never a crawler Cloudflare verifies
             (cf.client.bot), never this platform's own checks (migate-*), never the old system's paths;
       MIG-4 block /api/ requests without a User-Agent (as on 2026-11-18; this covers the form / payment families /api/auth,
             /api/inquiries, /api/pay, /api/me, /api/ev, /api/meetings, /api/index.php), except the payment providers' webhooks
             (/api/pay/webhook/*, README-DEPLOY 11.3), and other websites hot-linking the data files /data/*;
       MIG-5 managed challenge on the staff pages (/admin/, /login/, /inbox/, /seo-admin/, /seo-team/, /data-desk/, + /en/, and the
             old /panel.html, /login.html, /inbox.html, /seo-admin.html, /admin.html) for cloud-hosting networks (as on 2026-11-18),
             and on pages / data files asked from a hosting network without Accept-Language (a script, not a person) — never for
             verified crawlers, the welcome search / AI / SEO crawlers and link previews (shield.js WELCOME), the app (MIGApp) or the
             platform's own CI (migate-*: GitHub's runners are on Azure);
     every rule keeps a "fallback" = the narrower rule of 2026-11-18 (docs/janna/SECURITY.md), sent when Cloudflare refuses the new
     set, so a refusal never leaves the zone with less than before;
   - rate limiting (the Free plan's one rule; replaces the hand rule of 2026-11-18): at most 15 POST requests per 10 s per IP on
     /api/auth, /api/index.php, /api/inquiries, /api/me (+ /api/me/*), /api/pay (not the webhooks), /api/ev (+ /api/ev/*) and
     /api/meetings; blocked for 10 s.
   Never touched: DNS, routes, Workers (mis-egypt included), KV, R2, D1, Pages, lists.
   Exit codes: 0 ok; 1 a step failed (also lint problems; every failure is a GitHub ::error:: line); 2 the zone or a ruleset cannot be
   read; 3 no token (it is given to refs/heads/main only).
   Token: CLOUDFLARE_API_TOKEN (never printed, taken out of the environment at once like deploy/ci/ci-lib.sh): Zone WAF: Edit and
   Zone Settings: Edit on madeinegyptgate.com, Account Filter Lists: Read."""
import json, os, re, sys, urllib.request, urllib.error

ZONE_NAME = "madeinegyptgate.com"
ACCOUNT = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "88c77c2b7595dd0ce510270175f69143")
TOKEN = os.environ.pop("CLOUDFLARE_API_TOKEN", "").strip()   # out of the environment: nothing this process starts can inherit it
MODE = os.environ.get("MODE", "check").strip().lower()
SUM = os.environ.get("GITHUB_STEP_SUMMARY") or ""
IN_GHA = os.environ.get("GITHUB_ACTIONS") == "true"
REF = os.environ.get("GITHUB_REF", "")
HERE = os.path.dirname(os.path.abspath(__file__))
LIST = "migate_blocklist"   # the account's shared list (also rule 1 of the Gulf zones): filled by migate-shield, only READ here
PREFIX = "MIG"
FREE_MANAGED = "efb7b8c949ac4650a09736fc376e9aee"   # Cloudflare Free Managed Ruleset
MAX_EXPR = 4096   # Cloudflare's limit for one rule expression
out = []
fails = []


def say(s=""):
    print(s, flush=True)
    out.append(s)


def gha_esc(s):
    return str(s).replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")


def fail(s):
    """a failed step: a GitHub ::error:: annotation, the job summary, and exit code 1 at the end"""
    fails.append(s)
    if IN_GHA:
        print("::error title=firewall::" + gha_esc(s), flush=True)
    out.append("- **FAILED:** " + s)
    if not IN_GHA:
        print("FAILED: " + s, flush=True)


def cf(method, path, body=None):
    req = urllib.request.Request("https://api.cloudflare.com/client/v4" + path, method=method,
                                 data=None if body is None else json.dumps(body).encode(),
                                 headers={"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json",
                                          "User-Agent": "migate-firewall/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            return json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        try:
            return json.loads(e.read().decode() or "{}")
        except Exception:
            return {"success": False, "errors": [{"code": e.code, "message": "HTTP %s" % e.code}]}
    except Exception as e:
        return {"success": False, "errors": [{"code": "net", "message": type(e).__name__}]}


def errs(j):
    return "; ".join("%s %s" % (x.get("code"), x.get("message")) for x in (j.get("errors") or [])) or "?"


# ---- the rules. Search engines and AI search crawlers are never touched: cf.client.bot is Cloudflare's own verification of the known
# crawlers (Googlebot, Bingbot, Applebot, DuckDuckBot, YandexBot, GPTBot, ClaudeBot, PerplexityBot, AhrefsBot, SemrushBot …), and the
# names this site welcomes (functions/_lib/shield.js WELCOME: also the SEO tools and archives) are exempt from the challenge by name.
PATH = "http.request.uri.path"
LPATH = "lower(http.request.uri.path)"
LUA = "lower(http.user_agent)"
NOT_API = 'not starts_with(%s, "/api/")' % PATH


def any_of(field, words, op="contains"):
    return "(" + " or ".join(('%s %s "%s"' % (field, op, w)) if op == "contains" else ('%s(%s, "%s")' % (op, field, w)) for w in words) + ")"


# the old system's own paths (deploy/legacy-live.txt; Worker mis-egypt → Hostinger PHP): never blocked by a probe, copier or hot-link
# condition (lint checks this list against the file). A trailing * there = a prefix.
LEGACY_EXACT = ["/panel.html", "/login.html", "/data/auth.js", "/data/me.js", "/data/egadm.js"]
LEGACY_PREFIX = ["/api/index.php"]
LEGACY = "(%s in {%s} or %s)" % (PATH, " ".join('"%s"' % p for p in LEGACY_EXACT), any_of(PATH, LEGACY_PREFIX, "starts_with"))
NOT_LEGACY = "not " + LEGACY

# secret files and exploit scanners (the new site has no PHP / ASP, no dot-folders, no backups). Not here: /wp-content, /wp-json,
# /wp-includes and /feed (the build answers them 410 Gone so search engines drop them: seo_build.part.py gone_rx).
PROBE_IN = ["/wp-login", "/xmlrpc.php", "/wp-admin", "/wp-config", "/.env", "/.git", "/.svn", "/.hg", "/.aws", "/.ssh", "/.docker", "/.ds_store",
            "/.vscode", "/.idea", "/.htaccess", "/.htpasswd", "/.npmrc", "/phpmyadmin", "/pma/", "/adminer", "/phpunit", "/phpinfo", "/cgi-bin",
            "/server-status", "/server-info", "/vendor/", "/actuator", "/boaform", "/hnap1", "/id_rsa", "/id_ed25519", "/composer.", "/package.json",
            "/package-lock.json", "/yarn.lock", "/web.config", "/telescope", "/_profiler", "/configuration.php"]
PROBE_END = [".php", ".php5", ".phtml", ".asp", ".aspx", ".jsp", ".cgi", ".sql", ".sqlite", ".sqlite3", ".bak", ".old", ".orig", ".swp", ".tar",
             ".tgz", ".7z", ".rar", ".log", ".ini", ".pem", ".key"]
PROBE = ("(" + any_of(LPATH, PROBE_IN) + " or " + any_of(LPATH, PROBE_END, "ends_with")
         + ' or (ends_with(%s, ".zip") and not starts_with(%s, "/media/"))) and %s' % (LPATH, PATH, NOT_LEGACY))
# 2026-11-18 (SECURITY.md MIG-2)
PROBE_OLD = ('(http.request.uri.path contains "/wp-login") or (http.request.uri.path contains "/xmlrpc.php") or '
             '(http.request.uri.path contains "/wp-admin") or (http.request.uri.path contains "/.env") or '
             '(http.request.uri.path contains "/.git") or (http.request.uri.path contains "/phpmyadmin") or '
             '(http.request.uri.path contains "/phpunit") or (http.request.uri.path contains "/cgi-bin") or '
             '(http.request.uri.path contains "/.aws") or (http.request.uri.path contains "/server-status") or '
             '(ends_with(http.request.uri.path, ".sql")) or (ends_with(http.request.uri.path, ".bak")) or '
             '(ends_with(http.request.uri.path, ".zip") and not starts_with(http.request.uri.path, "/media/"))')

# site copiers, scraping libraries and headless / automated browsers (= functions/_lib/shield.js COPIER). The SEO tools (Ahrefs,
# Semrush, Moz) and the archives stay welcome on this site (SECURITY.md 2026-11-27), unlike the Gulf zones.
COPIERS = ["httrack", "webcopier", "webcopy", "cyotek", "sitesucker", "wget", "webzip", "offline explorer", "offline downloader",
           "offlinedownloader", "surfoffline", "teleport", "webreaper", "blackwidow", "webstripper", "sitesnagger", "webwhacker",
           "website extractor", "website downloader", "web downloader", "website ripper", "grab-site", "wpull", "scrapy", "python-requests",
           "python-urllib", "aiohttp", "httpx", "pycurl", "go-http-client", "colly", "libwww-perl", "lwp-trivial", "www-mechanize", "java/",
           "apache-httpclient", "okhttp", "guzzlehttp", "node-fetch", "axios/", "undici", "phantomjs", "slimerjs", "headless", "puppeteer",
           "playwright", "selenium", "cypress", "bytespider"]
# welcome names whose User-Agent can hold a copier word (LinkedInBot says Apache-HttpClient), and this platform's own checks
COPIER_OK = "(%s or starts_with(%s, \"migate-\") or starts_with(%s, \"mig-\"))" % (any_of(LUA, ["linkedinbot", "archive.org_bot", "ia_archiver", "migapp"]), LUA, LUA)
# GET HEAD POST OPTIONS for pages and the API; PUT PATCH DELETE for the Control Center / member APIs (worker/src)
METHODS = 'not (http.request.method in {"GET" "HEAD" "POST" "OPTIONS" "PUT" "PATCH" "DELETE"})'

# the welcome crawlers, link previews, monitors, the app and the platform's own checks (= shield.js WELCOME, shortened: "google"
# covers Googlebot, Google-InspectionTool, GoogleOther, Google-Extended, Storebot-Google, AdsBot-Google, APIs-Google …; "openai.com"
# covers GPTBot, OAI-SearchBot and ChatGPT-User; "claude" ClaudeBot, Claude-SearchBot, Claude-User)
WELCOME = ["google", "chrome-lighthouse", "bingbot", "bingpreview", "msnbot", "adidxbot", "applebot", "duckduck", "yandex", "openai.com",
           "gptbot", "perplexity", "claude", "ccbot", "facebookexternalhit", "facebot", "whatsapp", "twitterbot", "linkedinbot", "slackbot",
           "telegrambot", "discordbot", "skypeuripreview", "pinterest", "redditbot", "iframely", "embedly", "viber", "uptimerobot", "pingdom",
           "statuscake", "ahrefs", "semrush", "rogerbot", "dotbot", "mj12bot", "archive.org_bot", "ia_archiver", "migapp"]
WELCOME_X = "(%s or starts_with(%s, \"migate-\") or starts_with(%s, \"mig-\"))" % (any_of(LUA, WELCOME), LUA, LUA)
# cloud networks for the staff pages (as on 2026-11-18: AWS, Azure, GCP, DigitalOcean, OVH, Hetzner, Linode, Vultr, Contabo, Alibaba,
# Tencent, Huawei, Oracle, Scaleway …)
CLOUD_ASN = "{16509 14618 8075 15169 396982 14061 16276 24940 63949 20473 51167 45102 132203 136907 55990 31898 12876 9009 212238 36352 200019}"
# hosting networks where scrapers run (the same, plus Leaseweb, M247, Datacamp, ColoCrossing …). Google's own AS15169 is NOT here
# (Translate, Gmail's image proxy fetch pages from it).
HOSTING_ASN = "{16509 14618 8075 396982 14061 16276 24940 213230 63949 20473 51167 45102 37963 132203 45090 136907 55990 31898 12876 60781 9009 212238 36352 200019 197540}"
NO_AL = 'not any(http.request.headers.names[*] == "accept-language")'
STAFF = ["/admin", "/login", "/inbox", "/seo-admin", "/seo-team", "/data-desk"]
STAFF_OLD = ["/panel.html", "/login.html", "/inbox.html", "/seo-admin.html", "/admin.html"]
STAFF_X = "(%s in {%s} or %s or %s)" % (
    PATH, " ".join('"%s"' % p for p in STAFF + STAFF_OLD),
    any_of(PATH, [p + "/" for p in STAFF], "starts_with"), any_of(PATH, ["/en" + p for p in STAFF], "starts_with"))
STAFF_OLD_X = "(%s in {%s})" % (PATH, " ".join('"%s"' % p for p in STAFF_OLD))
# files every client may fetch without Accept-Language (robots, sitemaps, the app's files, the build's public JSON, downloads)
STATIC = '{"/robots.txt" "/llms.txt" "/en/llms.txt" "/favicon.ico" "/apple-touch-icon.png" "/manifest.webmanifest" "/manifest.en.webmanifest" "/sw.js" "/ads.txt"}'
NOT_STATIC = ('not starts_with({p}, "/img/") and not starts_with({p}, "/media/") and not starts_with({p}, "/.well-known/") '
              'and not starts_with({p}, "/_seo/") and not starts_with({p}, "/downloads/") and not starts_with({p}, "/offline/") '
              'and not ends_with({p}, ".xml") and not {p} in {s}').format(p=PATH, s=STATIC)
HOTLINK = ('(starts_with(%s, "/data/") and len(http.referer) gt 0 and not http.referer contains "madeinegyptgate" '
           'and not http.referer contains "translate.goog" and not cf.client.bot and %s)') % (PATH, NOT_LEGACY)

RULES = [
    {"description": "MIG-1 block the IPs of the list " + LIST, "action": "block", "expression": "(ip.src in $" + LIST + ")"},
    {"description": "MIG-2 block exploit scanners and secret-file probes (.env, .git, *.php, backups …), never the old system's paths",
     "action": "block", "expression": PROBE, "fallback": PROBE_OLD},
    {"description": "MIG-3 block unusual HTTP methods, site copiers, scraping tools and headless browsers (pages and data files, never /api/)",
     "action": "block",
     "expression": "(%s) or (%s and %s and not cf.client.bot and not %s and %s)" % (METHODS, NOT_API, NOT_LEGACY, COPIER_OK, any_of(LUA, COPIERS)),
     "fallback": METHODS},
    {"description": "MIG-4 block /api/ requests without a User-Agent (never the payment webhooks) and other sites hot-linking the data files",
     "action": "block",
     "expression": ('(len(http.user_agent) eq 0 and starts_with(%s, "/api/") and not starts_with(%s, "/api/pay/webhook/")) or %s') % (PATH, PATH, HOTLINK),
     "fallback": '(len(http.user_agent) eq 0) and starts_with(http.request.uri.path, "/api/")'},
    {"description": "MIG-5 managed challenge on the staff pages for cloud networks, and on pages / data files asked from hosting networks without Accept-Language",
     "action": "managed_challenge",
     "expression": ("(%s and ip.src.asnum in %s) or (ip.src.asnum in %s and not cf.client.bot and %s and %s and %s and not %s)") % (
         STAFF_X, CLOUD_ASN, HOSTING_ASN, NOT_API, NOT_STATIC, NO_AL, WELCOME_X),
     "fallback": "(%s or starts_with(%s, \"/admin/\")) and ip.src.asnum in %s" % (STAFF_OLD_X, PATH, CLOUD_ASN)},
]
RL_PATHS = ('(starts_with(%(p)s, "/api/auth") or starts_with(%(p)s, "/api/index.php") or starts_with(%(p)s, "/api/inquiries") '
            'or starts_with(%(p)s, "/api/me") or starts_with(%(p)s, "/api/ev") '
            'or (starts_with(%(p)s, "/api/pay") and not starts_with(%(p)s, "/api/pay/webhook/")))') % {"p": PATH}
# ("/api/me" also covers /api/meetings)
RATE = {"description": "MIG-RL at most 15 POST per 10 s per IP on sign-in, the old API, requests, the member APIs, payments, events and meetings",
        "action": "block", "expression": '(http.request.method eq "POST") and ' + RL_PATHS,
        "ratelimit": {"characteristics": ["ip.src", "cf.colo.id"], "period": 10, "requests_per_period": 15, "mitigation_timeout": 10},
        # 2026-11-18 (SECURITY.md): /api/auth/*, /api/index.php, /api/inquiries*
        "fallback": ('(http.request.method eq "POST") and (starts_with(http.request.uri.path, "/api/auth/") or '
                     'starts_with(http.request.uri.path, "/api/index.php") or starts_with(http.request.uri.path, "/api/inquiries"))')}


# ---- offline lint
def legacy_paths():
    exact, prefix = [], []
    with open(os.path.join(HERE, "legacy-live.txt"), encoding="utf-8") as f:
        for line in f:
            s = line.strip()
            if not s or s.startswith("#"):
                continue
            (prefix if s.endswith("*") else exact).append(s.rstrip("*"))
    return exact, prefix


def probe_hits(path):
    """the probe lists of MIG-2 against one path, as Cloudflare would read them (lower(path) contains / ends_with)"""
    lp = path.lower()
    return ([w for w in PROBE_IN if w in lp] + [w for w in PROBE_END if lp.endswith(w)]
            + ([".zip"] if lp.endswith(".zip") and not path.startswith("/media/") else []))


def lint():
    """offline (MODE=lint): the set fits the Free plan (5 custom rules, 1 rate-limit rule, each expression within MAX_EXPR, balanced),
       every rule is ours (MIG…) with a fallback, and the old system's paths of deploy/legacy-live.txt are exempt where it matters"""
    say("### rules of %s (offline lint, nothing sent)" % ZONE_NAME)
    for r in RULES + [RATE]:
        if not r["description"].startswith(PREFIX + "-"):
            fail("%s: description must start with %s-" % (r["description"][:30], PREFIX))
        for k in ("expression", "fallback"):
            if k not in r:
                if r is not RULES[0]:
                    fail("%s: no %s" % (r["description"][:30], k))
                continue
            e = r[k]
            n = len(e)
            ok = n <= MAX_EXPR and e.count("(") == e.count(")") and e.count("{") == e.count("}") and e.count('"') % 2 == 0
            say("- %s [%s]: %d characters%s" % (r["description"][:52], k, n, "" if ok else "  <-- TOO LONG / UNBALANCED"))
            if not ok:
                fail("%s [%s]: too long or unbalanced (%d characters)" % (r["description"][:40], k, n))
    if len(RULES) > 5:
        fail("more than 5 custom rules (the Free plan's limit)")
    try:
        exact, prefix = legacy_paths()
    except OSError as e:
        fail("deploy/legacy-live.txt cannot be read (%s)" % type(e).__name__)
        exact, prefix = [], []
    if sorted(exact) != sorted(LEGACY_EXACT) or sorted(prefix) != sorted(LEGACY_PREFIX):
        fail("LEGACY_EXACT / LEGACY_PREFIX differ from deploy/legacy-live.txt (%s / %s)" % (exact, prefix))
    for p in exact + prefix + [x + "?a=login" for x in prefix]:
        hits = probe_hits(p.split("?")[0])
        say("- legacy %s: probe words %s → exempt by the legacy clause" % (p, hits or "none"))
    for i in (1, 2):
        if NOT_LEGACY not in RULES[i]["expression"]:
            fail("%s does not exempt the old system's paths" % RULES[i]["description"][:6])
    if NOT_LEGACY not in HOTLINK or HOTLINK not in RULES[3]["expression"]:
        fail("MIG-4's hot-link condition does not exempt the old system's paths")
    if NOT_API not in RULES[2]["expression"] or "cf.client.bot" not in RULES[2]["expression"]:
        fail("MIG-3 must never screen /api/ or a verified crawler")
    if NOT_API not in RULES[4]["expression"] or "cf.client.bot" not in RULES[4]["expression"]:
        fail("MIG-5's hosting challenge must never touch /api/ or a verified crawler")
    if "/api/pay/webhook/" not in RULES[3]["expression"] or "/api/pay/webhook/" not in RATE["expression"]:
        fail("the payment webhooks must stay outside MIG-4 and the rate limit")
    for p in ("/api/auth", "/api/index.php", "/api/inquiries", "/api/me", "/api/pay", "/api/ev"):
        if '"%s"' % p not in RATE["expression"]:
            fail("the rate limit lost %s" % p)
    for p in STAFF_OLD + ["/admin/", "/login/", "/inbox/", "/seo-admin/", "/seo-team/", "/data-desk/"]:
        if '"%s' % p.rstrip("/") not in RULES[4]["expression"]:
            fail("MIG-5 lost the staff page %s" % p)
    for w in ("/wp-content", "/wp-json", "/wp-includes", "/feed"):
        if w in PROBE:
            fail("MIG-2 must leave %s to the build's 410" % w)
    say("- %s" % ("lint: 0 problems" if not fails else "lint: %d problem(s)" % len(fails)))
    return 1 if fails else 0


# ---- online
def entry(zid, phase):
    j = cf("GET", "/zones/%s/rulesets/phases/%s/entrypoint" % (zid, phase))
    if j.get("success"):
        return j["result"].get("rules") or []
    return None if any(e.get("code") in (10003,) for e in j.get("errors") or []) else ("ERR", errs(j))


def strip_ids(rules):
    keep = ("action", "expression", "description", "enabled", "action_parameters", "ratelimit", "logging")
    return [{k: v for k, v in r.items() if k in keep} for r in rules]


def put_phase(zid, phase, rules):
    j = cf("PUT", "/zones/%s/rulesets/phases/%s/entrypoint" % (zid, phase), {"rules": rules})
    return "ok" if j.get("success") else "FAILED " + errs(j)


def ours(r):
    """our rules, also the hand-made ones of 2026-11-18 (descriptions "MIG-1 …" … "MIG-5 …")"""
    return re.match(r"\s*MIG\b", str(r.get("description") or "")) is not None


def hand_rate(r):
    """the hand-made rate-limit rule of 2026-11-18 (SECURITY.md), whatever its description: it limits /api/auth and /api/inquiries"""
    e = str(r.get("expression") or "")
    return "/api/auth" in e and "/api/inquiries" in e


def main():
    if MODE == "lint":
        return lint()
    if MODE not in ("check", "apply", "remove"):
        fail("unknown MODE %r (lint, check, apply, remove)" % MODE)
        return 1
    if MODE != "check" and IN_GHA and REF != "refs/heads/main":
        fail("this run is for %s; only main changes the zone (Run workflow → «Use workflow from» → main)" % (REF or "an unknown ref"))
        return 1
    if not TOKEN:
        fail("no CLOUDFLARE_API_TOKEN (it is given to refs/heads/main only): nothing read, nothing changed")
        return 3
    if lint_quiet():
        fail("the rule set does not pass the offline lint (MODE=lint): nothing changed")
        return 1
    z = cf("GET", "/zones?name=" + ZONE_NAME)
    if not z.get("success") or not z.get("result"):
        fail("zone %s not reachable: %s" % (ZONE_NAME, errs(z)))
        return 2
    zid = z["result"][0]["id"]
    say("### firewall of %s (mode %s)" % (ZONE_NAME, MODE))
    for s in ("always_use_https", "min_tls_version", "tls_1_3", "security_level"):
        j = cf("GET", "/zones/%s/settings/%s" % (zid, s))
        say("- setting %s = %s" % (s, j["result"].get("value") if j.get("success") else "cannot read (" + errs(j) + ")"))
    lists = cf("GET", "/accounts/%s/rules/lists" % ACCOUNT)
    lst = next((l for l in (lists.get("result") or []) if l.get("name") == LIST), None) if lists.get("success") else None
    if lists.get("success"):
        say("- IP list %s: %s" % (LIST, ("%d items (kept current by migate-shield; read only here)" % lst.get("num_items", 0)) if lst else "MISSING"))
    else:
        say("- IP list %s: cannot read the account's lists (%s); MIG-1 is kept as it is" % (LIST, errs(lists)))
    phases = {}
    for ph in ("http_request_firewall_custom", "http_ratelimit", "http_request_firewall_managed"):
        r = entry(zid, ph)
        if isinstance(r, tuple):
            fail("%s cannot be read (%s)" % (ph, r[1]))
            return 2
        phases[ph] = r or []
        say("- %s: %d rule(s)%s" % (ph, len(phases[ph]), "".join("\n  · " + (x.get("description") or x.get("action", "")) for x in phases[ph])))
    if MODE == "check":
        say("")
        say("(check only: nothing was changed)")
        return 0
    if MODE == "remove":
        for ph in ("http_request_firewall_custom", "http_ratelimit"):
            res = put_phase(zid, ph, strip_ids([r for r in phases[ph] if not ours(r)]))
            say("- %s without our rules: %s" % (ph, res))
            if res != "ok":
                fail("remove %s: %s" % (ph, res))
        say("- managed ruleset and zone settings left as they are; the hand rules are in docs/janna/SECURITY.md")
        return 1 if fails else 0

    say("")
    say("#### apply")
    for s, v in (("always_use_https", "on"), ("min_tls_version", "1.2"), ("tls_1_3", "on")):
        j = cf("PATCH", "/zones/%s/settings/%s" % (zid, s), {"value": v})
        say("- %s = %s: %s" % (s, v, "ok" if j.get("success") else "FAILED " + errs(j)))
        if not j.get("success"):
            fail("zone setting %s = %s: %s" % (s, v, errs(j)))

    rules = RULES
    if lists.get("success") and not lst:
        fail("the account list %s is missing (migate-shield fills it; this workflow never creates it): MIG-1 left out" % LIST)
        rules = RULES[1:]
    keep = strip_ids([r for r in phases["http_request_firewall_custom"] if not ours(r)])
    res = put_phase(zid, "http_request_firewall_custom", keep + strip_ids(rules))
    say("- custom rules (%d: %d of ours, %d other(s) kept): %s" % (len(keep) + len(rules), len(rules), len(keep), res))
    if res != "ok":
        fail("custom rules: %s" % res)
        fb = [dict(r, expression=r.get("fallback", r["expression"])) for r in rules]
        res2 = put_phase(zid, "http_request_firewall_custom", keep + strip_ids(fb))
        say("- custom rules, the narrower 2026-11-18 set: %s" % res2)
        if res2 != "ok":
            fail("custom rules, fallback set: %s (the zone keeps the rules it had)" % res2)

    others = [r for r in phases["http_ratelimit"] if not ours(r) and not hand_rate(r)]
    if others:
        fail("rate limiting: the zone has another rate-limit rule (%s); the Free plan allows one, so ours was not sent"
             % (others[0].get("description") or "no description"))
    else:
        res = put_phase(zid, "http_ratelimit", strip_ids([RATE]))
        say("- rate limiting: %s" % res)
        if res != "ok":
            fail("rate limiting: %s" % res)
            res2 = put_phase(zid, "http_ratelimit", strip_ids([dict(RATE, expression=RATE["fallback"])]))
            say("- rate limiting, the 2026-11-18 rule: %s" % res2)
            if res2 != "ok":
                fail("rate limiting, fallback: %s (the zone keeps the rule it had)" % res2)

    managed_now = phases["http_request_firewall_managed"]
    rs = cf("GET", "/zones/%s/rulesets" % zid)
    avail = [r for r in (rs.get("result") or []) if r.get("kind") == "managed" and r.get("phase") == "http_request_firewall_managed"]
    say("- managed rulesets this zone may run: " + (", ".join("%s (%s)" % (r.get("name"), r.get("id")) for r in avail) or "none listed"))
    free = next((r["id"] for r in avail if "free" in str(r.get("name", "")).lower()), None) or (avail[0]["id"] if len(avail) == 1 else FREE_MANAGED)
    deployed = [(r.get("action_parameters") or {}).get("id") for r in managed_now if r.get("action") == "execute"]
    if free in deployed or FREE_MANAGED in deployed:
        say("- managed rules: already deployed")
    else:
        managed = strip_ids(managed_now) + [{"action": "execute", "expression": "true", "description": "MIG-M Cloudflare Free Managed Ruleset",
                                              "action_parameters": {"id": free}}]
        res = put_phase(zid, "http_request_firewall_managed", managed)
        say("- managed rules: %s" % res)
        if res != "ok":
            fail("managed rules: %s" % res)
    say("")
    say("%d failure(s)" % len(fails) if fails else "all layers applied")
    return 1 if fails else 0


def lint_quiet():
    """lint without printing (apply refuses a set that does not pass)"""
    global out
    keep_out, n0 = out, len(fails)
    out = []
    saved = sys.stdout
    try:
        sys.stdout = open(os.devnull, "w")
        lint()
    finally:
        sys.stdout.close()
        sys.stdout = saved
        out = keep_out
    bad = len(fails) > n0
    del fails[n0:]
    return bad


rc = main()
if SUM:
    try:
        with open(SUM, "a", encoding="utf-8") as f:
            f.write("\n".join(out) + "\n")
    except Exception:
        pass
sys.exit(rc)
