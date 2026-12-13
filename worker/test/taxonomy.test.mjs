// «التصنيف الموحد لمنصات Made in» v0.3-r8 on the Egypt Worker (src/taxonomy.js, GET /api/taxonomy/*, migration 0018_unified_taxonomy.sql).
// Ported from madeinuaegate functions/_tests/master-taxonomy.test.mjs (commit fe7009d) where the Egypt port serves the same endpoint, plus
// what the Egypt port adds: 503 taxonomy_off before the migration, read only (no proposals, no legacy / review endpoints), the staff
// technical view through auth.js staffRow, and the migration being additive. D1 = node:sqlite with the real schema.sql (which carries the
// 0018 CREATE statements only) + the migration file applied twice (idempotent).
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/index.js";
import { D1 } from "./helpers.mjs";
import { issueSession } from "../src/auth.js";
import { handleTaxonomy, rfqStatus, publicText, publicNode } from "../src/taxonomy.js";
import { HERE } from "../src/taxonomy-tree.js";
import { classify, CRITERIA, BANDS } from "../src/taxonomy-engine.js";
import { canonicalOf, primaryViolations } from "../src/taxonomy-rules.js";

const ORIGIN = "https://madeinegyptgate.com";
const MIG = readFileSync(new URL("../migrations/0018_unified_taxonomy.sql", import.meta.url), "utf8");
const SCHEMA = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");
const MARK = "-- ---- 0018_unified_taxonomy.sql";
const ENVX = { ADVISOR_SECRET: "adv-secret-for-tests", ADMIN_EMAILS: "owner@mig.test", MAIL_FROM: "منصة صنع في مصر <noreply@madeinegyptgate.com>" };

let DB = null;
const db = () => { if (!DB) { DB = new D1(); DB.db.exec(MIG); DB.db.exec(MIG); } return DB; };
const env = (over = {}) => ({ DB: db(), ...ENVX, ...over });
const rows = sql => db().db.prepare(sql).all().map(r => ({ ...r }));
const one = sql => rows(sql)[0];
const G = async (path, o = {}) => {
  const r = await handleTaxonomy(new Request(ORIGIN + "/api/taxonomy" + path, { method: o.method || "GET", headers: o.token ? { Authorization: "Bearer " + o.token } : {} }), o.env || env());
  let j = null; try { j = await r.json(); } catch (e) { j = null; }
  return { status: r.status, j };
};
/* a database as production has it BEFORE the migration: the schema without the 0018 block */
function preMigrationEnv() {
  const d = new D1(); d.db = new DatabaseSync(":memory:"); d.db.exec(SCHEMA.slice(0, SCHEMA.indexOf(MARK))); return { DB: d, ...ENVX };
}
async function member(e, id, email, { role = "user", staff = "", plan = "basic" } = {}) {
  const t = new Date().toISOString();
  await e.DB.prepare("INSERT INTO members (id, company, email, plan, verified, created_at, updated_at, role, email_verified_at) VALUES (?, 'Co', ?, ?, 1, ?, ?, ?, ?)").bind(id, email, plan, t, t, role, t).run();
  if (staff) await e.DB.prepare("INSERT INTO cc_staff (member_id, role, added_by, added_at, updated_at) VALUES (?, ?, 'test', ?, ?)").bind(id, staff, t, t).run();
  return e.DB.prepare("SELECT * FROM members WHERE id = ?").bind(id).first();
}

/* a signed-in staff account of this platform (full sign-in): the admin view of the API, as madeinuaegate gives its signed-in admin */
let STAFF = null;
async function staffToken() {
  if (!STAFF) { const e = env(); const m = await member(e, "u-tax-staff0", "tax-staff@mig.test", { staff: "editor", plan: "visitor" }); STAFF = (await issueSession(e, m, { scope: "full" })).token; }
  return STAFF;
}
const A = async (path, o = {}) => G(path, { ...o, token: await staffToken() });

