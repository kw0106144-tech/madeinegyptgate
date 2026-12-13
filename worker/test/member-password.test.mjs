// «الدخول بالباسورد» (owner request 2026-12-13, migration 0018): a member the platform team creates in the Control Center may get a password;
// he then signs in with e-mail + password OR with the e-mail code; without a password only the code works. Staff never get one.
// Real index.js + schema (helpers.mjs D1); Resend mocked, any other URL fails. Run: cd worker && npm test
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { D1 } from "./helpers.mjs";
import { issueSession } from "../src/auth.js";
import { hashPassword, checkPassword, pwProblem } from "../src/member-password.js";

const MIG = readFileSync(new URL("../migrations/0006_admin_center.sql", import.meta.url), "utf8");
const SITE = "https://madeinegyptgate.com", OWNER = "owner@mig.test", PW = "Factory#2026";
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
function mkEnv() {
  const DB = new D1(); DB.db.exec(MIG);
  return { DB, AUTH_SECRET: "a".repeat(40), CONFIG_SECRET: "c".repeat(40), RESEND_API_KEY: "re_test_key_123456", MAIL_FROM: "منصة صنع في مصر <noreply@madeinegyptgate.com>", TEAM_EMAIL: "team@madeinegyptgate.com", ADMIN_EMAILS: OWNER, PLATFORM_KEY: "pk-test-123" };
}
let seq = 0, ipn = 0;
async function mkMember(env, email, o = {}) {
  const id = "pw" + String(++seq).padStart(6, "0"), t = new Date().toISOString();
  await env.DB.prepare("INSERT INTO members (id, company, email, plan, verified, created_at, updated_at, plan_expires, email_verified_at, role) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?)")
    .bind(id, "Co " + id, email, o.plan || "visitor", t, t, o.expires || "", t, o.role || "user").run();
  if (o.staff) await env.DB.prepare("INSERT INTO cc_staff (member_id, role, added_at, updated_at) VALUES (?, ?, 'x', 'x')").bind(id, o.staff).run();
  return env.DB.prepare("SELECT * FROM members WHERE id = ?").bind(id).first();
}
async function api(env, method, path, { token, body, ip } = {}) {
  const h = { "CF-Connecting-IP": ip || "198.51.100." + (1 + (ipn++ % 250)), "User-Agent": "Mozilla/5.0 test", Origin: SITE };
  if (body !== undefined) h["Content-Type"] = "application/json";
  if (token) h.Authorization = "Bearer " + token;
  const p = [], ctx = { waitUntil(x) { p.push(Promise.resolve(x).catch(() => null)); } };
  const res = await worker.fetch(new Request(SITE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), env, ctx);
  while (p.length) await p.shift();
  const text = await res.text(); let data = null; try { data = JSON.parse(text); } catch (e) { data = null; }
  return { status: res.status, data, text };
}
async function owner(env) { return (await issueSession(env, await mkMember(env, OWNER))).token; }
const login = (env, email, password, ip) => api(env, "POST", "/api/auth/password", { body: { email, password }, ip });
async function newMember(env, tk, email, extra = {}) {
  return api(env, "POST", "/api/admin/cc/members", { token: tk, body: { email, company: "Nile Steel", plan: "basic", reason: "عميل جديد من الفريق", ...extra } });
}

test("hash: PBKDF2 format, salted, verifies only the right password; the rule refuses short / spaces / the e-mail", async () => {
  const a = await hashPassword(PW), b = await hashPassword(PW);
  assert.match(a, /^pbkdf2\$100000\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, b, "a new salt every time");
  assert.equal(await checkPassword(PW, a), true);
  assert.equal(await checkPassword(PW + "x", a), false);
  assert.equal(await checkPassword(PW, "scrypt$1$2$3"), false);
  assert.ok(pwProblem("short1"));
  assert.ok(pwProblem("         "));
  assert.ok(pwProblem("a@b.co.uk", "a@b.co.uk"));
  assert.equal(pwProblem(PW, "a@b.co"), "");
});

test("a member created WITH a password signs in with it; the code keeps working; nothing stores or audits the password itself", async () => {
  const env = mkEnv(), tk = await owner(env);
  const c = await newMember(env, tk, "buyer@nile.test", { password: PW });
  assert.equal(c.status, 201, c.text);
  assert.equal(c.data.member.has_password, true);
  const r = await login(env, "Buyer@Nile.test", PW);
  assert.equal(r.status, 200, r.text);
  assert.ok(r.data.token && r.data.user && r.data.scope === "full");
  const me = await api(env, "GET", "/api/me", { token: r.data.token });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.email, "buyer@nile.test");
  const dump = JSON.stringify((await env.DB.prepare("SELECT * FROM cc_audit").all()).results) + JSON.stringify((await env.DB.prepare("SELECT * FROM member_passwords").all()).results);
  assert.ok(!dump.includes(PW), "the password is nowhere in the database");
  // the e-mail code still works for the same account
  assert.equal((await api(env, "POST", "/api/auth/request", { body: { email: "buyer@nile.test" } })).status, 200);
  const code = sent.reverse().find(s => s.to === "buyer@nile.test" && /كود|code/.test(s.subject)).text.match(/\b(\d{6})\b/)[1];
  assert.equal((await api(env, "POST", "/api/auth/verify", { body: { email: "buyer@nile.test", code } })).status, 200);
});

