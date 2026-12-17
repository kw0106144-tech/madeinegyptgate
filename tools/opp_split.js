/* Members-only opportunities (owner decision 2026-11-28): the split of the public data files.
   Tenders, RFQs, project news, procurement news, contract awards and contractor material requests are FOR MEMBERS: a visitor sees the
   lists with their titles (sector, governorate, country, dates, status); the details (issuing / awarding entity, winner, source link,
   documents, value, bond, description, the issuer's procurement address, contractor / owner / consultant) are read only from the Worker
   (GET /api/me/opps, worker/src/opp-lock.js) by a signed-in member whose plan covers them.

   The repository keeps the FULL records (tools/daily_media/merge.py and the Control Center keep writing them as before). This module
   makes the split at build time:
     - the site build (site.py) writes the REDACTED copies of the data files into <out>/data/ (real files instead of the symlinks into
       the repository), so the published /data/*.js files carry the teaser fields only;
     - worker/build-items.js puts the locked fields into worker/src/items.json `L` (bundled into the Worker's code, never served as a
       file), in the same shape the browser patches back (data/opp-full.js).
   Keys (the browser computes the same ones, data/opp-full.js): t = MIGTEND «ref|title» (+ «#n» for the n-th repeat), q = MIGRFQ no,
   rt = REAL.tenders id (else title), ri = REAL.tenders_intl «ref|title», ra = REAL.awards «title|date», rn = procurement news
   «title|date», p = MIG.PROJECTS_REAL id, l = MIG.LEADS id; en = the English of the locked texts, removed from the public dictionaries.
   Node, no dependencies. CLI: node tools/opp_split.js --data <dir> --out <dir>  (writes the redacted files, prints a JSON summary)
                              node tools/opp_split.js --data <dir> --locked <file.json>
                              node tools/opp_split.js --data <dir> --sources <file.json>  (the tenders' / awards' source links: tenderSources) */
"use strict";
const fs = require("fs"), path = require("path");

/* the files with locked fields (everything else under data/ is published as it is) */
const FILES = ["oldtend.js", "oldrfq.js", "real.js", "projects.js"];
/* MIGTEND: 4 entity, 7 booklet, 8 bond, 11 source url, 14 description, 15 the issuer's procurement address */
const TEND_LOCK = [4, 7, 8, 11, 14, 15];
/* MIGRFQ: 3 details, 4 delivery, 5 quantity, 10 English details (8 = the platform's own page, kept) */
const RFQ_LOCK = [3, 4, 5, 10];
const RT_LOCK = ["entity_ar", "entity_en", "bid_bond_egp", "bid_bond_note", "booklet_price_egp", "source_url", "detail_url", "via", "estimated_value_sar", "estimated_value", "estimated_value_egp", "currency",
  "details_ar", "details_en", "description_ar", "description_en", "contacts"];
const RI_LOCK = ["entity_ar", "entity_en", "estimated_value", "currency", "source_name", "source_url", "detail_url", "details_ar", "details_en", "description_ar", "description_en"];
/* an award's winner, awarding entity, values (EGP / USD / EUR / its own currency: value_million + currency), source and reference
   (tools/daily_media/merge.py 2026-11-28); kept: title, market, kind, sector, country, governorate, city, date */
const RA_LOCK_RX = /^(winner_|awarding_entity|value_|source_|entity_|details_|amount|currency$|ref$|detail_url$)/;
const RN_LOCK = ["summary_ar", "summary_en", "url", "source_name", "image_url", "image_file"];
/* MIG.PROJECTS_REAL: 6 value, 7 owner, 8 contractor, 9 consultant, 12 progress %, 13 packages, 14 updates (the project news: the dates
   stay, the text is locked), 15 source url, 17 the official contacts of the project's owner / main company (owner decision 2026-12-05:
   a switchboard / hotline number and a generic mailbox on the company's own domain, with the official https page they were read from
   and the day checked — FOR PAYING MEMBERS ONLY; tools/project_contacts.py checks them). Kept: 0 id, 1 name, 2 governorate, 3 location,
   4 sector, 5 stage, 10 start, 11 end, 16 photo. A row with contacts keeps an EMPTY element 17 in the public copy (the page then shows
   the members-only lock; data/opp-full.js fills it for a member); a row without them stays 17 long (nothing to unlock). */
