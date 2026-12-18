/* seo-rich.js — the rich parts of a page override that the team's SEO hub (gcctendersgate.org/seo-hub) publishes
   (owner 2026-12-18: «كل حاجه» — everything the hub edits must reach the page):
     body_html  formatted content (headings, lists, links, images) shown in the page's intro slot, in place of `intro`
     gallery    extra pictures and PDF files, shown under the content
     logo       the company logo (factory profile pages: the .plogo box), with logo_alt
     links      the company's own website and social pages
   Contacts stay out (owner rule, seo-privacy.js): no phone / WhatsApp / e-mail in any text, no tel: / mailto: links.
   Company phones and e-mails belong to «لوحة بروفايلات الشركات» (owner 2026-12-16), not to SEO overrides.
   Everything is validated when it is saved (validateRich) and escaped again when it is drawn (render*). */
import { findContacts } from "./seo-privacy.js";

export const RICH_FIELDS = ["body_html", "gallery", "logo", "logo_alt", "links"];
export const LINK_KEYS = ["website", "linkedin", "facebook", "x", "instagram", "youtube", "tiktok", "snapchat"];
const LINK_HOSTS = {
  linkedin: ["linkedin.com"], facebook: ["facebook.com", "fb.com"], x: ["x.com", "twitter.com"], instagram: ["instagram.com"],
  youtube: ["youtube.com", "youtu.be"], tiktok: ["tiktok.com"], snapchat: ["snapchat.com"],
};
const MAX_HTML = 20480, MAX_GAL = 24;

export const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const utf8len = s => new TextEncoder().encode(s).length;
const one = v => (v == null ? "" : String(v).replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s{2,}/g, " ").trim());

