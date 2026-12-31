// node --test for «شراكات صناعية» (src/partners.js, migration 0023 — owner 2026-12-31). The switch partners_board ships OFF (503
// feature_off); the team reviews every post (Control Center, content.publish); the board never shows the company; no contacts and no
// promised returns in any text; the plan's monthly posts (matrix key partners); an accepted request alerts the team to introduce the two
// sides. Real index.js + schema (helpers.mjs D1); Resend mocked (fetch throws on anything else). Run: cd worker && npm test
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { D1 } from "./helpers.mjs";
import { issueSession } from "../src/auth.js";
import { storeJson, forgetFeatures, FEATURES } from "../src/flags.js";
import { RETURNS_RX, tenderRef, toAscii } from "../src/partners.js";

const SITE = "https://madeinegyptgate.com", P = "/api/me/partners";
let mails, realFetch;
beforeEach(() => {
  realFetch = globalThis.fetch; mails = [];
  globalThis.fetch = async (input, init = {}) => {
    const u = String(input && input.url ? input.url : input);
    if (u === "https://api.resend.com/emails") { mails.push(JSON.parse(init.body)); return new Response(JSON.stringify({ id: "re_" + mails.length }), { status: 200, headers: { "Content-Type": "application/json" } }); }
    throw new Error("unexpected fetch " + u);
  };
});
afterEach(() => { globalThis.fetch = realFetch; });
const env0 = () => ({ DB: new D1(), ADVISOR_SECRET: "adv-secret-for-tests", CONFIG_SECRET: "test-config-secret-0123456789abcdef-xyz", RESEND_API_KEY: "re_test",
  MAIL_FROM: "منصة صنع في مصر <noreply@madeinegyptgate.com>", TEAM_EMAIL: "team@madeinegyptgate.com", ADMIN_EMAILS: "owner@mig.test" });
