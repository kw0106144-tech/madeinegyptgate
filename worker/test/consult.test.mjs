// node --test for «استشارات» (src/consult.js, migration 0022 — owner 2026-12-30): a member uploads a tender booklet, Claude from Anthropic
// reads it (MOCKED here: env.__consultDeps.client — no request ever leaves; fetch throws on anything), the result is stored for him only.
// The switch consult_tool ships OFF (503 feature_off); without 0022 → 503 consult_off; without the key → 503 key_off; the plan's monthly
// allowance (matrix key consult); an e-mailed link session is refused; the file's kind comes from its bytes. Run: cd worker && npm test
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { D1 } from "./helpers.mjs";
import { issueSession } from "../src/auth.js";
import { storeJson, forgetFeatures, FEATURES } from "../src/flags.js";
import { kindOf, docxText, zipEntry, clean, SCHEMA, CONSULT_MODEL } from "../src/consult.js";

const SITE = "https://madeinegyptgate.com", P = "/api/me/consult";
let realFetch;
beforeEach(() => { realFetch = globalThis.fetch; globalThis.fetch = async (u) => { throw new Error("unexpected fetch " + String(u && u.url ? u.url : u)); }; });
afterEach(() => { globalThis.fetch = realFetch; });

const RESULT = {
  summary: { title: "توريد كابلات نحاس", issuer: "جهة اختبار", reference: "T-1", scope: "توريد", closing: "2027-01-20", bid_bond: "1%", site_visit: "", submission: "مظروفين", duration: "90 يوم", language: "العربية" },
  requirements: [{ id: "R1", category: "technical", text: "مطابقة IEC 60502", mandatory: true, evidence: "شهادة اختبار", ref: "بند 3" }, { id: "R2", category: "weird", text: "x", mandatory: false, evidence: "", ref: "" }],
  exclusion_risks: [{ risk: "عدم تقديم التأمين", why: "شرط", avoid: "قدّمه", ref: "بند 5" }], evaluation: [], boq: [{ item: "كابل", unit: "م", qty: "1000", notes: "", ref: "جدول 1" }],
  hidden_costs: [], documents: [{ name: "السجل التجاري", notes: "", ref: "بند 2" }], staff: [], clarifications: [], proposal_outline: [{ section: "المقدمة", purpose: "تعريف", include: ["نبذة"], covers: ["R1"] }], not_found: ["موعد الزيارة"],
};
function fakeClient({ stop = "end_turn", text = JSON.stringify(RESULT), calls = [] } = {}) {
  return { calls, beta: { messages: { stream(params) { calls.push(params); return { finalMessage: async () => ({ model: CONSULT_MODEL, stop_reason: typeof stop === "function" ? stop(calls.length) : stop, usage: { input_tokens: 1234, output_tokens: 567 }, content: [{ type: "thinking", thinking: "" }, { type: "text", text }] }) }; } } } };
}
const env0 = extra => ({ DB: new D1(), ADVISOR_SECRET: "adv-secret-for-tests", CONFIG_SECRET: "test-config-secret-0123456789abcdef-xyz", ADMIN_EMAILS: "owner@mig.test", ...(extra || {}) });
async function setF(env, values) {
  const t = new Date().toISOString();
  await env.DB.prepare("INSERT INTO cc_settings (k, scope, v, updated_at) VALUES ('features', 'system', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(storeJson(values, {}), t).run();
  forgetFeatures(env);
}
async function member(env, id, plan, { scope = "full", email } = {}) {
  const t = new Date().toISOString();
  await env.DB.prepare("INSERT INTO members (id, company, email, plan, verified, created_at, updated_at, email_verified_at, role, name) VALUES (?, 'Cable Co', ?, ?, 1, ?, ?, ?, 'user', 'Ahmed')").bind(id, email || id + "@co.test", plan, t, t, t).run();
  const m = await env.DB.prepare("SELECT * FROM members WHERE id = ?").bind(id).first();
  return (await issueSession(env, m, { scope })).token;
}
const PDF = () => new Uint8Array([...new TextEncoder().encode("%PDF-1.7\n"), ...new Uint8Array(400).fill(65)]);
async function upload(env, token, bytes, name, { lang = "ar" } = {}) {
  const fd = new FormData(); fd.append("file", new Blob([bytes]), name); fd.append("lang", lang);
  const jobs = [];
  const res = await worker.fetch(new Request(SITE + P, { method: "POST", headers: { Authorization: "Bearer " + token, Origin: SITE, "CF-Connecting-IP": "198.51.100.40" }, body: fd }), env, { waitUntil(p) { jobs.push(Promise.resolve(p)); } });
  const text = await res.text(); await Promise.all(jobs);
  const lines = text.split("\n").filter(Boolean).map(l => { try { return JSON.parse(l); } catch (e) { return null; } });
  return { status: res.status, lines, last: lines[lines.length - 1], ct: res.headers.get("content-type") || "" };
}
async function get(env, token, path = P, method = "GET") {
  const res = await worker.fetch(new Request(SITE + path, { method, headers: { Authorization: "Bearer " + token } }), env, { waitUntil() {} });
  return { status: res.status, data: await res.json() };
}
const ready = async (env, extra = {}) => { await setF(env, { consult_tool: true }); env.ANTHROPIC_API_KEY = "sk-ant-test-0123456789"; env.__consultDeps = { client: fakeClient(extra) }; return env.__consultDeps.client; };

describe("migration 0022 and schema.sql", () => {
  test("purely additive and idempotent; schema.sql has the same table", () => {
    const sql = readFileSync(new URL("../migrations/0022_consult.sql", import.meta.url), "utf8");
    const code = sql.split("\n").filter(l => !/^\s*--/.test(l)).join("\n");
    assert.doesNotMatch(code, /\b(DROP|DELETE|UPDATE|REPLACE|ALTER)\b/i);
    assert.equal((code.match(/CREATE (TABLE|INDEX) IF NOT EXISTS/g) || []).length, 3);
    assert.match(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"), /CREATE TABLE IF NOT EXISTS consult_jobs/);
  });
  test("the switch ships OFF and the schema asks for every field", () => {
    const f = FEATURES.find(x => x.key === "consult_tool");
    assert.ok(f); assert.equal(f.default, false);
    for (const [k, v] of Object.entries(SCHEMA.properties)) if (v.type === "array" && v.items.type === "object") assert.deepEqual(v.items.required, Object.keys(v.items.properties), k);
  });
});

describe("the gates before any model call", () => {
  test("signed out 401 · switch off 503 feature_off · no key 503 key_off · link session 403", async () => {
    const env = env0();
    let r = await worker.fetch(new Request(SITE + P, { method: "POST" }), env, { waitUntil() {} });
    assert.equal(r.status, 401);
    const tk = await member(env, "m1", "premium");
    let u = await upload(env, tk, PDF(), "a.pdf");
    assert.equal(u.status, 503); assert.equal(u.lines[0].code, "feature_off");
    await setF(env, { consult_tool: true });
    u = await upload(env, tk, PDF(), "a.pdf");
    assert.equal(u.status, 503); assert.equal(u.lines[0].code, "key_off");
    const s = await get(env, tk);
    assert.equal(s.status, 200); assert.equal(s.data.ready, false); assert.equal(s.data.reason, "key_off"); assert.equal(s.data.allowance, 3);
    const link = await member(env, "m2", "premium", { scope: "link" });
    env.ANTHROPIC_API_KEY = "sk-ant-test-0123456789";
    u = await upload(env, link, PDF(), "a.pdf");
    assert.equal(u.status, 403); assert.equal(u.lines[0].code, "full_signin");
  });
  test("the plan: profile 0 → 403 plan; basic 1 a month → the second is 429 consult_limit", async () => {
    const env = env0(); await ready(env);
    const p = await member(env, "p1", "profile");
    let u = await upload(env, p, PDF(), "a.pdf");
    assert.equal(u.status, 403); assert.equal(u.lines[0].code, "plan");
    const b = await member(env, "b1", "basic");
    u = await upload(env, b, PDF(), "a.pdf");
    assert.equal(u.status, 200); assert.equal(u.last.t, "done");
    u = await upload(env, b, PDF(), "b.pdf");
    assert.equal(u.status, 429); assert.equal(u.lines[0].code, "consult_limit");
  });
  test("the file: an image or a renamed binary is 415; a too-short text is 422; nothing reaches the model", async () => {
    const env = env0(); const c = await ready(env);
    const tk = await member(env, "m3", "strategic");
    let u = await upload(env, tk, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]), "scan.png");
    assert.equal(u.status, 415);
    u = await upload(env, tk, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0]), "fake.pdf");
    assert.equal(u.status, 415);
    u = await upload(env, tk, new TextEncoder().encode("قصير"), "x.txt");
    assert.equal(u.status, 422); assert.equal(u.lines[0].code, "no_text");
    assert.equal(c.calls.length, 0);
  });
});

