/* Ported from madeinuaegate functions/_lib/product-rules.js (commit fe7009d) for the Egypt Worker, unchanged except the imports and
   without the two writers (below): the same unified taxonomy
   v0.3-r6, read by src/taxonomy.js (GET /api/taxonomy/*). Tables: worker/migrations/0018_unified_taxonomy.sql. */
/* The permanent classification rule (owner 2026-12-12 22:31 Cairo), tables in schema-taxonomy/rules-product-roles.sql:
     1. a PRODUCT has exactly one primary sector, the sector that manufactures it (tax_assignments entity_type 'product', is_primary 1);
     2. a SUPPLIER / FACTORY may have several verified activities (tax_assignments entity_type 'member');
     3. an APPLICATION / END USE is a separate link (tax_application_links) and never becomes the product's primary sector by itself.
   Where the same product sits under several sectors (HDPE pipes in S023, S106 and S051), tax_product_roles names the one canonical
   product node; the other nodes stay in the tree as an industry/procurement relation or an end-use relation. Nothing here deletes or
   merges a node, and nothing approves a classification. */
import { classify } from "./taxonomy-engine.js";

export const ROLES = Object.freeze({
  CANONICAL_PRODUCT: { ar: "المنتج الأساسي", en: "Canonical product" },
  INDUSTRY_PROCUREMENT_RELATION: { ar: "علاقة صناعة ومشتريات", en: "Industry / procurement relation" },
  APPLICATION_END_USE: { ar: "مجال استخدام", en: "Application / end use" },
});
const all = async (db, sql, ...a) => (await db.prepare(sql).bind(...a).all()).results || [];
const one = async (db, sql, ...a) => db.prepare(sql).bind(...a).first();
const NAME = (col, lang) => `(SELECT name FROM tax_names WHERE node_id = ${col} AND lang = '${lang}')`;

/* the node a product is classified under: the canonical node when the given one is only a relation or an end-use place */
export async function canonicalOf(db, nodeId) {
  const r = await one(db, "SELECT * FROM tax_product_roles WHERE node_id = ?", nodeId);
  if (!r) return { node: nodeId, from: nodeId, role: null, relation_sector: null };
  return { node: r.canonical_node_id, from: nodeId, role: r.role, relation_sector: r.role === "CANONICAL_PRODUCT" ? null : r.sector_id };
}

/* The UAE file's two writers (setProductPrimary, addApplication) are left out: the Egypt Worker serves the taxonomy read only. Rule 1 is
   still held by the database: the unique index ux_tax_product_one_primary (migration 0018). */

/* products holding more than one primary row (must stay empty; the unique index also stops it) */
export async function primaryViolations(db) {
  return all(db, "SELECT entity_id, COUNT(*) AS n, group_concat(node_id, ' ') AS nodes FROM tax_assignments WHERE entity_type = 'product' AND is_primary = 1 GROUP BY entity_id HAVING COUNT(*) > 1");
}

/* the same product name as a product item (level 5) under more than one sector: decided ones (tax_product_roles) and the rest,
   listed for a person to decide. Nothing is resolved here. */
