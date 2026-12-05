// «الطلبيات» (owner decision 2026-11-29, migration 0017, src/orders.js): request → a registered member's quote from the dashboard → the buyer
// accepts (or declines) → purchase order e-mails → the supplier marks shipped / delivered → the buyer confirms receipt and rates → the
// Control Center pipeline and the owner's daily report. Wrong token / another member refused; every step idempotent.
// Run: cd worker && npm test   (nothing is sent for real: Resend is mocked; any other URL fails the test)
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { D1, signable } from "./helpers.mjs";
import { inquiriesCron, trackUrl } from "../src/inquiries.js";
import { ordersCron, PO_RX } from "../src/orders.js";
import { ownerReport } from "../src/daily-mail.js";
import { cairoDay } from "../src/common.js";

const SITE = "https://madeinegyptgate.com";
let sent, realFetch;
beforeEach(() => {
  realFetch = globalThis.fetch; sent = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://api.resend.com/")) { const b = JSON.parse(init.body); sent.push({ to: b.to[0], subject: b.subject, text: b.text, attachments: b.attachments || [] }); return new Response(JSON.stringify({ id: "re_" + sent.length }), { status: 200 }); }
    throw new Error("unexpected fetch " + u);
  };
});
afterEach(() => { globalThis.fetch = realFetch; });

