/* Ported from madeinuaegate functions/_lib/taxonomy-tree.js (commit fe7009d) for the Egypt Worker, unchanged except the imports and
   without the change-request writes (below), with the own-country RFQ filter of commit 7cd45ee (HERE below): the same unified taxonomy
   v0.3-r8, read by src/taxonomy.js (GET /api/taxonomy/*). Tables: worker/migrations/0019_unified_taxonomy.sql. */
/* The tree view of the Made in master taxonomy (owner 2026-12-12 22:45: redesign of the sector tree), STAGING ONLY.
   Reads the existing taxonomy tables (tax_nodes, tax_names, tax_groups, tax_assignments, …); it creates no second taxonomy and changes
   no node, id, name, parent or assignment.

     GET /api/taxonomy/tree                 the 20 groups, each with its sectors, child counts and rolled-up counts
     GET /api/taxonomy/tree?parent=S023     the children of one node (lazy loading), each with its counts
     GET /api/taxonomy/tree?parent=S023&all=1   every node under one sector or node (expand all in a branch; a sector holds ≤ 94)
     GET /api/taxonomy/search?q=…&tree=1    matches in Arabic, English or by code, with the ancestors the tree opens to show them
     GET /api/taxonomy/node?id=…            (extended) counts, activities, products and services, linked entities, procurement,
                                            classification state; admin: linked records, conflicts, pending suggestions, history
     GET  /api/taxonomy/proposals           admin: the change requests waiting for approval
     POST /api/taxonomy/proposals           admin: a change REQUEST (add a child, edit names or description, move under another parent).
                                            It is stored as pending approval and never applied to the tree here: no automatic
                                            deletion, merge or reassignment (owner 22:45, point 5).

   Counts are rolled up by the code prefix (S023.05.01.01.03 sits under S023.05.01.01, S023.05.01, S023.05 and S023; every node's
   parent is its prefix, checked by the tests): products = live level-5 items below, linked = distinct records in tax_assignments
   (suppliers, products) at or below the node, rfqs = requests whose primary sector is in the branch, pending = items in the
   duplicate-name review still waiting for approval. */
import { ApiError } from "./taxonomy-base.js";
/* madeinuaegate commit 7cd45ee (khaled 2026-12-13 00:21): each platform shows only its own country's records. The RFQ evidence seeded with
   the taxonomy came from the UAE archive; this Worker serves the Egypt platform only, so it counts the rows of Egypt alone
   (rfq_classification.country = 'EG'; the seed has none, so the Egypt tree shows no UAE request). */
export const HERE = "EG";
const MINE = " AND country = '" + HERE.replace(/[^A-Z-]/g, "") + "'", MINE_C = MINE.replace(" country", " c.country");

const all = async (db, sql, ...a) => (await db.prepare(sql).bind(...a).all()).results || [];
const one = async (db, sql, ...a) => db.prepare(sql).bind(...a).first();
const soft = async (f, dflt) => { try { return await f(); } catch (e) { return dflt; } };
export const NODE_ID = /^S\d{3}(\.\d{2}){0,4}$/;
const GROUP_ID = /^G\d{2}$/;
const COLS = `n.id, n.parent_id, n.level, n.group_id, n.status, n.replaced_by, n.sort_order,
  (SELECT name FROM tax_names WHERE node_id = n.id AND lang = 'ar') AS ar, (SELECT name FROM tax_names WHERE node_id = n.id AND lang = 'en') AS en,
  (SELECT COUNT(*) FROM tax_nodes c WHERE c.parent_id = n.id) AS kids`;
const lit = ids => ids.map(x => { if (!NODE_ID.test(x) && !GROUP_ID.test(x)) throw new ApiError(400, "bad_id", "رمز غير صالح / invalid id"); return "'" + x + "'"; }).join(",");
const prefixes = id => { const out = []; for (let i = 4; i <= id.length; i += 3) out.push(id.slice(0, i)); return out; };

