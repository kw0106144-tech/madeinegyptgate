/* «الرد التلقائي على بريد المنصة» — the automatic answer to people who write to the platform's mailbox (owner 2026-11-28: «Rady Plast»
   asked info@ to update its old address and nobody answered).
   - The mailbox info@madeinegyptgate.com lives at Hostinger (the apex MX). Hostinger forwards a COPY of every message (and keeps the
     original) to inbox@<REPLY_DOMAIN> (reply.madeinegyptgate.com, Cloudflare Email Routing → this Worker, index.js email()). The team
     still reads and answers info@ as before; this module only sends ONE automatic, bilingual answer with the useful links.
   - Who is answered (the ORIGINAL sender, documented choice):
       · the From header of the forwarded copy (a Hostinger forwarder re-sends the message as it is, so From stays the writer's address;
         the envelope sender is the forwarder's and is never used);
       · From = JANNA_RELAY_FROM (janna@madeinegyptgate.com): the customer is the Reply-To, when the relay is authenticated (DKIM / DMARC pass for our domain);
       · X-Original-From only when From is one of OUR addresses (a forwarder that rewrites From to info@ keeps the writer there);
       · Reply-To only when it is on the same registrable domain as the sender (a colleague's mailbox of the same company); a Reply-To on
         another domain is ignored (the classic phishing / backscatter trick: it could make us mail a third party).
   - Never answered (no reply, and never a reject: a reject would bounce the forwarded copy back to Hostinger / the writer):
       our own addresses and domain (loops: MAIL_FROM / NOTIFY_FROM, NOREPLY_EMAIL, TEAM_EMAIL, ADMIN_EMAILS, *@madeinegyptgate.com and its
       subdomains), robots (no-reply, mailer-daemon, postmaster, bounces, notifications, newsletters …), bulk and list mail (List-Unsubscribe,
       List-Id, List-Post, Feedback-ID, Precedence bulk / list / junk), auto-generated mail (Auto-Submitted other than "no",
       X-Auto-Response-Suppress), bounces / delivery reports, mail flagged as spam upstream (X-Spam-Flag / X-Spam-Status yes), failed sender
       authentication (inboxAuth below), suspicious attachments (an executable / script / web page / macro file, a double extension
       «x.pdf.exe», a space before the extension «payment-receipt .pdf», a bidi control in the name; archives too unless the sender is a
       registered member), obvious phishing words (mailbox suspended, verify your account, password, payment receipt / successful …), a
       blocked address, an address that stopped all our e-mails, a message over LIM.raw.
   - Limits: one automatic answer per address per LIM.perSenderDays (7) days and a platform cap per Cairo day (INBOX_REPLY_DAILY_CAP,
     default 100), kept in mail_sends (migration 0015, kind 'inbox_reply', ref = the Cairo day): claimed BEFORE the e-mail goes, then
     settled. Without the 0015 table nothing is claimed, so nothing is sent (fail soft). Owner switch inbox_auto_reply (default ON).
   - The answer (email-center template inbox_auto_reply, ids "inbox-…", Reply-To = TEAM_EMAIL so a human answer continues the thread,
     In-Reply-To / References = the original Message-ID, Auto-Submitted: auto-replied): by the message's class (classify) — a data update,
     joining the platform (registration / a supplier wanting requests and tenders), a buyer's request, other — with the registration link,
     the RFQ form, the directory, and the sender's own directory profile when it is found with confidence (findProfile). No price and no
     number is typed in it (CLAUDE.md 2.6: the plans and their prices are on /register/); it promises only what the platform does. */
import PostalMime from "postal-mime";
import DATA from "./data.json";
import ITEMS from "./items.json";
import { mail, line, str, isEmail, emailKey, cairoDay, site, team, fromAddr, noReply, adminEmails, replyDomain, isBlocked, unsubscribed, sha256 } from "./common.js";
import { norm } from "./text.js";
import { senderAuth } from "./advisor.js";
import { hasTable, dirRow, dirOfficial, bestDirMatch } from "./acc-base.js";
import { featureOn } from "./flags.js";
import { storeOn, claim, settle, statusOf, sentOn } from "./mail-sends.js";
import { absUrl } from "./janna-item.js";
import { attachmentRisk } from "./file-guard.js";
import { emailRisk } from "./link-guard.js";
import { suspiciousAlert, ownDomains } from "./mail-guard.js";

export const KIND = "inbox_reply";
export const LIM = Object.freeze({ raw: 10 * 1024 * 1024, body: 20000, scan: 6000, subject: 200, perSenderDays: 7, dailyCap: 100 });
const OWN_DOMAIN = "madeinegyptgate.com";
const capOf = env => { const n = parseInt(env && env.INBOX_REPLY_DAILY_CAP, 10); return Number.isFinite(n) && n >= 0 ? Math.min(n, 1000) : LIM.dailyCap; };

