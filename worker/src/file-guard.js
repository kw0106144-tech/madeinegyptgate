/* file-guard.js — ONE checker for every file a visitor, a member or an e-mail hands the platform (owner 2026-12-03: «عايز تخلي
   المساعدين يبقي عندهم فحص لل spam او ال hack لان ممكن حد يبعتلهم لينك او صوره فيها فيروس او هاك او يتبعت ليهم ايميل بنفس الموضوع»).
   The SAME file in the six platforms (Made in Egypt Gate worker/src/file-guard.js; the Gulf platforms functions/_lib/file-guard.js and
   worker-inbox/src/file-guard.js): no import, no dependency, no external scanner, no key. Pure byte rules:
   - the TYPE comes from the bytes only (sniff), never from the name or the client's Content-Type; a declared type must match it;
   - allowed at all: JPEG, PNG, WebP, GIF and PDF — each caller passes its own shorter list (chat photos: JPEG / PNG / WebP …);
   - refused whatever the caller allows: SVG, HTML, XML, scripts («#!», «<?php», «<script»), executables (MZ / PE, ELF, Mach-O, Java
     class, WebAssembly, Windows shortcut), archives (zip, rar, 7z, gz, bz2, xz, cab, tar, ISO), Office files (OLE and OOXML: macros
     travel in them) and RTF;
   - hidden code (hiddenCode): an image or PDF that also carries «<script», «<?php», «<html», «<iframe», «javascript:» … or an embedded
     program / archive (an MZ header whose PE pointer is valid, an ELF header, a zip / rar / 7z signature) — a polyglot;
   - a PDF with active content (pdfProblem): /JavaScript, /JS, /Launch, /EmbeddedFile(s), /AA, /XFA, /RichMedia, /SubmitForm,
     /ImportData, /GoToE, /OpenAction with a script — also when the name is hex-escaped («/J#61vaScript») or hidden in a compressed object
     stream (/ObjStm, inflated up to LIMITS.inflate); a protected PDF (/Encrypt) whose objects cannot be read is refused;
   - a file NAME (nameProblem): control or bidi-override characters, a double extension («x.jpg.exe», «x.pdf.html»), a dangerous last
     extension, a space or dots before the extension, more than 200 characters;
   - too large (the caller's limit) or empty.
   Every refusal → {ok: false, status, code, why, error: "عربي / English"}; nothing about the person is logged (logRefusal: the place
   and the reason word only). A stored file gets a server-chosen name and the sniffed type: servedHeaders() gives nosniff, a
   Content-Disposition and a sandboxing CSP for every answer that serves one.
   attachmentRisk() applies the same rules to e-mail attachments (name, declared type and — when the bytes are there — the content:
   a program behind a «.pdf», an encrypted archive, an Office file with macros, a PDF with a script). */