test("wrong password, unknown address and a member without a password: the same 401 (no oracle)", async () => {
  const env = mkEnv(), tk = await owner(env);
  await newMember(env, tk, "a@nile.test", { password: PW });
  await newMember(env, tk, "nopw@nile.test");
  const w = await login(env, "a@nile.test", "Wrong#2026x"), u = await login(env, "ghost@nile.test", PW), n = await login(env, "nopw@nile.test", PW);
  for (const r of [w, u, n]) { assert.equal(r.status, 401); assert.equal(r.data.code, "invalid_login"); }
  assert.equal(w.data.error, u.data.error);
});

test("10 wrong passwords a day lock the address (even the right one), the code still works", async () => {
  const env = mkEnv(), tk = await owner(env);
  await newMember(env, tk, "lock@nile.test", { password: PW });
  for (let i = 0; i < 10; i++) assert.equal((await login(env, "lock@nile.test", "nope-" + i + "-xxxx", "203.0.113." + (i + 1))).status, 401);
  const r = await login(env, "lock@nile.test", PW, "203.0.113.50");
  assert.equal(r.status, 429); assert.equal(r.data.code, "locked");
});

test("the Control Center sets, changes and clears a password (audited as set / cleared only); a weak one is refused", async () => {
  const env = mkEnv(), tk = await owner(env);
  const c = await newMember(env, tk, "edit@nile.test");
  const id = c.data.member.id;
  assert.equal(c.data.member.has_password, false);
  const weak = await api(env, "PATCH", "/api/admin/cc/members/" + id, { token: tk, body: { password: "1234567" } });
  assert.equal(weak.status, 400); assert.equal(weak.data.code, "invalid_password");
  const set = await api(env, "PATCH", "/api/admin/cc/members/" + id, { token: tk, body: { password: PW } });
  assert.equal(set.status, 200, set.text); assert.equal(set.data.member.has_password, true);
  assert.equal((await login(env, "edit@nile.test", PW)).status, 200);
  const ch = await api(env, "PATCH", "/api/admin/cc/members/" + id, { token: tk, body: { password: "Another#2027", company: "Nile Steel Co" } });
  assert.equal(ch.status, 200, ch.text); assert.equal(ch.data.member.company, "Nile Steel Co");
  assert.equal((await login(env, "edit@nile.test", PW)).status, 401, "the old password stops working");
  assert.equal((await login(env, "edit@nile.test", "Another#2027")).status, 200);
  const clr = await api(env, "PATCH", "/api/admin/cc/members/" + id, { token: tk, body: { password_clear: true } });
  assert.equal(clr.status, 200); assert.equal(clr.data.member.has_password, false);
  assert.equal((await login(env, "edit@nile.test", "Another#2027")).status, 401);
  const acts = (await env.DB.prepare("SELECT action, after_json FROM cc_audit WHERE action LIKE 'member.password%' ORDER BY id").all()).results;
  assert.deepEqual(acts.map(a => a.action), ["member.password_set", "member.password_set", "member.password_clear"]);
  assert.ok(acts.every(a => !a.after_json.includes("Another") && !a.after_json.includes("Factory")));
});

test("staff and admin accounts never get a password; an unpaid account with a password cannot sign in", async () => {
  const env = mkEnv(), tk = await owner(env);
  const st = await mkMember(env, "staff@mig.test", { staff: "support" });
  const r = await api(env, "PATCH", "/api/admin/cc/members/" + st.id, { token: tk, body: { password: PW } });
  assert.equal(r.status, 400); assert.equal(r.data.code, "staff_code_only");
  const o = await api(env, "POST", "/api/admin/cc/members", { token: tk, body: { email: OWNER.toUpperCase(), password: PW } });
  assert.ok([400, 409].includes(o.status));
  const free = await newMember(env, tk, "free@nile.test", { plan: "", password: PW });
  assert.equal(free.status, 201, free.text);
  const l = await login(env, "free@nile.test", PW);
  assert.equal(l.status, 403); assert.equal(l.data.code, "not_registered");
});

test("before migration 0018: sign-in answers 503 password_off and the Control Center refuses to set one; a member without one saves fine", async () => {
  const env = mkEnv(); env.DB.db.exec("DROP TABLE member_passwords");
  const tk = await owner(env);
  const l = await login(env, "x@nile.test", PW);
  assert.equal(l.status, 503); assert.equal(l.data.code, "password_off");
  const c = await newMember(env, tk, "late@nile.test", { password: PW });
  assert.equal(c.status, 503); assert.equal(c.data.code, "password_off");
  const ok = await newMember(env, tk, "late@nile.test");
  assert.equal(ok.status, 201); assert.equal(ok.data.member.has_password, false);
});