export async function duplicateProducts(db, limit = 400) {
  const rows = await all(db, `SELECT lower(trim(e.name)) AS key, t.id, substr(t.id, 1, 4) AS sector, t.primary_sector_id, e.name AS en, ${NAME("t.id", "ar")} AS ar,
      r.role, r.canonical_node_id FROM tax_nodes t JOIN tax_names e ON e.node_id = t.id AND e.lang = 'en' LEFT JOIN tax_product_roles r ON r.node_id = t.id
    WHERE t.level = 5 AND t.status != 'deprecated' AND lower(trim(e.name)) IN (
      SELECT lower(trim(e2.name)) FROM tax_nodes t2 JOIN tax_names e2 ON e2.node_id = t2.id AND e2.lang = 'en' WHERE t2.level = 5 AND t2.status != 'deprecated'
      GROUP BY lower(trim(e2.name)) HAVING COUNT(DISTINCT substr(t2.id, 1, 4)) > 1)
    ORDER BY key, t.id`);
  const groups = new Map();
  for (const r of rows) { if (!groups.has(r.key)) groups.set(r.key, []); groups.get(r.key).push(r); }
  const out = [];
  for (const [key, nodes] of groups) {
    const decided = nodes.filter(x => x.role).length === nodes.length && nodes.filter(x => x.role === "CANONICAL_PRODUCT").length === 1;
    out.push({ name_en: nodes[0].en, name_ar: nodes[0].ar, sectors: [...new Set(nodes.map(x => x.sector))], decided,
      canonical: decided ? nodes.find(x => x.role === "CANONICAL_PRODUCT").id : null,
      nodes: nodes.map(x => ({ id: x.id, sector: x.sector, ar: x.ar, role: x.role || null })) });
  }
  out.sort((a, b) => (b.decided - a.decided) || (b.sectors.length - a.sectors.length) || a.name_en.localeCompare(b.name_en));
  return { total: out.length, decided: out.filter(x => x.decided).length, pending: out.filter(x => !x.decided).length, groups: out.slice(0, limit) };
}

/* the disputed records side by side: the original record, the source check, the engine's choice with its words, the reviewer's choice
   with its basis, the owner's rule for telling them apart, and what is missing. The status stays pending until a person decides. */
export async function disputes(db) {
  const rows = await all(db, `SELECT d.*, c.title, c.description, c.qty, c.posted, c.deadline, c.source_url, c.source_name_ar, c.source_record_id,
      c.rationale, c.evidence AS reviewer_evidence, c.classification_status, ${NAME("d.engine_sector", "ar")} AS engine_ar, ${NAME("d.reviewer_sector", "ar")} AS reviewer_ar
    FROM tax_disputes d LEFT JOIN rfq_classification c ON c.entity_type = d.entity_type AND c.entity_id = d.entity_id ORDER BY d.entity_id`);
  /* the owner's decision for staging (tax_dispute_decisions, owner 2026-12-12 22:43) is its own row, read over the dispute; the dispute
     row itself stays as it was, so the history of the disagreement is kept */
  let dec = new Map(); try { dec = new Map((await all(db, `SELECT x.*, ${NAME("x.primary_sector_id", "ar")} AS primary_ar, ${NAME("x.related_sector_id", "ar")} AS related_ar, ${NAME("x.not_primary_sector_id", "ar")} AS not_primary_ar FROM tax_dispute_decisions x`)).map(x => [x.entity_type + "|" + x.entity_id, x])); } catch (e) { dec = new Map(); }
  const out = [];
  for (const r of rows) {
    const od = dec.get(r.entity_type + "|" + r.entity_id) || null;
    const rel = await all(db, `SELECT sector_id, basis, status FROM rfq_related_sectors WHERE entity_type = ? AND entity_id = ?`, r.entity_type, r.entity_id);
    let ck = null; try { ck = await one(db, "SELECT * FROM rfq_source_checks WHERE entity_type = ? AND entity_id = ? ORDER BY checked_at DESC", r.entity_type, r.entity_id); } catch (e) { ck = null; }
    const e = classify({ title: r.title, description: r.description, qty: r.qty });
    const words = id => { const s = e.sectors.find(x => x.id === id); return s ? [...new Set(s.terms.map(t => t.term))] : []; };
    out.push({
      entity_type: r.entity_type, entity_id: r.entity_id, status: r.status, classification_status: r.classification_status,
      question_ar: r.question_ar, owner_rule_ar: r.owner_rule_ar, missing_ar: r.missing_ar,
      original: { title: r.title, description: r.description || null, quantity_or_item: r.qty || null, posted: r.posted, deadline: r.deadline,
        source_name_ar: r.source_name_ar, source_record_id: r.source_record_id, source_url: r.source_url },
      specifications: { found: e.specs, materials: [...new Set(e.materials)], quantity: e.quantity, application: e.application },
      source_check: ck ? { state: ck.source_state, checked_at: ck.checked_at, proves_status: !!ck.proves_status, evidence: ck.evidence } : null,
      engine: { sector: r.engine_sector, ar: r.engine_ar, live_primary: e.primary, score: e.score, band_ar: e.band_ar, words: words(r.engine_sector), reason: e.reason },
      reviewer: { sector: r.reviewer_sector, ar: r.reviewer_ar, rationale: r.rationale, evidence: r.reviewer_evidence, words_in_text: words(r.reviewer_sector),
        related: rel.filter(x => x.status === "related").map(x => ({ id: x.sector_id, basis: x.basis })) },
      decided: r.status === "DECIDED" ? { sector: r.decided_sector, by: r.decided_by, at: r.decided_at } : null,
      dispute_status: r.status,
      owner_decision: od ? { status: "DECIDED_FOR_STAGING", primary_sector: od.primary_sector_id, primary_ar: od.primary_ar, related_sector: od.related_sector_id, related_ar: od.related_ar,
        not_primary_sector: od.not_primary_sector_id, not_primary_ar: od.not_primary_ar, basis_ar: od.basis_ar, scope: od.scope, by: od.decided_by, at: od.decided_at, version: od.version } : null,
    });
    if (od) out[out.length - 1].status = "DECIDED_FOR_STAGING";
  }
  return out;
}