describe("an analysis", () => {
  test("a PDF goes to the model as a base64 document with the schema, adaptive thinking and fallbacks; the result is stored for its owner only", async () => {
    const env = env0(); const c = await ready(env);
    const tk = await member(env, "m4", "premium"), other = await member(env, "m5", "premium");
    const u = await upload(env, tk, PDF(), "كراسة.pdf");
    assert.equal(u.status, 200); assert.match(u.ct, /ndjson/);
    assert.equal(u.lines[0].t, "wait"); assert.equal(u.last.t, "done");
    assert.equal(u.last.result.requirements.length, 2);
    assert.equal(u.last.result.requirements[1].category, "other"); // an unknown category is cut to "other"
    const p = c.calls[0];
    assert.equal(p.model, "claude-opus-5-6"); assert.deepEqual(p.thinking, { type: "adaptive" });
    assert.equal(p.output_config.format.type, "json_schema"); assert.equal(p.fallbacks, "default");
    assert.ok(p.betas.includes("server-side-fallback-2026-07-01"));
    assert.equal(p.messages[0].content[0].type, "document"); assert.equal(p.messages[0].content[0].source.media_type, "application/pdf");
    const row = await env.DB.prepare("SELECT * FROM consult_jobs WHERE id = ?").bind(u.last.id).first();
    assert.equal(row.status, "done"); assert.equal(row.in_tokens, 1234); assert.equal(row.file_kind, "pdf");
    assert.doesNotMatch(JSON.stringify(row), /%PDF/); // the file itself is never stored
    const mine = await get(env, tk, P + "/" + u.last.id);
    assert.equal(mine.status, 200); assert.equal(mine.data.item.result.summary.title, "توريد كابلات نحاس");
    assert.equal((await get(env, other, P + "/" + u.last.id)).status, 404); // another member's id = not found
    const list = await get(env, tk);
    assert.equal(list.data.items.length, 1); assert.equal(list.data.used, 1); assert.equal(list.data.left, 2);
    const del = await get(env, tk, P + "/" + u.last.id, "DELETE");
    assert.equal(del.status, 200);
    assert.equal((await get(env, tk, P + "/" + u.last.id)).status, 404);
    const after = await get(env, tk);
    assert.equal(after.data.items.length, 0); assert.equal(after.data.used, 1); // a deleted analysis still counts in its month
  });
  test("a refusal / a cut-off answer / a schema miss twice → a failed row and an error line, not counted", async () => {
    for (const [stop, code] of [["refusal", "refused"], ["max_tokens", "too_long"], ["schema_enforcement_failed", "no_result"]]) {
      const env = env0(); const c = await ready(env, { stop });
      const tk = await member(env, "f1", "partner");
      const u = await upload(env, tk, PDF(), "a.pdf");
      assert.equal(u.last.t, "error"); assert.equal(u.last.code, code);
      if (stop === "schema_enforcement_failed") assert.equal(c.calls.length, 2); // sent once more, then given up
      assert.equal((await get(env, tk)).data.used, 0);
    }
  });
  test("a schema miss then a good answer → done", async () => {
    const env = env0(); const c = await ready(env, { stop: n => n === 1 ? "schema_enforcement_failed" : "end_turn" });
    const tk = await member(env, "f2", "partner");
    const u = await upload(env, tk, PDF(), "a.pdf");
    assert.equal(u.last.t, "done"); assert.equal(c.calls.length, 2);
  });
  test("a .docx is read to plain text and sent as a text document", async () => {
    const env = env0(); const c = await ready(env);
    const tk = await member(env, "d1", "strategic");
    const xml = '<w:document><w:body>' + Array.from({ length: 30 }, (_, i) => `<w:p><w:r><w:t>البند ${i + 1}: يلتزم المورد بتقديم شهادة المطابقة &amp; الضمان</w:t></w:r></w:p>`).join("") + '</w:body></w:document>';
    const u = await upload(env, tk, storedZip("word/document.xml", new TextEncoder().encode(xml)), "booklet.docx");
    assert.equal(u.last.t, "done");
    const d = c.calls[0].messages[0].content[0];
    assert.equal(d.source.type, "text"); assert.match(d.source.data, /البند 30: يلتزم المورد بتقديم شهادة المطابقة & الضمان/);
  });
});

