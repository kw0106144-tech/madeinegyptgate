// node --test: the RFQ form's line items (owner 2026-11-29) — POST /api/inquiries {kind: "rfq", items: [{name, qty, unit, specs, delivery}]}
// is matched on EVERY item, the factory / buyer / team e-mails list them all, the teaser title is «<first item> و N أصناف أخرى», and an old
// single-product request (no items) works as before. Run: cd worker && npm test
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { D1, signable } from "./helpers.mjs";
import { REF_RX, moreItems, itemLines } from "../src/inquiries.js";
import { teaserTitle, teaserFacts, teaserMail } from "../src/teasers.js";

const SITE = "https://madeinegyptgate.com";
let sent, realFetch;
function mockFetch() {
  sent = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://api.resend.com/")) { const b = JSON.parse(init.body); sent.push({ to: b.to[0], subject: b.subject, text: b.text }); return new Response(JSON.stringify({ id: "re_" + sent.length }), { status: 200 }); }
    if (u.startsWith("https://api.respond.io/")) return new Response(JSON.stringify({ messageId: 1 }), { status: 200 });
    throw new Error("unexpected fetch " + u);
  };
}
const env0 = () => ({ DB: new D1(), ADVISOR_SECRET: "s3cret-test", RESEND_API_KEY: "re_test", MAIL_FROM: "advisor@madeinegyptgate.com", TEAM_EMAIL: "team@madeinegyptgate.com", ADMIN_EMAILS: "boss@mig.test" });
function mkCtx() { const p = []; return { waitUntil(x) { p.push(x); }, async done() { await Promise.all(p); p.length = 0; } }; }
async function api(env, method, path, { body, token, ip = "10.0.0.7" } = {}) {
  const h = { "CF-Connecting-IP": ip, "User-Agent": "Mozilla/5.0 test" };
  if (body !== undefined) h["Content-Type"] = "application/json";
  if (token) h.Authorization = "Bearer " + token;
  const ctx = mkCtx();
  const res = await worker.fetch(new Request(SITE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), env, ctx);
  await ctx.done();
  let data = null; try { data = await res.clone().json(); } catch (e) { /* empty */ }
  return { status: res.status, data };
}
const codeOf = email => { const m = [...sent].reverse().find(s => s.to === email && /code|كود/.test(s.subject)); return m && m.text.match(/\b(\d{6})\b/)[1]; };
async function signIn(env, email) {
  await signable(env, email); // «مفيش حساب من غير دفع»: a lapsed member, unless the test made one
  await api(env, "POST", "/api/auth/request", { body: { email } });
  return (await api(env, "POST", "/api/auth/verify", { body: { email, code: codeOf(email) } })).data;
}
async function member(env, email, plan, profile) {
  const admin = await signIn(env, "boss@mig.test");
  const r = await api(env, "POST", "/api/admin/members", { token: admin.token, body: { email, plan, reason: "test fixture", company: "Co " + email, ...profile } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
}
const BUYER = { kind: "rfq", name: "Ahmed Buyer", company: "Buyer Co", email: "buyer@buyer.test", phone: "+20 100 123 4567" };
const ITEMS = [
  { name: "براميل بلاستيك", qty: 500, unit: "قطعة", specs: "سعة 220 لتر، أزرق", delivery: "خلال أسبوعين" },
  { name: "كابلات كهرباء", qty: 1200, unit: "متر", specs: "نحاس 4 مم", delivery: "2099-01-15" },
  { name: "جراكن", qty: 300, unit: "قطعة" },
  { qty: 5, unit: "طن" }, // no product name → dropped
];

beforeEach(() => { realFetch = globalThis.fetch; mockFetch(); });
afterEach(() => { globalThis.fetch = realFetch; });

describe("RFQ line items", () => {
  test("every item is matched and listed; first item mirrored into payload; «وصنفين آخرين» in the subject", async () => {
    const env = env0();
    await member(env, "plast@f.test", "basic", { sector: "الصناعات البلاستيكية", products: "براميل بلاستيك" });
    await member(env, "cable@f.test", "basic", { sector: "الكهرباء والكابلات", products: "كابلات كهرباء" }); // matches item 2 only
    sent.length = 0;
    const r = await api(env, "POST", "/api/inquiries", { body: { ...BUYER, message: "الدفع عند الاستلام", items: ITEMS, payload: { governorate: "GZ", market: "local", deadline: "خلال أسبوع" } } });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    assert.match(r.data.ref, REF_RX);
    assert.equal(r.data.routed, 2);
    const row = await env.DB.prepare("SELECT payload_json, items_json FROM inquiries WHERE ref = ?").bind(r.data.ref).first();
    const items = JSON.parse(row.items_json), p = JSON.parse(row.payload_json);
    assert.deepEqual(items.map(i => i.name), ["براميل بلاستيك", "كابلات كهرباء", "جراكن"]);
    assert.deepEqual([p.product, p.qty, p.items_count], ["براميل بلاستيك", "500 قطعة", 3]);
    for (const to of ["plast@f.test", "cable@f.test"]) {
      const m = sent.find(s => s.to === to);
      assert.ok(m, to);
      assert.match(m.subject, /براميل بلاستيك وصنفين آخرين/);
      assert.match(m.text, /الأصناف \/ Items \(3\)/);
      assert.match(m.text, /1\. براميل بلاستيك — الكمية \/ Qty: 500 قطعة — المواصفات \/ Specs: سعة 220 لتر، أزرق — التوريد \/ Delivery: خلال أسبوعين \/ within two weeks/);
      assert.match(m.text, /2\. كابلات كهرباء — الكمية \/ Qty: 1200 متر — المواصفات \/ Specs: نحاس 4 مم — التوريد \/ Delivery: 2099-01-15/);
      assert.match(m.text, /3\. جراكن — الكمية \/ Qty: 300 قطعة/);
      assert.ok(!/المنتج \/ Product:/.test(m.text)); // the first item is not printed twice
      assert.ok(!m.text.includes("1234567") && !m.text.includes("buyer@buyer.test"));
    }
    const rcpt = sent.find(s => s.to === "buyer@buyer.test");
    assert.match(rcpt.text, /الأصناف المطلوبة \/ Requested items:\n1\. براميل بلاستيك/);
    assert.match(rcpt.text, /3\. جراكن/);
    const teamCopy = sent.find(s => s.to === "team@madeinegyptgate.com");
    assert.match(teamCopy.text, /2\. كابلات كهرباء/);
  });
  test("at most 20 items; a different list with the same notes is a new request (not a duplicate)", async () => {
    const env = env0();
    const many = Array.from({ length: 25 }, (_, i) => ({ name: "صنف " + (i + 1), qty: i + 1, unit: "قطعة" }));
    const a = await api(env, "POST", "/api/inquiries", { body: { ...BUYER, items: many } });
    assert.equal(a.status, 201, JSON.stringify(a.data));
    const row = await env.DB.prepare("SELECT items_json FROM inquiries WHERE ref = ?").bind(a.data.ref).first();
    assert.equal(JSON.parse(row.items_json).length, 20);
    const b = await api(env, "POST", "/api/inquiries", { body: { ...BUYER, items: [{ name: "رخام", qty: 10, unit: "م²" }] } });
    assert.equal(b.status, 201);
    assert.notEqual(b.data.ref, a.data.ref);
    assert.ok(!b.data.duplicate);
    const c = await api(env, "POST", "/api/inquiries", { body: { ...BUYER, items: [{ name: "رخام", qty: 10, unit: "م²" }] } });
    assert.equal(c.data.ref, b.data.ref); // the same list again within 10 minutes = the same request
    assert.equal(c.data.duplicate, true);
  });
  test("an old single-product request (no items) keeps working", async () => {
    const env = env0();
    await member(env, "plast@f.test", "basic", { sector: "الصناعات البلاستيكية", products: "براميل بلاستيك" });
    sent.length = 0;
    const r = await api(env, "POST", "/api/inquiries", { body: { ...BUYER, message: "براميل 220 لتر", payload: { product: "براميل بلاستيك", quantity: "500" } } });
    assert.equal(r.data.routed, 1);
    const m = sent.find(s => s.to === "plast@f.test");
    assert.match(m.subject, /براميل بلاستيك \(/);
    assert.match(m.text, /المنتج \/ Product: براميل بلاستيك/);
    assert.ok(!/الأصناف/.test(m.text));
    assert.ok(!/الأصناف المطلوبة/.test(sent.find(s => s.to === "buyer@buyer.test").text));
  });
  test("teaser: the title is the first item + «و N أصناف أخرى» (English twin); the mail lists every item with its quantity and specifications (owner 2026-11-29)", () => {
    const inq = n => ({ kind: "rfq", payload: { product: "براميل بلاستيك" }, items: Array.from({ length: n }, (_, i) => ({ name: i ? "صنف " + i : "براميل بلاستيك", qty: 500 })), market: "local", created_at: new Date().toISOString() });
    assert.equal(teaserTitle({}, inq(1)), "براميل بلاستيك");
    assert.equal(teaserTitle({}, inq(2)), "براميل بلاستيك وصنف آخر");
    assert.equal(teaserTitle({}, inq(3)), "براميل بلاستيك وصنفين آخرين");
    assert.equal(teaserTitle({}, inq(5)), "براميل بلاستيك و4 أصناف أخرى");
    assert.equal(teaserTitle({}, inq(5), true), "براميل بلاستيك and 4 more items");
    const f = teaserFacts({}, inq(4)), m = teaserMail({}, inq(4), f);
    assert.match(m.subject, /براميل بلاستيك و3 أصناف أخرى/);
    assert.match(m.text || m.en || JSON.stringify(m), /and 3 more items/);
    assert.match(m.ar, /الأصناف المطلوبة \(4\):\n1\. براميل بلاستيك — الكمية: 500\n2\. صنف 1 — الكمية: 500\n/);
    assert.match(m.en, /Requested items \(4\):\n1\. براميل بلاستيك — Quantity: 500\n/);
  });
  test("helpers", () => {
    assert.equal(moreItems(0), ""); assert.equal(moreItems(12), " و12 صنفاً آخر"); assert.equal(moreItems(1, true), " and 1 more item");
    assert.deepEqual(itemLines([{ name: "أ", qty: 2, unit: "طن", delivery: "خلال شهر" }]), ["1. أ — الكمية / Qty: 2 طن — التوريد / Delivery: خلال شهر / within a month"]);
  });
});
