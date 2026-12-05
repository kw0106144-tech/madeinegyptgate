// The owner's decisions of 2026-11-29 (the same on every platform):
//   1. (replaced by the owner's decision of 2026-12-04 «مفتوحة لاخر يومها») a tender / RFQ / buyer request is OPEN THROUGH its closing day
//      and closed from the next day — one rule everywhere (src/open.js; the pages' EARLY_JS in site.py; the generated pages' status and
//      refresh script in seo_build.part.py; the intel centre's worker-intel/src/util.js);
//   2. a supplier's quote / reply / reason / note carries NO phone number, e-mail address, link or social-media account, and the buyer sees
//      the quote and the product only, with one line that invites him to register (src/contacts.js, inquiries.js, orders.js, data/orders.js);
//   4. the teaser to an unregistered factory shows the items with their quantity and specifications, scrubbed of contacts, never the
//      buyer's identity, contacts or budget (src/teasers.js).
//   (3, the retail offers of the daily update, is tools/daily_media/merge.py: test/daily-offers.test.mjs.)
// Run: cd worker && npm test   (nothing is sent for real: Resend is mocked; any other URL fails the test)
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import worker, { tenderStatus } from "../src/index.js";
import { D1, signable } from "./helpers.mjs";
import { earlyBox } from "./early-js.mjs";
import { trackUrl } from "../src/inquiries.js";
import { cairoDay, addDays } from "../src/common.js";
import { isOpen, isClosed, statusOf, daysLeft, localDay, openOrUndated, lastOpenDay } from "../src/open.js";
import { statusOf as itemStatus } from "../src/janna-item.js";
import { statusOf as webStatus } from "../src/web-public.js";
import { statusOf as researchStatus } from "../src/research-render.js";
import { statusWord } from "../src/notify-items.js";
import { contactIn, scrubContacts, priceContact, CONTACT_ERR } from "../src/contacts.js";
import { teaserFacts, teaserMail, teaserItems, TEASER_LIM } from "../src/teasers.js";
import { statusFor as intelStatus } from "../../worker-intel/src/util.js";

const root = f => readFileSync(new URL("../../" + f, import.meta.url), "utf8");
const NOON = Date.parse("2026-11-29T10:00:00Z");      // 12:00 in Cairo
const LATE = Date.parse("2026-11-29T22:30:00Z");      // 00:30 on the 30th in Cairo: the Cairo day has changed, UTC's has not