const PROJ_BLANK = { 6: null, 7: "", 8: "", 9: "", 12: null, 13: [], 15: "" };
const PROJ_CONTACTS = 17;
const hasContacts = p => Array.isArray(p[PROJ_CONTACTS]) && p[PROJ_CONTACTS].length > 0;
/* MIG.LEADS: 5 quantity, 6 unit, 8 deadline days, 9 budget, 10 notes, 11 source url (2 the contractor, 4 the title: the list's teaser) */
const LEAD_LOCK = [5, 6, 8, 9, 10, 11];
const PROCUREMENT = "أخبار المشتريات";
/* THE SOURCE OF A TENDER IS FOR NOBODY (owner decision 2026-12-17: «ما فيش مصادر بتتحط لاي حد، لا العملاء ولا الزوار ولا لاي حد»):
   the source of every tender — government, semi-government, private, local and international — and of every contract award (a tender's
   result) never reaches a visitor, a member or the team's public pages: no source name, no source / notice / detail link, no «via». The
   repository keeps them (tools/daily_media/merge.py writes them, the data team reads them here); the split leaves them out of the public
   copy AND out of the members' locked map L (the Worker re-checks every answer: worker/src/opp-lock.js). Every other detail stays.
   The ONE exception: an RFQ keeps its source exactly as before — MIGRFQ rows, and a REAL.tenders / tenders_intl row whose category is
   «rfq» (its source fields stay in L, marked _rfq: 1 for the server's own check). */
const RT_SRC = ["source_url", "detail_url", "via", "source_name"];
const RI_SRC = ["source_name", "source_url", "detail_url", "via"];
const RA_SRC_RX = /^(source_|detail_url$|via$)/;
const TEND_SRC_COL = 11;
const isRfq = r => !!r && typeof r === "object" && s(r.category).toLowerCase() === "rfq";
/* a tender's contacts (owner 2026-12-16, members only) keep their phones / e-mails / address, never the notice they were read from */
const contactsNoSource = v => (Array.isArray(v) ? v.map(c => { if (!c || typeof c !== "object") return c; const o = {}; for (const k of Object.keys(c)) if (!RA_SRC_RX.test(k)) o[k] = c[k]; return o; }) : v);

const s = v => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
const tendKey = (t, seen) => { const k = s(t[0]) + "|" + s(t[3]), n = (seen[k] = (seen[k] || 0) + 1); return n > 1 ? k + "#" + n : k; };
const rtKey = r => s(r.id) || s(r.title_ar);
const riKey = r => s(r.ref) + "|" + s(r.title_ar);
const raKey = r => s(r.title_ar) + "|" + s(r.date);
const isProc = n => n && s(n.category_ar) === PROCUREMENT;

/* the JSON value that starts at text[i] ('[' or '{'): its end index (exclusive), strings and escapes respected */
function jsonEnd(text, i) {
  let depth = 0, str = false;
  for (let k = i; k < text.length; k++) {
    const ch = text[k];
    if (str) { if (ch === "\\") k++; else if (ch === '"') str = false; continue; }
    if (ch === '"') str = true;
    else if (ch === "[" || ch === "{") depth++;
    else if (ch === "]" || ch === "}") { depth--; if (!depth) return k + 1; }
  }
  return -1;
}
/* replace the JSON value assigned by `lhs` («window.MIGTEND=», «MIG.PROJECTS_REAL =», «var A =») — fn(value) returns the new value;
   a missing assignment leaves the text as it is (returns found: false) */
