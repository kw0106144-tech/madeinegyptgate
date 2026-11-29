// Owner 2026-11-29 («المنصة مدورتش علي المصنع اللي متسجل … ولا شافت مصانع مشابهه … ومتردش عليه»): a request no registered member matches
// → the maker of the named product first (Chair C.12A → Woodek), the old site's registered companies at the address they registered with,
// the buyer gets the closest directory factories + tracking link, the team gets who was invited / who has no address, one reminder at 48 h.
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { D1 } from "./helpers.mjs";
import { directoryCandidates, makerRow } from "../src/candidates.js";
import { teasersCron } from "../src/teasers.js";

const SITE = "https://madeinegyptgate.com";
let sent, realFetch;
beforeEach(() => {
  realFetch = globalThis.fetch; sent = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://api.resend.com/")) { const b = JSON.parse(init.body); sent.push({ to: b.to[0], subject: b.subject, text: b.text, headers: b.headers || {} }); return new Response(JSON.stringify({ id: "re_" + sent.length }), { status: 200 }); }
    throw new Error("unexpected fetch " + u);
  };
});
afterEach(() => { globalThis.fetch = realFetch; });
const env0 = () => ({ DB: new D1(), ADVISOR_SECRET: "s3cret-test", RESEND_API_KEY: "re_test", MAIL_FROM: "noreply@madeinegyptgate.com", TEAM_EMAIL: "info@madeinegyptgate.com" });
function mkCtx() { const p = []; return { waitUntil(x) { p.push(x); }, async done() { await Promise.all(p); } }; }
async function post(env, body) {
  const ctx = mkCtx();
  const res = await worker.fetch(new Request(SITE + "/api/inquiries", { method: "POST", headers: { "CF-Connecting-IP": "10.0.0.9", "User-Agent": "Mozilla/5.0 test", Origin: SITE, "Content-Type": "application/json" }, body: JSON.stringify(body) }), env, ctx);
  await ctx.done();
  return { status: res.status, data: await res.json() };
}
const iso = () => new Date().toISOString();
const later = min => Date.now() + min * 60000;
const CHAIR = { kind: "rfq", name: "Mahmoud", company: "", email: "buyer1@buyer.test", message: "Chair C.12A", payload: { product: "Chair C.12A", quantity: "1", sector: "الأثاث والأخشاب", governorate: "أسيوط" } };
const FABRIC = { kind: "rfq", lang: "en", name: "Amel", company: "Sarl megueni", email: "buyer2@buyer.test", message: "All fabric kind for workwear", country: "Algeria",
  payload: { product: "Workwear fabric", quantity: "100000 m", sector: "الغزل والنسيج", governorate: "الإسكندرية", country: "Algeria", market: "africa" } };

describe("the named product's maker comes first", () => {
  test("Chair C.12A → Woodek (directory product «من إنتاج Woodek …»)", () => {
    const m = makerRow({ payload: { product: "Chair C.12A" } });
    assert.ok(m && /^Woodek/.test(m.f[0]));
    const c = directoryCandidates({}, { kind: "rfq", payload: CHAIR.payload, sector: CHAIR.payload.sector, message: CHAIR.message }, 5);
    assert.match(c[0].name, /^Woodek/); assert.equal(c[0].maker, true);
  });
});