/* the review of the product names that sit under more than one sector (tools/dup_review.mjs, schema-taxonomy/rules-review.sql):
   a recommendation per name with the original sectors, the recommended primary node and sector, the rationale and the status.
   Nothing here is applied to the tree or to tax_product_roles. */
export const REVIEW_STATUS = Object.freeze({
  RECOMMENDED_PENDING_APPROVAL: { ar: "توصية بانتظار الاعتماد", en: "Recommended, pending approval" },
  SEPARATE_PRODUCTS_RECOMMENDED: { ar: "منتجان مختلفان بنفس الاسم", en: "Separate products recommended" },
  PENDING_HUMAN_REVIEW: { ar: "يحتاج مراجعة بشرية", en: "Pending human review" },
  APPROVED: { ar: "معتمد: قطاع أساسي واحد", en: "Approved: one primary sector" }, REJECTED: { ar: "مرفوض", en: "Rejected" },
  KEPT_SEPARATE: { ar: "معتمد: يبقى منفصلاً في كل قطاع", en: "Approved: kept separate in each sector" },
  PENDING_RULE: { ar: "بانتظار قاعدة عامة", en: "Pending a general rule" },
});
export const REVIEW_ROLES = Object.freeze({
  PRIMARY_PRODUCT: { ar: "القطاع الأساسي المقترح", en: "Recommended primary" },
  RELATED_PROCUREMENT: { ar: "علاقة مشتريات", en: "Related procurement" },
  SUPPLIER_ACTIVITY: { ar: "نشاط مورد", en: "Supplier activity" },
  APPLICATION_END_USE: { ar: "مجال استخدام", en: "Application / end use" },
  SEPARATE_PRODUCT: { ar: "منتج مستقل", en: "Separate product" },
  PENDING_HUMAN_REVIEW: { ar: "بانتظار المراجعة", en: "Pending review" },
});
/* khaled's decisions (schema-taxonomy/tree-decisions-r5.sql, and his later rulings in tree-decisions-r6.sql) are read over the review, which itself stays as it was written:
   the decided status and primary node show, the original recommendation stays visible under "recommendation". */