/* the rolled-up counts of every node in the given sectors (null = every sector), keyed by node id and by group id */
async function rollup(db, sectors) {
  const inS = col => sectors ? ` AND substr(${col}, 1, 4) IN (${lit(sectors)})` : "";
  const groupOf = new Map((await all(db, "SELECT id, group_id FROM tax_nodes WHERE level = 1" + (sectors ? ` AND id IN (${lit(sectors)})` : ""))).map(x => [x.id, x.group_id]));
  const m = new Map(), bump = (id, k, v = 1) => {
    const keys = prefixes(id); const g = groupOf.get(id.slice(0, 4)); if (g) keys.push(g);
    for (const p of keys) { if (!m.has(p)) m.set(p, { products: 0, linked: 0, rfqs: 0, pending: 0 }); m.get(p)[k] += v; }
  };
  for (const r of await all(db, "SELECT id FROM tax_nodes WHERE level = 5 AND status != 'deprecated'" + inS("id"))) bump(r.id, "products");
  /* a record counts once on each node at or above where it is assigned */
  const seen = new Set();
  for (const r of await soft(() => all(db, "SELECT node_id, entity_type, entity_id FROM tax_assignments WHERE 1 = 1" + inS("node_id")), [])) {
    if (!NODE_ID.test(r.node_id)) continue;
    const keys = prefixes(r.node_id); const g = groupOf.get(r.node_id.slice(0, 4)); if (g) keys.push(g);
    for (const p of keys) { const s = p + "|" + r.entity_type + "|" + r.entity_id; if (seen.has(s)) continue; seen.add(s); if (!m.has(p)) m.set(p, { products: 0, linked: 0, rfqs: 0, pending: 0 }); m.get(p).linked++; }
  }
  for (const r of await soft(() => all(db, "SELECT primary_sector_id AS id FROM rfq_classification WHERE primary_sector_id IS NOT NULL" + MINE + inS("primary_sector_id")), []))
    if (NODE_ID.test(r.id)) bump(r.id, "rfqs");
  /* a name still waiting: khaled's newest ruling (tax_review_decisions_now, else tax_duplicate_review_decisions) wins over the review's own status */
  const waitQ = t => `SELECT x.node_id AS id FROM tax_duplicate_review_nodes x JOIN tax_duplicate_review d ON d.n = x.n
      LEFT JOIN ${t} k ON k.n = d.n WHERE COALESCE(k.status, d.status) NOT IN ('APPROVED', 'REJECTED', 'KEPT_SEPARATE')` + inS("x.node_id");
  const waiting = await soft(() => all(db, waitQ("tax_review_decisions_now")), null) || await soft(() => all(db, waitQ("tax_duplicate_review_decisions")), null)
    || await soft(() => all(db, `SELECT x.node_id AS id FROM tax_duplicate_review_nodes x JOIN tax_duplicate_review d ON d.n = x.n
      WHERE d.status NOT IN ('APPROVED', 'REJECTED')` + inS("x.node_id")), []);
  for (const r of waiting) if (NODE_ID.test(r.id)) bump(r.id, "pending");
  return m;
}
const ZERO = Object.freeze({ products: 0, linked: 0, rfqs: 0, pending: 0 });
const withCounts = (rows, m) => rows.map(r => ({ ...r, counts: m.get(r.id) || ZERO }));

async function groupRows(db) {
  return all(db, `SELECT g.id, g.sort_order, (SELECT name FROM tax_names WHERE node_id = g.id AND lang = 'ar') AS ar,
    (SELECT name FROM tax_names WHERE node_id = g.id AND lang = 'en') AS en FROM tax_groups g ORDER BY g.sort_order`);
}

export async function treeView(db, url) {
  const parent = String(url.searchParams.get("parent") || "");
  if (!parent) {
    const m = await rollup(db, null);
    const sectors = withCounts(await all(db, `SELECT ${COLS} FROM tax_nodes n WHERE n.level = 1 ORDER BY n.id`), m);
    const groups = (await groupRows(db)).map(g => {
      const s = sectors.filter(x => x.group_id === g.id);
      return { ...g, level: 0, kids: s.length, counts: m.get(g.id) || ZERO, sectors: s };
    });
    const levels = await all(db, "SELECT level, COUNT(*) AS n FROM tax_nodes WHERE status != 'deprecated' GROUP BY level ORDER BY level");
    const tot = [...groups].reduce((a, g) => ({ products: a.products + g.counts.products, linked: a.linked + g.counts.linked, rfqs: a.rfqs + g.counts.rfqs, pending: a.pending + g.counts.pending }), { ...ZERO });
    return { groups, levels, totals: tot };
  }
  if (GROUP_ID.test(parent)) {
    const rows = await all(db, `SELECT ${COLS} FROM tax_nodes n WHERE n.level = 1 AND n.group_id = ? ORDER BY n.id`, parent);
    return { parent, children: withCounts(rows, await rollup(db, rows.map(r => r.id))) };
  }
  if (!NODE_ID.test(parent)) throw new ApiError(400, "bad_id", "رمز غير صالح / invalid id");
  const p = await one(db, "SELECT id, level FROM tax_nodes WHERE id = ?", parent);
  if (!p) throw new ApiError(404, "not_found", "غير موجود / not found");
  const m = await rollup(db, [parent.slice(0, 4)]);
  if (url.searchParams.get("all") === "1") {
    const rows = await all(db, `SELECT ${COLS} FROM tax_nodes n WHERE n.id LIKE ? ORDER BY n.level, n.sort_order, n.id`, parent + ".%");
    return { parent, all: true, nodes: withCounts(rows, m) };
  }
  const rows = await all(db, `SELECT ${COLS} FROM tax_nodes n WHERE n.parent_id = ? ORDER BY n.sort_order, n.id`, parent);
  return { parent, children: withCounts(rows, m) };
}

