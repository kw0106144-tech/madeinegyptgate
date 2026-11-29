// node --test: the site-side fixes of the audit of 2026-11-29 (owner: «راجع … عربي وإنجليزي مراجعه شامله»). Run: cd worker && npm test
//   data/i18n-en.js / oldfac.js / oldfacd.js   real names with «حسن» are "Hassan…" in English (the persona rename «حسن» → «جنة» had turned
//                                              79 of them into "Janna Allam Construction", "Janna Zaki …", "Farid Jannaen …")
//   data/mig-api.js MIGAPI.ui.unit             the RFQ form's units in the page language on the order pages («500 قطعة» → "500 piece")
//   market.part.html                           one English banner title per slide (an older 4-title list mislabelled the food slide)
//   registry.part.py (/awards/search/)         a teaser row (no winner / entity / value: members-only details) never stops the page
//   home2.part.html, oldlists.part.py          the internal list-key prefix «OFF:» is never shown as a tender number
// Nothing here calls a network or a provider.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = f => readFileSync(new URL("../../" + f, import.meta.url), "utf8");

describe("English dictionary: a person's or a company's name is never the assistant's name", () => {
  const src = read("data/i18n-en.js"), i = src.indexOf("window.I18N_EN=") + "window.I18N_EN=".length, D = JSON.parse(src.slice(i, src.lastIndexOf(";")));
  test("no entry whose Arabic has «حسن» (and not «جنة») says Janna in English", () => {
    const bad = Object.keys(D).filter(k => /حسن/.test(k) && !/جن[ّ]?[ةه]|Janna/.test(k) && /Janna/.test(D[k]));
    assert.deepEqual(bad.slice(0, 5), []);
  });
  test("the names the audit found", () => {
    assert.equal(D["حسن علام للإنشاءات"], "Hassan Allam Construction");
    assert.equal(D["حسن علام القابضة"], "Hassan Allam Holding");
    assert.match(D["مصنع حسن زكي للكيماويات والبلاستيك (أمالكو فاملي)"], /^Hassan Zaki /);
  });
  test("the members' data files carry no such name either; Janna herself keeps her name", () => {
    for (const f of ["data/oldfac.js", "data/oldfacd.js"]) assert.ok(!/Janna/.test(read(f)), f);
    assert.ok(Object.values(D).some(v => /Janna/.test(v)), "the assistant's own texts are untouched");
  });
});

describe("MIGAPI.ui.unit: the RFQ form's units in the page language", () => {
  const src = read("data/mig-api.js"), a = src.indexOf("  var UNIT_EN = {"), b = src.indexOf("  function kindLabel(");
  const unit = lang => { const ctx = vm.createContext({ window: { MIGLANG: lang }, String }); vm.runInContext(src.slice(a, b) + ";this.__u = unitText;", ctx); return ctx.__u; };
  test("English: the unit alone, and after its quantity; anything else as written", () => {
    const u = unit("en");
    assert.equal(u("قطعة"), "piece"); assert.equal(u("500 قطعة"), "500 piece"); assert.equal(u("1,200 م²"), "1,200 m²"); assert.equal(u("2.5 طن"), "2.5 ton");
    assert.equal(u("3 كراتين كبيرة"), "3 كراتين كبيرة"); assert.equal(u("pallet"), "pallet"); assert.equal(u(""), ""); assert.equal(u(null), "");
  });
  test("Arabic: untouched", () => { const u = unit("ar"); assert.equal(u("500 قطعة"), "500 قطعة"); assert.equal(u("طن"), "طن"); });
  test("the same units as the form's list (pages.part.py RQ_UNITS), and the helper is public", () => {
    const m = /var RQ_MAX = 20, RQ_UNITS = (\[\[[\s\S]*?\]\]);/.exec(read("pages.part.py")); assert.ok(m, "RQ_UNITS");
    const u = unit("en"); for (const [ar, en] of JSON.parse(m[1])) assert.equal(u(ar), en, ar);
    assert.match(src, /esc: esc, unit: unitText,/);
    for (const f of ["data/orders.js", "data/dash-orders.js", "dash.part.html"]) assert.match(read(f), /U\.unit\(/, f);
  });
});

describe("market page: the English banner titles follow the slides", () => {
  test("as many English titles as slides", () => {
    const s = read("market.part.html"), hs = /var HS = (\[\[[\s\S]*?\]\]);/.exec(s), en = /var HSEN = (\[[^\]]*\]);/.exec(s);
    assert.ok(hs && en);
    assert.equal(JSON.parse(en[1]).length, JSON.parse(hs[1]).length);
    assert.ok(!/factory prices/i.test(en[1]), "no price claim the Arabic slide does not make");
  });
});

