/* link-guard.js — the links a visitor, a member or an e-mail sends the platform (owner 2026-12-03: «ممكن حد يبعتلهم لينك … فيه فيروس
   او هاك او يتبعت ليهم ايميل بنفس الموضوع»). The SAME file in the six platforms (Made in Egypt Gate worker/src/link-guard.js; the Gulf
   platforms functions/_lib/link-guard.js and worker-inbox/src/link-guard.js): no import, no dependency, no network.
   - The platforms NEVER open a link someone sent them: nothing here fetches, and no caller may fetch a visitor's URL (the assistants'
     own web search sends its trusted query to the search provider only).
   - findLinks(text)          every link in a text: a scheme (http, https, ftp, javascript, data, vbscript, file …), «www.», or a bare
                              host with a common top-level domain («evil.xyz/login»), also «xn--» hosts.
   - linkRisk(url)            → [reason …]: script_scheme (javascript: / data: / vbscript: / file:), ip_host (IPv4, IPv6, decimal / hex
                              hosts), punycode («xn--»), mixed_script (letters outside a-z in the host), lookalike (a host that imitates one
                              of the six platforms' domains without being one), shortener (bit.ly, tinyurl, t.co …), userinfo
                              («https://madeinuaegate.ae@evil.example»), download (a program / script / archive / disk image at the end of
                              the path), long_encoded (very long, heavily %-encoded or base64-looking URLs).
   - neutralizeLinks(text)    the text with every link that is not one of the platforms' own made harmless and still readable:
                              mode "llm" (what an assistant reads) → «(رابط: evil.example)», a risky one «(رابط مشبوه حُذف)»; mode "defang"
                              (what the team reads in an e-mail or a board) → «hxxps://evil[.]example/…» so no mail client links it.
   - spamCheck(text)          → {spam, flagged, links, risky, phrases, reasons}: several links + spam / phishing wording (Arabic and
                              English), risky links, link floods.
   - emailRisk(message)       → {suspicious, reasons}: the phishing signs of an e-mail — a link whose visible text names one domain while its
                              href goes to another (href_mismatch), a sender domain that imitates the platforms' (lookalike_sender), the
                              platform's own name shown by an outside address (name_spoof), an invoice / «فاتورة» with an outside link
                              (invoice_link), urgency + payment words (urgent_payment), risky links (risky_link), spam (spam). */

/* the six platforms (and their pages.dev hosts): links to them are the platforms' own; hosts that imitate them are lookalikes */
export const OWN_DOMAINS = Object.freeze(["madeinegyptgate.com", "madeinuaegate.ae", "madesaudi.org", "madeinqatar.qa", "madeinomangate.com", "madeinkuwaitgate.com",
  "madeinegyptgate.pages.dev", "madeinuaegate.pages.dev", "madeinsaudigate.pages.dev", "madeinqatargate.pages.dev", "madeinomangate.pages.dev", "madeinkuwaitgate.pages.dev"]);
const BRANDS = ["madeinegyptgate", "madeinuaegate", "madeinsaudigate", "madesaudi", "madeinqatar", "madeinqatargate", "madeinomangate", "madeinkuwaitgate"];
export const SHORTENERS = Object.freeze(["bit.ly", "bitly.com", "bitly.is", "t.co", "tinyurl.com", "goo.gl", "g.co", "ow.ly", "is.gd", "v.gd", "buff.ly", "cutt.ly", "rebrand.ly", "shorturl.at",
  "rb.gy", "t.ly", "tiny.cc", "s.id", "lnkd.in", "shorte.st", "adf.ly", "bl.ink", "short.io", "shorturl.com", "cli.re", "clck.ru", "qr.ae", "trib.al", "soo.gd", "u.to", "x.co",
  "tr.im", "po.st", "mcaf.ee", "su.pr", "1url.com", "2u.pm", "urlz.fr", "lc.chat", "linktr.ee", "wa.link", "rotf.lol", "urlr.me", "shrtco.de", "kutt.it", "gg.gg", "chilp.it", "zpr.io"]);