describe("no registered match: invite, show the buyer similar factories, tell the team, follow up once", () => {
  test("the old site's registered company gets the teaser at its own address; the buyer gets the closest factories; the team gets the list", async () => {
    const env = env0();
    // Woodek was a registered member of the old site with a personal-looking address (not a role mailbox)
    await env.DB.prepare("INSERT INTO cc_legacy_companies (legacy_id, company, company_key, email, email_key, status, factory_ref, created_at, updated_at) VALUES ('L8', 'Woodek', 'woodek', 'ahmed.woodek@gmail.com', 'ahmed.woodek@gmail.com', 'registered', '8', ?, ?)").bind(iso(), iso()).run();
    // an old-system «lead» with a gmail address is NOT used
    await env.DB.prepare("INSERT INTO cc_legacy_companies (legacy_id, company, company_key, email, email_key, status, factory_ref, created_at, updated_at) VALUES ('L3', 'Trust', 'trust', 'someone@gmail.com', 'someone@gmail.com', 'lead', '3', ?, ?)").bind(iso(), iso()).run();
    const r = await post(env, CHAIR);
    assert.equal(r.status, 201, JSON.stringify(r.data));
    const out = await teasersCron(env, later(15));
    assert.ok(out.sent >= 1, JSON.stringify(out));
    const t = sent.filter(s => s.to === "ahmed.woodek@gmail.com" && /^طلب جديد في مجالكم/.test(s.subject));
    assert.equal(t.length, 1, "Woodek invited");
    assert.ok(!t[0].text.includes("Mahmoud") && !t[0].text.includes("buyer1@"), "no buyer data in the teaser");
    assert.equal(sent.filter(s => s.to === "someone@gmail.com").length, 0, "a lead's free-mail address is never used");
    const b = sent.filter(s => s.to === "buyer1@buyer.test" && /مصانع ممكن تفيدك/.test(s.subject));
    assert.equal(b.length, 1, "the buyer got the similar factories");
    assert.match(b[0].text, /Woodek/); assert.match(b[0].text, /company\.html#8/); assert.match(b[0].text, /track\.html#/);
    assert.match(b[0].text, /بلّغنا مصنع منهم/);
    assert.ok(!/@/.test(b[0].text.split("\n").filter(l => l.startsWith("•")).join(" ")), "no contact in the list");
    const team = sent.filter(s => s.to === "info@madeinegyptgate.com" && /^\[متابعة\].*اتبعتت دعوة/.test(s.subject));
    assert.equal(team.length, 1); assert.match(team[0].text, /صاحب المنتج المطلوب/); assert.match(team[0].text, /من غير إيميل/);
    // a second run sends nothing again
    const n = sent.length; await teasersCron(env, later(30)); assert.equal(sent.length, n);
    // 48 h later: one reminder to Woodek, then never again
    await teasersCron(env, later(49 * 60));
    const rem = sent.filter(s => s.to === "ahmed.woodek@gmail.com" && /^تذكير/.test(s.subject));
    assert.equal(rem.length, 1, "one reminder");
    await teasersCron(env, later(52 * 60));
    assert.equal(sent.filter(s => s.to === "ahmed.woodek@gmail.com" && /^تذكير/.test(s.subject)).length, 1);
  });
  test("an English buyer (Algeria, workwear fabric) gets the list in English first", async () => {
    const env = env0();
    const r = await post(env, FABRIC);
    assert.equal(r.status, 201, JSON.stringify(r.data));
    await teasersCron(env, later(15));
    const b = sent.filter(s => s.to === "buyer2@buyer.test" && /Factories that may help/.test(s.subject));
    assert.equal(b.length, 1);
    assert.ok(b[0].text.indexOf("Hello") < b[0].text.indexOf("أهلاً"), "English first");
    assert.match(b[0].text, /company\.html#\d+/);
  });
});

describe("requests that already had their teaser run before this change are caught up once", () => {
  test("an open, unanswered request with a teaser_run marker: the buyer gets the similar factories once", async () => {
    const env = env0();
    const r = await post(env, FABRIC);
    assert.equal(r.status, 201);
    await env.DB.prepare("INSERT INTO mail_sends (kind, ref, email_key, day, status, at) VALUES ('teaser_run', ?, '', '2026-11-28', 'sent', ?)").bind(r.data.ref, iso()).run();
    await teasersCron(env, later(15));
    assert.equal(sent.filter(s => s.to === "buyer2@buyer.test" && /Factories that may help/.test(s.subject)).length, 1);
    await teasersCron(env, later(30));
    assert.equal(sent.filter(s => s.to === "buyer2@buyer.test" && /Factories that may help/.test(s.subject)).length, 1, "once");
  });
});