describe("/awards/search/ with the public (teaser) copy of the awards", () => {
  const s = read("registry.part.py"), a = s.indexOf("PAGES['winners']"), b = s.indexOf("PAGES['agencies']"), page = s.slice(a, b);
  test("the page script draws teaser rows instead of stopping on them", () => {
    const js = page.slice(page.indexOf("''', HELP + '''") + "''', HELP + '''".length, page.lastIndexOf("''')"));
    const help = /HELP = '''([\s\S]*?)'''/.exec(s)[1];
    const el = () => ({ innerHTML: "", hidden: false, value: "", options: { length: 1 }, style: {}, parentNode: { hidden: false }, addEventListener() {}, scrollIntoView() {} });
    const els = {}, $ = k => els[k] || (els[k] = el());
    const REG = { companies: [["c1", "شركة ألف", "مقاولات", "القاهرة"]], agencies: [], awards: [["RW-1", "ترسية بلا تفاصيل", "", "", 0, "2026-11-27", "صناعة", "—", "", 0], ["RW-2", "ترسية كاملة", "", "c1", 5e6, "2026-11-26", "صناعة", "—", "https://example.org/a", 0]],
      c: id => REG.companies.find(c => c[0] === id) || null, a: id => REG.agencies.find(x => x[0] === id) || null, money: v => (v ? String(v) : "غير معلنة") };
    const ctx = vm.createContext({ window: {}, REG, $, $$: () => [{ style: {} }, { style: {} }, { style: {} }, { style: {} }, { style: {} }, { style: {} }, { style: {} }], MIGREG: { opts: () => "", take: () => "", of: () => "" }, sessionStorage: { getItem: () => null, removeItem() {} }, location: { hash: "" }, document: { querySelector: () => null }, Intl, Date, Object, String, Math });
    ctx.window = ctx; ctx.addEventListener = () => {};
    vm.runInContext(help + js, ctx);                                // used to throw: Cannot read properties of null (REG.c(""))
    assert.match(els["#tb"].innerHTML, /ترسية بلا تفاصيل[\s\S]*🔒 للأعضاء فقط/);
    assert.match(els["#tb"].innerHTML, /entity\.html#c1">شركة ألف/);
    assert.ok(!/entity\.html#"/.test(els["#tb"].innerHTML), "no link to an empty record");
    assert.match(els["#rk"].innerHTML, /شركة ألف/); assert.ok(!/undefined|null/.test(els["#rk"].innerHTML));
    // every row a teaser: no ranking card, no «total: undisclosed»
    REG.awards.pop(); for (const k of Object.keys(els)) delete els[k];
    vm.runInContext(help + js, ctx);
    assert.equal(els["#rk"].parentNode.hidden, true);
    assert.ok(!/إجمالي/.test(els["#cnt"].innerHTML));
  });
  test("its label has an English pair", () => assert.match(s, /\("🔒 للأعضاء فقط", "🔒 Members only"\)/));
});

describe("the internal «OFF:» list key is never shown as a tender number", () => {
  test("home radar and the tenders list strip it; a bare prefix shows no number", () => {
    const h = read("home2.part.html"), o = read("oldlists.part.py");
    const ref = /function refT\(t\) \{[^\n]*\}/.exec(h), tno = /function tno\(x\) \{[^\n]*\}/.exec(o);
    assert.ok(ref && tno);
    const ctx = vm.createContext({ String }); vm.runInContext(ref[0] + tno[0] + ";this.r = refT; this.t = tno;", ctx);
    assert.equal(ctx.r(["OFF:"]), ""); assert.equal(ctx.r(["OFF:6/2026/2027"]), "رقم الفرصة: 6/2026/2027"); assert.equal(ctx.r(["IN49"]), "رقم الفرصة: IN49");
    assert.equal(ctx.t(["OFF:"]), ""); assert.equal(ctx.t(["OFF:1"]), "1"); assert.equal(ctx.t(["RFQ/CAI/017/2026"]), "RFQ/CAI/017/2026");
    assert.ok(!/رقم الفرصة: ' \+ t\[0\]/.test(h)); assert.ok(!/<span># ' \+ esc\(x\[0\]\)/.test(o.split("KIND === \"t\") return")[1].split("\n")[0]));
  });
});