/* search by Arabic, English, the original Arabic wording, or by code; the tree opens the ancestors of each match */
export async function searchTree(db, q) {
  const like = "%" + q + "%", code = /^[sS]\d/.test(q) ? q.toUpperCase().replace(/[^S0-9.]/g, "") + "%" : null;
  const where = "t.name LIKE ? OR t.name_original LIKE ?" + (code ? " OR n.id LIKE ?" : "");
  const args = code ? [like, like, code] : [like, like];
  const total = (await one(db, `SELECT COUNT(DISTINCT n.id) AS n FROM tax_names t JOIN tax_nodes n ON n.id = t.node_id WHERE ${where}`, ...args)).n;
  const rows = await all(db, `SELECT DISTINCT ${COLS} FROM tax_names t JOIN tax_nodes n ON n.id = t.node_id WHERE ${where}
    ORDER BY (n.status = 'deprecated'), n.level, n.id LIMIT 100`, ...args);
  const anc = new Set(), sectors = new Set();
  for (const r of rows) { sectors.add(r.id.slice(0, 4)); for (const p of prefixes(r.id).slice(0, -1)) anc.add(p); }
  const ancRows = anc.size ? await all(db, `SELECT ${COLS} FROM tax_nodes n WHERE n.id IN (${lit([...anc])})`) : [];
  const m = sectors.size ? await rollup(db, [...sectors]) : new Map();
  const gids = [...new Set(rows.concat(ancRows).map(r => r.group_id))];
  const groups = gids.length ? (await groupRows(db)).filter(g => gids.includes(g.id)).map(g => ({ ...g, level: 0, counts: null })) : [];
  return { q, total, shown: rows.length, results: withCounts(rows, m), ancestors: withCounts(ancRows, m), groups };
}