export function httpsUrl(v, max = 500) {
  const s = String(v == null ? "" : v).trim();
  if (!s || s.length > max || /[\s"'<>`]/.test(s)) return null;
  try { const u = new URL(s); return u.protocol === "https:" && !u.username && !u.password ? u.href : null; } catch (e) { return null; }
}
const hostIs = (href, list) => { try { const h = new URL(href).hostname.toLowerCase(); return list.some(d => h === d || h.endsWith("." + d)); } catch (e) { return false; } };

/* ---------- formatted content ---------- */
const KEEP = new Set(["h2", "h3", "h4", "p", "ul", "ol", "li", "strong", "em", "u", "br", "blockquote", "a", "img"]);
const MAP = { h1: "h2", b: "strong", i: "em", div: "p", h5: "h4", h6: "h4" };
const VOID = new Set(["br", "img"]);
const DROP_WITH_CONTENT = /<(script|style|iframe|object|embed|noscript|template|svg|math|form|select|textarea|button)\b[\s\S]*?<\/\1\s*>/gi;
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };
const decode = s => String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e) => {
  const k = e.toLowerCase();
  if (k[0] === "#") { const n = k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ""; }
  return own(ENT, k) ? ENT[k] : m;
});
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function attr(tag, name) {
  const m = tag.match(new RegExp("\\s" + name + "\\s*=\\s*(\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i"));
  return m ? decode(m[2] != null ? m[2] : m[3] != null ? m[3] : m[4]) : "";
}
function hrefOk(v) {
  const s = String(v || "").trim();
  if (/^\/(?!\/)[^\s"'<>`]{0,400}$/.test(s)) return s;
  return httpsUrl(s) || (/^http:\/\//i.test(s) ? httpsUrl("https://" + s.slice(7)) : null);
}
/* contenteditable HTML → a small, safe subset. Unknown tags keep their text; attributes are dropped except a[href] and
   img[src, alt]; every opened tag is closed. */
export function sanitizeHtml(input) {
  let s = String(input == null ? "" : input).replace(/<!--[\s\S]*?-->/g, "").replace(DROP_WITH_CONTENT, "");
  const out = [], stack = [];
  const re = /<(\/?)([a-z][a-z0-9]*)\b([^>]*)>|([^<]+)|(<)/gi;
  let m;
  while ((m = re.exec(s))) {
    if (m[4] != null || m[5] != null) { out.push(esc(decode(m[4] != null ? m[4] : "<"))); continue; }
    const close = !!m[1], raw = m[2].toLowerCase(), tag = MAP[raw] || raw;
    if (!KEEP.has(tag)) continue;
    if (close) {
      if (VOID.has(tag)) continue;
      const i = stack.lastIndexOf(tag);
      if (i < 0) continue;
      while (stack.length > i) out.push("</" + stack.pop() + ">");
      continue;
    }
    if (tag === "br") { out.push("<br>"); continue; }
    if (tag === "img") {
      const src = httpsUrl(attr(m[0], "src"));
      if (src) out.push(`<img src="${esc(src)}" alt="${esc(one(attr(m[0], "alt")).slice(0, 160))}" loading="lazy" decoding="async">`);
      continue;
    }
    if (tag === "a") {
      const h = hrefOk(attr(m[0], "href"));
      out.push(h ? `<a href="${esc(h)}"${h[0] === "/" ? "" : ' target="_blank" rel="noopener"'}>` : "<a>");
      stack.push("a"); continue;
    }
    if (tag === "li" && stack.indexOf("ul") < 0 && stack.indexOf("ol") < 0) { out.push("<ul>"); stack.push("ul"); }
    out.push("<" + tag + ">"); stack.push(tag);
  }
  while (stack.length) out.push("</" + stack.pop() + ">");
  return out.join("").replace(/<(p|h2|h3|h4|li|strong|em|u|blockquote)>\s*<\/\1>/g, "").replace(/<a>([\s\S]*?)<\/a>/g, "$1").trim();
}
export const htmlText = h => decode(String(h || "").replace(/<br>/g, "\n").replace(/<\/(p|h2|h3|h4|li|blockquote)>/g, "\n").replace(/<[^>]*>/g, "")).replace(/[ \t]+/g, " ").trim();

/* → {fields, errors:[{field,msg}]} for the rich fields present in b ("" / null / [] = not overridden) */
export function validateRich(b, allow, contactMsg = "contact details are not allowed") {
  const fields = {}, errors = [], bad = (field, msg) => errors.push({ field, msg });
  const contacts = (field, text) => { const f = findContacts(text, allow); if (f.length) bad(field, `${contactMsg} — ${field}: «${f.map(c => c.value).slice(0, 3).join("», «")}»`); return f.length > 0; };
  if (b.body_html != null && b.body_html !== "") {
    if (typeof b.body_html !== "string") bad("body_html", "body_html must be HTML text");
    else {
      const h = sanitizeHtml(b.body_html);
      if (/(href|src)="(tel|mailto|sms|whatsapp):/i.test(b.body_html) || /\b(tel|mailto|whatsapp):/i.test(h)) bad("body_html", contactMsg + " — body_html: tel: / mailto: / whatsapp: links");
      else if (utf8len(h) > MAX_HTML) bad("body_html", `body_html must be at most ${MAX_HTML / 1024} KB after cleaning`);
      else if (h && !contacts("body_html", htmlText(h) + " " + (h.match(/href="([^"]*)"/g) || []).join(" "))) fields.body_html = h;
    }
  }
  if (b.gallery != null && b.gallery !== "") {
    const g = Array.isArray(b.gallery) ? b.gallery : null;
    if (!g) bad("gallery", "gallery must be a list");
    else {
      const items = [];
      for (const x of g.slice(0, MAX_GAL)) {
        if (!x || typeof x !== "object") continue;
        const url = httpsUrl(x.url);
        if (!url) { bad("gallery", "every gallery item needs an https url"); break; }
        const type = x.type === "pdf" || /\.pdf(\?|$)/i.test(url) ? "pdf" : "image";
        const alt = one(x.alt).slice(0, 160), name = one(x.name).slice(0, 160);
        if (contacts("gallery", alt + " " + name)) break;
        items.push({ url, type, alt, name });
      }
      if (g.length > MAX_GAL) bad("gallery", `at most ${MAX_GAL} pictures and files`);
      if (items.length) fields.gallery = items;
    }
  }
  if (b.logo != null && b.logo !== "") { const u = httpsUrl(b.logo); if (!u) bad("logo", "logo must be an https URL"); else fields.logo = u; }
  if (b.logo_alt != null && b.logo_alt !== "") { const a = one(b.logo_alt).slice(0, 160); if (a && !contacts("logo_alt", a)) fields.logo_alt = a; }
  if (b.links != null && b.links !== "") {
    if (typeof b.links !== "object" || Array.isArray(b.links)) bad("links", "links must be an object");
    else {
      const l = {};
      for (const k of LINK_KEYS) {
        const v = b.links[k]; if (v == null || v === "") continue;
        const u = httpsUrl(/^https?:\/\//i.test(String(v).trim()) ? String(v).trim().replace(/^http:/i, "https:") : "https://" + String(v).trim());
        if (!u || (LINK_HOSTS[k] && !hostIs(u, LINK_HOSTS[k]))) { bad("links." + k, `links.${k} must be a ${LINK_HOSTS[k] ? LINK_HOSTS[k][0] : "https"} URL`); continue; }
        l[k] = u;
      }
      if (Object.keys(l).length) fields.links = l;
    }
  }
  return { fields, errors };
}

/* ---------- drawing (edge) ---------- */
const CSS = '<style data-seo="rich">.seo-rich{line-height:1.9}.seo-rich h2,.seo-rich h3,.seo-rich h4{margin:1em 0 .4em}.seo-rich ul,.seo-rich ol{padding-inline-start:1.4em}'
  + '.seo-rich img{max-width:100%;height:auto;border-radius:10px}.seo-rich blockquote{margin:.8em 0;padding:.4em 1em;border-inline-start:4px solid #c9a227;background:#faf7ee}'
  + '.seo-gal{margin:18px 0}.seo-gal h2{font-size:1.15rem;margin:0 0 10px}.seo-gal-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}'
  + '.seo-gal-g a{display:block;border-radius:10px;overflow:hidden;background:#f3f3f3;aspect-ratio:4/3}.seo-gal-g img{width:100%;height:100%;object-fit:cover;display:block}'
  + '.seo-gal ul{list-style:none;padding:0;margin:10px 0 0;display:flex;flex-wrap:wrap;gap:8px}.seo-gal ul a{display:inline-block;padding:6px 12px;border:1px solid #ddd;border-radius:8px}'
  + '.seo-links{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}.seo-links a{display:inline-block;padding:6px 12px;border:1px solid #ddd;border-radius:999px;font-size:.92rem}</style>';
const LBL = {
  website: ["الموقع الرسمي", "Official website"], linkedin: ["لينكدإن", "LinkedIn"], facebook: ["فيسبوك", "Facebook"], x: ["إكس (تويتر)", "X (Twitter)"],
  instagram: ["إنستجرام", "Instagram"], youtube: ["يوتيوب", "YouTube"], tiktok: ["تيك توك", "TikTok"], snapchat: ["سناب شات", "Snapchat"],
};
export function renderBody(o) { const h = typeof o.body_html === "string" ? sanitizeHtml(o.body_html) : ""; return h ? `<div class="seo-rich" data-seo="intro">${h}</div>` : ""; }
export function renderExtras(o, en) {
  let h = "";
  const g = Array.isArray(o.gallery) ? o.gallery : [];
  const imgs = g.filter(x => x && x.type !== "pdf" && httpsUrl(x.url)), pdfs = g.filter(x => x && x.type === "pdf" && httpsUrl(x.url));
  if (imgs.length || pdfs.length) {
    h += `<section class="seo-gal"><h2>${en ? "Pictures and files" : "الصور والملفات"}</h2>`;
    if (imgs.length) h += '<div class="seo-gal-g">' + imgs.map(x => `<a href="${esc(httpsUrl(x.url))}" target="_blank" rel="noopener"><img src="${esc(httpsUrl(x.url))}" alt="${esc(x.alt || x.name || "")}" loading="lazy" decoding="async"></a>`).join("") + "</div>";
    if (pdfs.length) h += "<ul>" + pdfs.map(x => `<li><a href="${esc(httpsUrl(x.url))}" target="_blank" rel="noopener">📄 ${esc(x.alt || x.name || (en ? "File" : "ملف"))}</a></li>`).join("") + "</ul>";
    h += "</section>";
  }
  const l = o.links && typeof o.links === "object" ? o.links : {};
  const ls = LINK_KEYS.filter(k => httpsUrl(l[k]));
  if (ls.length) h += '<nav class="seo-links" aria-label="' + (en ? "Company links" : "روابط الشركة") + '">' + ls.map(k => `<a href="${esc(httpsUrl(l[k]))}" target="_blank" rel="noopener">${esc(LBL[k][en ? 1 : 0])}</a>`).join("") + "</nav>";
  return h;
}
export function renderLogo(o, fallbackAlt) {
  const u = httpsUrl(o.logo);
  return u ? `<img src="${esc(u)}" alt="${esc(o.logo_alt || fallbackAlt || "")}" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:contain;display:block">` : "";
}
export const hasRich = o => !!(o && (o.body_html || (Array.isArray(o.gallery) && o.gallery.length) || o.logo || (o.links && Object.keys(o.links).length)));
export const RICH_CSS = CSS;