describe("1. open through its closing day (owner 2026-12-04 «مفتوحة لاخر يومها»): one rule everywhere", () => {
  test("the rule (src/open.js): Cairo day; open through the closing day, closed from the next day", () => {
    assert.equal(localDay(NOON), "2026-11-29"); assert.equal(localDay(LATE), "2026-11-30");
    assert.deepEqual(["2026-11-30", "2026-11-29", "2026-11-28", ""].map(d => isOpen(d, NOON)), [true, true, false, false]);
    assert.deepEqual(["2026-11-30", "2026-11-29", "2026-11-28", ""].map(d => isClosed(d, NOON)), [false, false, true, false]);
    assert.equal(isOpen("2026-11-29", LATE), false, "after midnight in Cairo the notice of the 29th is closed");
    assert.equal(isOpen("2026-11-30", LATE), true, "…and the one of the 30th is open all that day");
    assert.deepEqual(["2026-11-28", "2026-11-29", "2026-11-30", "2026-12-06", "2026-12-07", "", "قريباً"].map(d => statusOf(d, NOON)), ["closed", "closing_soon", "closing_soon", "closing_soon", "open", "unknown", "unknown"]);
    assert.equal(daysLeft("2026-11-29", NOON), 0); assert.equal(daysLeft("2026-12-01", NOON), 2); assert.equal(openOrUndated("", NOON), true); assert.equal(lastOpenDay("2026-12-01"), "2026-12-01");
  });
  test("every reader of the Worker and the intel centre gives the same answer", () => {
    for (const now of [NOON, LATE]) for (let i = -2; i <= 9; i++) {
      const d = addDays(cairoDay(now), i), st = statusOf(d, now);
      assert.equal(tenderStatus(d, now), { closed: "منتهية", closing_soon: "تنتهي قريباً", open: "سارية" }[st], "lookup " + d);
      assert.equal(itemStatus(d, now), tenderStatus(d, now), "item " + d);
      assert.equal(webStatus(d, false, now), st === "closing_soon" ? "closing" : st, "web " + d);
      assert.equal(researchStatus(d, now), st === "closing_soon" ? "closing" : st, "research " + d);
      assert.equal(statusWord(d, "", "en", now), { closed: "closed", closing_soon: "closing soon", open: "open" }[st], "mail pack " + d);
      assert.equal(intelStatus("tender_gov", d, now), st, "intel " + d);
    }
    assert.equal(tenderStatus("2026-11-29", NOON), "تنتهي قريباً", "its last day: still open"); assert.equal(tenderStatus("2026-11-28", NOON), "منتهية");
    assert.equal(tenderStatus("", NOON), "غير محدد الموعد"); assert.equal(intelStatus("tender_gov", "", NOON), "info");
  });
  test("the stored lists follow it: matches, the daily report's label, the import, the index builder, the intel centre's daily statuses", () => {
    const m = root("worker/src/matching-opps.js");
    assert.match(m, /const ACTIVE = "\(deadline = '' OR deadline >= \?\)"/); assert.match(m, /is\.deadline < today\) return null/); assert.match(m, /expired: !!\(d && d < today\)/);
    assert.match(root("worker/src/daily-mail.js"), /m\[1\] < today \? "منتهية"/);
    assert.match(root("worker/src/acc-import.js"), /deadline >= cairoDay\(\)/);
    assert.match(root("worker/build-index.js"), /d < TODAY \? 'منتهية'/);
    assert.match(root("worker/src/web-public.js"), /deadline < cairoDay\(nowMs\)/);
    const e = root("worker-intel/src/engine.js");
    assert.match(e, /substr\(deadline, 1, 10\) < \? AND status!='closed'/); assert.match(e, /substr\(deadline, 1, 10\) >= \? AND substr\(deadline, 1, 10\) <= \? AND status='open'/);
    assert.match(root("worker-intel/src/api.js"), /d < today\) \? 2/);
    /* the reminder the day before: tomorrow is the last day */
    assert.match(root("worker/src/digest.js"), /بكرة آخر يوم للتقديم/); assert.doesNotMatch(root("worker/src/digest.js"), /آخر يوم النهارده، الإغلاق بكرة/);
  });
  test("the pages: EARLY_JS (site.py) gives the same answer in the browser, in Cairo time, and no page keeps its own rule", () => {
    assert.match(root("site.py"), /'<script>' \+ EARLY_JS \+ '<\/script>'/);
    for (const now of [NOON, LATE, Date.parse("2026-07-15T21:30:00Z") /* summer time: 00:30 on the 16th in Cairo */]) {
      const box = earlyBox(now);
      assert.equal(box.MIGTODAY(), cairoDay(now));
      for (let i = -2; i <= 9; i++) {
        const d = addDays(cairoDay(now), i);
        assert.equal(box.MIGOPEN(d), isOpen(d, now), d); assert.equal(box.MIGLEFT(d), daysLeft(d, now), d); assert.equal(box.MIGTSTATUS(d), tenderStatus(d, now), d);
      }
      assert.equal(box.MIGOPEN(cairoDay(now)), true, "today's closing date: open"); assert.equal(box.MIGTSTATUS(cairoDay(now)), "تنتهي قريباً");
      assert.equal(box.MIGOPEN(""), false); assert.equal(box.MIGLEFT(""), null); assert.equal(box.MIGTSTATUS(""), "غير محدد الموعد");
    }
    const home = root("home2.part.html"), opp = root("pages.part.py"), lists = root("oldlists.part.py"), adv = root("advisor.part.py"), gen = root("seo_build.part.py");
    for (const [n, s] of [["home", home], ["opportunity", opp]]) {
      assert.match(s, /MIGLEFT\(c\) : null; return n === null \? -1 : n;/, n + ": no date is never open");
      assert.doesNotMatch(s, /o\[7\] > 0|t\[7\] > 0|t\[7\] <= 0|dleft\(x\[9\]\) > 0/, n); assert.doesNotMatch(s, /new Date\(t\.closing_date/, n);
    }
    assert.match(home, /d === 0 \? "تغلق اليوم"/); assert.match(opp, /n < 0 \? "مغلقة" : n === 0 \? "يُغلق اليوم"/); assert.match(opp, /shut = t\[7\] < 0/);
    assert.doesNotMatch(root("exportmarket.part.py"), /o\[7\] > 0/); assert.match(root("map.part.py"), /MIGOPEN\(t\.closing_date\)/);
    assert.match(lists, /MIGTSTATUS\(d\)/); assert.match(lists, /var today = window\.MIGTODAY \? MIGTODAY\(\)/); assert.match(lists, /d < today \? "منتهية"/);
    assert.match(adv, /o\.open = n == null \|\| n >= 0;/); assert.doesNotMatch(adv, /n > 0 && n <= 7/); assert.match(adv, /if \(n < 0\) return T\("انتهى موعد الإغلاق"/); assert.match(adv, /if \(n === 0\) return T\("بيقفل النهارده", "Closes today"\)/);
    assert.match(root("data/acc.js"), /d < 0 \? tag\(T\("منتهية", "Closed"\), "x"\)/); assert.match(root("data/mig-overlay.js"), /r\.closing_date < td\) r\.status = "closed"/);
    assert.match(root("radar.part.py"), /\(a\[7\] < 0\) - \(b\[7\] < 0\)/); assert.match(root("regions.part.py"), /o\[7\] === 0 \? '⏳ يُغلق اليوم'/);
    /* the generated pages: the build-day status and the browser's refresh */
    assert.match(gen, /elif dl >= today:/); assert.doesNotMatch(gen, /elif dl > today:/);
    assert.match(gen, /if\(k<0\)\{el\.className="sx-st sx-st-closed"/); assert.match(gen, /if\(k<0\)\{el\.textContent="";el\.hidden=true;\}else if\(k===0\)el\.textContent=EN\?"Last day to apply":"آخر يوم للتقديم"/);
    assert.match(gen, /if\(td>el\.getAttribute\("data-show-after"\)\)/); assert.match(gen, /return X\(L, 'آخر يوم للتقديم', 'Last day to apply'\)/);
    assert.match(root("tools/daily_media/merge.py"), /if cd < TODAY: return/); assert.doesNotMatch(root("tools/daily_media/merge.py"), /if cd <= TODAY: return/);
    /* the home page's static fallback counts use the generator's rule */
    assert.match(root("site.py"), /loc = \[d for d in loc if d and d >= today\]/);
  });
});