describe("before migration 0018: fail soft", () => {
  test("every path answers 503 taxonomy_off, through the router too; nothing is created", async () => {
    const e = preMigrationEnv();
    for (const p of ["", "/", "/stats", "/tree", "/tree?parent=S023", "/node?id=S023", "/search?q=HDPE", "/rules", "/changes"]) {
      const r = await G(p, { env: e });
      assert.equal(r.status, 503, p); assert.equal(r.j.code, "taxonomy_off", p); assert.match(r.j.error, /\//, "Arabic / English");
    }
    const viaRouter = await worker.fetch(new Request(ORIGIN + "/api/taxonomy/stats"), e, { waitUntil() {} });
    assert.equal(viaRouter.status, 503); assert.equal((await viaRouter.json()).code, "taxonomy_off");
    assert.equal(e.DB.db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name LIKE 'tax_%'").get().n, 0, "the API creates no table");
    assert.equal((await G("/stats", { env: { ...ENVX } })).status, 503, "no D1 binding: taxonomy_off too");
  });
});

describe("migration 0018_unified_taxonomy.sql", () => {
  test("additive and idempotent: CREATE … IF NOT EXISTS and INSERT OR IGNORE only, into its own tables; schema.sql carries its CREATEs", () => {
    const body = MIG.replace(/\/\*[\s\S]*?\*\//g, " ").split("\n").map(l => l.split("--")[0]).join("\n");
    assert.doesNotMatch(body, /\bDROP\s+(TABLE|INDEX|VIEW|TRIGGER)\b|\bDELETE\s+FROM\b|\bUPDATE\s+[\w"`[\]]+\s+SET\b|\bALTER\s+TABLE\b|\bINSERT\s+OR\s+REPLACE\b|\bREPLACE\s+INTO\b/i);
    const creates = [...MIG.matchAll(/^CREATE (?:UNIQUE )?(TABLE|INDEX|VIEW) (IF NOT EXISTS )?([a-z_]+)/gim)];
    assert.equal(creates.length, 40); assert.ok(creates.every(m => m[2]), "every CREATE is IF NOT EXISTS");
    const own = new Set(creates.filter(m => /table/i.test(m[1])).map(m => m[3]));
    const targets = new Set([...MIG.matchAll(/^\s*INSERT\s+(OR\s+IGNORE\s+)?INTO\s+([a-z_]+)/gim)].map(m => { assert.ok(m[1], "INSERT OR IGNORE only: " + m[2]); return m[2]; }));
    for (const t of targets) assert.ok(own.has(t), "inserts only into its own tables: " + t);
    const egypt = new DatabaseSync(":memory:"); egypt.exec(SCHEMA.slice(0, SCHEMA.indexOf(MARK)));
    const before = new Set(egypt.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(r => r.name));
    for (const t of own) assert.ok(!before.has(t), "no existing Egypt table is touched: " + t);
    const tail = SCHEMA.slice(SCHEMA.indexOf(MARK));
    for (const m of creates) assert.ok(tail.includes(m[0]), "schema.sql: " + m[0]);
    assert.doesNotMatch(tail, /INSERT/i, "schema.sql gets the CREATE statements only, not the seed");
    const big = Math.max(...MIG.split(";\n").map(s => Buffer.byteLength(s)));
    assert.ok(big < 100000, "every statement under D1's 100 KB statement limit (" + big + ")");
  });
  test("the seed: 6852 nodes (levels 120/579/795/1147/4199 proposed, 12 retired), 20 groups, names, legacy maps, change log; re-run adds nothing", () => {
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_nodes").n, 6852);
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_nodes WHERE version = '0.3'").n, 6850);
    assert.deepEqual(rows("SELECT level, COUNT(*) AS n FROM tax_nodes WHERE status = 'proposed' GROUP BY level ORDER BY level").map(r => r.n), [120, 579, 795, 1147, 4199]);
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_nodes WHERE status = 'deprecated'").n, 12);
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_nodes WHERE status = 'approved'").n, 0);
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_groups").n, 20);
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_names").n, 2 * 6852 + 2 * 20);
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_legacy_map").n, 3108);
    assert.deepEqual(rows("SELECT platform, COUNT(*) AS n FROM tax_legacy_map GROUP BY platform ORDER BY platform").map(r => r.platform + ":" + r.n), ["EG:901", "KW:204", "OM:220", "QA:350", "SA:660", "UAE:773"]);
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_nodes WHERE parent_id NOT IN (SELECT id FROM tax_nodes) AND parent_id NOT IN (SELECT id FROM tax_groups)").n, 0, "no orphan");
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_nodes WHERE status = 'deprecated' AND (replaced_by IS NULL OR replaced_by NOT IN (SELECT id FROM tax_nodes))").n, 0);
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_changelog").n, 53, "r6 adds one entry (00:08), r7 one (packaging, 00:14), r8 one (S008 and S095, 09:11)");
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_assignments").n, 0, "no proposal is written as a confirmed assignment");
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_change_requests").n, 0);
    const d = new D1(); d.db.exec(MIG); const n1 = d.db.prepare("SELECT (SELECT COUNT(*) FROM tax_nodes) + (SELECT COUNT(*) FROM tax_names) + (SELECT COUNT(*) FROM tax_changelog) AS n").get().n;
    d.db.exec(MIG); assert.equal(d.db.prepare("SELECT (SELECT COUNT(*) FROM tax_nodes) + (SELECT COUNT(*) FROM tax_names) + (SELECT COUNT(*) FROM tax_changelog) AS n").get().n, n1);
  });
});

describe("GET /api/taxonomy/* (read only, public)", () => {
  test("stats: version 0.3-r8 for live, counts by level (staff: the full stats; a visitor: the public stats)", async () => {
    const s = await A("/stats");
    assert.equal(s.status, 200); assert.equal(s.j.env, "live"); assert.equal(s.j.admin, true);
    assert.equal(s.j.version.version, "0.3-r8"); assert.equal(s.j.version.approved_for, "live"); assert.equal(s.j.revision, null);
    assert.equal(s.j.awarding_authority, 13);
    const lv = {}; for (const x of s.j.levels) if (x.status === "proposed") lv[x.level] = x.n;
    assert.deepEqual(lv, { 1: 120, 2: 579, 3: 795, 4: 1147, 5: 4199 });
    assert.deepEqual(s.j, (await A("")).j, "/api/taxonomy = stats");
    assert.deepEqual((await G("/stats")).j, (await G("")).j, "/api/taxonomy = stats for a visitor too");
    const viaRouter = await worker.fetch(new Request(ORIGIN + "/api/taxonomy/stats/"), env(), { waitUntil() {} });
    assert.equal(viaRouter.status, 200); assert.equal((await viaRouter.json()).version.version, "0.3-r8");
  });
  test("read only: writes 405, the UAE-only and admin endpoints are not served", async () => {
    for (const m of ["POST", "PUT", "PATCH", "DELETE"]) assert.equal((await G("/stats", { method: m })).status, 405, m);
    assert.equal((await G("/proposals", { method: "POST" })).status, 405);
    for (const p of ["/proposals", "/groups", "/nope"]) assert.equal((await G(p)).status, 404, p);
    for (const p of ["/legacy?platform=EG", "/review"]) { assert.equal((await A(p)).status, 404, "staff: " + p + " is not served here"); assert.equal((await G(p)).status, 403, "visitor: " + p); }
    const pre = await handleTaxonomy(new Request(ORIGIN + "/api/taxonomy/tree", { method: "OPTIONS" }), env());
    assert.equal(pre.status, 204);
  });
  test("tree: 20 groups, 120 sectors, lazy children and rolled-up counts", async () => {
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_nodes WHERE level > 1 AND parent_id != substr(id, 1, length(id) - 3)").n, 0);
    const t = (await G("/tree")).j;
    assert.equal(t.groups.length, 20); assert.equal(t.groups.reduce((a, g) => a + g.sectors.length, 0), 120);
    assert.equal(t.totals.products, one("SELECT COUNT(*) AS n FROM tax_nodes WHERE level = 5 AND status != 'deprecated'").n);
    const s23 = t.groups.flatMap(g => g.sectors).find(s => s.id === "S023");
    assert.equal(s23.counts.products, one("SELECT COUNT(*) AS n FROM tax_nodes WHERE level = 5 AND status != 'deprecated' AND id LIKE 'S023.%'").n);
    const c = (await G("/tree?parent=S023")).j.children;
    assert.deepEqual(c.map(x => x.id), rows("SELECT id FROM tax_nodes WHERE parent_id = 'S023' ORDER BY sort_order, id").map(x => x.id));
    assert.equal(c.reduce((a, x) => a + x.counts.products, 0), s23.counts.products);
    assert.equal((await G("/tree?parent=S023&all=1")).j.nodes.length, one("SELECT COUNT(*) AS n FROM tax_nodes WHERE id LIKE 'S023.%'").n);
    assert.equal((await G("/tree?parent=G01")).j.children.length, t.groups.find(g => g.id === "G01").sectors.length);
    assert.equal((await G("/tree?parent=S9")).status, 400);
    assert.equal((await G("/tree?parent=S999")).status, 404);
    assert.ok(t.groups.find(g => g.id === "G19").sectors.some(x => x.id === "S120"), "the sector S120 (r5) sits in G19");
  });
  test("node and search: path, children, replaced codes; bad ids refused; a hostile query changes nothing", async () => {
    const n = await A("/node?id=S119");
    assert.equal(n.status, 200); assert.equal(n.j.children.length, 7);
    assert.ok(n.j.replaces.some(x => x.id === "S113.05")); assert.ok(n.j.path.length === 1 && n.j.path[0].id === "G01");
    const leaf = await A("/node?id=S119.01.01.01.01");
    assert.equal(leaf.j.path.length, 5); assert.ok(leaf.j.related.some(r => r.kind === "boundary"));
    assert.equal((await G("/node?id=S999")).status, 404);
    assert.equal((await G("/node?id=DROP TABLE")).status, 400);
    const s120 = (await G("/node?id=S120")).j;
    assert.equal(s120.node.group_id, "G19"); assert.deepEqual(s120.children.map(x => x.id), ["S120.01"]);
    assert.equal((await A("/node?id=S023.05.01.01.03")).j.product_roles.length, 3, "HDPE: the canonical item and its two relations");
    assert.ok((await G("/node?id=G01")).j.counts.products > 0);
    assert.ok((await G("/search?q=" + encodeURIComponent("الحرف اليدوية"))).j.results.some(r => r.id === "S119"));
    assert.equal((await G("/search?q=a")).status, 400);
    const h = (await G("/search?tree=1&q=HDPE")).j;
    assert.ok(h.results.some(x => x.id === "S023.05.01.01.03"));
    for (const r of h.results) for (let i = 4; i < r.id.length; i += 3) assert.ok(h.ancestors.some(a => a.id === r.id.slice(0, i)), "ancestor of " + r.id);
    assert.ok((await G("/search?tree=1&q=s023.05")).j.results.every(x => x.id.startsWith("S023.05")));
    const before = one("SELECT COUNT(*) AS n FROM tax_nodes").n;
    await G("/search?q=" + encodeURIComponent("%' OR 1=1 --"));
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_nodes").n, before);
  });
  test("rules (staff): the five standing rules, HDPE roles, the two disputed records, the duplicate-name review {APPROVED 138, KEPT_SEPARATE 29}", async () => {
    const R = (await A("/rules")).j;
    assert.deepEqual(R.rules.map(r => r.code), ["PRODUCT_PRIMARY", "SUPPLIER_ACTIVITY", "APPLICATION_END_USE", "PRODUCT_FAMILY", "PACKAGING_PRIMARY"]);
    assert.deepEqual(R.roles.map(r => r.node_id + ":" + r.role).sort(), ["S023.05.01.01.03:CANONICAL_PRODUCT", "S051.04.01.01.02:APPLICATION_END_USE", "S106.03.01.02.01:INDUSTRY_PROCUREMENT_RELATION"]);
    for (const id of ["S106.03.01.02.01", "S051.04.01.01.02", "S023.05.01.01.03"]) assert.equal((await canonicalOf(db(), id)).node, "S023.05.01.01.03");
    assert.deepEqual(Object.fromEntries(R.disputes.map(x => [x.entity_id, x.owner_decision.primary_sector])), { "013777": "S027", 17813: "S029" });
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_disputes WHERE status = 'PENDING_HUMAN_APPROVAL'").n, 2, "the dispute rows are kept as history");
    assert.deepEqual([R.duplicates.total, R.duplicates.decided, R.duplicates.pending], [168, 1, 167]);
    assert.deepEqual(R.violations, []);
    const V = R.review;
    assert.equal(V.available, true); assert.equal(V.total, 167); assert.equal(V.decisions, 167);
    assert.deepEqual(V.counts, { APPROVED: 138, KEPT_SEPARATE: 29 });
    assert.equal(V.rows.filter(r => r.status === "PENDING_RULE").length, 0, "with the packaging rule (r7) no rule still waits");
    assert.deepEqual(rows("SELECT status, COUNT(*) AS n FROM tax_duplicate_review GROUP BY status ORDER BY status").map(r => r.status + ":" + r.n),
      ["PENDING_HUMAN_REVIEW:31", "RECOMMENDED_PENDING_APPROVAL:120", "SEPARATE_PRODUCTS_RECOMMENDED:16"], "the review rows are not rewritten");
  });
  test("r6 «عائلة المنتج»: the four product-family rulings; the material item stays as a relation; the r5 rows untouched", async () => {
    const V = (await A("/rules")).j.review, row = n => V.rows.find(r => r.n === n);
    const fam = { 75: ["S102", "S102.01.01.01.02", "S024.05.01.01.01"], 80: ["S101", "S101.04.01.01.04", "S033.05.01.01.02"],
      138: ["S105", "S105.01.01.02.03", "S033.05.01.01.05"], 166: ["S042", "S042.04.01.02.03", "S034.02.01.02.01"] };
    for (const [n, [sec, node, material]] of Object.entries(fam)) {
      const r = row(+n);
      assert.equal(r.status, "APPROVED", "row " + n); assert.equal(r.recommended_sector_id, sec); assert.equal(r.recommended_node_id, node);
      assert.equal(r.decision.version, "0.3-r6"); assert.ok(r.decision.basis_ar.startsWith("قرار خالد «عائلة المنتج»"));
      assert.equal(r.recommendation.node_id, material, "the original recommendation stays visible");
      assert.deepEqual(r.nodes.filter(x => x.recommended_role === "PRIMARY_PRODUCT").map(x => x.node_id), [node]);
      assert.equal(r.nodes.find(x => x.node_id === material).recommended_role, "RELATED_PROCUREMENT");
    }
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_duplicate_review_rulings WHERE version = '0.3-r6'").n, 4);
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_duplicate_review_decisions WHERE status = 'PENDING_RULE'").n, 19);
    assert.equal(one("SELECT status FROM tax_duplicate_review_decisions WHERE n = 75").status, "PENDING_RULE");
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_review_decisions_now").n, 167);
    assert.ok((await A("/node?id=S102")).j.review_items.some(x => x.n === 75 && x.status === "APPROVED" && x.recommended_sector_id === "S102"));
  });
  test("r7 «في التغليف S097»: 15 packaging names and 126 under packaging; the material item stays as a relation; 47 and 122 waited for r8; r5/r6 untouched", async () => {
    const V = (await A("/rules")).j.review, row = n => V.rows.find(r => r.n === n);
    const pack = { 28: "S097.01.01.02.01", 29: "S097.04.01.01.04", 46: "S097.04.01.01.03", 74: "S097.03.01.01.02", 86: "S097.01.01.01.02",
      113: "S097.04.02.01.02", 114: "S097.03.01.01.04", 115: "S097.01.01.01.04", 117: "S097.03.01.01.03", 118: "S097.05.01.02.04",
      119: "S097.01.01.02.04", 120: "S097.01.01.01.03", 121: "S097.06.01.02.02", 139: "S097.05.01.01.03", 148: "S097.05.01.01.02", 126: "S097.04.02.01.01" };
    for (const [n, node] of Object.entries(pack)) {
      const r = row(+n);
      assert.equal(r.status, "APPROVED", "row " + n); assert.equal(r.recommended_sector_id, "S097"); assert.equal(r.recommended_node_id, node);
      assert.equal(r.decision.version, "0.3-r7");
      assert.deepEqual(r.nodes.filter(x => x.recommended_role === "PRIMARY_PRODUCT").map(x => x.node_id), [node]);
      assert.ok(r.nodes.filter(x => x.node_id !== node).every(x => x.recommended_role !== "PRIMARY_PRODUCT"), "the other item stays, as a relation");
    }
    for (const n of [47, 122]) assert.equal(row(n).decision.version, "0.3-r8", "r7 did not cover row " + n);
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_duplicate_review_rulings WHERE version = '0.3-r7'").n, 16);
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_duplicate_review_rulings WHERE version = '0.3-r6'").n, 4);
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_duplicate_review_decisions WHERE status = 'PENDING_RULE'").n, 19, "the r5 rows are as written");
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_nodes").n, 6852, "nothing deleted or merged");
    assert.equal(one("SELECT approved_for FROM tax_versions WHERE version = '0.3-r7'").approved_for, "live");
    assert.equal(one("SELECT version FROM tax_changelog WHERE id = 52").version, "0.3-r7");
  });
  test("r8 «S008 - S095»: coveralls under S008, children's play equipment under S095; the other item stays as a relation", async () => {
    const V = (await A("/rules")).j.review, row = n => V.rows.find(r => r.n === n);
    for (const [n, sec, node, other] of [[47, "S008", "S008.04.01.02.02", "S100.04.01.01.01"], [122, "S095", "S095.04.01.01.04", "S113.02.01.01.04"]]) {
      const r = row(n);
      assert.equal(r.status, "APPROVED", "row " + n); assert.equal(r.recommended_sector_id, sec); assert.equal(r.recommended_node_id, node);
      assert.equal(r.decision.version, "0.3-r8");
      assert.deepEqual(r.nodes.filter(x => x.recommended_role === "PRIMARY_PRODUCT").map(x => x.node_id), [node]);
      assert.ok(r.nodes.some(x => x.node_id === other && x.recommended_role !== "PRIMARY_PRODUCT"), "the other item stays, as a relation");
    }
    assert.equal(V.rows.filter(r => r.status === "PENDING_HUMAN_REVIEW").length, 0);
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_duplicate_review_rulings WHERE version = '0.3-r8'").n, 2);
    assert.equal(one("SELECT COUNT(*) AS n FROM tax_nodes").n, 6852, "nothing deleted or merged");
    assert.equal(one("SELECT approved_for FROM tax_versions WHERE version = '0.3-r8'").approved_for, "live");
  });
  test("changes (staff): the 53 log rows", async () => {
    const c = (await A("/changes")).j.rows;
    assert.equal(c.length, 53); assert.equal(c.filter(x => x.version === "0.3-r6").length, 1); assert.equal(c.filter(x => x.version === "0.3-r7").length, 1);
  });
});

describe("visitors and staff", () => {
  test("a visitor gets readable sources, never an internal file; staff (full sign-in) get the technical view; a link session or a member does not", async () => {
    const PATH = /data\/|\.js\b|\.py\b|\.json\b/;
    const pub = await G("/node?id=S023");
    assert.equal(pub.j.admin, false); assert.equal(pub.j.admin_view, undefined);
    assert.ok(!PATH.test(JSON.stringify(pub.j)), "no internal path for a visitor");
    const e = env();
    const admin = await member(e, "u-tax-admin", "owner@mig.test", { plan: "visitor" });
    const staff = await member(e, "u-tax-ed", "editor@mig.test", { staff: "editor", plan: "visitor" });
    const plain = await member(e, "u-tax-m", "member@mig.test");
    const tok = async (m, scope) => (await issueSession(e, m, { scope })).token;
    for (const [m, scope, want] of [[admin, "full", true], [staff, "full", true], [plain, "full", false], [staff, "link", false]]) {
      const r = await G("/node?id=S023", { token: await tok(m, scope), env: e });
      assert.equal(r.status, 200); assert.equal(r.j.admin, want, m.email + " " + scope);
      if (want) { assert.ok(Array.isArray(r.j.admin_view.history) && Array.isArray(r.j.admin_view.linked_records)); assert.ok(r.j.legacy.every(x => "tech_file" in x)); }
      else assert.equal(r.j.admin_view, undefined);
    }
    assert.equal((await G("/node?id=S023", { token: "nope", env: e })).j.admin, false);
    assert.equal(publicText("generic | via tools/a.py"), "generic");
  });
});

describe("visitors of the live site get the tree, search and item details only (madeinuaegate commit 7cd45ee)", () => {
  test("/rules, /changes, /legacy and /review answer 403 admin_only to a visitor, a plain member and a link session; staff still get /rules and /changes", async () => {
    const e = env();
    const plain = await member(e, "u-tax-m2", "member2@mig.test");
    const ed = await member(e, "u-tax-ed2", "editor2@mig.test", { staff: "editor", plan: "visitor" });
    const who = [["visitor", null], ["member", (await issueSession(e, plain, { scope: "full" })).token], ["link session", (await issueSession(e, ed, { scope: "link" })).token], ["bad token", "nope"]];
    for (const [name, token] of who) for (const p of ["/rules", "/changes", "/legacy?platform=EG", "/review"]) {
      const r = await G(p, { token, env: e });
      assert.equal(r.status, 403, name + " " + p); assert.equal(r.j.code, "admin_only", name + " " + p); assert.match(r.j.error, /\//);
    }
    const viaRouter = await worker.fetch(new Request(ORIGIN + "/api/taxonomy/rules"), e, { waitUntil() {} });
    assert.equal(viaRouter.status, 403); assert.equal((await viaRouter.json()).code, "admin_only");
    const r = await A("/rules");
    assert.equal(r.status, 200); assert.equal(r.j.review.total, 167); assert.ok(r.j.rules.length === 5);
    assert.equal((await A("/changes")).status, 200);
    const t = (await issueSession(e, ed, { scope: "full" })).token;
    assert.equal((await G("/rules", { token: t, env: e })).status, 200, "a team editor (cc_staff) with a full sign-in is staff");
  });
  test("public /stats: version, levels, env, public, review counts only; no notes, legacy, procurement, RFQ or verification figures", async () => {
    const s = (await G("/stats")).j;
    assert.deepEqual(Object.keys(s).sort(), ["admin", "env", "legacy", "levels", "public", "review_summary", "version"]);
    assert.deepEqual(s.version, { version: "0.3-r8" }); assert.equal(s.admin, false); assert.equal(s.public, true); assert.equal(s.env, "live");
    assert.deepEqual(s.legacy, []);
    assert.deepEqual(s.review_summary, { total: 167, decisions: 167, counts: { APPROVED: 138, KEPT_SEPARATE: 29 } });
    const lv = {}; for (const x of s.levels) if (x.status === "proposed") lv[x.level] = x.n;
    assert.deepEqual(lv, { 1: 120, 2: 579, 3: 795, 4: 1147, 5: 4199 });
    assert.ok(!/خالد|khaled/i.test(JSON.stringify(s)), "no owner wording in the public stats");
  });
  test("public /node: no decisions, review items, product roles, legacy, replaced codes, technical view or owner wording", async () => {
    for (const id of ["S102", "S097", "S023", "S023.05.01.01.03", "S119", "S120", "G01", "S029", "S027"]) {
      const n = (await G("/node?id=" + id)).j;
      for (const k of ["decisions", "review_items", "product_roles", "replaces", "admin_view", "tech_file", "review"]) assert.equal(n[k], undefined, id + ": " + k + " is not public");
      assert.deepEqual(n.legacy, [], id); assert.equal(n.public, true, id); assert.equal(n.admin, false, id);
      const txt = JSON.stringify(n);
      assert.ok(!/خالد|khaled/i.test(txt), id + ": no owner wording"); assert.ok(!/tech_file|tech_note|approval_note/.test(txt), id);
      assert.ok(!(n.related || []).some(x => x.kind === "boundary"), id + ": no internal boundary links");
      if (n.procurement) assert.deepEqual(n.procurement.source_categories, [], id);
    }
    const n = (await G("/node?id=S102")).j;
    assert.equal(n.node.id, "S102"); assert.ok(n.children.length > 0 && n.path.length === 1 && n.products_total > 0, "the public details stay");
    /* staff keep everything */
    const s = (await A("/node?id=S102")).j;
    assert.equal(s.admin, true); assert.ok(s.review_items.length > 0 && Array.isArray(s.admin_view.history));
    assert.ok((await A("/node?id=S119")).j.replaces.length > 0);
    /* the scrub itself: nested owner wording and internal keys go, ordinary values stay */
    const p = publicNode({ node: { id: "S1", ar: "س", approval_note: "x" }, children: [{ id: "a", note: "قرار خالد" }], related: [{ kind: "boundary" }, { kind: "related", id: "S2" }], legacy: [{ a: 1 }], decisions: [1], procurement: { rfqs_primary: 2, source_categories: [{ n: 1 }] } });
    assert.deepEqual(p, { node: { id: "S1", ar: "س" }, children: [{ id: "a" }], related: [{ kind: "related", id: "S2" }], legacy: [], procurement: { rfqs_primary: 2, rfqs_related: 0, source_categories: [] }, admin: false, public: true });
  });
  test("own-country records: the tree and the details count Egypt's RFQ evidence only (the seed's UAE rows are not shown)", async () => {
    assert.equal(HERE, "EG");
    assert.ok(one("SELECT COUNT(*) AS n FROM rfq_classification WHERE country = 'UAE' AND primary_sector_id IS NOT NULL").n > 0, "the seed holds UAE evidence");
    assert.equal(one("SELECT COUNT(*) AS n FROM rfq_classification WHERE country = 'EG'").n, 0, "and no Egypt evidence");
    const t = (await G("/tree")).j;
    assert.equal(t.totals.rfqs, 0); assert.ok(t.groups.every(g => g.counts.rfqs === 0 && g.sectors.every(x => x.counts.rfqs === 0)));
    const sectors = rows("SELECT DISTINCT primary_sector_id AS id FROM rfq_classification WHERE primary_sector_id IS NOT NULL").map(r => r.id.slice(0, 4));
    for (const id of [...new Set(sectors)]) {
      for (const j of [(await G("/node?id=" + id)).j, (await A("/node?id=" + id)).j]) {
        assert.equal(j.counts.rfqs, 0, id); assert.equal(j.procurement.rfqs_primary, 0, id); assert.equal(j.procurement.rfqs_related, 0, id);
        assert.deepEqual(j.procurement.source_categories, [], id);
      }
      assert.ok((await G("/tree?parent=" + id)).j.children.every(x => x.counts.rfqs === 0), id);
    }
    /* an Egypt row counts: the filter is the country, not "nothing" */
    const d = new D1(); d.db.exec(MIG);
    const sid = sectors[0];
    d.db.exec("INSERT INTO rfq_classification (entity_type, entity_id, country, source_name_ar, source_name_en, source_file, source_record_id, title, primary_sector_id, classification_status) SELECT entity_type, 'eg-test-1', 'EG', source_name_ar, source_name_en, source_file, 'eg-test-1', title, primary_sector_id, classification_status FROM rfq_classification WHERE primary_sector_id IS NOT NULL AND substr(primary_sector_id, 1, 4) = '" + sid + "' LIMIT 1");
    const e2 = { DB: d, ...ENVX };
    assert.equal((await G("/node?id=" + sid, { env: e2 })).j.counts.rfqs, 1);
    assert.equal((await G("/tree", { env: e2 })).j.totals.rfqs, 1);
  });
});

describe("the engine and the rules (pure functions, as on the UAE platform)", () => {
  test("a request is called expired or cancelled only with evidence from its original source", () => {
    const T = "2026-12-12", R = { deadline: "2026-09-07", posted: "2026-08-23" };
    assert.equal(rfqStatus(R, T), "HISTORICAL_CURRENT_STATUS_UNVERIFIED");
    assert.equal(rfqStatus(R, T, { source_state: "CLOSED", proves_status: 1 }), "CANCELLED_OR_EXPIRED");
    assert.equal(rfqStatus(R, T, { source_state: "CLOSED", proves_status: 0 }), "HISTORICAL_CURRENT_STATUS_UNVERIFIED");
    assert.equal(rfqStatus(R, T, { source_state: "ARCHIVED_RECORD", proves_status: 1 }), "HISTORICAL_PROCUREMENT_RECORD");
    assert.equal(rfqStatus({ deadline: "2026-12-30", posted: "2026-12-10" }, T), "AWAITING_REVIEW");
    assert.equal(rfqStatus({ deadline: "2026-12-30", posted: "2026-12-10", rfq_verified: 1, source_verified_at: "2026-12-11" }, T), "CONFIRMED_ACTIVE_RFQ");
    assert.equal(rfqStatus({ deadline: null, posted: "2026-12-01" }, T), "UNVERIFIED_PROCUREMENT_LEAD");
  });
  test("fixed confidence criteria: the words that chose the sector; a vague title gets none", () => {
    const t = classify({ title: "توريد وسادات حماية (Tuff Pads)", description: "توريد وسادات حماية / أنابيب إسفنجية واقية وأربطة كابلات من النايلون، وفق الصور المرجعية المرفقة.", qty: "غير محدد" });
    assert.equal(t.primary, "S023"); assert.equal(t.score, 65); assert.equal(t.band, "MEDIUM");
    assert.deepEqual(t.sectors[0].terms.map(x => x.term).sort(), ["انابيب اسفنجيه", "اربطه كابلات", "نايلون"].sort());
    const v = classify({ title: "طلب توريد مواد", description: "", qty: "" });
    assert.equal(v.primary, null); assert.equal(v.decision, "PENDING_CLASSIFICATION");
    assert.equal(CRITERIA.reduce((n, c) => n + c.points, 0), 100);
    assert.deepEqual(BANDS.map(b => b.min), [80, 60, 40, 0]);
  });
  test("one primary sector per product: the database refuses a second primary row", async () => {
    const d = new D1(); d.db.exec(MIG);
    d.db.exec("INSERT INTO tax_assignments (entity_type, entity_id, node_id, is_primary, assigned_by, assigned_at) VALUES ('product', 'test:p1', 'S023.05.01.01.03', 1, 'test', 'x')");
    assert.throws(() => d.db.exec("INSERT INTO tax_assignments (entity_type, entity_id, node_id, is_primary, assigned_by, assigned_at) VALUES ('product', 'test:p1', 'S029.01.01.01.01', 1, 'raw', 'x')"), /UNIQUE/);
    assert.deepEqual(await primaryViolations(d), []);
  });
});
