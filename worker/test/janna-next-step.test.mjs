// node --test for the owner's daily calls report of 2026-11-28 (three Janna calls that helped nobody): zero results for a French request in
// «la zone franche d'Alexandrie», for «اكسسوارات الألوميتال» in «المنصورة» and for a company name the directory does not hold; web tools
// whose refusals sent her back to the same empty search; no next step; a cue tag glued to a full stop. No network. Run: cd worker && npm test
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import worker, { search, foreignToArabic } from "../src/index.js";
import { nextStep, stepText, stepKind, RFQ_URL } from "../src/next-step.js";
import { soft, WS_VOICES } from "../src/websearch.js";
import { JANNA_CALL_RULES } from "../src/janna-session.js";

const SITE = "https://madeinegyptgate.com";
async function lookup(body) {
  const res = await worker.fetch(new Request(SITE + "/api/janna/lookup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), {}, { waitUntil() {} });
  return { status: res.status, data: await res.json() };
}

describe("janna_lookup never answers an empty list when the directory has the thing", () => {
  test("the French call: «Alexandrie» is الإسكندرية (it was a filter no row was in), the whole sentence finds the fabric makers", () => {
    const g = search("factories", "tissus", "Alexandrie");
    assert.equal(g.governorate, "الإسكندرية"); assert.ok(g.count > 0 && g.count_all > 0, g.text);
    const zf = search("factories", "tissus", "zone franche d'Alexandrie");
    assert.equal(zf.governorate, "الإسكندرية"); assert.ok(zf.count > 0);
    assert.match(zf.text, /^الدليل مابيفصلش شركات المنطقة الحرة عن باقي المحافظة، فدي نتايج محافظة الإسكندرية/);
    const s = search("factories", "Non, je cherche des tissus, des fabricants de tissus en Égypte, dans la franche, la zone franche d'Alexandrie");
    assert.equal(s.governorate, "الإسكندرية");
    assert.ok(s.count_all > 0 && s.results.every(r => r.match === "all"), "the filler words are no concept: «tissus» is matched in full — " + s.text.slice(0, 200));
    assert.doesNotMatch(s.text, /je cherche|fabricants/, "the filler words are not said as search words");
    const en = search("factories", "Alexandria Free Zone textile manufacturers");
    assert.equal(en.governorate, "الإسكندرية"); assert.ok(en.count_all > 0);
  });
  test("the cities section keeps «المنطقة الحرة» (its free zones)", () => {
    const c = search("cities", "zone franche Alexandrie");
    assert.ok(c.count > 0 && c.results.some(r => /الحرة/.test(r.name)), JSON.stringify(c.results.map(r => r.name)));
  });
  test("«المنصورة» (in the governorate or in the query) is الدقهلية, said first; a company named after its city keeps its name", () => {
    for (const [q, g] of [["اكسسوارات الألوميتال", "المنصورة"], ["اكسسوارات الالوميتال في المنصورة", ""], ["اكسسوارات ألوميتال المنصورة", ""], ["aluminium accessories", "Mansoura"]]) {
      const r = search("suppliers", q, g);
      assert.equal(r.governorate, "الدقهلية", q); assert.ok(r.count > 0, q);
      assert.match(r.text, /^الدليل بيكتب المحافظة مش المدينة، فدوّرت في محافظة الدقهلية \(اللي فيها المنصورة\)/, q);
    }
    const n = search("factories", "المنصورة للراتنجات");
    assert.equal(n.governorate, null); assert.equal(n.results[0].name, "المنصورة للراتنجات");
  });
  test("a governorate the directory does not know is no filter (said), «Egypt» is no filter (not said)", () => {
    const r = search("factories", "بلاستيك", "Atlantis");
    assert.ok(r.count > 0); assert.equal(r.governorate_unknown, "Atlantis"); assert.match(r.text, /^«Atlantis» مش محافظة ولا مدينة في دليل المنصة، فدوّرت في كل مصر\. /);
    for (const g of ["Égypte", "Egypt", "مصر", "كل مصر"]) { const e = search("factories", "بلاستيك", g); assert.ok(e.count > 0, g); assert.equal(e.governorate_unknown, undefined, g); assert.doesNotMatch(e.text, /مش محافظة/, g); }
  });
  test("a place with nothing: the same words again in all of Egypt, never as if they were there", () => {
    const r = search("factories", "بلاستيك", "قنا");
    assert.ok(r.count > 0); assert.equal(r.relaxed_from, "قنا"); assert.equal(r.governorate, null);
    assert.match(r.text, /^مفيش نتيجة في قنا نفسها، فوسّعت البحث لكل مصر: النتايج دي مش في قنا، قوليها كده بوضوح\. /);
    const b = search("tenders", "حديد", "Mansoura", undefined, 1);
    assert.ok(b.count > 0); assert.equal(b.relaxed_from, "الدقهلية (المنصورة)"); assert.match(b.text, /قولها كده بوضوح/, "Bassem: masculine");
    const t = search("tenders", "خخخظظظ", "قنا"); assert.equal(t.count, 0); assert.equal(t.relaxed_from, undefined, "nothing anywhere: nothing relaxed");
  });
  test("product names in German, Spanish, Italian, Turkish, Russian and Chinese are found; ambiguous English words are left alone", () => {
    for (const q of ["Stoff", "Möbel", "Stahl", "muebles", "acero", "tessuti", "mobilya", "kumaş", "ткань", "мебель", "面料", "家具", "huile", "vetements"]) assert.ok(search("factories", q).count > 0, q);
    assert.equal(foreignToArabic("mobile cam dates"), "mobile cam dates");
    assert.match(foreignToArabic("Stoff aus Kairo"), / قماش .* القاهرة /);
    assert.equal(foreignToArabic("Mansourah").trim(), "المنصورة");
  });
  test("a company name the directory does not hold: count 0 with «ask what it makes» and the next step — never a bare «not found»", () => {
    const r = search("factories", "كوماكس");
    assert.equal(r.count, 0);
    assert.match(r.text, /لو ده اسم شركة: الاسم مش في دليل المنصة، ومش معناه إنها مش موجودة؛ اسأليه الشركة دي بتعمل إيه/);
    assert.match(r.text, /الخطوة الجاية/); assert.deepEqual(r.next_step, nextStep("factories"));
    const w = search("factories", "كوماكس للأبواب الخشبية");
    assert.ok(w.count > 0 && w.count_all === 0, "the words it holds find the nearest makers, said as nearest");
    assert.match(w.text, /قوليها على إنها أقرب نتايج، مش مطابقة/); assert.match(w.text, /الخطوة الجاية .*janna_fill_rfq/);
  });
});

describe("«الخطوة الجاية»: every lookup answer ends with one concrete action", () => {
  test("each section's step: a buyer's RFQ, a seller's registration, a follow for news / events, a meeting for the cities", () => {
    assert.deepEqual(["factories", "suppliers", "products", "offers", "tenders", "rfqs", "customers", "projects", "awards", "events", "news", "cities", "??"].map(stepKind),
      ["rfq", "rfq", "rfq", "rfq", "register", "register", "register", "register", "register", "follow", "follow", "meeting", "rfq"]);
    assert.deepEqual(nextStep("factories"), { action: "rfq", tool: "janna_fill_rfq", url: RFQ_URL, or: "janna_schedule_meeting" });
    assert.deepEqual(nextStep("tenders", { bassem: true }), { action: "register", url: "https://madeinegyptgate.com/register/" });
    for (const sec of ["factories", "suppliers", "products", "tenders", "rfqs", "offers", "cities", "customers", "projects", "events", "news", "awards"]) {
      const r = search(sec, "حديد"), b = search(sec, "حديد", "", undefined, 1);
      assert.ok(r.text.includes(stepText(sec)), sec); assert.ok(b.text.includes(stepText(sec, { bassem: true })), sec + " Bassem");
      assert.doesNotMatch(b.text, /janna_/, sec + ": no Janna tool in Bassem's text"); assert.equal(r.next_step.action, stepKind(sec), sec);
    }
    assert.doesNotMatch(stepText("rfqs"), /\d/, "no promised number"); assert.match(stepText("factories"), /للمصانع المسجّلة اللي نشاطها مطابق/);
  });
  test("POST: the lean answer keeps next_step; a bare listing of the news / events is answered, never a soft error", async () => {
    const r = await lookup({ section: "factories", query: "tissus", governorate: "Alexandrie" });
    assert.equal(r.status, 200); assert.ok(r.data.count > 0); assert.equal(r.data.next_step.action, "rfq");
    for (const section of ["news", "events"]) { const x = await lookup({ section }); assert.equal(x.status, 200); assert.equal(x.data.error, undefined, section); assert.ok(x.data.count > 0, section); }
    const t = await lookup({ section: "tenders" }); assert.equal(t.data.error, "query required", "tenders still need words");
  });
});

describe("the web tools' refusals give Janna a platform step instead of the same empty search", () => {
  test("off / cap / busy / failed: next_step (RFQ for a search, registration for a hunt); Bassem's and argument errors carry none; no link", async () => {
    const body = async r => JSON.parse(await r.text());
    const w = await body(soft("/api/janna/web", "janna_ar", "feature_off", 503)), h = await body(soft("/api/janna/hunt", "janna_en", "websearch_cap", 429));
    assert.deepEqual(w.next_step, { action: "rfq", tool: "janna_fill_rfq", or: "janna_fill_registration" });
    assert.deepEqual(h.next_step, { action: "register", tool: "janna_fill_registration", or: "janna_fill_rfq" });
    assert.equal((await body(soft("/api/advisor/web", "bassem", "feature_off", 503))).next_step, undefined);
    assert.equal((await body(soft("/api/janna/web", "janna_ar", "query_required", 400))).next_step, undefined);
    for (const k of ["off", "cap", "failed", "busy", "busy_hour"]) {
      assert.doesNotMatch(WS_VOICES.janna_ar[k], /بيانات المنصة/, k); assert.match(WS_VOICES.janna_ar[k], /أبعت طلبك مجاناً للمصانع المسجّلة/, k);
      assert.doesNotMatch(WS_VOICES.en[k], /platform's (own )?data/, k); assert.match(WS_VOICES.en[k], /registered factories/, k);
    }
    assert.doesNotMatch(JSON.stringify([w, h]), /https?:|madeinegyptgate/);
  });
});

describe("cue tags: the session rule and the captions", () => {
  test("Janna's call rules: the next step with its tools, no tag right after a tool, never glued; no «» (the block's own rule)", () => {
    for (const k of ["ar", "en"]) {
      const t = JANNA_CALL_RULES[k];
      for (const tool of ["janna_fill_rfq", "janna_fill_registration", "janna_schedule_meeting", "janna_follow"]) assert.ok(t.includes(tool), k + " " + tool);
      assert.ok(!/[«»[\]]/.test(t), k); assert.ok(t.length < 700, k);
    }
  });
  test("data/captions.js (ES5): a glued tag, a tag in round brackets or asterisks never reaches the caption", () => {
    const src = readFileSync(new URL("../../data/captions.js", import.meta.url), "utf8");
    const a = src.indexOf("  function clean(s) {"), b = src.indexOf("  function speakerName");
    assert.ok(a > 0 && b > a);
    const ctx = vm.createContext({}); vm.runInContext(src.slice(a, b) + ";this.clean = clean;", ctx);
    assert.equal(ctx.clean("ثواني، بدوّرلك على شركة كوماكس.[supportive] يا فندم"), "ثواني، بدوّرلك على شركة كوماكس. يا فندم");
    assert.equal(ctx.clean("[curious] تحب أجرّب؟ (supportive) أكيد *warm* تمام"), "تحب أجرّب؟ أكيد تمام");
    assert.equal(ctx.clean("hi[warm]there"), "hi there"); assert.equal(ctx.clean("x [warm]. y"), "x. y");
    assert.equal(ctx.clean("(happy days) ok"), "(happy days) ok", "a parenthesis that is more than a cue stays");
  });
});