export const TYPES = Object.freeze({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf" });
export const IMAGES = Object.freeze(["image/jpeg", "image/png", "image/webp"]);
export const LIMITS = Object.freeze({ name: 200, window: 65536, inflate: 4 * 1048576, streams: 64 });
const LABEL = { "image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WebP", "image/gif": "GIF", "application/pdf": "PDF" };

/* ---------- the real type ---------- */
const at = (b, i, sig) => { if (i + sig.length > b.length) return false; for (let j = 0; j < sig.length; j++) if (b[i + j] !== sig[j]) return false; return true; };
const ascii = (b, from, to) => { let s = ""; const e = Math.min(b.length, to); for (let i = Math.max(0, from); i < e; i++) s += String.fromCharCode(b[i]); return s; };
const u32le = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)) + b[i + 3] * 16777216;
/* → a MIME type of TYPES, or a danger kind (exe, script, html, svg, xml, zip, rar, 7z, gz, bz2, xz, cab, tar, iso, office, rtf, lnk), or "" */
export function sniff(input) {
  const b = toU8(input);
  if (!b.length) return "";
  if (at(b, 0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (at(b, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (at(b, 0, [0x52, 0x49, 0x46, 0x46]) && at(b, 8, [0x57, 0x45, 0x42, 0x50])) return "image/webp";
  if (at(b, 0, [0x47, 0x49, 0x46, 0x38]) && (b[4] === 0x37 || b[4] === 0x39) && b[5] === 0x61) return "image/gif";
  if (at(b, 0, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";                         // %PDF-
  if (at(b, 0, [0x4d, 0x5a])) return "exe";                                                       // MZ (Windows / DOS)
  if (at(b, 0, [0x7f, 0x45, 0x4c, 0x46])) return "exe";                                           // ELF
  for (const s of [[0xfe, 0xed, 0xfa, 0xce], [0xfe, 0xed, 0xfa, 0xcf], [0xce, 0xfa, 0xed, 0xfe], [0xcf, 0xfa, 0xed, 0xfe], [0xca, 0xfe, 0xba, 0xbe]]) if (at(b, 0, s)) return "exe"; // Mach-O, fat, Java class
  if (at(b, 0, [0x00, 0x61, 0x73, 0x6d])) return "exe";                                           // WebAssembly
  if (at(b, 0, [0x4c, 0x00, 0x00, 0x00, 0x01, 0x14, 0x02, 0x00])) return "lnk";                   // Windows shortcut
  if (at(b, 0, [0x50, 0x4b, 0x03, 0x04]) || at(b, 0, [0x50, 0x4b, 0x05, 0x06]) || at(b, 0, [0x50, 0x4b, 0x07, 0x08])) return zipKind(b);
  if (at(b, 0, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07])) return "rar";
  if (at(b, 0, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return "7z";
  if (at(b, 0, [0x1f, 0x8b])) return "gz";
  if (at(b, 0, [0x42, 0x5a, 0x68])) return "bz2";
  if (at(b, 0, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])) return "xz";
  if (at(b, 0, [0x4d, 0x53, 0x43, 0x46])) return "cab";
  if (at(b, 0, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return "office";                // OLE: .doc / .xls / .ppt / .msi
  if (at(b, 0, [0x7b, 0x5c, 0x72, 0x74, 0x66])) return "rtf";                                     // {\rtf
  if (b.length > 262 && ascii(b, 257, 262) === "ustar") return "tar";
  if (b.length > 0x8006 && ascii(b, 0x8001, 0x8006) === "CD001") return "iso";
  return textKind(b);
}
/* a zip: an Office document (OOXML), a Java / Android package or a plain archive — all refused as uploads */
function zipKind(b) { const head = ascii(b, 0, Math.min(b.length, 4096)); return /\[Content_Types\]\.xml|word\/|xl\/|ppt\//.test(head) ? "office" : "zip"; }
/* text at the start (after a BOM and white space): markup and scripts */
function textKind(b) {
  let i = 0;
  if (at(b, 0, [0xef, 0xbb, 0xbf])) i = 3; else if (at(b, 0, [0xff, 0xfe]) || at(b, 0, [0xfe, 0xff])) return "script"; // UTF-16 text: never an image
  while (i < b.length && i < 2048 && (b[i] === 0x20 || b[i] === 0x09 || b[i] === 0x0a || b[i] === 0x0d)) i++;
  const head = ascii(b, i, i + 1024).toLowerCase();
  if (head.startsWith("#!") || head.startsWith("<?php") || head.startsWith("<%") || head.startsWith("<script")) return "script";
  if (/^<\?xml[\s\S]{0,600}<svg\b/.test(head) || head.startsWith("<svg")) return "svg";
  if (/^<(?:!doctype\s+html|html|head|body|iframe|meta|a|div|form|img|object|embed)\b/.test(head)) return "html";
  if (head.startsWith("<?xml") || head.startsWith("<!doctype") || head.startsWith("<!--")) return /<svg\b/.test(head) ? "svg" : /<html\b/.test(head) ? "html" : "xml";
  if (/^(?:@echo|rem |set |powershell|function |var |const |let |import |dim |sub |on error|cmd(?:\.exe)? |#include|\$[a-z_]+\s*=)/.test(head)) return "script";
  return "";
}
export const DANGER_KINDS = Object.freeze(["exe", "script", "html", "svg", "xml", "zip", "rar", "7z", "gz", "bz2", "xz", "cab", "tar", "iso", "office", "rtf", "lnk"]);
export const isDanger = kind => DANGER_KINDS.includes(kind);

/* ---------- hidden code (polyglots) ---------- */
/* markers long enough never to occur by chance in compressed image data: searched in the whole file */
const LONG_MARK = /<script|<\?php|<iframe|<object\b|<embed\b|javascript:|vbscript:|<html[\s>]|<!doctype html|eval\s*\(|document\.(?:write|cookie)|window\.location|<%@|<\?=/i;
/* short markers: only in the first and last bytes (where a payload hides in front of or behind the picture) */
const SHORT_MARK = /<svg[\s>]|<body[\s>]|<form[\s>]|<img[\s>][^>]{0,80}on[a-z]+\s*=|onload\s*=|onerror\s*=/i;
const latin1 = (b, from, to) => { const e = Math.min(b.length, to), parts = []; for (let i = Math.max(0, from); i < e; i += 32768) parts.push(String.fromCharCode.apply(null, b.subarray(i, Math.min(e, i + 32768)))); return parts.join(""); };
function findSig(b, sig, from = 0, to = b.length) {
  const e = Math.min(b.length, to) - sig.length;
  for (let i = Math.max(0, from); i <= e; i++) { if (b[i] !== sig[0]) continue; let k = 1; while (k < sig.length && b[i + k] === sig[k]) k++; if (k === sig.length) return i; }
  return -1;
}
/* an MZ header whose e_lfanew points at «PE\0\0» = a real Windows program inside the file */
function embeddedPE(b) {
  for (let i = findSig(b, [0x4d, 0x5a], 1); i >= 0; i = findSig(b, [0x4d, 0x5a], i + 1)) {
    if (i + 0x40 > b.length) break;
    const off = u32le(b, i + 0x3c);
    if (off >= 0x40 && off < 0x10000 && at(b, i + off, [0x50, 0x45, 0x00, 0x00])) return true;
  }
  return false;
}
/* → "" or the reason word (hidden_script, hidden_program, hidden_archive) for a file whose own type is an image or a PDF */
export function hiddenCode(input, mime = "") {
  const b = toU8(input), n = b.length, W = LIMITS.window;
  if (!n) return "";
  const pdf = mime === "application/pdf";
  const whole = latin1(b, 0, n);
  if (!pdf && LONG_MARK.test(whole)) return "hidden_script";
  if (pdf && /<script|<\?php|<html[\s>]|<!doctype html/i.test(whole)) return "hidden_script";   // a PDF may say «javascript:» in a URI action: pdfProblem judges those
  if (!pdf && (SHORT_MARK.test(whole.slice(0, 4096)) || SHORT_MARK.test(whole.slice(Math.max(0, n - 4096))))) return "hidden_script";
  if (embeddedPE(b)) return "hidden_program";
  const elf = findSig(b, [0x7f, 0x45, 0x4c, 0x46], 1);
  if (elf >= 0 && (b[elf + 4] === 1 || b[elf + 4] === 2) && (b[elf + 5] === 1 || b[elf + 5] === 2) && b[elf + 6] === 1) return "hidden_program";
  if (findSig(b, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07], 1) >= 0 || findSig(b, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c], 1) >= 0) return "hidden_archive";
  if (findSig(b, [0x50, 0x4b, 0x05, 0x06], Math.max(1, n - W - 22)) >= 0 && findSig(b, [0x50, 0x4b, 0x03, 0x04], 1) >= 0) return "hidden_archive"; // a zip behind the picture (GIFAR & co.)
  return "";
}

/* ---------- PDF active content ---------- */
const PDF_BAD = new Set(["javascript", "js", "launch", "embeddedfile", "embeddedfiles", "aa", "xfa", "richmedia", "submitform", "importdata", "gotoe", "sound", "movie"]);
/* every /Name of a PDF text, hex escapes decoded («/J#61vaScript» = /JavaScript) */
function pdfNames(s) {
  const out = new Set(), rx = /\/((?:[A-Za-z0-9_.+\-]|#[0-9A-Fa-f]{2}){1,64})/g; let m;
  while ((m = rx.exec(s))) out.add(m[1].replace(/#([0-9A-Fa-f]{2})/g, (x, h) => String.fromCharCode(parseInt(h, 16))).toLowerCase());
  return out;
}
const pdfTextProblem = s => {
  const names = pdfNames(s);
  for (const n of names) if (PDF_BAD.has(n)) return "pdf_active";
  if (names.has("openaction") && /\/OpenAction[\s\S]{0,400}?(?:\/S\s*\/(?:JavaScript|Launch)|\/JS\b)/i.test(s)) return "pdf_active";
  if (/\/URI\s*\(\s*(?:javascript|vbscript|data|file):/i.test(s)) return "pdf_active";
  return "";
};
async function inflate(bytes, cap) {
  if (typeof DecompressionStream !== "function") return null;
  try {
    const rd = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate")).getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > cap) { try { await rd.cancel(); } catch (e) { /* gone */ } return null; } parts.push(value); }
    const o = new Uint8Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o;
  } catch (e) { return null; }
}
/* → "" | pdf_active | pdf_encrypted | pdf_corrupt. Synchronous rules first; then the compressed object streams (where a dictionary can
   hide an action) are inflated and read the same way. `deep: false` skips the inflation (an e-mail attachment, judged by its name and
   plain dictionaries only). */
export async function pdfProblem(input, { deep = true } = {}) {
  const b = toU8(input);
  if (!at(b, 0, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf_corrupt";
  const s = latin1(b, 0, b.length);
  const p = pdfTextProblem(s); if (p) return p;
  const objStm = /\/Type\s*\/ObjStm\b/.test(s);
  if (/\/Encrypt\b/.test(s) && objStm) return "pdf_encrypted";                                   // the objects that would show an action cannot be read
  if (!deep || !objStm) return "";
  const rx = /\/Type\s*\/ObjStm\b/g; let m, used = 0, k = 0;
  while ((m = rx.exec(s)) && k++ < LIMITS.streams) {
    const o = s.lastIndexOf("obj", m.index), kw = s.indexOf("stream", m.index);
    if (o < 0 || kw < 0) return "pdf_corrupt";
    const dict = s.slice(o, kw), lm = dict.match(/\/Length\s+(\d{1,9})(?!\s+\d+\s+R)/);
    let start = kw + 6; if (s[start] === "\r") start++; if (s[start] === "\n") start++;
    const end = lm ? start + Number(lm[1]) : s.indexOf("endstream", start);
    if (end <= start || end > b.length) return "pdf_corrupt";
    if (!/\/FlateDecode\b/.test(dict)) { if (/\/Filter\b/.test(dict)) return "pdf_encrypted"; const q = pdfTextProblem(s.slice(start, end)); if (q) return q; continue; }
    if (used >= LIMITS.inflate) return "pdf_encrypted";
    const out = await inflate(b.subarray(start, end), LIMITS.inflate - used);
    if (!out) return "pdf_encrypted";                                                            // could not be read: not checked = not accepted
    used += out.length;
    const q = pdfTextProblem(latin1(out, 0, out.length)); if (q) return q;
  }
  return "";
}

/* ---------- names ---------- */
const CTRL_RX = /[\u0000-\u001f\u007f-\u009f؜​-‏‪-‮⁠-⁩﻿]/;
export const DANGER_EXT = /\.(exe|scr|com|pif|bat|cmd|vbs|vbe|js|jse|mjs|cjs|wsf|wsh|hta|html?|shtml|xhtml|mht|mhtml|svgz?|xml|xsl|msi|msp|mst|jar|class|ps1|psm1|psd1|sh|bash|zsh|py|pl|rb|php\d?|phtml|asp|aspx|jsp|cgi|lnk|url|scf|iso|img|vhdx?|reg|cpl|dll|sys|drv|ocx|apk|xapk|aab|appx|msix|ipa|dmg|pkg|app|deb|rpm|docm|dotm|xlsm|xltm|xlam|xlsb|pptm|potm|ppam|ppsm|sldm|chm|hlp|gadget|inf|ins|isp|job|ws|application|settingcontent-ms|library-ms|search-ms|appref-ms|elf|bin|run|wasm|swf)$/i;
export const ARCHIVE_EXT = /\.(zip|zipx|rar|7z|gz|tgz|tar|cab|ace|arj|xz|txz|bz2|tbz2?|z|lz|lzh|lzma|zst|uue|r\d\d)$/i;
const DOC_EXT = /\.(pdf|docx?|xlsx?|pptx?|rtf|txt|csv|odt|ods|jpe?g|png|gif|webp|bmp|tiff?|heic|mp3|mp4|mov|wav|zip|rar)\.(?!(?:jpe?g|png|gif|webp|pdf)$)[a-z0-9-]{1,12}$/i;
/* → "" | bad_name */
export function nameProblem(name) {
  const raw = String(name == null ? "" : name);
  if (!raw) return "";
  if (CTRL_RX.test(raw) || raw.length > LIMITS.name) return "bad_name";
  const n = raw.normalize("NFKC").trim().toLowerCase();
  if (/[\\/]/.test(n) || /\s\.[a-z0-9]{1,6}$/.test(n) || /\.{2,}[a-z0-9]{1,6}$/.test(n) || /[.\s]$/.test(raw)) return "bad_name";
  if (DOC_EXT.test(n) || DANGER_EXT.test(n)) return "bad_name";
  return "";
}
/* the name the platform stores and serves a file under: its own id + the extension of the sniffed type (never the sender's name) */
export const storedName = (id, mime) => String(id || "file").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64) + "." + (TYPES[mime] || "bin");
/* the headers of an answer that serves a stored file (never rendered as a page, never sniffed into another type) */
export function servedHeaders(mime, { filename = "", download = false } = {}) {
  const t = TYPES[mime] ? mime : "application/octet-stream", f = String(filename || "").replace(/[^A-Za-z0-9._-]/g, "").slice(0, 80);
  return { "Content-Type": t, "X-Content-Type-Options": "nosniff", "Content-Disposition": (download || !TYPES[mime] ? "attachment" : "inline") + (f ? `; filename="${f}"` : ""),
    "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox", "Cross-Origin-Resource-Policy": "same-site" };
}

/* ---------- the messages (Arabic / English) ---------- */
export const GUARD_AR = {
  too_large: "الملف أكبر من الحد المسموح", empty: "الملف فارغ", bad_name: "اسم الملف غير مقبول (امتداد مزدوج أو رموز مخفية) — غيّر الاسم وأعد المحاولة",
  dangerous_type: "هذا النوع من الملفات غير مسموح لأسباب أمنية (برامج أو سكربتات أو صفحات ويب أو SVG أو ملفات مضغوطة أو ملفات أوفيس)",
  unknown_type: "نوع الملف غير معروف", type_not_allowed: "نوع الملف غير مسموح هنا", type_mismatch: "نوع الملف لا يطابق محتواه",
  hidden_script: "الملف يحتوي على شيفرة مخفية ولا يمكن قبوله", hidden_program: "الملف يحتوي على برنامج مخفي ولا يمكن قبوله", hidden_archive: "الملف يحتوي على ملف مضغوط مخفي ولا يمكن قبوله",
  pdf_active: "ملف PDF يحتوي على سكربت أو إجراء تلقائي أو ملف مضمَّن ولا يمكن قبوله — أرسل صورة أو PDF عاديًا",
  pdf_encrypted: "ملف PDF محمي أو لا يمكن فحصه — أرسل صورة أو PDF غير محمي", pdf_corrupt: "ملف PDF غير سليم",
};
export const GUARD_EN = {
  too_large: "the file is larger than the limit", empty: "the file is empty", bad_name: "the file name is not accepted (a double extension or hidden characters) — rename it and try again",
  dangerous_type: "this kind of file is not allowed for security reasons (programs, scripts, web pages, SVG, archives or Office files)",
  unknown_type: "unknown file type", type_not_allowed: "this file type is not allowed here", type_mismatch: "the file type does not match its content",
  hidden_script: "the file contains hidden code and cannot be accepted", hidden_program: "the file contains a hidden program and cannot be accepted", hidden_archive: "the file contains a hidden archive and cannot be accepted",
  pdf_active: "the PDF contains a script, an automatic action or an embedded file and cannot be accepted — send a photo or a plain PDF",
  pdf_encrypted: "the PDF is protected or cannot be checked — send a photo or an unprotected PDF", pdf_corrupt: "the PDF is not valid",
};
const STATUS = { too_large: 413, empty: 422, bad_name: 422, dangerous_type: 415, unknown_type: 415, type_not_allowed: 415, type_mismatch: 415 };
export const allowedLine = allow => { const l = allow.map(m => LABEL[m] || m); return { ar: "المسموح: " + l.join(" أو "), en: "allowed: " + l.join(", ") }; };
export function guardMessage(code, allow) {
  let ar = GUARD_AR[code] || GUARD_AR.unknown_type, en = GUARD_EN[code] || GUARD_EN.unknown_type;
  if (allow && (code === "unknown_type" || code === "type_not_allowed" || code === "dangerous_type" || code === "type_mismatch")) { const a = allowedLine(allow); ar += " — " + a.ar; en += " — " + a.en; }
  return ar + " / " + en.charAt(0).toUpperCase() + en.slice(1);
}
const refuse = (code, why, allow, extra) => ({ ok: false, status: STATUS[code] || 422, code, why: why || code, error: guardMessage(code, allow), ...(extra || {}) });

/* ---------- the whole check ----------
   checkFile(bytes, {allow: [MIME…] (default IMAGES), max (bytes), name, declared}) → {ok: true, mime, ext} | {ok: false, status, code, why, error}
   code: too_large · empty · bad_name · dangerous_type · unknown_type · type_not_allowed · type_mismatch · hidden_script · hidden_program ·
   hidden_archive · pdf_active · pdf_encrypted · pdf_corrupt */
export async function checkFile(input, { allow = IMAGES, max = 0, name = "", declared = "" } = {}) {
  const b = toU8(input), ok = allow.filter(m => TYPES[m]);
  if (max && b.length > max) return refuse("too_large", "too_large", null, { limit: max });
  if (!b.length) return refuse("empty");
  const np = nameProblem(name); if (np) return refuse(np);
  const kind = sniff(b);
  if (isDanger(kind)) return refuse("dangerous_type", kind, ok);
  if (!TYPES[kind]) return refuse("unknown_type", "unknown", ok);
  if (!ok.includes(kind)) return refuse("type_not_allowed", kind, ok);
  const d = String(declared || "").split(";")[0].trim().toLowerCase().replace("image/jpg", "image/jpeg");
  if (d && d !== "application/octet-stream" && d !== kind) return refuse("type_mismatch", "type_mismatch", ok);
  const h = hiddenCode(b, kind); if (h) return refuse(h);
  if (kind === "application/pdf") { const p = await pdfProblem(b); if (p) return refuse(p); }
  return { ok: true, mime: kind, ext: TYPES[kind] };
}
/* one line per refusal: where and why — never a name, an address or the bytes */
export function logRefusal(where, r) { try { console.warn("file-guard", String(where || "-").slice(0, 40), (r && r.code) || "refused", (r && r.why) || ""); } catch (e) { /* never fails */ } }

/* ---------- e-mail attachments ----------
   atts = [{filename, mimeType, disposition, content?}] (postal-mime's shape; content = ArrayBuffer | Uint8Array | base64 string, optional)
   → "" or the reason: dangerous_attachment (a program / script / web page / macro file / disk image by name, type or content; a double
   extension, a hidden character in the name; a content that is not what the name says), encrypted_archive, archive (any other archive:
   the caller decides — the mailbox lets a registered member send one), pdf_active. */
const BAD_MIME = /^(text\/html|application\/(?:x-msdownload|x-dosexec|x-msdos-program|x-executable|x-mach-binary|x-elf|java-archive|x-java-archive|vnd\.android\.package-archive|javascript|x-javascript|ecmascript|hta|x-sh|x-csh|x-bat|x-msi|x-ms-shortcut|x-iso9660-image|vnd\.ms-htmlhelp|vnd\.ms-office\.(?:vbaproject|macroenabled)|vnd\.ms-(?:word|excel|powerpoint)\.[a-z.]*macroenabled[a-z.0-9]*|x-shockwave-flash|xhtml\+xml)|image\/svg\+xml|text\/(?:javascript|x-sh|x-python|x-perl|vbscript|x-component)|application\/x-(?:python|perl|ruby|php|httpd-php))\b/i;
const OFFICE_EXT = /\.(docx|xlsx|pptx|odt|ods|odp|doc|xls|ppt)$/i;
function zipEncrypted(b) {                                                                       // general-purpose bit 0 of any local header / central entry
  for (let i = findSig(b, [0x50, 0x4b, 0x03, 0x04]); i >= 0 && i + 8 < b.length; i = findSig(b, [0x50, 0x4b, 0x03, 0x04], i + 4)) if (b[i + 6] & 1) return true;
  for (let i = findSig(b, [0x50, 0x4b, 0x01, 0x02]); i >= 0 && i + 10 < b.length; i = findSig(b, [0x50, 0x4b, 0x01, 0x02], i + 4)) if (b[i + 8] & 1) return true;
  return false;
}
const hasMacros = b => { const s = latin1(b, 0, b.length); return /vbaProject\.bin|vbaData\.xml|_VBA_PROJECT|\bMacros\b|V\0B\0A\0|_\0V\0B\0A\0_\0P\0R\0O\0J\0E\0C\0T/.test(s); };
export function attachmentRisk(atts, { deep = true } = {}) {
  let archive = "";
  for (const a of Array.isArray(atts) ? atts : []) {
    if (!a) continue;
    const raw = String(a.filename || ""), name = raw.normalize("NFKC").trim().toLowerCase(), mime = String(a.mimeType || "").toLowerCase();
    const named = !!raw || String(a.disposition || "").toLowerCase() === "attachment";
    if (raw && (CTRL_RX.test(raw) || raw.length > LIMITS.name)) return "dangerous_attachment";
    if (name && (DANGER_EXT.test(name) || DOC_EXT.test(name) || /\s\.[a-z0-9]{1,6}$/.test(name) || /\.{2,}[a-z0-9]{1,6}$/.test(name))) return "dangerous_attachment";
    if (named && BAD_MIME.test(mime)) return "dangerous_attachment";
    if (name && ARCHIVE_EXT.test(name)) archive = "archive";
    const b = deep && a.content != null ? toU8(a.content) : null;
    if (!b || !b.length) continue;
    const k = sniff(b);
    if (k === "exe" || k === "script" || k === "lnk" || k === "iso" || k === "svg" || (k === "html" && named)) return "dangerous_attachment";
    if (TYPES[k] && hiddenCode(b, k)) return "dangerous_attachment";
    if (k === "application/pdf" && pdfTextProblem(latin1(b, 0, b.length))) return "pdf_active";
    if (k === "zip" || k === "office") { if (zipEncrypted(b)) return "encrypted_archive"; if (hasMacros(b)) return "dangerous_attachment"; if (k === "zip" && !OFFICE_EXT.test(name)) archive = "archive"; }
    else if (k === "rar" || k === "7z" || k === "gz" || k === "bz2" || k === "xz" || k === "cab" || k === "tar") archive = "archive";
    if (k === "rtf" && /\\object|\\objdata|\\objupdate/i.test(latin1(b, 0, b.length))) return "dangerous_attachment";
    if (/\.(pdf|jpe?g|png|gif|webp)$/.test(name) && k && !TYPES[k]) return "dangerous_attachment";    // «invoice.pdf» that is really a program / archive / page
  }
  return archive;
}

/* ---------- bytes ---------- */
export function toU8(v) {
  if (v == null) return new Uint8Array(0);
  if (v instanceof Uint8Array) return v;
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  if (Array.isArray(v)) return Uint8Array.from(v);
  if (typeof v === "string") { try { const s = atob(v.replace(/^data:[^,]*,/, "").replace(/\s+/g, "")), o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; } catch (e) { return new Uint8Array(0); } }
  return new Uint8Array(0);
}