function editJson(text, lhs, fn) {
  const rx = new RegExp("(^|[\\n;{(]\\s*)" + lhs.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s*=\s*$/, "\\s*=\\s*"), "m"), m = rx.exec(text);
  if (!m) return { text, found: false };
  const start = m.index + m[0].length, end = jsonEnd(text, start);
  if (end < 0) throw new Error("opp_split: unterminated JSON after " + lhs);
  const v = JSON.parse(text.slice(start, end)), nv = fn(v);
  return { text: text.slice(0, start) + JSON.stringify(nv) + text.slice(end), found: true };
}
function readJson(text, lhs) { let out; editJson(text, lhs, v => { out = v; return v; }); return out; }

/* the English twins of the locked Arabic texts leave the public dictionaries too (REAL_EN, MIGPROJ_EN, oldtend.js A):
   exact key, or the key with its digit runs as {n} (data/i18n.js) */
const nKey = t => s(t).replace(/[0-9٠-٩][0-9٠-٩.,٫٬]*/g, "{n}");
function pruneDict(d, locked, en) {
  if (!d || typeof d !== "object") return d;
  const out = {};
  for (const k of Object.keys(d)) { const kk = s(k); if (locked.has(kk) || locked.has(nKey(kk))) en[k] = d[k]; else out[k] = d[k]; }
  return out;
}