/* what the details panel adds to /node: counts, the activities and products below, linked records, procurement, classification state */
export async function nodeExtra(db, id, admin) {
  if (GROUP_ID.test(id)) {
    const m = await rollup(db, (await all(db, "SELECT id FROM tax_nodes WHERE level = 1 AND group_id = ?", id)).map(x => x.id));
    return { counts: m.get(id) || ZERO, admin: !!admin };
  }
  const m = await rollup(db, [id.slice(0, 4)]), below = id + ".%";
  const NAMES = `(SELECT name FROM tax_names WHERE node_id = n.id AND lang = 'ar') AS ar, (SELECT name FROM tax_names WHERE node_id = n.id AND lang = 'en') AS en`;
  const activities = await all(db, `SELECT n.id, n.level, n.status, ${NAMES} FROM tax_nodes n WHERE n.level = 3 AND n.id LIKE ? ORDER BY n.id LIMIT 200`, below);
  const productsTotal = (await one(db, "SELECT COUNT(*) AS n FROM tax_nodes WHERE level = 5 AND status != 'deprecated' AND id LIKE ?", below)).n;
  const products = await all(db, `SELECT n.id, n.level, n.status, ${NAMES} FROM tax_nodes n WHERE n.level = 5 AND n.status != 'deprecated' AND n.id LIKE ? ORDER BY n.id LIMIT 60`, below);
  const linkedBy = await soft(() => all(db, `SELECT entity_type, COUNT(DISTINCT entity_id) AS n, SUM(is_primary) AS primary_rows FROM tax_assignments
    WHERE node_id = ? OR node_id LIKE ? GROUP BY entity_type ORDER BY entity_type`, id, below), []);
  const roles = await soft(() => all(db, `SELECT r.node_id, r.canonical_node_id, r.sector_id, r.role, r.basis_ar FROM tax_product_roles r WHERE r.node_id = ? OR r.canonical_node_id = ?`, id, id), []);
  const reviewQ = t => `SELECT d.n, d.name_en, d.name_ar, COALESCE(k.status, d.status) AS status, CASE WHEN k.n IS NULL THEN d.recommended_node_id ELSE k.primary_node_id END AS recommended_node_id,
    CASE WHEN k.n IS NULL THEN d.recommended_sector_id ELSE k.primary_sector_id END AS recommended_sector_id, COALESCE(k.basis_ar, d.rationale_ar) AS rationale_ar, x.node_id, x.recommended_role
    FROM tax_duplicate_review_nodes x JOIN tax_duplicate_review d ON d.n = x.n LEFT JOIN ${t} k ON k.n = d.n
    WHERE x.node_id = ? OR x.node_id LIKE ? ORDER BY d.n, x.node_id LIMIT 60`;
  const review = await soft(() => all(db, reviewQ("tax_review_decisions_now"), id, below), null) || await soft(() => all(db, reviewQ("tax_duplicate_review_decisions"), id, below), []);
  const sector = id.slice(0, 4);
  const procurement = {
    rfqs_primary: (m.get(id) || ZERO).rfqs,
    rfqs_related: id.length === 4 ? (await soft(() => one(db, "SELECT COUNT(*) AS n FROM rfq_related_sectors WHERE sector_id = ? AND status = 'related' AND entity_id IN (SELECT entity_id FROM rfq_classification WHERE 1 = 1" + MINE + ")", id), { n: 0 })).n : 0,
    source_categories: id.length === 4 ? await soft(() => all(db, `SELECT p.source_category, COUNT(*) AS n FROM rfq_classification c JOIN procurement_classification p
      ON p.entity_type = c.entity_type AND p.entity_id = c.entity_id WHERE c.primary_sector_id = ?${MINE_C} GROUP BY p.source_category ORDER BY n DESC`, id), []) : [],
    application_links: id.length === 4 ? (await soft(() => one(db, "SELECT COUNT(*) AS n FROM tax_application_links WHERE sector_id = ?", id), { n: 0 })).n : 0,
  };
  const decisions = await soft(() => all(db, `SELECT entity_id, primary_sector_id, related_sector_id, not_primary_sector_id, decided_at, scope FROM tax_dispute_decisions
    WHERE primary_sector_id = ? OR related_sector_id = ? OR not_primary_sector_id = ?`, sector, sector, sector), []);
  const out = { counts: m.get(id) || ZERO, activities, products, products_total: productsTotal, linked_by_type: linkedBy, product_roles: roles,
    review_items: review, procurement, decisions: id.length === 4 ? decisions : [], admin: !!admin };
  if (admin) {
    out.admin_view = {
      linked_records: await soft(() => all(db, `SELECT entity_type, entity_id, node_id, is_primary, assigned_by, assigned_at FROM tax_assignments
        WHERE node_id = ? OR node_id LIKE ? ORDER BY assigned_at DESC LIMIT 100`, id, below), []),
      /* a conflict: one record with more than one primary row (must stay empty) or a name the review lists under several sectors */
      conflicts: await soft(() => all(db, `SELECT entity_type, entity_id, COUNT(*) AS n, group_concat(node_id, ' ') AS nodes FROM tax_assignments
        WHERE is_primary = 1 AND (node_id = ? OR node_id LIKE ?) GROUP BY entity_type, entity_id HAVING COUNT(*) > 1`, id, below), []),
      pending_suggestions: await soft(() => all(db, `SELECT entity_type, entity_id, proposed_node_id, status, title, confidence FROM tax_assignment_review
        WHERE (proposed_node_id = ? OR proposed_node_id LIKE ?) AND status IN ('PROPOSED_PENDING_REVIEW', 'PENDING_CLASSIFICATION') ORDER BY entity_id LIMIT 60`, id, below), []),
      history: await all(db, `SELECT id, node_id, action, old_value, new_value, by_email, at, version FROM tax_changelog WHERE node_id = ? OR node_id LIKE ? ORDER BY id DESC LIMIT 60`, id, below),
      proposals: await soft(() => all(db, "SELECT * FROM tax_change_requests WHERE node_id = ? ORDER BY id DESC LIMIT 30", id), []),
    };
  }
  return out;
}

/* The UAE file's change-request helpers (addProposal, listProposals: GET/POST /api/taxonomy/proposals) are left out on purpose: the Egypt
   Worker serves the taxonomy read only (src/taxonomy.js). */
