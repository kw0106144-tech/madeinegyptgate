/* GET /api/taxonomy/* — «التصنيف الموحد لمنصات Made in», the unified taxonomy v0.3-r7 shared by the Made in platforms (the same version
   that is live on madeinuaegate.com). Port of madeinuaegate functions/_lib/master-taxonomy.js (commit fe7009d; the public view of
   commit 7cd45ee), READ ONLY. A visitor gets the public /stats (version, levels, review counts), /tree, /search and the public /node (no
   decisions, review items, product roles, legacy codes, replaced codes or owner wording); /rules and /changes (and /legacy, /review)
   answer 403 admin_only. Signed-in staff (isStaff below) get everything listed here:

     stats      version, counts by level and status, legacy mappings by platform and match, the procurement and RFQ counts of the seed
     tree       the 20 groups and their sectors with rolled-up counts; ?parent= the children of one node (lazy); ?parent=&all=1 a whole branch
     node?id=   one node: names, path, children, related links, legacy codes mapped to it, what replaced it, activities, products, the
                duplicate-name review items, procurement counts
     search?q=  nodes by Arabic or English name (?tree=1: also by code, with the ancestors the tree opens)
     rules      the standing classification rules, the product roles (HDPE pipes), the disputed records with the owner's decision, the
                review of the names under several sectors (APPROVED / KEPT_SEPARATE / PENDING_RULE / PENDING_HUMAN_REVIEW) with the
                rulings of r5, r6 («عائلة المنتج») and r7 («في التغليف S097»)
     changes    the change log

   Left out on purpose (the UAE API has them): /groups (the tree answers it), /legacy and /review (the UAE platform's request review
   and the legacy browser are not part of the Egypt page), and /proposals (an admin's change request: a WRITE; the Egypt Worker writes
   nothing to the taxonomy). The technical view the UAE gives its admins (the internal file a value came from, linked records, history)
   is given here to a signed-in staff account of this platform (auth.js staffRow, full sign-in only, never an e-mailed link session).
   Tables: migrations/0018_unified_taxonomy.sql. Until it is applied every path answers 503 taxonomy_off (the Worker deploys first).
   Nothing here touches the platform's own 13 categories, its members, products or requests. */
import { json, err, preflight, ipHash, rateOk } from "./common.js";
import { authUser, bearer, staffRow, isLinkSession } from "./auth.js";
import { hasTable } from "./acc-base.js";
import { ApiError, errOut, taxOff } from "./taxonomy-base.js";
import { rulesView, duplicateReview } from "./taxonomy-rules.js";
import { treeView, searchTree, nodeExtra } from "./taxonomy-tree.js";

const PER = 50;
const ID_RE = /^(G\d{2}|S\d{3}(\.\d{2}){0,4})$/;
const RATE = { n: 240, sec: 60 }; // per visitor network a minute: the tree loads a branch per click, so this stays far above a person
const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f%_\\]/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, max);
const all = async (db, sql, ...a) => (await db.prepare(sql).bind(...a).all()).results || [];
const one = async (db, sql, ...a) => db.prepare(sql).bind(...a).first();

const NODE_COLS = `n.id, n.parent_id, n.level, n.group_id, n.primary_sector_id, n.status, n.replaced_by, n.deprecated_in, n.approval_note, n.hs, n.isic,
  (SELECT name FROM tax_names WHERE node_id = n.id AND lang = 'ar') AS ar, (SELECT name FROM tax_names WHERE node_id = n.id AND lang = 'en') AS en`;

/* the request's own status, as the UAE API works it out (a record is called expired or cancelled ONLY when its original source says so) */
const DAY = 86400000, STALE_DAYS = 30;
const CLOSED_STATES = ["CLOSED", "CANCELLED", "AWARDED"];
export function rfqStatus(r, today, check) {
  const t = String(today).slice(0, 10), dl = r.deadline ? String(r.deadline).slice(0, 10) : "";
  const past = !!dl && dl < t, old = !dl && !!r.posted && (Date.parse(t) - Date.parse(String(r.posted).slice(0, 10))) / DAY > STALE_DAYS;
  const proven = check && check.proves_status ? check.source_state : "";
  if (CLOSED_STATES.includes(proven)) return "CANCELLED_OR_EXPIRED";
  if (proven === "OPEN" && !past) return "CONFIRMED_ACTIVE_RFQ";
  if (past || old) return proven === "ARCHIVED_RECORD" ? "HISTORICAL_PROCUREMENT_RECORD" : "HISTORICAL_CURRENT_STATUS_UNVERIFIED";
  if (r.rfq_verified && r.source_verified_at) return "CONFIRMED_ACTIVE_RFQ";
  if (dl) return "AWAITING_REVIEW";
  return "UNVERIFIED_PROCUREMENT_LEAD";
}
const today = () => new Date().toISOString().slice(0, 10);