async function on(env) {
  const t = new Date().toISOString();
  await env.DB.prepare("INSERT INTO cc_settings (k, scope, v, updated_at) VALUES ('features', 'system', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(storeJson({ partners_board: true }, {}), t).run();
  forgetFeatures(env);
}
async function member(env, id, plan, { scope = "full", email, company = "Co " + id } = {}) {
  const t = new Date().toISOString();
  await env.DB.prepare("INSERT INTO members (id, company, email, plan, verified, created_at, updated_at, email_verified_at, role, name) VALUES (?, ?, ?, ?, 1, ?, ?, ?, 'user', 'Ahmed')").bind(id, company, email || id + "@co.test", plan, t, t, t).run();
  const m = await env.DB.prepare("SELECT * FROM members WHERE id = ?").bind(id).first();
  return (await issueSession(env, m, { scope })).token;
}
async function api(env, method, path, { body, token } = {}) {
  const h = { "CF-Connecting-IP": "198.51.100.50", Origin: SITE };
  if (body !== undefined) h["Content-Type"] = "application/json";
  if (token) h.Authorization = "Bearer " + token;
  const jobs = [];
  const res = await worker.fetch(new Request(SITE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), env, { waitUntil(p) { jobs.push(Promise.resolve(p).catch(() => null)); } });
  await Promise.all(jobs);
  const text = await res.text(); let data = null; try { data = JSON.parse(text); } catch (e) { data = null; }
  return { status: res.status, data };
}
const POST = { kind: "tender_alliance", title: "تحالف لمناقصة توريد كابلات ومحولات", body: "عندنا الكابلات وبندوّر على مصنع محولات يدخل معانا المناقصة دي بالبنود اللي مش عندنا.", needs: "محولات توزيع 500 ك.ف.أ", offers: "كابلات جهد منخفض ومتوسط", sector: "electrical", gov: "cairo", tender_ref: "/tender-item/cables-2027/" };
async function owner(env) { return member(env, "own1", "strategic", { email: "owner@mig.test" }); }

describe("migration 0023 and the switch", () => {
  test("purely additive and idempotent; schema.sql has both tables; the switch ships OFF", () => {
    const sql = readFileSync(new URL("../migrations/0023_partners.sql", import.meta.url), "utf8");
    const code = sql.split("\n").filter(l => !/^\s*--/.test(l)).join("\n");
    assert.doesNotMatch(code, /\b(DROP|DELETE|UPDATE|REPLACE|ALTER)\b/i);
    assert.equal((code.match(/CREATE (TABLE|INDEX) IF NOT EXISTS/g) || []).length, 6);
    const schema = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");
    assert.match(schema, /CREATE TABLE IF NOT EXISTS partner_posts/); assert.match(schema, /CREATE TABLE IF NOT EXISTS partner_requests/);
    const f = FEATURES.find(x => x.key === "partners_board"); assert.ok(f); assert.equal(f.default, false);
  });
  test("switch off → 503 feature_off; signed out → 401; an e-mailed link session → 403", async () => {
    const env = env0(), tk = await member(env, "a1", "premium");
    assert.equal((await api(env, "GET", P + "/board", { token: tk })).data.code, "feature_off");
    await on(env);
    assert.equal((await api(env, "GET", P + "/board")).status, 401);
    const link = await member(env, "a2", "premium", { scope: "link" });
    assert.equal((await api(env, "GET", P + "/board", { token: link })).status, 403);
  });
});

describe("posting, review, the board", () => {
  test("a post waits for the team; the board shows it only once live, without the company; the team is alerted", async () => {
    const env = env0(); await on(env);
    const a = await member(env, "p1", "premium", { company: "Cable Works SAE" }), b = await member(env, "p2", "basic"), adm = await owner(env);
    const r = await api(env, "POST", P, { token: a, body: POST });
    assert.equal(r.status, 201); assert.equal(r.data.post.status, "pending"); assert.equal(r.data.state.used, 1);
    assert.ok(mails.some(m => /إعلان شراكة جديد/.test(m.subject)));
    assert.equal((await api(env, "GET", P + "/board", { token: b })).data.items.length, 0);
    const q = await api(env, "GET", "/api/admin/cc/partners?status=pending", { token: adm });
    assert.equal(q.status, 200); assert.equal(q.data.items.length, 1); assert.equal(q.data.items[0].member.company, "Cable Works SAE");
    const id = r.data.post.id;
    assert.equal((await api(env, "POST", "/api/admin/cc/partners/" + id, { token: adm, body: { status: "rejected", note: "x" } })).status, 422); // a rejection needs its reason
    assert.equal((await api(env, "POST", "/api/admin/cc/partners/" + id, { token: adm, body: { status: "live" } })).status, 200);
    const board = await api(env, "GET", P + "/board", { token: b });
    assert.equal(board.data.items.length, 1);
    assert.doesNotMatch(JSON.stringify(board.data), /Cable Works|p1@co\.test|"member_id"/); // never the company, the e-mail or the member id
    assert.equal(board.data.items[0].tender_ref, "/tender-item/cables-2027/");
    assert.equal((await api(env, "GET", P + "/board?kind=capacity_offer", { token: b })).data.items.length, 0);
    assert.equal((await api(env, "GET", P + "/board?q=" + encodeURIComponent("محولات"), { token: b })).data.items.length, 1);
    const audit = await env.DB.prepare("SELECT * FROM cc_audit WHERE action = 'partner.review'").all();
    assert.equal(audit.results.length, 1);
  });
  test("contacts, links and promised returns are refused; another site's link is not a tender reference", async () => {
    const env = env0(); await on(env);
    const a = await member(env, "c1", "strategic");
    for (const [field, v, code] of [["body", "كلمنا على 01012345678 عشان نتفق على الشراكة بسرعة والتفاصيل كلها", "contact_in_text"], ["offers", "sales@cables.example.com", "contact_in_text"],
      ["body", "شراكة في مصنع ألبان بعائد سنوي 40% مضمون للشريك وأرباح شهرية ثابتة لكل المستثمرين", "no_returns"], ["needs", "أرباح مضمونة", "no_returns"]]) {
      const r = await api(env, "POST", P, { token: a, body: { ...POST, [field]: v } });
      assert.equal(r.status, 422, field + " " + v); assert.equal(r.data.code, code);
    }
    const r = await api(env, "POST", P, { token: a, body: { ...POST, tender_ref: "https://other.example.com/tender/1" } });
    assert.equal(r.status, 422); assert.equal(r.data.errors[0].field, "tender_ref");
    assert.equal((await api(env, "POST", P, { token: a, body: { ...POST, closing: "2001-01-01" } })).status, 422);
  });
  test("the plan: profile 0 → 403 plan (and no board); basic 2 a month → the third is 429", async () => {
    const env = env0(); await on(env);
    const pr = await member(env, "l1", "profile");
    assert.equal((await api(env, "POST", P, { token: pr, body: POST })).data.code, "plan");
    const lockedBoard = await api(env, "GET", P + "/board", { token: pr });
    assert.equal(lockedBoard.data.locked, true); assert.equal(lockedBoard.data.items, undefined);
    const bs = await member(env, "l2", "basic");
    assert.equal((await api(env, "POST", P, { token: bs, body: POST })).status, 201);
    assert.equal((await api(env, "POST", P, { token: bs, body: { ...POST, title: "تحالف تاني لمناقصة محطات" } })).status, 201);
    const third = await api(env, "POST", P, { token: bs, body: { ...POST, title: "تحالف تالت لمناقصة مختلفة" } });
    assert.equal(third.status, 429); assert.equal(third.data.code, "partners_limit");
  });
});

describe("join requests", () => {
  test("ask → the poster sees the message without the name → accept → the requester is told, the team gets both sides to introduce", async () => {
    const env = env0(); await on(env);
    const a = await member(env, "j1", "premium", { company: "Poster Co" }), b = await member(env, "j2", "premium", { company: "Asker Co" }), adm = await owner(env);
    const id = (await api(env, "POST", P, { token: a, body: POST })).data.post.id;
    // not live yet → nobody can ask
    assert.equal((await api(env, "POST", `${P}/${id}/request`, { token: b, body: { message: "عندنا خط محولات جاهز ونقدر نغطي البنود دي" } })).status, 404);
    await api(env, "POST", "/api/admin/cc/partners/" + id, { token: adm, body: { status: "live" } });
    assert.equal((await api(env, "POST", `${P}/${id}/request`, { token: a, body: { message: "ده إعلاني أنا ومش المفروض أطلب" } })).data.code, "own_post");
    assert.equal((await api(env, "POST", `${P}/${id}/request`, { token: b, body: { message: "كلمني واتساب 01098765432 ونتفق" } })).data.code, "contact_in_text");
    const r = await api(env, "POST", `${P}/${id}/request`, { token: b, body: { message: "عندنا خط محولات جاهز ونقدر نغطي البنود دي" } });
    assert.equal(r.status, 201);
    assert.equal((await api(env, "POST", `${P}/${id}/request`, { token: b, body: { message: "مرة تانية لنفس الإعلان ده" } })).data.code, "already_asked");
    const n = await env.DB.prepare("SELECT * FROM notifications WHERE user_id = 'j1'").all();
    assert.ok(n.results.some(x => /طلب انضمام/.test(x.title)));
    let mine = await api(env, "GET", P, { token: a });
    assert.equal(mine.data.posts[0].requests.length, 1); assert.equal(mine.data.posts[0].requests[0].company, ""); // the name only after acceptance
    assert.equal((await api(env, "POST", `${P}/requests/${r.data.request.id}`, { token: b, body: { action: "accept" } })).status, 404); // only the poster accepts
    mails.length = 0;
    assert.equal((await api(env, "POST", `${P}/requests/${r.data.request.id}`, { token: a, body: { action: "accept" } })).data.status, "accepted");
    const intro = mails.find(m => /عرّف شريكين/.test(m.subject));
    assert.ok(intro); assert.match(intro.text, /Poster Co/); assert.match(intro.text, /Asker Co/);
    mine = await api(env, "GET", P, { token: a });
    assert.equal(mine.data.posts[0].requests[0].company, "Asker Co");
    const sent = await api(env, "GET", P, { token: b });
    assert.equal(sent.data.sent[0].status, "accepted");
    assert.equal((await api(env, "POST", `${P}/requests/${r.data.request.id}`, { token: a, body: { action: "decline" } })).status, 409);
  });
  test("close and delete my own post; another member's id is not found", async () => {
    const env = env0(); await on(env);
    const a = await member(env, "d1", "premium"), b = await member(env, "d2", "premium");
    const id = (await api(env, "POST", P, { token: a, body: POST })).data.post.id;
    assert.equal((await api(env, "DELETE", `${P}/${id}`, { token: b })).status, 404);
    assert.equal((await api(env, "POST", `${P}/${id}`, { token: a, body: { action: "close" } })).data.status, "closed");
    assert.equal((await api(env, "DELETE", `${P}/${id}`, { token: a })).data.status, "deleted");
    assert.equal((await api(env, "GET", P, { token: a })).data.posts.length, 0);
  });
});

describe("helpers", () => {
  test("RETURNS_RX catches promised returns, not ordinary numbers", () => {
    for (const s of ["عائد متوقع 30-50% سنوياً", "ROI 40%", "أرباح مضمونة", "20% أرباح شهرية", "guaranteed return", "ربح 25 في المية"]) assert.ok(RETURNS_RX.test(toAscii(s)), s);
    for (const s of ["محولات 500 ك.ف.أ", "خصم 10% على الكميات الكبيرة", "نسبة المكون المحلي 40%", "طاقة 70% متاحة"]) assert.ok(!RETURNS_RX.test(toAscii(s)), s);
  });
  test("tenderRef keeps this site's tender / RFQ pages only", () => {
    const env = {};
    assert.equal(tenderRef("https://madeinegyptgate.com/tender-item/x-1/?a=1#b", env), "/tender-item/x-1/");
    assert.equal(tenderRef("/rfq/abc/", env), "/rfq/abc/");
    assert.equal(tenderRef("https://evil.example/tender-item/x/", env), null);
    assert.equal(tenderRef("/admin/", env), null);
    assert.equal(tenderRef("", env), "");
  });
});