describe("helpers", () => {
  test("kindOf by the first bytes", () => {
    assert.equal(kindOf(PDF(), "x.bin"), "pdf");
    assert.equal(kindOf(new TextEncoder().encode("hello"), "a.txt"), "txt");
    assert.equal(kindOf(new Uint8Array([0, 1, 2]), "a.txt"), "");
    assert.equal(kindOf(new Uint8Array([0x50, 0x4b, 3, 4]), "a.docx"), "docx");
    assert.equal(kindOf(new Uint8Array([0x50, 0x4b, 3, 4]), "a.xlsx"), "");
  });
  test("docxText keeps paragraphs, tabs and table cells", () => {
    assert.equal(docxText("<w:p><w:r><w:t>أ</w:t></w:r><w:tab/><w:r><w:t>ب</w:t></w:r></w:p><w:tr><w:tc><w:p><w:t>1</w:t></w:p></w:tc><w:tc><w:p><w:t>2</w:t></w:p></w:tc></w:tr>"), "أ\tب\n1\n | 2\n |");
  });
  test("zipEntry reads stored entries", async () => {
    const z = storedZip("word/document.xml", new TextEncoder().encode("<x/>"));
    assert.equal(new TextDecoder().decode(await zipEntry(z, "word/document.xml")), "<x/>");
    assert.equal(await zipEntry(z, "missing.xml"), null);
  });
  test("clean cuts the lists and drops unknown fields", () => {
    const c = clean({ summary: { title: "t", extra: "no" }, requirements: Array.from({ length: 400 }, (_, i) => ({ id: "R" + i, text: "x".repeat(5000), mandatory: 1, hack: "<script>" })) });
    assert.equal(c.requirements.length, 250); assert.equal(c.requirements[0].text.length, 1500);
    assert.equal(c.requirements[0].mandatory, true); assert.equal("hack" in c.requirements[0], false); assert.equal("extra" in c.summary, false);
    assert.deepEqual(c.boq, []);
  });
});