export async function duplicateReview(db) {
  let rows = [], nodes = [], decided = [];
  try {
    rows = await all(db, `SELECT r.*, ${NAME("r.recommended_node_id", "ar")} AS node_ar, ${NAME("r.recommended_sector_id", "ar")} AS sector_ar FROM tax_duplicate_review r ORDER BY r.n`);
    nodes = await all(db, `SELECT x.n, x.node_id, x.sector_id, x.recommended_role, ${NAME("x.sector_id", "ar")} AS sector_ar FROM tax_duplicate_review_nodes x ORDER BY x.n, x.node_id`);
  } catch (e) { return { available: false, total: 0, counts: {}, rows: [] }; }
  /* the newest ruling (tax_review_decisions_now, r6: «عائلة المنتج») over the r5 decision; before the r6 schema, the r5 table alone */
  for (const t of ["tax_review_decisions_now", "tax_duplicate_review_decisions"]) {
    try { decided = await all(db, `SELECT d.*, ${NAME("d.primary_node_id", "ar")} AS node_ar, ${NAME("d.primary_sector_id", "ar")} AS sector_ar FROM ${t} d`); break; }
    catch (e) { decided = []; }
  }
  const dec = new Map(decided.map(d => [d.n, d]));
  const role = (d, x) => {
    if (!d) return x.recommended_role;
    if (d.status === "APPROVED") return x.node_id === d.primary_node_id ? "PRIMARY_PRODUCT" : (x.recommended_role === "PRIMARY_PRODUCT" || x.recommended_role === "PENDING_HUMAN_REVIEW" ? "RELATED_PROCUREMENT" : x.recommended_role);
    if (d.status === "KEPT_SEPARATE") return "SEPARATE_PRODUCT";
    return x.recommended_role;
  };
  const by = new Map();
  for (const x of nodes) {
    if (!by.has(x.n)) by.set(x.n, []);
    const r = role(dec.get(x.n), x);
    by.get(x.n).push({ ...x, recommended_role: r, role_ar: (REVIEW_ROLES[r] || {}).ar || r });
  }
  const out = rows.map(r => {
    const d = dec.get(r.n), o = { ...r, original_sectors: r.original_sectors.split(" "), nodes: by.get(r.n) || [], decision: null };
    if (d) {
      o.recommendation = { status: r.status, node_id: r.recommended_node_id, sector_id: r.recommended_sector_id, node_ar: r.node_ar, sector_ar: r.sector_ar };
      o.decision = { status: d.status, basis_ar: d.basis_ar, by: d.decided_by, at: d.decided_at, version: d.version };
      o.status = d.status; o.recommended_node_id = d.primary_node_id; o.recommended_sector_id = d.primary_sector_id; o.node_ar = d.node_ar; o.sector_ar = d.sector_ar;
      if (d.decided_by) { o.approved_by = d.decided_by; o.approved_at = d.decided_at; }
    }
    o.status_ar = (REVIEW_STATUS[o.status] || {}).ar || o.status;
    return o;
  });
  const counts = {}; for (const r of out) counts[r.status] = (counts[r.status] || 0) + 1;
  return { available: true, total: out.length, counts, statuses: REVIEW_STATUS, roles: REVIEW_ROLES, decisions: decided.length, rows: out };
}

export async function rulesView(db) {
  const rules = await all(db, "SELECT code, name_ar, name_en, rule_ar, rule_en, decided_by, decided_at FROM tax_classification_rules ORDER BY sort_order");
  const roles = await all(db, `SELECT r.node_id, r.canonical_node_id, r.sector_id, r.role, r.basis_ar, r.decided_at, r.version, ${NAME("r.node_id", "ar")} AS ar, ${NAME("r.sector_id", "ar")} AS sector_ar
    FROM tax_product_roles r ORDER BY (r.role = 'CANONICAL_PRODUCT') DESC, r.node_id`);
  return { rules, roles: roles.map(r => ({ ...r, role_ar: (ROLES[r.role] || {}).ar || r.role })), disputes: await disputes(db),
    duplicates: await duplicateProducts(db), review: await duplicateReview(db), violations: await primaryViolations(db) };
}