const TLD = "com|net|org|info|biz|io|co|me|app|site|online|store|shop|xyz|top|link|click|live|life|ly|gl|gd|to|cc|in|us|uk|de|fr|ru|cn|tk|ml|ga|cf|gq|pw|icu|vip|club|today|support|page|website|tech|cloud|digital|email|eg|sa|ae|kw|qa|om|bh|tr|ir|pk|zip|mov|work|fun|buzz|rest|cam|bar|monster|cyou|sbs|lol|quest";
const LINK_RX = new RegExp(`(?:\\b(?:https?|ftp|ftps|sftp|file|javascript|vbscript|data|hxxps?|blob|ms-[a-z-]+|search-ms|jar):[^\\s<>"'«»]+|\\bwww\\.[^\\s<>"'«»]+|(?<![@\\w.-])(?:[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?\\.)+(?:${TLD}|xn--[a-z0-9-]{2,59})\\b(?![@\\w-])(?:[/?#][^\\s<>"'«»]*)?)`, "gi");
const TRAIL = /[.,;:!?؟،؛)\]}»"'’”]$/;
/* trailing punctuation is the sentence's, not the link's — a closing bracket stays when the link opened it («javascript:alert(1)») */
function trim(u) {
  let s = u;
  while (s && TRAIL.test(s)) { const c = s[s.length - 1], open = c === ")" ? "(" : c === "]" ? "[" : c === "}" ? "{" : ""; if (open && s.split(open).length > s.split(c).length - 1) break; s = s.slice(0, -1); }
  return s;
}

/* ---------- finding and parsing ---------- */
export function findLinks(text) {
  const s = String(text == null ? "" : text), out = [];
  LINK_RX.lastIndex = 0; let m;
  while ((m = LINK_RX.exec(s)) && out.length < 200) { const raw = trim(m[0]); if (raw) out.push({ raw, index: m.index }); }
  LINK_RX.lastIndex = 0;
  return out;
}
export const hasLinks = text => findLinks(text).length > 0;
/* → {scheme, host, user, path, ok} — never throws; a link without a scheme is read as https */
export function parseLink(raw) {
  let s = String(raw == null ? "" : raw).trim();
  const sm = s.match(/^([a-z][a-z0-9+.-]{0,30}):/i);
  let scheme = sm ? sm[1].toLowerCase() : "https";
  if (scheme === "hxxp" || scheme === "hxxps") { scheme = scheme.replace("xx", "tt"); s = s.replace(/^hxxp/i, "http"); }
  if (!sm || !/^(https?|ftps?|sftp)$/.test(scheme)) { if (sm && !/^(https?|ftps?|sftp)$/.test(scheme)) return { scheme, host: "", user: "", path: s.slice(sm[0].length), ok: false }; s = "https://" + s; }
  const rest = s.replace(/^[a-z][a-z0-9+.-]*:\/*/i, ""), cut = rest.search(/[/?#]/), auth = cut < 0 ? rest : rest.slice(0, cut), path = cut < 0 ? "" : rest.slice(cut);
  const at = auth.lastIndexOf("@"), user = at >= 0 ? auth.slice(0, at) : "", hostPort = at >= 0 ? auth.slice(at + 1) : auth;
  let host = hostPort.startsWith("[") ? hostPort.slice(0, hostPort.indexOf("]") + 1) : hostPort.replace(/:\d*$/, "");
  host = host.replace(/\.$/, "").toLowerCase();
  try { host = decodeURIComponent(host); } catch (e) { /* keep */ }
  return { scheme, host, user, path, ok: !!host };
}
const bare = h => String(h || "").toLowerCase().replace(/^www\d?\./, "").replace(/\.$/, "");
export const isOwnHost = host => { const h = bare(host); return OWN_DOMAINS.some(d => h === d || h.endsWith("." + d)); };