/* texts: {name: file text} for FILES (a missing file is skipped) → {files: {name: redacted text}, locked: {...}, counts} */
function split(texts) {
  const L = { t: {}, q: {}, rt: {}, ri: {}, ra: {}, rn: {}, p: {}, l: {}, en: {} }, lockedText = new Set(), files = {}, counts = {};
  const keep = v => { const t = s(v); if (t.length > 1) { lockedText.add(t); lockedText.add(nKey(t)); } };
  /* 1. collect + redact (the dictionaries are pruned in step 2, once every locked text is known) */
  let tx = texts["oldtend.js"];
  if (tx != null) {
    const seen = {};
    tx = editJson(tx, "window.MIGTEND=", rows => rows.map(t => {
      if (!Array.isArray(t)) return t;
      const k = tendKey(t, seen), v = TEND_LOCK.map(i => (t[i] == null || i === TEND_SRC_COL ? "" : t[i]));   /* the source: for nobody */
      if (v.some(x => x !== "" && x != null)) L.t[k] = v;
      TEND_LOCK.forEach(i => { if (i === 4 || i === 14 || i === 15) keep(t[i]); if (i < t.length) t[i] = ""; });
      return t;
    })).text;
    files["oldtend.js"] = tx; counts.t = Object.keys(L.t).length;
  }
  tx = texts["oldrfq.js"];
  if (tx != null) {
    tx = editJson(tx, "window.MIGRFQ=", rows => rows.map(q => {
      if (!Array.isArray(q)) return q;
      const v = RFQ_LOCK.map(i => (q[i] == null ? "" : q[i]));
      if (v.some(x => x !== "")) L.q[s(q[0])] = v;
      RFQ_LOCK.forEach(i => { keep(q[i]); if (i < q.length) q[i] = ""; });
      return q;
    })).text;
    files["oldrfq.js"] = tx; counts.q = Object.keys(L.q).length;
  }
  tx = texts["real.js"];
  if (tx != null) {
    tx = editJson(tx, "window.REAL=", R => {
      /* drop(k, r): a field that goes NOWHERE (neither the public copy nor L): the source of a tender / award (2026-12-17) */
      const cut = (list, key, test, bucket, drop) => (list || []).map(r => {
        if (!r || typeof r !== "object") return r;
        const o = {}, rest = {};
        for (const k of Object.keys(r)) {
          if (drop && drop(k, r)) continue;
          if (test(k)) { o[k] = k === "contacts" ? contactsNoSource(r[k]) : r[k]; if (typeof r[k] === "string") keep(r[k]); } else rest[k] = r[k];
        }
        if (Object.keys(o).length) { if (drop && isRfq(r)) o._rfq = 1; bucket[key(r)] = o; }
        return rest;
      });
      R.tenders = cut(R.tenders, rtKey, k => RT_LOCK.includes(k), L.rt, (k, r) => RT_SRC.includes(k) && !isRfq(r));
      R.tenders_intl = cut(R.tenders_intl, riKey, k => RI_LOCK.includes(k), L.ri, (k, r) => RI_SRC.includes(k) && !isRfq(r));
      /* the market / country of each international tender is public (the list shows it): kept beside the locked fields for the server's
         plan check (opp-lock.js) */
      for (const r of R.tenders_intl || []) if (r && L.ri[riKey(r)]) Object.assign(L.ri[riKey(r)], { _m: s(r.market), _c: s(r.country_ar) });
      R.awards = cut(R.awards, raKey, k => RA_LOCK_RX.test(k), L.ra, k => RA_SRC_RX.test(k));
      R.news = (R.news || []).map(n => (isProc(n) ? cut([n], raKey, k => RN_LOCK.includes(k), L.rn)[0] : n));
      return R;
    }).text;
    files["real.js"] = tx;
    counts.rt = Object.keys(L.rt).length; counts.ri = Object.keys(L.ri).length; counts.ra = Object.keys(L.ra).length; counts.rn = Object.keys(L.rn).length;
  }
  tx = texts["projects.js"];
  if (tx != null) {
    tx = editJson(tx, "MIG.PROJECTS_REAL =", rows => rows.map(p => {
      if (!Array.isArray(p)) return p;
      const o = {};
      for (const i of Object.keys(PROJ_BLANK)) if (+i < p.length) { o[i] = p[i]; if (typeof p[i] === "string") keep(p[i]); p[i] = PROJ_BLANK[i]; }
      if (Array.isArray(p[14])) { o[14] = p[14]; p[14] = p[14].map(u => (Array.isArray(u) ? (keep(u[1]), [u[0], ""]) : u)); }
      /* the contacts never stay in the public copy, whatever their shape: an empty array marks «locked contacts exist» */
      if (p.length > PROJ_CONTACTS) { if (hasContacts(p)) { o[PROJ_CONTACTS] = p[PROJ_CONTACTS]; p.length = PROJ_CONTACTS + 1; p[PROJ_CONTACTS] = []; } else p.length = PROJ_CONTACTS; }
      L.p[s(p[0])] = o;
      return p;
    })).text;
    tx = editJson(tx, "MIG.LEADS_UNVERIFIED =", () => []).text;   /* never read by a page (data/projects.js header) */
    tx = editJson(tx, "MIG.LEADS =", rows => rows.map(l => {
      if (!Array.isArray(l)) return l;
      const o = {};
      for (const i of LEAD_LOCK) if (i < l.length) { o[i] = l[i]; keep(l[i]); l[i] = ""; }
      L.l[s(l[0])] = o;
      return l;
    })).text;
    files["projects.js"] = tx; counts.p = Object.keys(L.p).length; counts.l = Object.keys(L.l).length;
  }
  /* 2. the English of the locked texts */
  if (files["real.js"]) files["real.js"] = editJson(files["real.js"], "window.REAL_EN=", d => pruneDict(d, lockedText, L.en)).text;
  if (files["projects.js"]) files["projects.js"] = editJson(files["projects.js"], "window.MIGPROJ_EN=", d => pruneDict(d, lockedText, L.en)).text;
  if (files["oldtend.js"]) files["oldtend.js"] = editJson(files["oldtend.js"], "var A =", d => pruneDict(d, lockedText, L.en)).text;
  counts.en = Object.keys(L.en).length;
  return { files, locked: L, counts };
}

/* the source links of the tenders and awards (2026-12-17) — what must appear NOWHERE a customer can read: the build's own check
   (deploy/stage.py tender_sources_public), the Worker's store (worker/build-items.js) and the tests read this list.
   → {urls: [the tenders' / awards' source links], rfq: [the RFQs' own links, which keep their source]} — the platform's own pages
   (madeinegyptgate.com) are not a source; a link an RFQ, a project, a news item or an event also uses is left out of urls (theirs) */