/* ---------- addresses ---------- */
export const isInboxAddress = (to, env) => String(to || "").toLowerCase().trim() === "inbox@" + replyDomain(env || {});
const domainOf = a => { const s = String(a || "").toLowerCase().trim(), i = s.lastIndexOf("@"); return i > 0 ? s.slice(i + 1).replace(/[>\s].*$/, "") : ""; };
/* the registrable part of a host (example.com, example.com.eg, example.co.uk) — the same rule as mail-sends.js */
const baseDomain = h => { const p = String(h || "").toLowerCase().replace(/^www\./, "").split(".").filter(Boolean); if (p.length <= 2) return p.join("."); const two = p.slice(-2).join("."); return /^(com|net|org|gov|edu|co|ac|sci)\.[a-z]{2}$/.test(two) ? p.slice(-3).join(".") : two; };
const hostOf = u => { try { return new URL(/^https?:\/\//i.test(u) ? u : "https://" + u).hostname.toLowerCase().replace(/^www\./, ""); } catch (e) { return ""; } };
const FREE = /^(gmail|googlemail|yahoo|ymail|rocketmail|hotmail|outlook|live|msn|icloud|me|mac|aol|yandex|mail|gmx|proton|protonmail|pm|zoho|tutanota|inbox|qq|163|126|sina|rediffmail|lycos|web)\.|(^|\.)(link\.net|tedata\.net\.eg|yahoo\.com\.eg|hotmail\.com\.eg|windowslive\.com|outlook\.com\.eg)$/;
const addrIn = v => { const s = String(v || ""), m = s.match(/<\s*([^<>\s]+@[^<>\s]+)\s*>/) || s.match(/([^\s<>"',;:]+@[^\s<>"',;:]+)/); return m ? line(m[1], 254).toLowerCase() : ""; };
export function isOwnAddress(env, a) {
  const e = String(a || "").toLowerCase().trim(), d = domainOf(e);
  if (!e) return false;
  if (d === OWN_DOMAIN || d.endsWith("." + OWN_DOMAIN) || d === replyDomain(env) || d === hostOf(site(env))) return true;
  const mine = [team(env), fromAddr(env), noReply(env), line(env && env.MAIL_FROM, 254), ...adminEmails(env)].map(x => addrIn(x) || String(x || "").toLowerCase()).filter(Boolean);
  return mine.includes(e);
}
const ROBOT = /^(?:no[-_.]?reply|do[-_.]?not[-_.]?reply|mailer[-_.]?daemon|postmaster|bounces?|notifications?|notify|newsletters?|news|alerts?|automailer|auto[-_.]?reply|auto[-_.]?responder|daemon|listserv|majordomo)(?:[-_.+].*)?$/;
export const isRobot = a => { const s = String(a || "").toLowerCase(), i = s.lastIndexOf("@"); return i > 0 && ROBOT.test(s.slice(0, i)); };

/* ---------- headers (PostalMime: [{key: lower case, value}], topmost first) ---------- */
const hAll = (headers, k) => (Array.isArray(headers) ? headers : []).filter(h => h && h.key === k).map(h => String(h.value || ""));
const hGet = (headers, k) => hAll(headers, k)[0] || "";
/* → "" when the message may be answered, else the reason */
export function bulkReason(headers, subject, { relayed = false } = {}) {
  /* a copy relayed by Janna's mailbox is sent through our own e-mail provider, which stamps its Feedback-ID on every message it sends:
     on a relayed copy that header says nothing about the customer's message (owner 2026-11-29) */
  for (const k of ["list-unsubscribe", "list-id", "list-post", "list-help", "feedback-id"]) if (!(relayed && k === "feedback-id") && hGet(headers, k)) return "bulk";
  if (/\b(bulk|list|junk)\b/i.test(hGet(headers, "precedence"))) return "bulk";
  const as = hGet(headers, "auto-submitted").trim().toLowerCase(); if (as && as !== "no") return "auto_submitted";
  if (/\b(all|oof|autoreply)\b/i.test(hGet(headers, "x-auto-response-suppress"))) return "auto_submitted";
  if (hGet(headers, "x-autoreply") || hGet(headers, "x-autorespond")) return "auto_submitted";
  if (/multipart\/report|message\/delivery-status/i.test(hGet(headers, "content-type"))) return "bounce";
  if (/^\s*(undeliver|delivery status notification|mail delivery (failed|failure|subsystem)|returned mail|failure notice|delivery failure|auto(matic)?[- ]?reply|out of (the )?office)/i.test(String(subject || ""))) return "bounce";
  if (/^\s*yes\b/i.test(hGet(headers, "x-spam-flag")) || /^\s*yes\b/i.test(hGet(headers, "x-spam-status"))) return "spam_flag";
  return "";
}

/* ---------- sender authentication ----------
   Fail-closed in one direction only: a result that says FAIL stops the answer, a missing or untrusted PASS does not (most small company
   domains publish no DMARC, and Email Routing's own results are trusted only through INBOUND_AUTHSERV_ID, advisor.js senderAuth). A header
   that says fail can only hurt whoever forged it, so every Authentication-Results / ARC-Authentication-Results header counts for dmarc=fail
   of the sender's domain. SPF of the TOPMOST result (and the topmost Received-SPF) is not read: that is the last hop, Hostinger → Cloudflare,
   where SPF checks the forwarder's server, not the writer's; an spf=fail further down (Hostinger's own check of the original delivery) of
   the sender's own domain counts. */
export function inboxAuth(headers, from, env) {
  const list = Array.isArray(headers) ? headers : [], dom = domainOf(from);
  const top = senderAuth(list, from, env);
  if (top.by && top.dmarc === "fail") return { ok: false, why: "dmarc_fail", verified: false, summary: top.summary };
  const ar = list.filter(h => h && (h.key === "authentication-results" || h.key === "arc-authentication-results"));
  ar.forEach((h, i) => { h.__i = i; });
  for (const h of ar) {
    let v = String(h.value || "").replace(/\([^()]*\)/g, " ");
    if (h.key === "arc-authentication-results") v = v.replace(/^\s*i\s*=\s*\d+\s*;/i, "");
    for (const p of v.split(";").map(x => x.trim())) {
      const dm = p.match(/^dmarc\s*=\s*([a-z]+)/i);
      if (dm && dm[1].toLowerCase() === "fail") { const hf = p.match(/header\.from\s*=\s*([^\s;]+)/i); if (!hf || hf[1].toLowerCase() === dom) return { ok: false, why: "dmarc_fail", verified: false, summary: top.summary }; }
      const sp = p.match(/^spf\s*=\s*([a-z]+)/i);
      if (sp && sp[1].toLowerCase() === "fail" && h.__i > 0) { const mf = p.match(/smtp\.mailfrom\s*=\s*([^\s;]+)/i); if (mf && (domainOf(mf[1]) || mf[1].toLowerCase()) === dom) return { ok: false, why: "spf_fail", verified: false, summary: top.summary }; }
    }
  }
  hAll(list, "received-spf").forEach((v, i) => { if (i > 0 && /^\s*fail\b/i.test(v)) { const ef = v.match(/envelope-from\s*=\s*"?([^\s;"]+)/i); if (ef && domainOf(ef[1]) === dom) top.__spf = true; } });
  if (top.__spf) return { ok: false, why: "spf_fail", verified: false, summary: top.summary };
  return { ok: true, why: "", verified: !!top.verified, summary: top.summary };
}

/* ---------- Janna's relay mailbox ---------- */
export const relayFrom = env => { const a = line((env && env.JANNA_RELAY_FROM) || "janna@madeinegyptgate.com", 254).toLowerCase(); return isEmail(a) ? a : ""; };
/* the relay message really comes from our domain: an Authentication-Results (or ARC) with dkim=pass for its domain, or dmarc=pass for it */
export function relayAuthentic(headers, from) {
  const dom = domainOf(from); if (!dom) return false;
  for (const h of (Array.isArray(headers) ? headers : []).filter(x => x && (x.key === "authentication-results" || x.key === "arc-authentication-results"))) {
    const v = String(h.value || "").replace(/\([^()]*\)/g, " ");
    for (const p of v.split(";").map(x => x.trim())) {
      if (/^dmarc\s*=\s*fail\b/i.test(p)) { const hf = p.match(/header\.from\s*=\s*([^\s;]+)/i); if (!hf || hf[1].toLowerCase() === dom) return false; }
    }
  }
  for (const h of (Array.isArray(headers) ? headers : []).filter(x => x && (x.key === "authentication-results" || x.key === "arc-authentication-results"))) {
    const v = String(h.value || "").replace(/\([^()]*\)/g, " ");
    for (const p of v.split(";").map(x => x.trim())) {
      const dk = p.match(/^dkim\s*=\s*pass\b/i) && p.match(/header\.(?:d|i)\s*=\s*@?([^\s;]+)/i);
      if (dk && (dk[1].toLowerCase() === dom || dk[1].toLowerCase().endsWith("." + dom))) return true;
      const dm = p.match(/^dmarc\s*=\s*pass\b/i) && p.match(/header\.from\s*=\s*([^\s;]+)/i);
      if (dm && dm[1].toLowerCase() === dom) return true;
    }
  }
  return false;
}

/* ---------- attachments and phishing ---------- */
const DANGER = /\.(exe|scr|com|pif|bat|cmd|vbs|vbe|js|jse|mjs|wsf|wsh|hta|html?|shtml|xhtml|svg|msi|msp|jar|ps1|psm1|lnk|url|iso|img|vhdx?|reg|cpl|dll|apk|appx|docm|dotm|xlsm|xltm|pptm|xlam|chm|gadget)$/i;
const ARCHIVE = /\.(zip|rar|7z|gz|tgz|tar|cab|ace|arj|xz|bz2|z|lzh)$/i;
const DOUBLE = /\.(pdf|docx?|xlsx?|pptx?|rtf|txt|csv|jpe?g|png|gif|bmp|tiff?|mp3|mp4|wav)\.[a-z0-9]{1,5}$/i;
const BAD_MIME = /^(text\/html|application\/(x-msdownload|x-dosexec|x-msdos-program|javascript|x-javascript|hta|x-sh|x-bat|vnd\.ms-htmlhelp))/i;
/* → "" or the reason; archives are let through for a registered member only */
export function attachmentReason(atts, { member = false } = {}) {
  for (const a of Array.isArray(atts) ? atts : []) {
    if (!a) continue;
    const name = String(a.filename || "").normalize("NFKC").trim().toLowerCase();
    if (/[‎‏‪-‮⁦-⁩]/.test(String(a.filename || ""))) return "suspicious_attachment";
    if (name && (DANGER.test(name) || DOUBLE.test(name) || /\s\.[a-z0-9]{1,5}$/.test(name) || /\.{2,}[a-z0-9]{1,5}$/.test(name))) return "suspicious_attachment";
    if (name && ARCHIVE.test(name) && !member) return "suspicious_attachment";
    if (a.disposition === "attachment" && BAD_MIME.test(String(a.mimeType || ""))) return "suspicious_attachment";
  }
  /* owner 2026-12-03: the same rules on the BYTES (src/file-guard.js): a program behind a «.pdf», an encrypted archive, an Office file with
     macros, a PDF with a script, a picture with hidden code; an archive by its content too (still let through for a registered member) */
  const r = attachmentRisk(atts);
  if (r && (r !== "archive" || !member)) return "suspicious_attachment";
  return "";
}
/* obvious phishing (matched on text.js norm() of the subject + the body: lower case, ة → ه, أ → ا, punctuation → space) */
const PHISH = [
  /\bmail ?box\b.{0,40}\b(suspend|deactivat|disabl|full|quota|upgrade|expir|clos|block|verif)/, /\b(storage|quota)\b.{0,20}\b(full|exceed|limit reached)/,
  /\b(verify|confirm|validate|re ?activate|update|unlock|restore)\b.{0,15}\b(your )?(e ?mail )?(account|mailbox|identity|login|credentials|email address)\b/,
  /\baccount\b.{0,25}\b(suspend|deactivat|locked|disabled|terminat|will be (closed|deleted|deactivated)|verification)/,
  /\bpass ?words?\b/, /\b(sign ?in|login|log ?in)\b.{0,20}\b(attempt|unusual|suspicious|blocked|expired)/, /\bunusual (sign ?in|activity|login)\b/,
  /\bpayment\b.{0,20}\b(successful|succeeded|receipt|confirmation|advice|copy|slip|notification|proof)\b/, /\b(remittance|swift copy|wire transfer|proof of payment|payment receipt)\b/,
  /\b(e ?mail|mailbox) (will be|has been) (deleted|closed|suspended|deactivated)\b/, /\bclick (here|below|the link)\b.{0,30}\b(verify|confirm|login|log in|sign in|restore|unlock|avoid)\b/,
  /\b(lottery|jackpot|inheritance|bitcoin|crypto ?currency|beneficiary of)\b/,
  /كلمه (المرور|السر)/, /الباسورد|باسورد|الرقم السري/, /(تحقق|تاكيد|تفعيل|تحديث) (من )?(حسابك|بريدك|ايميلك)/, /(ايقاف|تعليق|اغلاق|حذف) (حسابك|بريدك|صندوق بريدك)/,
  /صندوق (البريد|بريدك) (ممتلئ|ممتلي|سيتم)/, /(ايصال|اثبات|تاكيد) (الدفع|التحويل|السداد)/, /تم (الدفع|السداد|التحويل) بنجاح/,
];
export const phishingHit = text => { const t = norm(text); return PHISH.some(rx => rx.test(t)); };

/* ---------- classification ---------- */
const KW = (list, w) => list.map(s => [norm(s), w]);
const CLASS_KW = {
  update: [...KW(["تحديث", "تعديل", "تصحيح", "تغيير العنوان", "العنوان الجديد", "عنوان جديد", "العنوان القديم", "تغيير البيانات", "بيانات الشركه", "تحديث البيانات", "update", "updating", "updated", "correct", "correction", "modify", "edit our", "edit the", "change of address", "new address", "old address", "change our", "change the address", "wrong", "outdated"], 2),
    ...KW(["عنوان", "العنوان", "بيانات", "التليفون", "رقم الهاتف", "رقم التليفون", "الموبايل", "صفحه الشركه", "صفحتنا", "address", "details", "phone number", "profile", "listing", "information"], 1)],
  supplier: [...KW(["نحن مصنع", "احنا مصنع", "نحن شركه", "احنا شركه", "مصنعنا", "منتجاتنا", "نصنع", "نورد", "موردين", "مورد", "نرغب في الانضمام", "عايزين نوصل", "توصلنا الطلبات", "المناقصات", "مناقصات", "مناقصه", "we are a manufacturer", "we are manufacturer", "we manufacture", "our factory", "our products", "our company is", "supplier", "suppliers", "exporter", "we supply", "tenders", "tender", "receive requests", "receive rfqs", "join the platform"], 2)],
  register: [...KW(["تسجيل", "اسجل", "نسجل", "سجلت", "اشتراك", "الاشتراك", "عضويه", "باقه", "الباقات", "الاسعار الاشتراك", "سعر الاشتراك", "تكلفه الاشتراك", "انضمام", "حساب", "register", "registration", "sign up", "signup", "subscribe", "subscription", "membership", "member", "plans", "pricing", "join", "account"], 2)],
  rfq: [...KW(["عرض سعر", "عروض اسعار", "طلب شراء", "نطلب", "نريد شراء", "عايزين نشتري", "محتاجين", "مطلوب", "كميه", "كميات", "توريد", "سعر", "اسعار", "quotation", "quote", "rfq", "purchase", "buy", "buying", "looking for", "we need", "price", "prices", "order", "supply of", "suppliers of", "manufacturers of"], 1),
    ...KW(["طلب عرض سعر", "ارسال عرض سعر", "request for quotation", "please quote", "send us your quotation", "send your best price", "purchase order"], 2)],
};
const hasKw = (t, k) => (/^[a-z0-9 ]+$/.test(k) ? new RegExp("(^|[^a-z0-9])" + k.replace(/ /g, "\\s+") + "($|[^a-z0-9])").test(t) : t.includes(k));
/* → {cls: update | join | rfq | other, scores}; join = registration / membership / a supplier wanting requests and tenders */
export function classify(subject, body) {
  const t = " " + norm(String(subject || "") + " \n " + String(body || "").slice(0, LIM.scan)) + " ";
  const sc = {};
  for (const [c, list] of Object.entries(CLASS_KW)) sc[c] = list.reduce((n, [k, w]) => n + (k && hasKw(t, k) ? w : 0), 0);
  const join = Math.max(sc.supplier, sc.register) + (sc.supplier && sc.register ? 1 : 0);
  if (sc.update >= 3 || (sc.update >= 2 && sc.update >= join && sc.update >= sc.rfq)) return { cls: "update", scores: sc };
  if (join >= 2 && join >= sc.rfq) return { cls: "join", scores: sc };
  if (sc.rfq >= 2) return { cls: "rfq", scores: sc };
  return { cls: "other", scores: sc };
}

/* ---------- the sender's own directory profile (only when found with confidence) ---------- */
const GENERIC_AR = new Set(["مصنع", "مصانع", "شركه", "شركة", "مؤسسه", "مجموعه", "مكتب", "معرض", "ورشه", "للصناعات", "الصناعات", "لصناعه", "للصناعه", "صناعه", "للتجاره", "التجاره", "تجاره", "للتجاره والتوريدات", "والتوريدات", "للتوريدات", "التوريدات", "العامه", "للاستيراد", "والاستيراد", "والتصدير", "للتصدير", "للمقاولات", "والمقاولات", "الهندسيه", "مصر", "ش", "م", "ذ", "ذم", "و", "ال", "جروب", "انترناشونال"].map(norm));
const GENERIC_LAT = new Set(["el", "al", "the", "and", "for", "of", "co", "company", "factory", "factories", "est", "establishment", "group", "ltd", "llc", "sae", "s", "a", "e", "inc", "corp", "corporation", "industries", "industry", "industrial", "trading", "trade", "import", "export", "eg", "egypt", "international", "intl", "dear", "regards", "best", "thanks", "thank", "you", "sir", "sirs", "mr", "mrs", "eng"]);
const AR_SK = { "ب": "b", "ت": "t", "ث": "t", "ج": "g", "خ": "k", "د": "d", "ذ": "z", "ر": "r", "ز": "z", "س": "s", "ش": "s", "ص": "s", "ض": "d", "ط": "t", "ظ": "z", "غ": "g", "ف": "f", "ق": "k", "ك": "k", "ل": "l", "م": "m", "ن": "n", "پ": "b", "ڤ": "f", "گ": "g" };
const collapse = s => s.replace(/(.)\1+/g, "$1");
/* consonant skeletons that let a Latin spelling meet the Arabic name: «الراضي بلاست» = "Rady Plast" = "rd" "blst" */
export const skelAr = w => { let x = norm(w); if (x.length > 3 && x.startsWith("ال")) x = x.slice(2); return collapse([...x].map(c => AR_SK[c] || "").join("")); };
export const skelLat = w => collapse(String(w || "").toLowerCase().replace(/[^a-z]/g, "").replace(/kh/g, "k").replace(/sh|ch/g, "s").replace(/th/g, "t").replace(/dh/g, "d").replace(/gh/g, "g").replace(/ph/g, "f").replace(/ck/g, "k").replace(/x/g, "ks")
  .replace(/[aeiouywh]/g, "").replace(/p/g, "b").replace(/v/g, "f").replace(/[qc]/g, "k").replace(/j/g, "g"));
let NIX = null;
function nameIndex() {
  if (NIX) return NIX;
  const ar = new Map(), sk = new Map();
  const put = (m, k, ref) => m.set(k, m.has(k) && m.get(k) !== ref ? "" : ref); // a name two profiles share is ambiguous ("")
  for (const f of DATA.f || []) {
    const mm = /company\.html#(.+)$/.exec(f[5] || ""); if (!mm) continue;
    const toks = norm(f[0]).split(" ").filter(Boolean), core = toks.filter(t => !GENERIC_AR.has(t));
    let ph = toks.slice(); while (ph.length && GENERIC_AR.has(ph[0])) ph = ph.slice(1);
    const distinct = core.length >= 2 ? core.join("").length >= 6 : core.length === 1 && core[0].length >= 7;
    if (distinct && ph.length) put(ar, ph.join(" "), mm[1]);
    const s = core.map(skelAr).filter(Boolean);
    if (s.length >= 2 && s.length === core.length && s.join("").length >= 5) put(sk, s.join(" "), mm[1]);
  }
  return (NIX = { ar, sk });
}
/* the last lines of the message (a signature names the company) */
const sigLines = body => String(body || "").split(/\r?\n/).map(l => l.trim()).filter(l => l && l.length <= 80).slice(-10);
function nameHits(texts) {
  const { ar, sk } = nameIndex(), out = new Map();
  for (const [src, t] of texts) {
    if (!t) continue;
    const hay = " " + norm(t).slice(0, LIM.scan) + " ";
    if (/[؀-ۿ]/.test(hay)) for (const [p, ref] of ar) if (hay.includes(" " + p + " ")) { if (!ref) return null; out.set(p, { ref, src }); } // an ambiguous name → nothing
    for (const ln of String(t).split(/\r?\n/)) {
      const w = (ln.match(/[A-Za-z][A-Za-z'.-]*/g) || []).map(x => x.toLowerCase().replace(/[^a-z]/g, "")).filter(x => x && !GENERIC_LAT.has(x)).map(skelLat).filter(Boolean);
      for (let n = 2; n <= 4; n++) for (let i = 0; i + n <= w.length; i++) { const k = w.slice(i, i + n).join(" "), ref = sk.get(k); if (ref === "") return null; if (ref) out.set("~" + k, { ref, src }); }
    }
  }
  // a name inside a longer one found too («الراضي» in «الراضي بلاست»): the longer wins; several different profiles → not confident
  const keys = [...out.keys()], keep = keys.filter(k => !keys.some(o => o !== k && o.includes(k) && out.get(o).ref !== out.get(k).ref));
  const refs = [...new Set(keep.map(k => out.get(k).ref))];
  return refs.length === 1 ? refs[0] : null;
}
async function rows(env, sql, ...a) { try { return (await env.DB.prepare(sql).bind(...a).all()).results || []; } catch (e) { return []; } }
const one = list => { const s = [...new Set(list.filter(r => r && dirRow(r)))]; return s.length === 1 ? s[0] : ""; };
export function profileOf(env, ref) {
  const f = dirRow(ref); if (!f) return null;
  const x = (ITEMS.f || {})[ref] || [];
  return { ref, name: line(f[0], 160), url: absUrl(x[3]) || site(env) + "company.html#" + ref };
}
/* → {ref, name, url, via} | null: the member's own linked profile, the team's directory contacts / old-site companies (the exact address,
   then the company's own domain), the official e-mails of the researched rows, then the company name (Arabic, or its Latin spelling) in the
   sender's name, the subject, the signature (and the whole message for a data update) — one profile only, else nothing */
export async function findProfile(env, { sender, displayName = "", subject = "", body = "", cls = "", member = null }) {
  if (member && member.factory_ref && dirRow(member.factory_ref)) return { ...profileOf(env, member.factory_ref), via: "member" };
  const key = emailKey(sender), dom = domainOf(sender), free = !dom || FREE.test(dom);
  const dc = await hasTable(env, "directory_contacts"), lc = await hasTable(env, "cc_legacy_companies");
  let ref = one([...(dc ? (await rows(env, "SELECT factory_ref FROM directory_contacts WHERE email_key = ? AND status = 'active' LIMIT 5", key)).map(r => r.factory_ref) : []),
    ...(lc ? (await rows(env, "SELECT factory_ref FROM cc_legacy_companies WHERE email_key = ? AND factory_ref != '' LIMIT 5", key)).map(r => r.factory_ref) : [])]);
  if (ref) return { ...profileOf(env, ref), via: "email" };
  if (!free) {
    const b = baseDomain(dom), like = "%@" + dom, refs = [];
    if (dc) for (const r of await rows(env, "SELECT factory_ref FROM directory_contacts WHERE status = 'active' AND email_key LIKE ? LIMIT 10", like)) refs.push(r.factory_ref);
    if (lc) for (const r of await rows(env, "SELECT factory_ref, email, web FROM cc_legacy_companies WHERE factory_ref != '' AND (email_key LIKE ? OR web LIKE ?) LIMIT 10", like, "%" + b + "%"))
      if (baseDomain(domainOf(r.email)) === b || baseDomain(hostOf(r.web)) === b) refs.push(r.factory_ref);
    for (const [r] of Object.entries(DATA.oe || {})) { const o = dirOfficial(r); if (o && (o.emails.some(e => baseDomain(domainOf(e)) === b) || (o.web && baseDomain(hostOf(o.web)) === b))) refs.push(r); }
    ref = one(refs);
    if (ref) return { ...profileOf(env, ref), via: "domain" };
  }
  if (displayName) { const m = bestDirMatch(displayName); if (m.ref && m.score >= 0.9 && dirRow(m.ref)) return { ...profileOf(env, m.ref), via: "name" }; }
  const texts = [["name", displayName], ["subject", subject], ["signature", sigLines(body).join("\n")]];
  if (cls === "update") texts.push(["body", body]);
  ref = nameHits(texts);
  return ref ? { ...profileOf(env, ref), via: "name" } : null;
}

/* ---------- the answer ---------- */
const reSubject = s => { let x = line(s, LIM.subject); for (let i = 0; i < 4; i++) x = x.replace(/^\s*(re|aw|fw|fwd|tr|رد|إعادة توجيه|تحويل)\s*[:：]\s*/i, ""); return x; };
export function inboxReply(env, { cls, member = null, profile = null, subject = "", autoroute = true, dailyReport = true }) {
  const S = site(env), reg = S + "register/", rfq = S + "contact/#rfq-form", dir = S + "factories/", login = S + "login/", janna = S + "?live=1";
  const who = line((member && member.company) || (profile && profile.name) || "", 80);
  const head = [`السلام عليكم${who ? " " + who : ""}،\nشكراً لتواصلكم مع منصة صنع في مصر — رسالتكم وصلتنا.`, `Hello${who ? " " + who : ""},\nThank you for writing to Made in Egypt Gate — we have received your message.`];
  const page = profile ? [`صفحة شركتكم الحالية على المنصة: ${profile.url}`, `Your company's current page on the platform: ${profile.url}`] : null;
  const ar = [head[0]], en = [head[1]];
  const add = (a, e) => { if (a) ar.push(a); if (e) en.push(e); };
  const routeAr = autoroute ? "الطلب بيتبعت تلقائياً للمصانع المسجّلة اللي بتطابق المنتج المطلوب، وردودهم بتوصلكم على الإيميل." : "فريق المنصة بيتابع كل طلب ويوصّله للمصانع المسجّلة المناسبة، والردود بتوصلكم على الإيميل.";
  const routeEn = autoroute ? "The request goes automatically to the registered factories that match the product, and their answers reach you by e-mail." : "The platform team follows every request and passes it to the matching registered factories; the answers reach you by e-mail.";
  if (member) {
    add(`حساب شركتكم متسجّل على المنصة بالإيميل ده. عشان تحدّثوا بيانات الشركة (العنوان والتليفون والمنتجات والصور) وتتابعوا الطلبات اللي وصلتكم، ادخلوا لوحة التحكم بكود بيوصل على الإيميل (من غير باسورد) من هنا:\n${login}`,
      `Your company's account on the platform uses this e-mail address. To update your company's details (address, phone, products and photos) and follow the requests you received, sign in to your dashboard with a code sent to this e-mail (no password) here:\n${login}`);
    if (page) add(page[0], page[1]);
    if (cls === "update") add("فريق المنصة استلم رسالتكم وهيراجع التعديل.", "The platform team has received your message and will review the change.");
    if (cls === "rfq") add(`ولو عندكم طلب شراء، ابعتوه من نموذج طلب عرض السعر:\n${rfq}\n${routeAr}`, `If you have a purchase request, send it with the request-for-quotation form:\n${rfq}\n${routeEn}`);
  } else {
    /* owner 2026-11-29: EVERY sender who is not a member learns that registering is required, with the benefits, the link, and Janna's
       live link for any question */
    const ba = ["• تعدّلوا صفحة شركتكم بنفسكم (العنوان والتليفون والمنتجات والصور) من لوحة التحكم", "• تتابعوا المناقصات وطلبات عروض الأسعار المنشورة في قطاعكم",
      "• تبعتوا عروض أسعاركم للمشترين من لوحة التحكم، ولو المشتري وافق يوصلكم أمر الشراء على المنصة"];
    const be = ["• edit your company's page yourselves (address, phone, products and photos) from your dashboard", "• follow the tenders and the requests for quotation published in your sector",
      "• send your quotations to buyers from your dashboard; when a buyer accepts, the purchase order reaches you on the platform"];
    if (autoroute) { ba.unshift("• طلبات المشترين اللي بتطابق منتجاتكم بتتبعتلكم تلقائياً"); be.unshift("• buyers' requests that match your products are sent to you automatically"); }
    if (dailyReport) { ba.push("• تقرير يومي على الإيميل بالفرص الجديدة اللي تطابق منتجاتكم وقطاعكم"); be.push("• a daily e-mail report of the new opportunities matching your products and sector"); }
    const regAr = `${cls === "rfq" ? "ولو شركتكم مصنع أو مورد، " : ""}لازم تسجّلوا شركتكم على المنصة عشان توصلكم الطلبات وتردّوا عليها، لأن الرد على الطلبات وعروض الأسعار بيتم من لوحة التحكم على المنصة بس. سجّلوا من هنا:\n${reg}\nفوايد التسجيل، حسب الباقة اللي تختاروها:\n${ba.join("\n")}\nالباقات ومميزات كل واحدة موجودة في صفحة التسجيل.`;
    const regEn = `${cls === "rfq" ? "If your company is a factory or a supplier, " : ""}${cls === "rfq" ? "you" : "You"} need to register your company on the platform to receive requests and answer them: answers and quotations are sent only from the dashboard on the platform. Register here:\n${reg}\nWhat registration gives you, depending on the plan you choose:\n${be.join("\n")}\nThe plans and what each one includes are on the registration page.`;
    if (cls === "update") add("عشان تحدّثوا بيانات شركتكم بنفسكم (العنوان والتليفون والمنتجات والصور) وتتابعوا طلبات عروض الأسعار والمناقصات اللي في مجالكم، سجّلوا شركتكم على المنصة وبعد التسجيل تقدروا تعدّلوا صفحة الشركة من لوحة التحكم.",
      "To update your company's details yourselves (address, phone, products and photos) and follow the requests for quotation and the tenders in your field, register your company on the platform; once registered you can edit your company's page from your dashboard.");
    if (cls === "other") add(`• لو بتدوّروا على منتج أو مورد، ابعتوا طلب عرض سعر من هنا:\n${rfq}\n• دليل المصانع على المنصة:\n${dir}`,
      `• If you are looking for a product or a supplier, send a request for quotation here:\n${rfq}\n• The platform's factory directory:\n${dir}`);
    if (cls === "rfq") add(`عشان طلبكم يوصل للمصانع، ابعتوه من نموذج طلب عرض السعر على المنصة:\n${rfq}\n${routeAr}\nوتقدروا كمان تدوّروا في دليل المصانع: ${dir}`,
      `To get your request to the factories, send it with the platform's request-for-quotation form:\n${rfq}\n${routeEn}\nYou can also search the factory directory: ${dir}`);
    add(regAr, regEn);
    if (page) add(page[0], page[1]);
    if (cls === "update") add("فريق المنصة استلم رسالتكم وهيراجع التعديل.", "The platform team has received your message and will review the change.");
    else if (cls !== "rfq" && cls !== "join") add("رسالتكم وصلت لفريق المنصة.", "Your message has reached the platform team.");
  }
  add(`لو عندكم أي سؤال عن المنصة أو التسجيل أو الطلبات، كلّموا جنة، مساعدة المنصة، صوت وصورة من هنا:\n${janna}`,
    `For any question about the platform, registration or requests, talk to Janna, the platform's assistant, by live video here:\n${janna}`);
  add("ده رد تلقائي. لو حابين تكمّلوا مع فريق المنصة، ردّوا على الإيميل ده وهيوصلنا.", "This is an automatic answer. To continue with the platform team, simply reply to this e-mail.");
  const orig = reSubject(subject);
  return { subject: line(orig ? "رد: " + orig : "رد: رسالتكم إلى منصة صنع في مصر / Your message to Made in Egypt Gate", LIM.subject), ar: ar.join("\n\n"), en: en.join("\n\n") };
}

/* ---------- inbound: inbox@<REPLY_DOMAIN> ---------- */
const no = (why, extra) => ({ replied: false, reason: why, ...(extra || {}) });
const htmlToText = h => String(h || "").replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|tr|li|h\d)>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\n{3,}/g, "\n\n").trim();
function stripQuoted(t) {
  const out = [];
  for (const l of String(t || "").split(/\r?\n/)) {
    if (/^\s*>/.test(l)) continue;
    if (/^\s*(On .+ wrote:|في .+ كتب:|-{2,}\s*(Original Message|Forwarded message)|_{5,}|From: .+@|من: .+@)/i.test(l)) break;
    out.push(l);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
const msgId = v => { const m = String(v || "").match(/<[\x21-\x3b\x3d\x3f-\x7e]{3,250}>/); return m ? m[0] : ""; };
export async function handleInboxEmail(message, env, ctx, { nowMs = Date.now() } = {}) {
  env = env || {};
  try {
    if (!env.DB) return no("no_store");
    if (message.rawSize && message.rawSize > LIM.raw) return no("too_large");
    if (!(await featureOn(env, "inbox_auto_reply"))) return no("feature_off");
    if (!(await storeOn(env))) return no("store_off");                                    // 0015 not applied: nothing is sent
    let parsed;
    try { parsed = await PostalMime.parse(await new Response(message.raw).arrayBuffer()); } catch (e) { return no("parse"); }
    const H = Array.isArray(parsed.headers) ? parsed.headers : [];
    let sender = line(parsed.from && parsed.from.address, 254).toLowerCase(), displayName = line(parsed.from && parsed.from.name, 120).replace(/[<>"]/g, "");
    if ((!sender || isOwnAddress(env, sender)) && hGet(H, "x-original-from")) { const x = addrIn(hGet(H, "x-original-from")); if (x) { sender = x; displayName = line(hGet(H, "x-original-from").replace(/<[^>]*>/g, "").replace(/"/g, ""), 120); } }
    if (!isEmail(sender)) return no("no_sender");
    let rt = addrIn((Array.isArray(parsed.replyTo) && parsed.replyTo[0] && parsed.replyTo[0].address) || "");
    /* a message relayed by Janna's own mailbox (owner 2026-11-29): From = JANNA_RELAY_FROM (default janna@madeinegyptgate.com), the
       customer in Reply-To. Taken only when the relay itself is authenticated (DKIM pass for our domain, or DMARC pass), so a forged
       «janna@» From can't make us mail a third party; the customer must not be one of our own addresses. */
    let relayed = false;
    if (sender === relayFrom(env)) {
      if (!rt || !isEmail(rt) || isOwnAddress(env, rt)) return no("relay_no_reply_to");
      if (!relayAuthentic(H, sender)) return no("relay_unverified");
      const rn = Array.isArray(parsed.replyTo) && parsed.replyTo[0] && parsed.replyTo[0].name;
      sender = rt; displayName = line(rn || "", 120).replace(/[<>"]/g, ""); relayed = true;
    }
    const to = relayed ? sender : rt && isEmail(rt) && baseDomain(domainOf(rt)) === baseDomain(domainOf(sender)) ? rt : sender;
    if (isOwnAddress(env, sender) || isOwnAddress(env, to)) return no("own_address");          // loops: our own mail, info@ itself
    if (isRobot(sender) || isRobot(to)) return no("robot_sender");
    const subject = line(parsed.subject || "", LIM.subject);
    const b0 = bulkReason(H, subject, { relayed }); if (b0) return no(b0);
    const auth = relayed ? { ok: true } : inboxAuth(H, sender, env); if (!auth.ok) return no(auth.why);
    let member = null;
    try { member = await env.DB.prepare("SELECT id, company, plan, factory_ref FROM members WHERE email != '' AND lower(email) IN (?, ?) ORDER BY created_at LIMIT 1").bind(sender, to).first(); } catch (e) { member = null; }
    /* owner 2026-12-03: a dangerous attachment or the signs of phishing → no answer, and the team gets «⚠️ رسالة مشبوهة» (the reason only) */
    const att = attachmentReason(parsed.attachments, { member: !!member });
    if (att) { const fine = attachmentRisk(parsed.attachments); await suspiciousAlert(env, { where: "inbox", reasons: [fine && fine !== "archive" ? fine : att], from: sender, nowMs }); return no(att); }
    const body = stripQuoted(str(parsed.text || htmlToText(parsed.html), LIM.body));
    if (phishingHit(subject + "\n" + body)) { await suspiciousAlert(env, { where: "inbox", reasons: ["phishing"], from: sender, nowMs }); return no("phishing"); }
    const risk = emailRisk({ from: sender, fromName: displayName, subject, text: body, html: parsed.html || "" }, { own: ownDomains(env) });
    if (risk.suspicious) { await suspiciousAlert(env, { where: "inbox", reasons: risk.reasons, from: sender, nowMs }); return no("phishing_signs", { signs: risk.reasons }); }
    if (await isBlocked(env, { email: to }) || await isBlocked(env, { email: sender }) || await unsubscribed(env, to, "all")) return no("blocked");
    // one automatic answer per address per 7 days, a platform cap per Cairo day
    const since = new Date(nowMs - LIM.perSenderDays * 86400000).toISOString(), keys = [...new Set([emailKey(to), emailKey(sender)])];
    let recent = null;
    try { recent = await env.DB.prepare(`SELECT 1 AS x FROM mail_sends WHERE kind = ? AND email_key IN (${keys.map(() => "?").join(", ")}) AND at >= ? AND status IN ('sent', 'claimed') LIMIT 1`).bind(KIND, ...keys, since).first("x"); } catch (e) { return no("store_off"); }
    if (recent) return no("recent_reply");
    const day = cairoDay(nowMs);
    if (await sentOn(env, KIND, day) >= capOf(env)) return no("daily_cap");
    const { cls } = classify(subject, body);
    const profile = cls === "rfq" && !member ? null : await findProfile(env, { sender, displayName, subject, body, cls, member });
    const company = line((member && member.company) || (profile && profile.name) || "", 160);
    if (!(await claim(env, { kind: KIND, ref: day, email: to, company, factory_ref: (profile && profile.ref) || "", nowMs }))) return no("claimed");
    const [autoroute, dailyReport] = await Promise.all([featureOn(env, "rfq_autoroute"), featureOn(env, "member_daily_report")]);
    const m = inboxReply(env, { cls, member, profile, subject, autoroute, dailyReport });
    const orig = msgId(parsed.messageId || hGet(H, "message-id")), refs = line([msgId(hGet(H, "references")), orig].filter(Boolean).join(" "), 900);
    const headers = { "Auto-Submitted": "auto-replied", "X-Auto-Response-Suppress": "All", ...(orig ? { "In-Reply-To": orig, References: refs || orig } : {}) };
    const res = await mail(env, { id: `inbox-${day}-${(await sha256(emailKey(to))).slice(0, 12)}`, to, lang: "ar", replyTo: team(env) || undefined, company, headers, ...m });
    await settle(env, { kind: KIND, ref: day, email: to }, statusOf(res));
    return { replied: !!res.sent, reason: res.sent ? "sent" : res.skipped || "send_failed", cls, profile: profile ? profile.ref : "", via: profile ? profile.via : "", member: !!member, verified: auth.verified };
  } catch (e) {
    console.error("inbox auto-reply", (e && e.message) || e);                             // never the address or the text
    return no("error");
  }
}