/* a minimal zip with one STORED entry (what zipEntry must read; real .docx files usually deflate, read by DecompressionStream) */
function storedZip(name, data) {
  const n = new TextEncoder().encode(name), crc = crc32(data), loc = new Uint8Array(30 + n.length), cd = new Uint8Array(46 + n.length), end = new Uint8Array(22);
  const L = new DataView(loc.buffer), C = new DataView(cd.buffer), E = new DataView(end.buffer);
  L.setUint32(0, 0x04034b50, true); L.setUint16(4, 20, true); L.setUint32(14, crc, true); L.setUint32(18, data.length, true); L.setUint32(22, data.length, true); L.setUint16(26, n.length, true); loc.set(n, 30);
  C.setUint32(0, 0x02014b50, true); C.setUint16(4, 20, true); C.setUint16(6, 20, true); C.setUint32(16, crc, true); C.setUint32(20, data.length, true); C.setUint32(24, data.length, true); C.setUint16(28, n.length, true); C.setUint32(42, 0, true); cd.set(n, 46);
  const off = loc.length + data.length;
  E.setUint32(0, 0x06054b50, true); E.setUint16(8, 1, true); E.setUint16(10, 1, true); E.setUint32(12, cd.length, true); E.setUint32(16, off, true);
  const out = new Uint8Array(off + cd.length + end.length); out.set(loc, 0); out.set(data, loc.length); out.set(cd, off); out.set(end, off + cd.length);
  return out;
}
function crc32(b) { let c = ~0; for (let i = 0; i < b.length; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; }