/* staff of this platform (an admin, a Control Center or team-board role, a team-portal account), full sign-in only */
async function isStaff(req, env) {
  if (!bearer(req)) return false;
  try { const m = await authUser(req, env); return !!(m && !isLinkSession(m) && (await staffRow(env, m))); } catch (e) { return false; }
}

const SRC = `(SELECT name_ar FROM tax_source_names s WHERE s.platform = m.platform AND s.list = m.list) AS source_ar,
  (SELECT name_en FROM tax_source_names s WHERE s.platform = m.platform AND s.list = m.list) AS source_en,
  (SELECT country_ar FROM tax_source_names s WHERE s.platform = m.platform AND s.list = m.list) AS country_ar,
  (SELECT country_en FROM tax_source_names s WHERE s.platform = m.platform AND s.list = m.list) AS country_en`;
/* a note written for the team can name the internal file or script it was read from; the public text drops those parts, staff keep them */
const PATH_RE = /(^|[\s(])(?:[\w.-]+\/)*[\w.-]+\.(?:js|mjs|json|py|sql|csv|xlsx)\b[^|]*/g;
export const publicText = v => v == null ? v : String(v).split(" | ").filter(x => !/(?:^|[\s(])(?:[\w.-]+\/)+[\w.-]+|\.(?:js|mjs|json|py|sql)\b/.test(x)).join(" | ").replace(PATH_RE, "$1").replace(/\s{2,}/g, " ").trim() || null;
const tech = (rows, admin, key = "list") => rows.map(r => {
  const o = { ...r };
  if (admin) { o.tech_file = r[key]; if (r.note != null) o.tech_note = r.note; }
  delete o[key];
  if ("note" in o) o.note = publicText(o.note);
  return o;
});

/* the latest check of each record's original source */
async function lastChecks(db) {
  let rows = [];
  try { rows = await all(db, "SELECT * FROM rfq_source_checks ORDER BY checked_at"); } catch (e) { rows = []; }
  const m = new Map(); for (const c of rows) m.set(c.entity_type + "|" + c.entity_id, c); return m;
}

async function stats(db) {
  const version = await one(db, "SELECT version, status, approved_for, approved_by, approved_at, note FROM tax_versions WHERE approved_by IS NOT NULL ORDER BY version DESC LIMIT 1");
  const revision = await one(db, "SELECT version, status, approved_for, approved_by, approved_at, note FROM tax_versions WHERE approved_by IS NULL AND version > ? ORDER BY version DESC LIMIT 1", version ? version.version : "");
  const levels = await all(db, "SELECT level, status, COUNT(*) AS n FROM tax_nodes GROUP BY level, status ORDER BY level, status");
  const legacy = await all(db, "SELECT platform, match, COUNT(*) AS n FROM tax_legacy_map GROUP BY platform, match ORDER BY platform, match");
  const review = await all(db, "SELECT status, COUNT(*) AS n FROM tax_assignment_review GROUP BY status");
  const proc = await all(db, "SELECT source_category, COUNT(*) AS n FROM procurement_classification GROUP BY source_category");
  const aa = await one(db, "SELECT COUNT(*) AS n FROM tax_awarding_authority");
  const rq = await all(db, "SELECT entity_type, entity_id, deadline, posted, rfq_verified, source_verified_at, buyer_verification FROM rfq_classification");
  const checks = await lastChecks(db);
  const rfq_status = {}, buyer_verification = {};
  for (const r of rq) { const k = rfqStatus(r, today(), checks.get(r.entity_type + "|" + r.entity_id)); rfq_status[k] = (rfq_status[k] || 0) + 1; buyer_verification[r.buyer_verification] = (buyer_verification[r.buyer_verification] || 0) + 1; }
  return { version, revision, levels, legacy, review, procurement: proc, awarding_authority: aa ? aa.n : 0, rfq_status, buyer_verification };
}

/* what a visitor gets from /stats (madeinuaegate functions/_lib/master-taxonomy.js publicStats, commit 7cd45ee): the version number, the
   counts per level and a summary of the duplicate-name review (counts only, for the deploy's live check); no notes, decisions, legacy,
   procurement, RFQ or verification figures */
async function publicStats(db, where) {
  const v = await one(db, "SELECT version FROM tax_versions WHERE approved_by IS NOT NULL ORDER BY version DESC LIMIT 1");
  const levels = await all(db, "SELECT level, status, COUNT(*) AS n FROM tax_nodes GROUP BY level, status ORDER BY level, status");
  const r = await duplicateReview(db);
  return { version: v ? { version: v.version } : null, levels, legacy: [], env: where, admin: false, public: true,
    review_summary: { total: r.total, decisions: r.decisions, counts: r.counts } };
}
/* an item's public view (publicNode there): names, path, children, activities, products, related sectors and linked-record counts; the
   review notes, decisions, product roles, legacy mappings, replaced codes, procurement source categories and the technical view stay with
   staff. Any value that still names the owner's ruling (the review's own wording) is dropped too. */
const INTERNAL_KEYS = ["decisions", "review_items", "product_roles", "legacy", "replaces", "admin_view", "tech_file", "review"];
const NOTE_KEYS = ["approval_note", "tech_note"]; // the team's own note on a node or a source, on every node of the answer
const OWNER_WORD = /خالد|khaled/i;
const scrub = v => {
  if (Array.isArray(v)) return v.map(scrub).filter(x => x !== undefined);
  if (v && typeof v === "object") { const o = {}; for (const [k, x] of Object.entries(v)) { if (INTERNAL_KEYS.includes(k) || NOTE_KEYS.includes(k)) continue; const y = scrub(x); if (y !== undefined) o[k] = y; } return o; }
  return typeof v === "string" && OWNER_WORD.test(v) ? undefined : v;
};
export function publicNode(j) {
  const o = scrub({ ...j });
  o.legacy = [];
  o.related = scrub((j.related || []).filter(x => x.kind !== "boundary"));
  if (j.procurement) o.procurement = { rfqs_primary: j.procurement.rfqs_primary || 0, rfqs_related: j.procurement.rfqs_related || 0, source_categories: [] };
  o.admin = false; o.public = true;
  return o;
}

async function node(db, id, admin) {
  if (!ID_RE.test(id)) throw new ApiError(400, "bad_id", "رمز غير صالح / invalid id");
  if (/^G\d{2}$/.test(id)) {
    const g = await one(db, "SELECT id FROM tax_groups WHERE id = ?", id);
    if (!g) throw new ApiError(404, "not_found", "غير موجود / not found");
    const names = await all(db, "SELECT lang, name FROM tax_names WHERE node_id = ?", id);
    const children = await all(db, `SELECT ${NODE_COLS} FROM tax_nodes n WHERE n.level = 1 AND n.group_id = ? ORDER BY n.id`, id);
    return { node: { id, level: 0, ar: (names.find(x => x.lang === "ar") || {}).name, en: (names.find(x => x.lang === "en") || {}).name }, path: [], children, related: [], legacy: [], ...(await nodeExtra(db, id, admin)) };
  }
  const n = await one(db, `SELECT ${NODE_COLS}, (SELECT description FROM tax_names WHERE node_id = n.id AND lang = 'ar') AS description_ar,
    (SELECT description FROM tax_names WHERE node_id = n.id AND lang = 'en') AS description_en,
    (SELECT name_original FROM tax_names WHERE node_id = n.id AND lang = 'ar') AS ar_original FROM tax_nodes n WHERE n.id = ?`, id);
  if (!n) throw new ApiError(404, "not_found", "غير موجود / not found");
  const path = [];
  let p = n.parent_id;
  for (let i = 0; p && i < 6; i++) {
    const x = /^G\d{2}$/.test(p)
      ? await one(db, "SELECT id, 0 AS level, (SELECT name FROM tax_names WHERE node_id = ? AND lang = 'ar') AS ar, (SELECT name FROM tax_names WHERE node_id = ? AND lang = 'en') AS en, NULL AS parent_id FROM tax_groups WHERE id = ?", p, p, p)
      : await one(db, `SELECT ${NODE_COLS} FROM tax_nodes n WHERE n.id = ?`, p);
    if (!x) break;
    path.unshift({ id: x.id, level: x.level, ar: x.ar, en: x.en });
    p = x.parent_id;
  }
  const children = await all(db, `SELECT ${NODE_COLS}, (SELECT COUNT(*) FROM tax_nodes c WHERE c.parent_id = n.id) AS kids FROM tax_nodes n WHERE n.parent_id = ? ORDER BY n.sort_order`, id);
  const related = await all(db, `SELECT r.related_id AS id, r.kind, COALESCE((SELECT name FROM tax_names WHERE node_id = r.related_id AND lang = 'ar'), r.related_id) AS ar,
    (SELECT name FROM tax_names WHERE node_id = r.related_id AND lang = 'en') AS en FROM tax_related r WHERE r.node_id = ? ORDER BY r.kind, r.related_id`, id);
  const legacy = tech(await all(db, `SELECT m.platform, m.list, m.legacy_key, m.legacy_ref, m.legacy_label_en, m.match, m.record_count, ${SRC}
    FROM tax_legacy_map m WHERE m.node_id = ? ORDER BY m.platform, m.list LIMIT 200`, id), admin);
  const replaces = await all(db, `SELECT ${NODE_COLS} FROM tax_nodes n WHERE n.replaced_by = ? ORDER BY n.id`, id);
  return { node: n, path, children, related, legacy, replaces, ...(await nodeExtra(db, id, admin)) };
}

async function search(db, url) {
  const q = clean(url.searchParams.get("q"), 60);
  if (q.length < 2) throw new ApiError(400, "short_query", "اكتب حرفين على الأقل / type at least two letters");
  if (url.searchParams.get("tree") === "1") return searchTree(db, q);
  const like = "%" + q + "%";
  const rows = await all(db, `SELECT DISTINCT ${NODE_COLS} FROM tax_names t JOIN tax_nodes n ON n.id = t.node_id
    WHERE t.name LIKE ? OR t.name_original LIKE ? ORDER BY (n.status = 'deprecated'), n.level, n.id LIMIT ${PER}`, like, like);
  return { q, results: rows };
}

export const isTaxonomyPath = p => /^\/api\/taxonomy(\/|$)/.test(p);

export async function handleTaxonomy(req, env) {
  try {
    const url = new URL(req.url), p = url.pathname.replace(/\/+$/, "").replace(/^\/api\/taxonomy/, "") || "/stats";
    if (req.method === "OPTIONS") return preflight();
    if (req.method !== "GET" && req.method !== "HEAD") return err(405, "method", "GET بس / GET only");
    if (!env || !env.DB || typeof env.DB.prepare !== "function" || !(await hasTable(env, "tax_nodes")) || !(await hasTable(env, "tax_versions"))) return taxOff();
    try { if (!(await rateOk(env, "tax|" + (await ipHash(req, env)), RATE.n, RATE.sec))) return err(429, "rate_limited", "طلبات كتير ورا بعض — جرّب تاني بعد دقيقة / too many requests — try again in a minute"); } catch (e) { /* limiter unavailable: pass */ }
    const db = env.DB;
    /* madeinuaegate commit 7cd45ee (khaled 2026-12-13 00:21 «نفّذ الإخفاء» / 00:22 «أدوات المراجعة بس»): on the live site the review and
       admin material (old categories, pending requests, rules and disputed records, change log, decisions, notes) is for this platform's
       signed-in staff only (isStaff: auth.js staffRow, full sign-in); visitors get the tree, search and the item details. This Worker
       serves the live site only (there is no staging copy of the Egypt API), so every visitor gets the public view. /legacy and /review
       are not served here at all (404 for staff); a visitor gets the same 403 as on the UAE platform. */
    const where = "live";
    const INTERNAL = new Set(["/legacy", "/review", "/rules", "/changes"]);
    const admin = (p === "/stats" || p === "/node" || INTERNAL.has(p)) && (await isStaff(req, env));
    const pub = where === "live" && !admin;
    if (pub && INTERNAL.has(p)) return err(403, "admin_only", "للإدارة فقط / admins only");
    if (p === "/stats") return json(pub ? await publicStats(db, where) : { ...(await stats(db)), env: where, admin });
    if (p === "/node" && pub) return json(publicNode(await node(db, String(url.searchParams.get("id") || ""), false)));
    if (p === "/node") return json(await node(db, String(url.searchParams.get("id") || ""), admin));
    if (p === "/search") return json(await search(db, url));
    if (p === "/rules") return json(await rulesView(db));
    if (p === "/tree") return json(await treeView(db, url));
    if (p === "/changes") return json({ rows: await all(db, "SELECT id, node_id, action, old_value, new_value, at, version FROM tax_changelog ORDER BY id") });
    return err(404, "not_found", "غير موجود / not found");
  } catch (e) { return errOut(e); }
}