const OWN_HOST = /^https?:\/\/(?:www\.)?madeinegyptgate\.com(?:[\/?#]|$)/i;
function tenderSources(texts) {
  const urls = new Set(), rfq = new Set(), url = v => { const u = s(v); return /^https?:\/\/\S+$/i.test(u) && !OWN_HOST.test(u) ? u : ""; };
  const add = (set, v) => { const u = url(v); if (u) set.add(u); };
  if (texts["oldtend.js"] != null) for (const t of readJson(texts["oldtend.js"], "window.MIGTEND=") || []) if (Array.isArray(t)) add(urls, t[TEND_SRC_COL]);
  if (texts["oldrfq.js"] != null) for (const q of readJson(texts["oldrfq.js"], "window.MIGRFQ=") || []) if (Array.isArray(q)) add(rfq, q[8]);
  if (texts["real.js"] != null) {
    const R = readJson(texts["real.js"], "window.REAL=") || {};
    for (const r of [].concat(R.tenders || [], R.tenders_intl || [])) {
      if (!r || typeof r !== "object") continue;
      const set = isRfq(r) ? rfq : urls;
      for (const k of ["source_url", "detail_url"]) add(set, r[k]);
      for (const c of Array.isArray(r.contacts) ? r.contacts : []) if (c && typeof c === "object") add(set, c.source_url);
    }
    for (const a of R.awards || []) if (a && typeof a === "object") for (const k of Object.keys(a)) if (/^(source_url|detail_url)$/.test(k)) add(urls, a[k]);
  }
  /* a link that is ALSO the source of a project, a news item or an event (an award read in a news article about the project) stays
     theirs: projects, news and events keep their sources (owner 2026-12-17: unchanged) */
  const other = new Set();
  if (texts["projects.js"] != null) for (const p of readJson(texts["projects.js"], "MIG.PROJECTS_REAL =") || []) if (Array.isArray(p)) add(other, p[15]);
  if (texts["real.js"] != null) { const R = readJson(texts["real.js"], "window.REAL=") || {}; for (const n of [].concat(R.news || [], R.events || [])) if (n && typeof n === "object") { add(other, n.url); add(other, n.source_url); } }
  for (const u of rfq) urls.delete(u);
  let shared = 0;
  for (const u of other) if (urls.delete(u)) shared++;
  return { urls: [...urls].sort(), rfq: [...rfq].sort(), shared };
}

function readFiles(dir) {
  const texts = {};
  for (const f of FILES) { const p = path.join(dir, f); if (fs.existsSync(p)) texts[f] = fs.readFileSync(p, "utf8"); }
  return texts;
}
const splitDir = dir => split(readFiles(dir));

module.exports = { FILES, PROJ_CONTACTS, TEND_LOCK, RFQ_LOCK, RT_LOCK, RI_LOCK, RN_LOCK, LEAD_LOCK, PROCUREMENT, RT_SRC, RI_SRC, RA_SRC_RX, TEND_SRC_COL, isRfq,
  split, splitDir, tenderSources, tenderSourcesDir: dir => tenderSources(readFiles(dir)), readFiles, editJson, readJson, jsonEnd, tendKey, rtKey, riKey, raKey, nKey };

if (require.main === module) {
  const a = process.argv.slice(2), opt = {};
  for (let i = 0; i < a.length; i += 2) opt[a[i].replace(/^--/, "")] = a[i + 1];
  const dir = opt.data || path.join(__dirname, "..", "data");
  const r = splitDir(dir);
  if (opt.out) {
    fs.mkdirSync(opt.out, { recursive: true });
    for (const [f, t] of Object.entries(r.files)) {
      const p = path.join(opt.out, f);
      try { if (fs.lstatSync(p).isSymbolicLink()) fs.unlinkSync(p); } catch (e) { /* not there */ }
      fs.writeFileSync(p, t);
    }
  }
  if (opt.locked) fs.writeFileSync(opt.locked, JSON.stringify(r.locked));
  if (opt.sources) { fs.writeFileSync(opt.sources, JSON.stringify(tenderSources(readFiles(dir)))); }
  console.log(JSON.stringify({ files: Object.keys(r.files), counts: r.counts }));
}