/* ---------- 2 and 4 run against the Worker ---------- */
const SITE = "https://madeinegyptgate.com";
let sent, realFetch;
beforeEach(() => {
  realFetch = globalThis.fetch; sent = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://api.resend.com/")) { const b = JSON.parse(init.body); sent.push({ to: b.to[0], subject: b.subject, text: b.text, reply_to: b.reply_to, raw: b }); return new Response(JSON.stringify({ id: "re_" + sent.length }), { status: 200 }); }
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
  let data = null; try { data = JSON.parse(text); } catch (e) { /* html */ }
  return { status: res.status, data, text };
}
const codeOf = email => { const m = [...sent].reverse().find(s => s.to === email && /code|كود/.test(s.subject)); return m && m.text.match(/\b(\d{6})\b/)[1]; };
async function signIn(env, email) {
  await signable(env, email); // «مفيش حساب من غير دفع»: a lapsed member, unless the test made one
  assert.equal((await api(env, "POST", "/api/auth/request", { body: { email } })).status, 200);
  const r = await api(env, "POST", "/api/auth/verify", { body: { email, code: codeOf(email) } });
  assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data;
}
async function member(env, email, plan, profile = {}) {
  const admin = await signIn(env, "boss@mig.test");
  const r = await api(env, "POST", "/api/admin/members", { token: admin.token, body: { email, plan, reason: "test fixture", company: profile.company || "Co " + email, ...profile } });
  assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data.user;
}
const RFQ = { kind: "rfq", name: "Ahmed Buyer", company: "Buyer Co", email: "buyer@buyer.test", phone: "+20 100 123 4567", message: "محتاجين براميل بلاستيكية سعة 220 لتر", payload: { product: "براميل بلاستيك", sector: "الصناعات البلاستيكية", governorate: "CAI", quantity: "500", delivery: "مخزن العاشر من رمضان" } };

describe("2. no contact details in a quote; the buyer sees the quote and the product only", () => {
  test("what a contact is: phones (Egyptian, international, long runs), e-mails, links, web addresses, social accounts — not a date, a price or a standard", () => {
    const env = env0();
    for (const s of ["اتصل 01012345678", "٠١٠١٢٣٤٥٦٧٨", "call +966 50 123 4567", "0020 2 3834 6000 1", "sales@plast.test", "sales [at] plast [dot] com", "www.plast.example", "https://plast.example/offer", "plast-factory.com.eg",
      "wa.me/201012345678", "t.me/plast", "راسلني واتساب", "على الواتس اب", "حسابنا @plast_factory", "insta: plastfactory", "تليجرام", "فيسبوك المصنع", "linkedin"]) assert.equal(contactIn(s, env), true, s);
    for (const s of ["السعر شامل النقل، ساري حتى 2026-12-31", "التسليم 31/12/2026", "1,250,000 جنيه", "ISO 9001:2015 و ES 4756-1/2013", "مقاس 1200x2400x18 مم", "خلال 14 يوم عمل", "الدفع 50% مقدم", "100000 قطعة", "7 أيام", "شامل النقل", ""]) assert.equal(contactIn(s, env), false, s);
    assert.equal(priceContact("1250000000", env), false, "a plain number is a price"); assert.equal(priceContact("45,000.50", env), false); assert.equal(priceContact("01012345678", env), true, "…unless it is written like a phone"); assert.equal(priceContact("450 كلمني 01012345678", env), true);
    assert.equal(scrubContacts("حديد 12 مم، للتواصل 01012345678 أو a@b.test أو واتساب، التسليم 2026-12-31 www.x.example/p +966 50 123 4567", env), "حديد 12 مم، للتواصل … أو … أو …، التسليم 2026-12-31 …");
    assert.match(CONTACT_ERR, /حسابات سوشيال ميديا.* \/ .*social media accounts/);
  });
  test("the quote, the reply and the decline reason are refused with a clear Arabic + English message; nothing is stored or sent", async () => {
    const env = env0();
    await member(env, "plast@f.test", "basic", { sector: "الصناعات البلاستيكية", products: "براميل بلاستيك، جراكن", company: "مصنع النيل للبلاستيك" });
    const fa = await signIn(env, "plast@f.test");
    const r = await api(env, "POST", "/api/inquiries", { body: RFQ }); assert.equal(r.data.routed, 1);
    const ref = r.data.ref, q = body => api(env, "POST", `/api/me/incoming/${ref}/quote`, { token: fa.token, body });
    sent.length = 0;
    for (const bad of [{ note: "كلمني على 01012345678" }, { note: "sales@plast.test" }, { note: "موقعنا plast-factory.com.eg" }, { note: "حسابنا @plast_factory" }, { note: "راسلني واتساب" }, { note: "https://plast.example/offer" },
      { lead_time: "7 أيام واتصل 01012345678" }, { moq: "100 — t.me/plast" }, { validity: "شهر، insta: plast" }, { price: "450 كلمني 01012345678" }]) {
      const x = await q({ price: "450", currency: "EGP", ...bad });
      assert.equal(x.status, 400, JSON.stringify(bad)); assert.equal(x.data.code, "contact_in_text"); assert.equal(x.data.error, CONTACT_ERR);
    }
    assert.equal((await api(env, "POST", `/api/me/incoming/${ref}/reply`, { token: fa.token, body: { message: "ابعتلي على sales@plast.test" } })).data.code, "contact_in_text");
    assert.equal((await api(env, "POST", `/api/me/incoming/${ref}/decline`, { token: fa.token, body: { reason: "كلمني 01012345678" } })).data.code, "contact_in_text");
    assert.equal(sent.length, 0, "a refused quote / reply / reason sends nothing");
    assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM quotes").first()).n, 0);
    /* a clean quote goes through: the buyer's e-mail shows the quote, the product and the supplier's company name — no supplier mailbox
       anywhere (Reply-To is the platform's), and the registration line with its link */
    const ok = await q({ price: "450", currency: "EGP", moq: "100", lead_time: "7 أيام", validity: "2027-12-31", note: "شامل النقل حتى 2027-12-31" });
    assert.equal(ok.status, 200, ok.text);
    const m = sent.find(s => s.to === "buyer@buyer.test" && /عرض سعر/.test(s.subject));
    assert.ok(m, "the buyer's quote e-mail");
    for (const x of ["مصنع النيل للبلاستيك", "السعر / Price: 450 EGP", "7 أيام", "شامل النقل", ref,
      "للتعامل المباشر مع المورّدين والحصول على عروض أكتر ومتابعة المناقصات، يرجى التسجيل في المنصة: https://madeinegyptgate.com/register/",
      "For direct dealing with suppliers, more quotes and following tenders, please register on the platform: https://madeinegyptgate.com/register/"]) assert.ok(m.text.includes(x), "quote mail: " + x);
    assert.ok(!JSON.stringify(m.raw).includes("plast@f.test"), "no supplier mailbox in the buyer's e-mail (text, html, Reply-To, headers)");
    /* the tracking page's data: the quote and the supplier's company name, nothing else of the supplier */
    const t = (await trackUrl(env, ref)).split("~")[1], v = await api(env, "GET", `/api/inquiries/${ref}/orders?t=${t}`);
    assert.equal(v.status, 200, v.text);
    assert.deepEqual(Object.keys(v.data.quotes[0]).sort(), ["can_accept", "can_decline", "created_at", "currency", "decision", "decline_reason", "expired", "from", "id", "latest", "lead_time", "moq", "note", "price", "validity"]);
    assert.equal(v.data.quotes[0].from, "مصنع النيل للبلاستيك"); assert.ok(!v.text.includes("plast@f.test"));
    /* the buyer's own free texts (decline reason) follow the same rule */
    assert.equal((await api(env, "POST", `/api/inquiries/${ref}/quotes/${v.data.quotes[0].id}/decline`, { body: { t, reason: "راسلني واتساب" } })).data.code, "invalid_reason");
  });
  test("the tracking page (data/orders.js) prints the registration line in Arabic and English with the registration page", () => {
    const js = root("data/orders.js");
    assert.match(js, /للتعامل المباشر مع المورّدين والحصول على عروض أكتر ومتابعة المناقصات، يرجى التسجيل في المنصة\./);
    assert.match(js, /For direct dealing with suppliers, more quotes and following tenders, please register on the platform\./); assert.match(js, /<a href="register\.html"><b>/);
  });
});

describe("4. the teaser to an unregistered factory: items with quantity and specifications, never the buyer", () => {
  const env = {}, base = { kind: "rfq", market: "local", governorate: "GIZ", sector: "الصناعات البلاستيكية", name: "Ahmed Buyer", company: "Buyer Co", email: "buyer@buyer.test", phone: "+20 100 123 4567",
    message: "الدفع عند الاستلام وكلموني 01001234567", created_at: new Date().toISOString() };
  test("every item with its quantity + unit, specifications and delivery time; at most 10 lines; an old request: quantity + specifications", () => {
    const inq = { ...base, payload: { product: "براميل بلاستيك", budget: "250000 جنيه", delivery: "مخزن الشركة، 12 شارع النصر، العاشر من رمضان", details: "ملاحظات حرة للمشتري" },
      items: [{ name: "براميل بلاستيك", qty: 500, unit: "قطعة", specs: "سعة 220 لتر، HDPE أزرق", delivery: "خلال أسبوعين" }, { name: "جراكن", qty: "2000", unit: "قطعة", specs: "20 لتر" }, { name: "أغطية", qty: 2500 }] };
    const f = teaserFacts(env, inq), m = teaserMail(env, inq, f, { company: "شركة الدليل" });
    for (const x of ["• طلب عرض سعر: براميل بلاستيك وصنفين آخرين", "الأصناف المطلوبة (3):", "1. براميل بلاستيك — الكمية: 500 قطعة — المواصفات: سعة 220 لتر، HDPE أزرق — وقت التوريد: خلال أسبوعين", "2. جراكن — الكمية: 2000 قطعة — المواصفات: 20 لتر", "3. أغطية — الكمية: 2500",
      "• القطاع: الصناعات البلاستيكية", "• المنطقة: الجيزة، مصر", "للاطلاع على طلب عرض السعر كاملاً وإرسال عرضكم للمشتري يرجى التسجيل في المنصة (الباقة الأساسية):\nhttps://madeinegyptgate.com/register/#basic"]) assert.ok(m.ar.includes(x), "ar: " + x);
    for (const x of ["Requested items (3):", "1. براميل بلاستيك — Quantity: 500 قطعة — Specifications: سعة 220 لتر، HDPE أزرق — Delivery: within two weeks", "To see the full request for quotation and send your quote to the buyer, please register on the platform (the Basic plan):\nhttps://madeinegyptgate.com/register/#basic"]) assert.ok(m.en.includes(x), "en: " + x);
    /* NEVER: the buyer's name, company, e-mail, phone, exact address, budget, free notes or message */
    for (const bad of ["Ahmed", "Buyer Co", "buyer@buyer.test", "123 4567", "01001234567", "250000", "شارع النصر", "ملاحظات حرة", "الدفع عند الاستلام"]) assert.ok(!(m.ar + m.en + m.subject).includes(bad), "teaser must not contain " + bad);
    /* more than 10 items: 10 lines, then the count of the rest */
    const many = teaserItems(env, { ...base, payload: {}, items: Array.from({ length: 13 }, (_, i) => ({ name: "صنف " + (i + 1), qty: i + 1, unit: "طن" })) });
    assert.equal(many.length, TEASER_LIM.items + 2); assert.equal(many[0], "الأصناف المطلوبة (13):"); assert.equal(many[10], "10. صنف 10 — الكمية: 10 طن"); assert.equal(many[11], "و3 أصناف أخرى");
    assert.equal(teaserItems(env, { ...base, payload: {}, items: Array.from({ length: 13 }, (_, i) => ({ name: "صنف " + (i + 1) })) }, true)[11], "and 3 more items");
    /* an old single-product request: the product is the title; its quantity and specifications follow */
    const old = teaserMail(env, { ...base, payload: { product: "صاج مجلفن", quantity: "20", unit: "طن", specs: "سمك 2 مم، مطابق للمواصفة القياسية", budget: "500000 جنيه" }, items: [] },
      teaserFacts(env, { ...base, payload: { product: "صاج مجلفن", quantity: "20", unit: "طن", specs: "سمك 2 مم، مطابق للمواصفة القياسية", budget: "500000 جنيه" }, items: [] }));
    assert.match(old.ar, /• طلب عرض سعر: صاج مجلفن\n• الكمية: 20 طن\n• المواصفات: سمك 2 مم، مطابق للمواصفة القياسية\n• القطاع/); assert.ok(!old.ar.includes("500000"));
    /* a message to one factory's profile has no items */
    assert.deepEqual(teaserItems(env, { ...base, kind: "contact", payload: { product: "استفسار" }, items: [{ name: "x", qty: 1 }] }), []);
  });
  test("contacts and amounts typed into an item are scrubbed; long specifications are cut", () => {
    const L = teaserItems(env, { ...base, payload: {}, items: [
      { name: "حديد تسليح 12 مم للتواصل 01012345678", qty: 40, unit: "طن", specs: "ES 262/2015، كلمني واتساب +966 50 123 4567 أو sales@buyer-co.test أو www.buyer-co.example — بسعر 30000 جنيه للطن — التسليم 2026-12-31" },
      { name: "أسمنت", qty: 10, unit: "طن", specs: "م".repeat(600) }] }).join("\n");
    for (const bad of ["01012345678", "123 4567", "sales@buyer-co.test", "buyer-co.example", "واتساب", "30000"]) assert.ok(!L.includes(bad), "scrubbed: " + bad);
    assert.ok(L.includes("الكمية: 40 طن") && L.includes("ES 262/2015") && L.includes("2026-12-31"), "the quantity, the standard and a date stay");
    assert.ok(!L.includes("م".repeat(TEASER_LIM.specs + 1)), "long specifications are cut");
  });
  test("the texts that describe the rule say it: the module, the e-mail center, the README and CLAUDE.md", () => {
    assert.match(root("worker/src/teasers.js"), /ITEMS with quantity \+ unit, specifications and delivery time/);
    assert.match(root("worker/src/email-center.js"), /أصنافه بالكمية والمواصفات/); assert.match(root("worker/src/email-center.js"), /its items with quantity and specifications/);
    for (const f of ["CLAUDE.md", "worker/README.md"]) assert.match(root(f), /never the buyer's identity, contacts or budget \(owner decision 2026-11-29\)/, f);
  });
});
