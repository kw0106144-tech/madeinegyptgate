// The Tender Desk (src/tenderdesk.js through src/rfqhub.js): list / edit / add / hide the platform's tenders through the content store,
// every write in cc_audit as desk:<mailbox>; the «طلب مناقصة محددة» requests are the contact requests with payload.form = tender_request.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { D1 } from "./helpers.mjs";
import { handleRfqHub } from "../src/rfqhub.js";
import DATA from "../src/data.json" with { type: "json" };

const KEY = "test-hub-key", SHA = createHash("sha256").update(KEY).digest("hex");
const call = async (env, action, body) => (await handleRfqHub(new Request("https://madeinegyptgate.com/api/inquiries/hub?action=" + action, { method: "POST", headers: { "X-Hub-Key": KEY, "X-Hub-User": "owner@elhousenigroup.com", "Content-Type": "application/json" }, body: JSON.stringify(body || {}) }), env, SHA)).json();

test("refuses the tender actions without the key", async () => {
  const res = await handleRfqHub(new Request("https://madeinegyptgate.com/api/inquiries/hub?action=tlist", { method: "POST" }), { DB: new D1() }, SHA);
  assert.equal(res.status, 403);
});

test("lists, edits, adds and hides tenders through the content store, audited as desk:", async () => {
  const env = { DB: new D1() };
  const m = await call(env, "tmeta"); assert.equal(m.ok, true); assert.ok(m.regions.length >= 27); assert.ok(m.types.length);
  const all = await call(env, "tlist", { f: "all" }); assert.equal(all.ok, true); assert.equal(all.total, DATA.t.length);
  const ref = all.rows[0].ref;
  const g = await call(env, "tget", { ref }); assert.equal(g.ok, true); assert.equal(g.tender.ref, ref);
  const sv = await call(env, "tsave", { ref, f: { title: "عنوان معدّل من المكتب", type: "مناقصة عامة", country: "CAI", closing: "2099-01-31" }, d: {} });
  assert.equal(sv.ok, true, JSON.stringify(sv));
  const g2 = await call(env, "tget", { ref }); assert.equal(g2.tender.f.title, "عنوان معدّل من المكتب"); assert.equal(g2.tender.f.country, "CAI");
  assert.equal((await call(env, "tlist", { f: "edited" })).total, 1);
  // a new tender needs its official source to publish
  const bad = await call(env, "tsave", { ref: "", f: { title: "مناقصة جديدة", type: "مناقصة", closing: "2099-02-01" }, d: {} });
  assert.equal(bad.ok, false);
  const add = await call(env, "tsave", { ref: "", f: { title: "مناقصة جديدة من المكتب", type: "مناقصة", country: "GIZ", closing: "2099-02-01" }, d: { orig: "https://www.etenders.gov.eg/" } });
  assert.equal(add.ok, true, JSON.stringify(add)); assert.match(add.ref, /^TEN-\d{4}-C\d{3,}$/);
  assert.equal((await call(env, "tlist", { f: "manual" })).total, 1);
  await call(env, "thide", { refs: [ref], hide: true });
  assert.equal((await call(env, "tlist", { f: "hidden" })).total, 1);
  await call(env, "thide", { refs: [ref], hide: false });
  assert.equal((await call(env, "tlist", { f: "hidden" })).total, 0);
  const n = await env.DB.prepare("SELECT COUNT(*) n FROM cc_audit WHERE actor_id = 'desk:owner@elhousenigroup.com'").first("n");
  assert.ok(n >= 4);
  assert.equal((await call(env, "tdelete", {})).error, "not_supported");
});

test("lists only the «طلب مناقصة محددة» contact requests", async () => {
  const env = { DB: new D1() }, now = new Date().toISOString();
  const ins = (id, ref, payload) => env.DB.prepare("INSERT INTO inquiries (id, ref, kind, name, company, email, phone, message, payload_json, items_json, status, created_at, updated_at) VALUES (?, ?, 'contact', 'Ali', '', 'a@b.co', '', 'تفاصيل المناقصة المطلوبة', ?, '[]', 'new', ?, ?)").bind(id, ref, JSON.stringify(payload), now, now).run();
  await ins("a", "MIG-26-AAAAAA", { form: "tender_request", title: "توريد محولات", sector: "الكهرباء" });
  await ins("b", "MIG-26-BBBBBB", { subject: "سؤال" });
  const j = await call(env, "treqs");
  assert.equal(j.ok, true); assert.deepEqual(j.items.map(x => x.id), ["MIG-26-AAAAAA"]); assert.equal(j.items[0].f.title, "توريد محولات");
});