/* ---------- lookalikes ---------- */
const CONFUSE = { "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x", "і": "i", "ј": "j", "ѕ": "s", "ԁ": "d", "һ": "h", "ӏ": "l", "к": "k", "м": "m", "т": "t", "в": "b", "н": "h",
  "г": "r", "п": "n", "ԛ": "q", "ԝ": "w", "ɡ": "g", "ɑ": "a", "ı": "i", "α": "a", "ε": "e", "ο": "o", "ρ": "p", "τ": "t", "υ": "u", "ν": "v", "ι": "i", "κ": "k", "χ": "x", "ß": "ss",
  "à": "a", "á": "a", "â": "a", "ä": "a", "å": "a", "ã": "a", "è": "e", "é": "e", "ê": "e", "ë": "e", "ì": "i", "í": "i", "î": "i", "ï": "i", "ò": "o", "ó": "o", "ô": "o", "ö": "o", "õ": "o",
  "ù": "u", "ú": "u", "û": "u", "ü": "u", "ý": "y", "ÿ": "y", "ñ": "n", "ç": "c", "ğ": "g", "ş": "s", "ţ": "t", "ı̇": "i" };
/* a host's letters as they LOOK: confusables → Latin, digits → letters, «rn» → «m», «vv» → «w», separators dropped */
export function skeleton(host) {
  let s = String(host || "").toLowerCase().normalize("NFKC");
  s = Array.from(s).map(c => CONFUSE[c] || c).join("").normalize("NFKD").replace(/[̀-ͯ]/g, "");
  return s.replace(/0/g, "o").replace(/[1|!]/g, "l").replace(/3/g, "e").replace(/4|@/g, "a").replace(/5|\$/g, "s").replace(/7/g, "t").replace(/8/g, "b").replace(/rn/g, "m").replace(/vv/g, "w").replace(/[^a-z]/g, "").replace(/(.)\1+/g, "$1");
}
function editDistance(a, b, max = 3) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (x, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let best = i;
    for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < best) best = cur[j]; }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}
const BRAND_SK = BRANDS.map(b => skeleton(b));
/* a host that looks like one of the platforms without being one: «madeinuaegate.ae.evil.example», «rnadeinegyptgate.com»,
   «madeinegypt-gate.net», «madeinegyptgat.com», «xn--…» that renders as the brand */
export function isLookalike(host) {
  const h = bare(host);
  if (!h || isOwnHost(h)) return false;
  const labels = h.split(".");
  for (const lab of labels) {
    const sk = skeleton(lab.replace(/^xn--/, ""));
    if (sk.length < 7) continue;
    for (const b of BRAND_SK) { if (sk === b || sk.includes(b) || (sk.length >= b.length - 2 && editDistance(sk, b, 2) <= 2)) return true; }
  }
  const all = skeleton(labels.slice(0, -1).join(""));
  return BRAND_SK.some(b => all.length >= 9 && (all === b || all.includes(b)));
}