const env0 = extra => ({ DB: new D1(), ADVISOR_SECRET: "s3cret-test", RESEND_API_KEY: "re_test", MAIL_FROM: "منصة صنع في مصر <noreply@madeinegyptgate.com>", TEAM_EMAIL: "team@madeinegyptgate.com", ADMIN_EMAILS: "boss@mig.test", ...(extra || {}) });
function mkCtx() { const p = []; return { waitUntil(x) { p.push(x); }, async done() { await Promise.all(p); p.length = 0; } }; }
async function api(env, method, path, { body, token, ip = "10.0.0.1" } = {}) {
  const h = { "CF-Connecting-IP": ip, "User-Agent": "Mozilla/5.0 test" };
  if (body !== undefined) h["Content-Type"] = "application/json";
  if (token) h.Authorization = "Bearer " + token;
  const ctx = mkCtx();
  const res = await worker.fetch(new Request(SITE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), env, ctx);
  await ctx.done();
  const text = await res.clone().text();
  let data = null; try { data = JSON.parse(text); } catch (e) { /* html / pdf */ }
  return { status: res.status, data, text, res };
}
const codeOf = email => { const m = [...sent].reverse().find(s => s.to === email && /code|كود/.test(s.subject)); return m && m.text.match(/\b(\d{6})\b/)[1]; };
async function signIn(env, email) {
  await signable(env, email); // «مفيش حساب من غير دفع»: a lapsed member, unless the test made one
  assert.equal((await api(env, "POST", "/api/auth/request", { body: { email } })).status, 200);
  const r = await api(env, "POST", "/api/auth/verify", { body: { email, code: codeOf(email) } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.data;
}
async function member(env, email, plan, profile = {}) {
  const admin = await signIn(env, "boss@mig.test");
  const r = await api(env, "POST", "/api/admin/members", { token: admin.token, body: { email, plan, reason: "test fixture", company: profile.company || "Co " + email, ...profile } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.data.user;
}
const PLAST = { sector: "الصناعات البلاستيكية", products: "براميل بلاستيك، جراكن" };
const RFQ = { kind: "rfq", name: "Ahmed Buyer", company: "Buyer Co", email: "buyer@buyer.test", phone: "+20 100 123 4567", message: "محتاجين براميل بلاستيكية سعة 220 لتر", payload: { product: "براميل بلاستيك", sector: "الصناعات البلاستيكية", governorate: "CAI", quantity: "500", delivery: "مخزن العاشر من رمضان" } };
const poLink = text => (text.match(/https:\/\/madeinegyptgate\.com\/api\/inquiries\/po\?t=([a-f0-9]{16}\.[\w-]{24})/) || [])[1];

/* two registered members, an anonymous buyer's request, a quote from each member's dashboard */
async function setup(env) {
  await member(env, "plast@f.test", "basic", { ...PLAST, company: "مصنع النيل للبلاستيك" });
  await member(env, "p2@f.test", "basic", { ...PLAST, company: "مصنع الدلتا" });
  const fa = await signIn(env, "plast@f.test"), fb = await signIn(env, "p2@f.test");
  const r = await api(env, "POST", "/api/inquiries", { body: RFQ });
  assert.equal(r.data.routed, 2);
  const ref = r.data.ref;
  assert.equal((await api(env, "POST", `/api/me/incoming/${ref}/quote`, { token: fa.token, body: { price: "450", currency: "EGP", moq: "100", lead_time: "7 أيام", note: "شامل النقل" } })).status, 200);
  assert.equal((await api(env, "POST", `/api/me/incoming/${ref}/quote`, { token: fb.token, body: { price: "470", currency: "EGP" } })).status, 200);
  const t = (await trackUrl(env, ref)).split("~")[1];
  return { ref, t, fa, fb };
}

describe("orders: request → member quote → accept → purchase order → shipped / delivered → received + ratings", () => {
  test("the full path, with the refusals and the idempotent repeats", async () => {
    const env = env0();
    const { ref, t, fa, fb } = await setup(env);
    // the buyer's view: two quotes from the members' dashboards; only with the signed link or a sign-in (never last-4)
    let v = await api(env, "GET", `/api/inquiries/${ref}/orders?t=${t}`);
    assert.equal(v.status, 200, v.text);
    assert.deepEqual([v.data.quotes.length, v.data.can_accept, v.data.order], [2, true, null]);
    const qa = v.data.quotes.find(q => q.price === "450"), qb = v.data.quotes.find(q => q.price === "470");
    assert.equal(qa.from, "مصنع النيل للبلاستيك");
    assert.ok(!JSON.stringify(v.data).includes("plast@f.test"));
    assert.equal((await api(env, "GET", `/api/inquiries/${ref}/orders?t=${t.slice(0, -2)}xx`)).status, 404);
    assert.equal((await api(env, "GET", `/api/inquiries/${ref}/orders?last4=4567`)).status, 404);
    assert.equal((await api(env, "GET", `/api/inquiries/${ref}/orders`, { token: fa.token })).status, 404); // a supplier is not the buyer
    // decline one quote → its supplier is told (and may revise); a repeat is a no-op
    sent.length = 0;
    const d = await api(env, "POST", `/api/inquiries/${ref}/quotes/${qb.id}/decline`, { body: { t, reason: "السعر أعلى من الميزانية" } });
    assert.deepEqual([d.status, d.data.supplier_notified], [200, true]);
    const dm = sent.find(s => s.to === "p2@f.test");
    assert.match(dm.text, /رفض عرض السعر/); assert.match(dm.text, /السعر أعلى من الميزانية/);
    assert.equal((await api(env, "POST", `/api/inquiries/${ref}/quotes/${qb.id}/decline`, { body: { t } })).data.already, true);
    assert.equal((await api(env, "POST", `/api/inquiries/${ref}/quotes/${qb.id}/accept`, { body: { t } })).data.code, "quote_declined");
    assert.equal((await api(env, "POST", `/api/inquiries/${ref}/quotes/${qa.id}/decline`, { body: { t, reason: "كلمني على 01001234567" } })).data.code, "invalid_reason");
    // accept → the purchase order, to both parties, with its printable page and a PDF
    sent.length = 0;
    const a = await api(env, "POST", `/api/inquiries/${ref}/quotes/${qa.id}/accept`, { body: { t } });
    assert.equal(a.status, 201, a.text);
    const po = a.data.order;
    assert.match(po.po_no, PO_RX); assert.equal(po.po_no, "PO-" + ref.slice(4) + "-1");
    assert.deepEqual([po.status, po.price, po.currency, po.supplier_name, po.buyer_company, po.terms.moq, po.terms.lead_time, po.terms.delivery], ["issued", "450", "EGP", "مصنع النيل للبلاستيك", "Buyer Co", "100", "7 أيام", "مخزن العاشر من رمضان"]);
    const mb = sent.find(s => s.to === "buyer@buyer.test"), ms = sent.find(s => s.to === "plast@f.test");
    assert.ok(mb && ms, "both parties get the purchase order");
    for (const m of [mb, ms]) { assert.ok(m.subject.includes(po.po_no)); assert.ok(poLink(m.text), "printable page link"); assert.match(m.text, /450 EGP/); assert.equal(m.attachments[0].filename, po.po_no + ".pdf"); }
    assert.match(mb.text, /track\.html#MIG-/);
    assert.match(ms.text, /dashboard\.html#lt=l1\.[\w.-]+&tab=porders&ref=PO-/);
    assert.ok(!ms.text.includes("buyer@buyer.test") && !ms.text.includes("4567"), "the buyer's contact never reaches the supplier");
    assert.ok(!sent.some(s => s.to === "p2@f.test"), "the other supplier is not e-mailed");
    // idempotent: the same quote again → the same order; another quote → refused; no more quotes on the request
    const a2 = await api(env, "POST", `/api/inquiries/${ref}/quotes/${qa.id}/accept`, { body: { t } });
    assert.deepEqual([a2.status, a2.data.already, a2.data.order.po_no], [200, true, po.po_no]);
    assert.equal((await api(env, "POST", `/api/inquiries/${ref}/quotes/${qb.id}/accept`, { body: { t } })).data.code, "already_ordered");
    assert.equal(await env.DB.prepare("SELECT COUNT(*) AS n FROM purchase_orders").first("n"), 1);
    assert.equal(await env.DB.prepare("SELECT status FROM inquiries WHERE ref = ?").bind(ref).first("status"), "ordered");
    assert.equal((await api(env, "POST", `/api/me/incoming/${ref}/quote`, { token: fb.token, body: { price: "440" } })).data.code, "ordered");
    let inc = (await api(env, "GET", "/api/me/incoming", { token: fa.token })).data.items[0];
    assert.deepEqual([inc.ordered, inc.po.mine, inc.po.po_no, inc.quotes_left], [true, true, po.po_no, 0]);
    inc = (await api(env, "GET", "/api/me/incoming", { token: fb.token })).data.items[0];
    assert.deepEqual(inc.po, { mine: false }); // never the chosen supplier's name
    // the 30-day auto-close leaves a request with a purchase order alone
    await env.DB.prepare("UPDATE inquiries SET created_at = ? WHERE ref = ?").bind(new Date(Date.now() - 31 * 86400e3).toISOString(), ref).run();
    await inquiriesCron(env);
    assert.equal(await env.DB.prepare("SELECT status FROM inquiries WHERE ref = ?").bind(ref).first("status"), "ordered");
    // the printable page (signed link) and its PDF; a forged link → 404
    const tok = poLink(ms.text);
    const pg = await api(env, "GET", `/api/inquiries/po?t=${tok}`);
    assert.equal(pg.status, 200); assert.match(pg.res.headers.get("Content-Type"), /text\/html/); assert.match(pg.res.headers.get("Content-Security-Policy"), /default-src 'none'/);
    assert.ok(pg.text.includes(po.po_no) && pg.text.includes("مصنع النيل للبلاستيك") && pg.text.includes("Buyer Co"));
    assert.ok(!pg.text.includes("buyer@buyer.test") && !pg.text.includes("4567"));
    const pdf = await api(env, "GET", `/api/inquiries/po?t=${tok}&format=pdf`);
    assert.equal(pdf.res.headers.get("Content-Type"), "application/pdf"); assert.ok(pdf.text.startsWith("%PDF-"));
    assert.equal((await api(env, "GET", `/api/inquiries/po?t=${tok.slice(0, -3)}abc`)).status, 404);
    // the supplier's dashboard; another member cannot touch the order
    let mo = (await api(env, "GET", "/api/me/orders", { token: fa.token })).data;
    assert.deepEqual([mo.as_supplier.length, mo.as_supplier[0].po_no, mo.as_supplier[0].status, mo.as_buyer.length], [1, po.po_no, "issued", 0]);
    assert.equal((await api(env, "GET", "/api/me/orders", { token: fb.token })).data.as_supplier.length, 0);
    assert.equal((await api(env, "POST", `/api/me/orders/${po.po_no}/shipped`, { token: fb.token, body: {} })).status, 404);
    assert.equal((await api(env, "POST", `/api/me/orders/${po.po_no}/shipped`, { body: {} })).status, 401);
    // rating before receipt → refused
    assert.equal((await api(env, "POST", `/api/inquiries/${ref}/rate`, { body: { t, supplier_stars: 5, platform_stars: 5 } })).data.code, "not_received");
    // shipped → delivered (the buyer hears each step); repeats are no-ops
    sent.length = 0;
    const sh = await api(env, "POST", `/api/me/orders/${po.po_no}/shipped`, { token: fa.token, body: { note: "مع شركة الشحن، الوصول خلال يومين" } });
    assert.deepEqual([sh.status, sh.data.buyer_notified, sh.data.order.status], [200, true, "shipped"]);
    assert.match(sent.find(s => s.to === "buyer@buyer.test").text, /تم الشحن \/ جاري التسليم/);
    assert.equal((await api(env, "POST", `/api/me/orders/${po.po_no}/shipped`, { token: fa.token, body: {} })).data.already, true);
    assert.equal((await api(env, "POST", `/api/me/orders/${po.po_no}/shipped`, { token: fa.token, body: { note: "01001234567" } })).data.code, "invalid_note");
    sent.length = 0;
    assert.equal((await api(env, "POST", `/api/me/orders/${po.po_no}/delivered`, { token: fa.token, body: {} })).data.order.status, "delivered");
    assert.match(sent.find(s => s.to === "buyer@buyer.test").text, /أكّد «تم الاستلام»/);
    // the buyer confirms receipt: a wrong token is refused; then the ratings (a comment with a phone number is refused)
    assert.equal((await api(env, "POST", `/api/inquiries/${ref}/received`, { body: { t: "x".repeat(24) } })).status, 404);
    sent.length = 0;
    const rc = await api(env, "POST", `/api/inquiries/${ref}/received`, { body: { t } });
    assert.deepEqual([rc.status, rc.data.order.status], [200, "received"]);
    assert.equal(await env.DB.prepare("SELECT status FROM inquiries WHERE ref = ?").bind(ref).first("status"), "completed");
    assert.match(sent.find(s => s.to === "plast@f.test").text, /أكّد استلام الطلبية/);
    assert.equal((await api(env, "POST", `/api/inquiries/${ref}/received`, { body: { t } })).data.already, true);
    assert.equal((await api(env, "POST", `/api/inquiries/${ref}/rate`, { body: { t, supplier_stars: 4, platform_stars: 5, supplier_comment: "كلموني 01001234567" } })).data.code, "invalid_comment");
    assert.equal((await api(env, "POST", `/api/inquiries/${ref}/rate`, { body: { t, supplier_stars: 0, platform_stars: 5 } })).data.code, "stars_required");
    sent.length = 0;
    const rt = await api(env, "POST", `/api/inquiries/${ref}/rate`, { body: { t, supplier_stars: 4, platform_stars: 5, supplier_comment: "التسليم في الميعاد", platform_comment: "تجربة سهلة" } });
    assert.equal(rt.status, 200, rt.text);
    const sr = sent.find(s => s.to === "plast@f.test");
    assert.match(sr.text, /4 من 5/); assert.match(sr.text, /التسليم في الميعاد/); assert.ok(!sr.text.includes("تجربة سهلة"), "the platform's rating stays with the team");
    assert.equal((await api(env, "POST", `/api/inquiries/${ref}/rate`, { body: { t, supplier_stars: 1, platform_stars: 1 } })).data.already, true);
    assert.equal(await env.DB.prepare("SELECT supplier_stars FROM order_ratings").first("supplier_stars"), 4);
    v = await api(env, "GET", `/api/inquiries/${ref}/orders?t=${t}`);
    assert.deepEqual([v.data.order.status, v.data.order.rated, v.data.order.rating.platform_stars, v.data.can_accept], ["received", true, 5, false]);
    mo = (await api(env, "GET", "/api/me/orders", { token: fa.token })).data.as_supplier[0];
    assert.deepEqual([mo.rating.supplier_stars, mo.rating.platform_stars], [4, undefined]); // the supplier sees his own rating only
    // the timeline on the tracking page tells each step
    const tr = await api(env, "GET", `/api/inquiries/${ref}?t=${t}`);
    for (const ty of ["quote_declined", "po_issued", "shipped", "delivered", "order_received", "rated"]) assert.ok(tr.data.events.some(e => e.type === ty), ty);
    // admin: the pipeline, the counts per stage and the averages; CSV for admins; a member gets nothing
    const boss = await signIn(env, "boss@mig.test");
    const pl = await api(env, "GET", "/api/admin/cc/purchase-orders", { token: boss.token });
    assert.equal(pl.status, 200, pl.text);
    assert.deepEqual([pl.data.available, pl.data.counts.rated, pl.data.reached.accepted, pl.data.ratings.platform.avg, pl.data.ratings.supplier.avg, pl.data.ratings.platform.n], [true, 1, 1, 5, 4, 1]);
    assert.deepEqual([pl.data.ratings.suppliers[0].supplier_name, pl.data.completed[0].po_no], ["مصنع النيل للبلاستيك", po.po_no]);
    const csv = await api(env, "GET", "/api/admin/cc/purchase-orders.csv", { token: boss.token });
    assert.equal(csv.status, 200); assert.ok(csv.text.includes(po.po_no) && csv.text.includes("rated"));
    assert.ok([401, 403].includes((await api(env, "GET", "/api/admin/cc/purchase-orders", { token: fa.token })).status));
    // the owner's daily report: the short block
    const R = await ownerReport(env, cairoDay());
    assert.match(R.ar, /الطلبيات وأوامر الشراء/); assert.match(R.ar, /أوامر شراء جديدة: 1/); assert.ok(R.ar.includes(po.po_no));
    assert.match(R.ar, /تقييمات اليوم: 1 \(المورّدين 4\/5 · المنصة 5\/5\)/); assert.match(R.ar, /متوسط رضا المشترين عن المنصة: 5\/5 من 1 تقييم/);
  });

  test("a signed-in buyer (same confirmed mailbox) acts without the link; his orders are in /api/me/orders", async () => {
    const env = env0();
    const { ref } = await setup(env);
    const buyer = await signIn(env, "buyer@buyer.test");
    const v = await api(env, "GET", `/api/inquiries/${ref}/orders`, { token: buyer.token });
    assert.deepEqual([v.status, v.data.proof], [200, "owner"]);
    const q = v.data.quotes.find(x => x.price === "470");
    assert.equal((await api(env, "POST", `/api/inquiries/${ref}/quotes/${q.id}/accept`, { token: buyer.token, body: {} })).status, 201);
    const mine = (await api(env, "GET", "/api/me/orders", { token: buyer.token })).data;
    assert.deepEqual([mine.as_buyer.length, mine.as_buyer[0].supplier_name, mine.as_buyer[0].track], [1, "مصنع الدلتا", "track.html#" + ref]);
    assert.equal(mine.as_supplier.length, 0);
  });

  test("a revised quote supersedes the older one; an expired quote cannot be accepted", async () => {
    const env = env0();
    const { ref, t, fa } = await setup(env);
    assert.equal((await api(env, "POST", `/api/me/incoming/${ref}/quote`, { token: fa.token, body: { price: "430", currency: "EGP", validity: "2020-01-01" } })).status, 200);
    const qs = (await api(env, "GET", `/api/inquiries/${ref}/orders?t=${t}`)).data.quotes;
    const old = qs.find(q => q.price === "450"), exp = qs.find(q => q.price === "430");
    assert.deepEqual([old.latest, old.can_accept, exp.expired, exp.can_accept], [false, false, true, false]);
    assert.equal((await api(env, "POST", `/api/inquiries/${ref}/quotes/${old.id}/accept`, { body: { t } })).data.code, "superseded");
    assert.equal((await api(env, "POST", `/api/inquiries/${ref}/quotes/${exp.id}/accept`, { body: { t } })).data.code, "quote_expired");
    assert.equal((await api(env, "POST", `/api/inquiries/${ref}/quotes/99999/accept`, { body: { t } })).data.code, "quote_not_found");
  });

  test("one reminder 3 days after «delivered» (confirm receipt and rate), never twice", async () => {
    const env = env0();
    const { ref, t, fa } = await setup(env);
    const q = (await api(env, "GET", `/api/inquiries/${ref}/orders?t=${t}`)).data.quotes[0];
    const po = (await api(env, "POST", `/api/inquiries/${ref}/quotes/${q.id}/accept`, { body: { t } })).data.order;
    await api(env, "POST", `/api/me/orders/${po.po_no}/delivered`, { token: fa.token, body: {} });
    assert.equal((await ordersCron(env)).reminded, 0); // not yet
    await env.DB.prepare("UPDATE purchase_orders SET delivered_at = ?").bind(new Date(Date.now() - 4 * 86400e3).toISOString()).run();
    sent.length = 0;
    assert.equal((await ordersCron(env)).reminded, 1);
    const m = sent.find(s => s.to === "buyer@buyer.test");
    assert.ok(m.subject.includes(po.po_no)); assert.match(m.text, /تذكير واحد بس/); assert.match(m.text, /track\.html#MIG-/);
    assert.equal((await ordersCron(env)).reminded, 0);
  });

  test("before migration 0017: 503 orders_off, quotes still reach the buyer, the cron and the report skip quietly", async () => {
    const env = env0();
    for (const tb of ["purchase_orders", "quote_decisions", "order_ratings"]) env.DB.db.exec(`DROP TABLE ${tb}`);
    const { ref, t, fa } = await setup(env);
    assert.ok(sent.some(s => s.to === "buyer@buyer.test" && /عرض سعر/.test(s.subject)));
    assert.deepEqual([(await api(env, "GET", `/api/inquiries/${ref}/orders?t=${t}`)).data.code, (await api(env, "GET", "/api/me/orders", { token: fa.token })).data.code], ["orders_off", "orders_off"]);
    assert.deepEqual(await ordersCron(env), { off: "no_0017" });
    assert.doesNotMatch((await ownerReport(env, cairoDay())).ar, /الطلبيات وأوامر الشراء/);
    const boss = await signIn(env, "boss@mig.test");
    assert.equal((await api(env, "GET", "/api/admin/cc/purchase-orders", { token: boss.token })).data.available, false);
  });
});
