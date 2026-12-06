// «مفيش حساب من غير دفع» — the owner's rule of 2026-12-04: the directory factories (imported profiles and products) are DATA, not clients.
// A client is whoever claims his company (or adds it), chooses a package and pays; only then does his account open, with exactly his
// package's rights. Real index.js + schema (helpers.mjs D1) + the Control Center modules; Resend mocked, any other URL fails.
// Run: cd worker && npm test
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { D1 } from "./helpers.mjs";
import { issueSession, paidRow } from "../src/auth.js";
import { OWNER_ONLY, ROLE_PERMS } from "../src/acc-base.js";
import { PORTAL_PERMS } from "../src/portal-map.js";
import { PLAN_SCOPE, userOut } from "../src/common.js";
import { yearEndIso } from "../src/advisor.js";

const MIG = readFileSync(new URL("../migrations/0006_admin_center.sql", import.meta.url), "utf8");
const SITE = "https://madeinegyptgate.com", OWNER = "owner@mig.test", CFG = "c".repeat(40), DAY = 86400000;
const FUTURE = "2099-12-31T21:59:00.000Z", PAST = "2020-01-01T00:00:00.000Z";
let sent, realFetch, realWarn;
beforeEach(() => {
  realFetch = globalThis.fetch; realWarn = console.warn; console.warn = () => {}; sent = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    if (url.startsWith("https://api.resend.com/")) { const b = JSON.parse(init.body); sent.push({ to: b.to[0], subject: b.subject, text: b.text }); return new Response(JSON.stringify({ id: "re_" + sent.length }), { status: 200 }); }
    throw new Error("unexpected fetch " + url);
  };
});
afterEach(() => { globalThis.fetch = realFetch; console.warn = realWarn; });
function mkEnv(extra = {}) {
  const DB = new D1(); DB.db.exec(MIG);
  return { DB, AUTH_SECRET: "a".repeat(40), CONFIG_SECRET: CFG, RESEND_API_KEY: "re_test_key_123456", MAIL_FROM: "منصة صنع في مصر <noreply@madeinegyptgate.com>", TEAM_EMAIL: "team@madeinegyptgate.com", ADMIN_EMAILS: OWNER, PLATFORM_KEY: "pk-test-123", ...extra };
}
let seq = 0;
async function mkMember(env, email, o = {}) {
  const id = "pf" + String(++seq).padStart(6, "0"), t = new Date().toISOString();
  await env.DB.prepare("INSERT INTO members (id, company, email, plan, verified, created_at, updated_at, plan_expires, email_verified_at, role) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, o.company || "Co " + id, email, o.plan || "visitor", o.verified === 0 ? 0 : 1, t, t, o.expires || "", o.unconfirmed ? "" : t, o.role || "user").run();
  if (o.staff) await env.DB.prepare("INSERT INTO cc_staff (member_id, role, added_at, updated_at) VALUES (?, ?, 'x', 'x')").bind(id, o.staff).run();
  return env.DB.prepare("SELECT * FROM members WHERE id = ?").bind(id).first();
}
const tok = async (env, m) => (await issueSession(env, m)).token;
let ipn = 0;
async function api(env, method, path, { token, body, headers = {} } = {}) {
  const h = { "CF-Connecting-IP": "198.51.100." + (1 + (ipn++ % 250)), "User-Agent": "Mozilla/5.0 test", Origin: SITE, ...headers };
  if (body !== undefined) h["Content-Type"] = "application/json";
  if (token) h.Authorization = "Bearer " + token;
  const p = [], ctx = { waitUntil(x) { p.push(Promise.resolve(x).catch(() => null)); } };
  const res = await worker.fetch(new Request(SITE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), env, ctx);
  while (p.length) await p.shift();
  const text = await res.text(); let data = null; try { data = JSON.parse(text); } catch (e) { data = null; }
  return { status: res.status, data, text };
}
const codeOf = email => { const m = [...sent].reverse().find(s => s.to === email && /code|كود/.test(s.subject)); return m && m.text.match(/\b(\d{6})\b/)[1]; };
async function codeVerify(env, email) {
  const r0 = await api(env, "POST", "/api/auth/request", { body: { email } });
  assert.deepEqual([r0.status, r0.data], [200, { ok: true }], "the request answers the same for every address (no oracle)");
  return api(env, "POST", "/api/auth/verify", { body: { email, code: codeOf(email) } });
}
const rows = async (env, email) => (await env.DB.prepare("SELECT id, plan FROM members WHERE lower(email) = ?").bind(email).all()).results;

describe("sign-in: no account without payment (auth.js verify)", () => {
  test("an unknown mailbox: the request looks the same; after the right code 403 not_registered (AR + EN), NO row created, nothing signed", async () => {
    const env = mkEnv();
    const r = await codeVerify(env, "stranger@fac.test");
    assert.deepEqual([r.status, r.data.code, r.data.register], [403, "not_registered", "register/"]);
    assert.equal(r.data.error, "البريد ده مش مسجّل كعضو. سجّل شركتك واختار باقتك وادفع، وحسابك بيتفتح بعد الدفع. / This e-mail is not a member yet: register your company, choose a package and pay; your account opens after payment.");
    assert.deepEqual(await rows(env, "stranger@fac.test"), []);
    assert.equal(await env.DB.prepare("SELECT COUNT(*) AS n FROM auth_sessions").first("n"), 0);
    // a wrong code is still 401 (nothing about the account is revealed before the mailbox is proven)
    await api(env, "POST", "/api/auth/request", { body: { email: "other@fac.test" } });
    const good = codeOf("other@fac.test"), bad = good === "000000" ? "111111" : "000000";
    assert.equal((await api(env, "POST", "/api/auth/verify", { body: { email: "other@fac.test", code: bad } })).status, 401);
  });
  test("a visitor (unpaid) row is refused the same way and stays as it was", async () => {
    const env = mkEnv(), v = await mkMember(env, "buyer@b.test");
    const r = await codeVerify(env, "buyer@b.test");
    assert.deepEqual([r.status, r.data.code], [403, "not_registered"]);
    assert.deepEqual(await rows(env, "buyer@b.test"), [{ id: v.id, plan: "visitor" }]);
    assert.equal(await env.DB.prepare("SELECT COUNT(*) AS n FROM auth_sessions").first("n"), 0);
  });
  test("a paid member signs in with exactly his package; an EXPIRED paid plan still signs in (to renew), as visitor rights", async () => {
    const env = mkEnv();
    await mkMember(env, "paid@f.test", { plan: "premium", expires: FUTURE });
    let r = await codeVerify(env, "paid@f.test");
    assert.equal(r.status, 200, r.text); assert.deepEqual([r.data.user.plan, r.data.user.role], ["premium", "member"]);
    await mkMember(env, "lapsed@f.test", { plan: "basic", expires: PAST });
    r = await codeVerify(env, "lapsed@f.test");
    assert.equal(r.status, 200, r.text); assert.deepEqual([r.data.user.plan, r.data.user.markets], ["visitor", []], "signed in to renew, no rights of a plan in force");
    // an expired paid row beside a newer visitor row of the same mailbox: the paid one opens
    const old = await mkMember(env, "two@f.test", { plan: "partner", expires: PAST });
    await mkMember(env, "two@f.test");
    r = await codeVerify(env, "two@f.test");
    assert.equal(r.status, 200, r.text); assert.equal(r.data.user.id, old.id);
  });
  test("staff sign in without a plan: cc_staff, role admin / seo, ADMIN_EMAILS (its first sign-in opens the owner's account), a team-portal account", async () => {
    const env = mkEnv();
    await mkMember(env, "sup@mig.test", { staff: "support" });
    await mkMember(env, "flag@mig.test", { role: "admin" });
    await mkMember(env, "seo@mig.test", { role: "seo" });
    await mkMember(env, "team@portal.test", { company: "فريق المنصة" });
    for (const e of ["sup@mig.test", "flag@mig.test", "seo@mig.test", "team@portal.test"]) assert.equal((await codeVerify(env, e)).status, 200, e);
    assert.deepEqual(await rows(env, OWNER), []);
    const o = await codeVerify(env, OWNER);
    assert.equal(o.status, 200, o.text); assert.equal(o.data.user.role, "admin");
    assert.equal((await rows(env, OWNER)).length, 1, "the owner's own account (bootstrap)");
    // a disabled staff row is not staff any more
    const gone = await mkMember(env, "gone@mig.test", { staff: "editor" });
    await env.DB.prepare("UPDATE cc_staff SET disabled_at = 'x' WHERE member_id = ?").bind(gone.id).run();
    assert.equal((await codeVerify(env, "gone@mig.test")).data.code, "not_registered");
  });
  test("the store review address: only while store_review_signin is on, and only a PRE-CREATED account — never created by the sign-in", async () => {
    const env = mkEnv({ ADVISOR_SECRET: "adv-secret-for-tests" }), REV = "review@madeinegyptgate.com", CODE = "582901";
    const owner = await mkMember(env, OWNER), ot = await tok(env, owner);
    assert.equal((await api(env, "PUT", "/api/admin/cc/dev/review", { token: ot, body: { email: REV, code: CODE, days: 14 } })).status, 200);
    assert.equal((await api(env, "PUT", "/api/admin/cc/dev/features", { token: ot, body: { features: { store_review_signin: true } } })).status, 200);
    let r = await api(env, "POST", "/api/auth/verify", { body: { email: REV, code: CODE } });
    assert.deepEqual([r.status, r.data.code], [403, "not_registered"], "no account yet: nothing is created");
    assert.deepEqual(await rows(env, REV), []);
    const rv = await mkMember(env, REV); // the owner pre-creates the reviewer's account (no plan: the switch is his exception)
    r = await api(env, "POST", "/api/auth/verify", { body: { email: REV, code: CODE } });
    assert.equal(r.status, 200, r.text); assert.equal(r.data.user.id, rv.id);
    assert.equal((await api(env, "PUT", "/api/admin/cc/dev/features", { token: ot, body: { features: { store_review_signin: false } } })).status, 200);
    r = await codeVerify(env, REV); // switch off: an ordinary visitor row → refused
    assert.deepEqual([r.status, r.data.code], [403, "not_registered"]);
  });
  test("paidRow: the raw plan (an expired paid plan counts, visitor / unknown do not); PLAN_SCOPE.visitor = []", () => {
    assert.deepEqual([{ plan: "basic", plan_expires: PAST }, { plan: "profile" }, { plan: "visitor" }, { plan: "" }, { plan: "gold" }, null].map(paidRow), [true, true, false, false, false, false]);
    assert.deepEqual(PLAN_SCOPE.visitor, []);
    assert.deepEqual(userOut({}, { id: "x", email: "v@x.test", plan: "visitor" }).markets, []);
  });
});

describe("register → pay → account (+ the claimed directory company)", () => {
  test("a signup with ?claim=<ref>: no account before payment; at activation the account opens and a PENDING claim waits for the team", async () => {
    const env = mkEnv(), owner = await mkMember(env, OWNER), ot = await tok(env, owner);
    const body = { kind: "signup", target_type: "plan", target_id: "basic", target_name: "basic", name: "Ahmed Ali", company: "Delta Co", email: "new@delta.test", phone: "01001234567", message: "apply basic",
      payload: { plan: "basic", company: "Delta Co", terms: true, factory_ref: "12" } };
    let r = await api(env, "POST", "/api/inquiries", { body });
    assert.equal(r.status, 201, r.text);
    const inq = await env.DB.prepare("SELECT payload_json FROM inquiries WHERE ref = ?").bind(r.data.ref).first();
    assert.equal(JSON.parse(inq.payload_json).factory_ref, "12", "kept with the application");
    const ev = await env.DB.prepare("SELECT body FROM inquiry_events WHERE type = 'status' AND buyer_visible = 1 ORDER BY id DESC LIMIT 1").first("body");
    assert.match(ev, /حسابك بيتفتح بعد الدفع/);
    assert.deepEqual(await rows(env, "new@delta.test"), [], "no account yet");
    assert.equal((await codeVerify(env, "new@delta.test")).data.code, "not_registered");
    const inv = await env.DB.prepare("SELECT * FROM cc_invoices WHERE email = 'new@delta.test'").first();
    assert.equal(inv.plan, "basic");
    r = await api(env, "POST", `/api/admin/cc/pay/invoices/${inv.no}/mark-paid`, { token: ot, body: { manual_ref: "INSTAPAY-REF-1", confirm: inv.no } });
    assert.equal(r.status, 200, r.text);
    const m = await env.DB.prepare("SELECT * FROM members WHERE email = 'new@delta.test'").first();
    assert.equal(m.plan, "basic"); assert.ok(m.plan_expires > new Date().toISOString());
    assert.equal(m.factory_ref, "", "nothing linked before the team approves");
    const cr = await env.DB.prepare("SELECT * FROM cc_company_requests WHERE member_id = ?").bind(m.id).all();
    assert.deepEqual(cr.results.map(x => [x.kind, x.state, x.factory_ref]), [["claim", "pending", "12"]]);
    const au = await env.DB.prepare("SELECT after_json FROM cc_audit WHERE action = 'member.company_request' AND target_id = ?").bind(cr.results[0].id).first("after_json");
    assert.equal(JSON.parse(au).via, "registration");
    const s = await codeVerify(env, "new@delta.test");
    assert.equal(s.status, 200, s.text); assert.equal(s.data.user.plan, "basic");
  });
  test("a claim is not made for a company another account holds, an unknown ref, or a plan without a company profile; a bad ref is not kept", async () => {
    const env = mkEnv(), owner = await mkMember(env, OWNER), ot = await tok(env, owner);
    await mkMember(env, "holder@f.test", { plan: "basic", expires: FUTURE }).then(h => env.DB.prepare("UPDATE members SET factory_ref = '12' WHERE id = ?").bind(h.id).run());
    const apply = (email, ref, plan = "basic") => api(env, "POST", "/api/inquiries", { body: { kind: "signup", target_type: "plan", target_id: plan, target_name: plan, name: "Ahmed Ali", company: "X Co", email, phone: "01001234567", message: "apply", payload: { plan, company: "X Co", terms: true, factory_ref: ref } } });
    const pay = async email => { const inv = await env.DB.prepare("SELECT * FROM cc_invoices WHERE email = ?").bind(email).first(); return api(env, "POST", `/api/admin/cc/pay/invoices/${inv.no}/mark-paid`, { token: ot, body: { manual_ref: "REF-" + inv.no, confirm: inv.no } }); };
    const claims = async email => (await env.DB.prepare("SELECT COUNT(*) AS n FROM cc_company_requests r JOIN members m ON m.id = r.member_id WHERE m.email = ?").bind(email).first("n"));
    assert.equal((await apply("a@x.test", "12")).status, 201); assert.equal((await pay("a@x.test")).status, 200);
    assert.equal(await claims("a@x.test"), 0, "the listing is linked to another account");
    const r = await apply("b@x.test", "javascript:alert(1)");
    assert.equal(JSON.parse((await env.DB.prepare("SELECT payload_json FROM inquiries WHERE ref = ?").bind(r.data.ref).first()).payload_json).factory_ref, undefined);
    assert.equal((await apply("c@x.test", "999999")).status, 201); assert.equal((await pay("c@x.test")).status, 200);
    assert.equal(await claims("c@x.test"), 0, "no such directory row");
  });
});

describe("plans without an invoice: owner + admin (owner 2026-12-06), with a reason", () => {
  test("members.plan: the owner and an admin give a comp only with a reason (audited); never the limited admin, X-Platform-Key or the team portal", async () => {
    assert.ok(!OWNER_ONLY.has("members.plan")); assert.ok(ROLE_PERMS.admin.includes("members.plan")); assert.ok(!ROLE_PERMS.manager.includes("members.plan")); assert.ok(!ROLE_PERMS.platform.includes("members.plan")); assert.ok(!PORTAL_PERMS.includes("members.plan"));
    const env = mkEnv(), owner = await mkMember(env, OWNER), ot = await tok(env, owner), adm = await mkMember(env, "adm@mig.test", { staff: "admin", role: "admin" }), at = await tok(env, adm);
    const f = await mkMember(env, "f@f.test");
    let r = await api(env, "POST", `/api/admin/cc/members/${f.id}/plan`, { token: at, body: { plan: "strategic" } });
    assert.deepEqual([r.status, r.data.code], [400, "reason_required"], "an admin states the reason too");
    r = await api(env, "POST", `/api/admin/cc/members/${f.id}/plan`, { token: at, body: { plan: "strategic", reason: "عميل دفع تحويل بنكي" } });
    assert.equal(r.status, 200, r.text);
    assert.match(await env.DB.prepare("SELECT summary FROM cc_audit WHERE action = 'member.plan' ORDER BY id DESC LIMIT 1").first("summary"), /عميل دفع تحويل بنكي/);
    const lim = await mkMember(env, "rfqs@madeinegyptgate.com", { staff: "admin", role: "admin" });
    r = await api(env, "POST", `/api/admin/cc/members/${f.id}/plan`, { token: await tok(env, lim), body: { plan: "basic", reason: "مدير محدود" } });
    assert.deepEqual([r.status, r.data.code], [403, "forbidden"], "the limited admin (rfqs@) never gives a plan");
    r = await api(env, "POST", `/api/admin/cc/members/${f.id}/plan`, { headers: { "X-Platform-Key": "pk-test-123" }, body: { plan: "strategic", reason: "auto" } });
    assert.equal(r.status, 403);
    r = await api(env, "POST", `/api/admin/cc/members/${f.id}/plan`, { token: ot, body: { plan: "basic" } });
    assert.deepEqual([r.status, r.data.code], [400, "reason_required"]);
    r = await api(env, "POST", `/api/admin/cc/members/${f.id}/plan`, { token: ot, body: { plan: "basic", plan_until: "2027-12-31", reason: "دفع نقداً في المعرض" } });
    assert.equal(r.status, 200, r.text);
    const a = await env.DB.prepare("SELECT summary FROM cc_audit WHERE action = 'member.plan' ORDER BY id DESC LIMIT 1").first("summary");
    assert.match(a, /دفع نقداً في المعرض/);
    assert.equal((await api(env, "POST", `/api/admin/cc/members/${f.id}/plan`, { token: ot, body: { plan: "visitor" } })).status, 200, "removing a plan needs no reason");
    // an invitation only for an account that can sign in
    r = await api(env, "POST", `/api/admin/cc/members/${f.id}/invite`, { token: at, body: {} });
    assert.deepEqual([r.status, r.data.code], [409, "not_paid"]);
    // the session revoke stays an admin's tool (members.write)
    assert.equal((await api(env, "POST", `/api/admin/cc/members/${f.id}/sessions/revoke`, { token: at })).status, 200);
  });
  test("the old /inbox console (POST /api/admin/members): a plan or an end date = owner only + reason; X-Platform-Key never; profile fields unchanged", async () => {
    const env = mkEnv(), owner = await mkMember(env, OWNER), ot = await tok(env, owner), flag = await mkMember(env, "flag@mig.test", { role: "admin" }), ft = await tok(env, flag);
    let r = await api(env, "POST", "/api/admin/members", { headers: { "X-Platform-Key": "pk-test-123" }, body: { email: "x@f.test", plan: "strategic" } });
    assert.deepEqual([r.status, r.data.code], [403, "owner_only"]);
    assert.deepEqual(await rows(env, "x@f.test"), [], "nothing created");
    r = await api(env, "POST", "/api/admin/members", { token: ft, body: { email: "x@f.test", plan: "basic", reason: "عميل قديم" } });
    assert.deepEqual([r.status, r.data.code], [403, "owner_only"], "an admin (legacy flag) is not the owner");
    r = await api(env, "POST", "/api/admin/members", { token: ot, body: { email: "x@f.test", plan_expires: "2030-01-01" } });
    assert.deepEqual([r.status, r.data.code], [400, "reason_required"], "a longer period is a comp too");
    r = await api(env, "POST", "/api/admin/members", { token: ot, body: { email: "x@f.test", plan: "basic", reason: "عميل دفع نقداً" } });
    assert.equal(r.status, 200, r.text); assert.equal(r.data.user.plan, "basic");
    const ev = await env.DB.prepare("SELECT data FROM events WHERE type = 'member_set' ORDER BY id DESC LIMIT 1").first("data");
    assert.equal(JSON.parse(ev).reason, "عميل دفع نقداً");
    r = await api(env, "POST", "/api/admin/members", { token: ft, body: { email: "x@f.test", sector: "الصناعات البلاستيكية" } });
    assert.equal(r.status, 200, "an admin still edits the profile fields");
  });
  test("advisor upsertVerified / session: a platform-activated partner plan ends after a paid year (Cairo day end), a repeat keeps it", async () => {
    const env = mkEnv({ ADVISOR_SECRET: "adv-secret-for-tests" });
    const act = () => api(env, "POST", "/api/advisor/activation", { headers: { "X-Platform-Key": "pk-test-123" }, body: { member_id: "adv-1", email: "core@f.test", company: "Core", plan: "partner" } });
    const r = await act();
    assert.ok(r.status < 300, r.text);
    const m = await env.DB.prepare("SELECT plan, plan_expires FROM members WHERE id = 'adv-1'").first();
    assert.equal(m.plan, "partner");
    const days = (Date.parse(m.plan_expires) - Date.now()) / DAY;
    assert.ok(days > 364 && days < 367, m.plan_expires);
    assert.equal(m.plan_expires, yearEndIso());
    await act();
    assert.equal((await env.DB.prepare("SELECT plan_expires FROM members WHERE id = 'adv-1'").first("plan_expires")), m.plan_expires, "a repeated activation never extends it");
  });
});