/* ---------- one link ---------- */
const DL_EXT = /\.(exe|scr|com|pif|bat|cmd|vbs|vbe|js|jse|wsf|wsh|hta|msi|msp|jar|ps1|psm1|sh|lnk|url|iso|img|vhdx?|reg|cpl|dll|apk|xapk|appx|msix|ipa|dmg|pkg|deb|rpm|docm|xlsm|pptm|zip|rar|7z|gz|tgz|tar|cab|ace|arj|xz|bz2|swf)$/i;
export function linkRisk(raw) {
  const s = String(raw == null ? "" : raw).trim(), r = [], p = parseLink(s);
  if (/^(javascript|vbscript|data|file|blob|jar|ms-[a-z-]+|search-ms):/i.test(s) || /^(javascript|vbscript|data):/i.test(decodeSafe(s))) r.push("script_scheme");
  const h = bare(p.host);
  if (p.ok && h) {
    if (/^\[[0-9a-f:.]+\]$/i.test(h) || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(h) || /^(?:0x[0-9a-f]+|\d{8,10})$/i.test(h) || /^(?:0x[0-9a-f]{1,2}|0\d{1,3}|\d{1,3})(?:\.(?:0x[0-9a-f]{1,2}|0\d{1,3}|\d{1,3})){1,3}$/i.test(h)) r.push("ip_host");
    if (/(^|\.)xn--/.test(h)) r.push("punycode");
    if (/[^\x00-\x7f]/.test(h)) r.push("mixed_script");
    if (isLookalike(h)) r.push("lookalike");
    if (SHORTENERS.includes(h)) r.push("shortener");
    if (p.user) r.push("userinfo");
    const path = p.path.split(/[?#]/)[0];
    let dpath = path; try { dpath = decodeURIComponent(path); } catch (e) { /* keep */ }
    if (DL_EXT.test(dpath.replace(/\/+$/, ""))) r.push("download");
  }
  const pct = (s.match(/%[0-9a-f]{2}/gi) || []).length;
  if (s.length > 300 || pct > 20 || (s.length > 80 && pct * 3 > s.length * 0.4) || /[A-Za-z0-9+/_-]{120,}={0,2}/.test(s)) r.push("long_encoded");
  return [...new Set(r)];
}
function decodeSafe(s) { try { return decodeURIComponent(String(s).replace(/&#x?([0-9a-f]+);?/gi, (m, n) => String.fromCharCode(parseInt(n, /x/i.test(m) ? 16 : 10)))).replace(/[\s\u0000-\u001f]/g, ""); } catch (e) { return String(s); } }

/* ---------- making links harmless ---------- */
const defang = raw => String(raw).replace(/^([a-z][a-z0-9+.-]*):/i, (m, sc) => (/^https?$/i.test(sc) ? sc.replace(/t/gi, "x") : sc) + ":").replace(/\./g, "[.]");
export function neutralizeLinks(text, { mode = "llm" } = {}) {
  const s = String(text == null ? "" : text), L = findLinks(s);
  if (!L.length) return s;
  let out = "", last = 0;
  for (const l of L) {
    const p = parseLink(l.raw), risky = linkRisk(l.raw).length > 0, own = p.ok && isOwnHost(p.host) && !p.user && !risky;
    out += s.slice(last, l.index);
    if (own) out += l.raw;
    else if (mode === "defang") out += risky ? "[رابط مشبوه / suspicious link: " + defang(p.host || l.raw.slice(0, 40)) + "]" : defang(l.raw.length > 120 ? l.raw.slice(0, 120) + "…" : l.raw);
    else out += risky ? "(رابط مشبوه حُذف / suspicious link removed)" : "(رابط / link: " + (bare(p.host) || "?") + ")";
    last = l.index + l.raw.length;
  }
  return out + s.slice(last);
}

/* ---------- spam and phishing wording ---------- */
const AR_NORM = s => String(s || "").toLowerCase().normalize("NFKC").replace(/[ً-ٰٟـ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
  .replace(/[​-‏‪-‮⁦-⁩]/g, "").replace(/[а-яё]/g, c => CONFUSE[c] || c).replace(/\s+/g, " ");
const PHRASES = [
  /\bverify (?:your )?(?:account|identity|e-?mail|login|password)\b/, /\bconfirm (?:your )?(?:account|identity|password|login|bank|card)\b/, /\b(?:update|reset|enter) (?:your )?(?:password|credentials|card|bank details|billing)\b/,
  /\bpass ?word\b/, /\b(?:account|mailbox) (?:has been |will be |is )?(?:suspended|locked|disabled|deactivated|closed|limited|restricted)\b/, /\bunusual (?:sign[ -]?in|activity|login)\b/,
  /\bclick (?:here|the link|below|this link)\b/, /\b(?:prize|lottery|jackpot|you(?:'ve| have)? won|winner|congratulations,? you|free gift|claim your (?:reward|prize|gift))\b/,
  /\b(?:bitcoin|btc|crypto ?currency|crypto|usdt|ethereum|binance|forex|investment opportunity|guaranteed (?:profit|return)|double your money)\b/, /\b(?:casino|betting|1xbet|loan approved|work from home|earn \$?\d+)/,
  /\b(?:seed phrase|private key|wallet (?:address|recovery))\b/, /\b(?:gift ?card|western union|moneygram)\b/,
  /تحقق من (?:حسابك|هويتك|بريدك|ايميلك)/, /(?:اكد|تاكيد) (?:حسابك|بياناتك|هويتك)/, /كلمه (?:المرور|السر)|الباسورد|الرقم السري/, /اضغط (?:علي|على|هنا|ع) (?:الرابط|اللينك|هنا)|اضغط هنا|انقر (?:هنا|على الرابط)/,
  /(?:تم|سيتم) (?:تعليق|ايقاف|اغلاق|حظر|تجميد) (?:حسابك|بريدك|بطاقتك)/, /حسابك (?:معلق|موقوف|مغلق|محظور|سيغلق)/, /جائز[هة]|ربحت|فزت|مبروك (?:لقد )?(?:ربحت|فزت)|هديه مجانيه/,
  /بيتكوين|عملات? (?:رقميه|مشفره)|كريبتو|فوركس|ارباح مضمونه|استثمار مضمون|ضاعف (?:فلوسك|اموالك)/, /حدث (?:بياناتك|بيانات البطاقه)|بيانات (?:البطاقه|الفيزا)/,
];
export function spamCheck(text) {
  const s = String(text == null ? "" : text), L = findLinks(s);
  const outside = L.filter(l => { const p = parseLink(l.raw); return !(p.ok && isOwnHost(p.host)); });
  const risky = L.filter(l => linkRisk(l.raw).length > 0).length;
  const t = AR_NORM(s), phrases = PHRASES.filter(rx => rx.test(t)).length, links = outside.length, reasons = [];
  if (phrases && links >= 2) reasons.push("links_and_phrases");
  if (phrases && risky) reasons.push("risky_link_and_phrases");
  if (risky >= 2) reasons.push("risky_links");
  if (links >= 6) reasons.push("link_flood");
  if (phrases >= 3 && links >= 1) reasons.push("phishing_wording");
  const spam = reasons.length > 0;
  return { spam, flagged: spam || risky > 0 || phrases > 0 || links >= 3, links, risky, phrases, reasons };
}
export const SPAM_MSG = "الرسالة فيها روابط أو عبارات شبيهة بالرسائل المزعجة أو الاحتيالية، ولم تُقبل. احذف الروابط واكتب طلبك بكلماتك. / The message has links or wording typical of spam or phishing and was not accepted. Remove the links and describe your request in your own words.";

/* ---------- e-mail ---------- */
const domainOf = a => { const s = String(a || "").toLowerCase().trim(), i = s.lastIndexOf("@"); return i > 0 ? s.slice(i + 1).replace(/[>\s].*$/, "") : ""; };
/* the links of an HTML body with their visible text */
export function htmlLinks(html) {
  const out = [], rx = /<a\b([^>]*)>([\s\S]{0,600}?)<\/a\s*>/gi; let m;
  const s = String(html || "");
  while ((m = rx.exec(s)) && out.length < 200) {
    const hm = m[1].match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i); if (!hm) continue;
    const href = decodeEntities(hm[1] || hm[2] || hm[3] || "").trim(), text = decodeEntities(m[2].replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
    out.push({ href, text });
  }
  return out;
}
function decodeEntities(s) { return String(s).replace(/&#x([0-9a-f]+);?/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);?/g, (m, d) => String.fromCodePoint(+d)).replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&"); }
const regBase = h => { const p = bare(h).split(".").filter(Boolean); if (p.length <= 2) return p.join("."); const two = p.slice(-2).join("."); return /^(com|net|org|gov|edu|co|ac|sch|med|sci)\.[a-z]{2}$/.test(two) ? p.slice(-3).join(".") : two; };
/* a link whose text shows a web address that is not where the href goes («www.madeinuaegate.ae» → evil.example) */
export function hrefMismatch(html) {
  for (const { href, text } of htmlLinks(html)) {
    if (/^\s*(javascript|vbscript|data):/i.test(href)) return true;
    const shown = findLinks(text)[0]; if (!shown) continue;
    const a = parseLink(shown.raw), b = parseLink(href);
    if (!a.ok) continue;
    if (!b.ok || regBase(a.host) !== regBase(b.host)) return true;
  }
  return false;
}
const BRAND_NAME_RX = /منص[ةه]\s*صنع\s*في\s*(?:مصر|الامارات|الإمارات|السعودي[ةه]|قطر|عمان|عُمان|الكويت)|بواب[ةه]\s*صنع\s*في|made\s*in\s*(?:egypt|uae|the\s*uae|saudi(?:\s*arabia)?|qatar|oman|kuwait)\s*gate|madein(?:egypt|uae|saudi|qatar|oman|kuwait)(?:gate)?/i;
const INVOICE_RX = /\b(?:invoice|bill|statement|remittance|payment (?:advice|receipt|request)|purchase order|proforma)\b|فاتور[ةه]|فواتير|ايصال|إيصال|كشف حساب|امر دفع|أمر دفع/i;
const URGENT_RX = /\b(?:urgent|urgently|immediately|asap|within (?:24|48) hours|final (?:notice|reminder|warning)|today only|act now|last chance|overdue|past due)\b|عاجل|فورا|فوراً|في اسرع وقت|خلال (?:24|48|٢٤|٤٨) ساع[ةه]|اخر (?:انذار|تنبيه|فرص[ةه])|آخر (?:إنذار|تنبيه|فرص[ةه])|متاخر[ةه]? السداد/i;
const PAY_RX = /\b(?:pay|payment|wire|transfer|bank (?:details|account)|iban|swift|deposit|settle|remit)\b|دفع|ادفع|سداد|سدد|تحويل|حوال[ةه]|حساب بنكي|الحساب البنكي|ايبان|آيبان/i;
/* m = {from, fromName, subject, text, html, attachments?} · opts.own = the receiving platform's own domains (they are never lookalikes)
   → {suspicious, reasons: [href_mismatch | lookalike_sender | name_spoof | invoice_link | urgent_payment | risky_link | spam]} */
export function emailRisk(m, { own = [] } = {}) {
  const r = [], from = String((m && m.from) || "").toLowerCase(), dom = domainOf(from), name = String((m && m.fromName) || "");
  const ownDom = d => isOwnHost(d) || own.some(o => d === o || d.endsWith("." + o));
  const subject = String((m && m.subject) || ""), text = String((m && m.text) || ""), html = String((m && m.html) || ""), all = subject + "\n" + text;
  if (html && hrefMismatch(html)) r.push("href_mismatch");
  if (dom && !ownDom(dom) && isLookalike(dom)) r.push("lookalike_sender");
  if (dom && !ownDom(dom) && BRAND_NAME_RX.test(name)) r.push("name_spoof");
  const links = [...findLinks(all).map(l => l.raw), ...htmlLinks(html).map(l => l.href).filter(h => /^(https?:|www\.)/i.test(h))];
  const outside = links.filter(u => { const p = parseLink(u); return !(p.ok && ownDom(bare(p.host))); });
  if (INVOICE_RX.test(all) && outside.length) r.push("invoice_link");
  if (URGENT_RX.test(all) && PAY_RX.test(all)) r.push("urgent_payment");
  if (links.some(u => linkRisk(u).length)) r.push("risky_link");
  /* many links alone is a signature or a newsletter, not phishing: an e-mail counts as spam only with phishing wording or risky links */
  if (spamCheck(all + "\n" + outside.join("\n")).reasons.some(x => x !== "link_flood")) r.push("spam");
  return { suspicious: r.length > 0, reasons: r };
}
