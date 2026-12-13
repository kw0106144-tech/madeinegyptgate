// node --test functions/_tests/intl-label.test.mjs — records from other countries are labelled «دولية» (owner 2026-12-13 «بدل محلية اكتب
// دولية»): data/regions.js MIGREG.intl / intlLabel decide it from a record's own fields only (no Egyptian governorate + a country that is
// not Egypt, or a market of its own that cannot be Egypt), data/registry.js puts the label where the governorate of a local award is (and in
// the award's column 10), the opportunity lists show «دولية · <country> – <city>» (pages.part.py / home2.part.html intlPlace), the home
// ticker prefixes «دولية:», «فرص السوق» (data/market-opps.js placeOf) marks a market abroad, and the generated pages use the same rule
// (seo_build.part.py intl_place).
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const read = f => readFileSync(new URL("../../" + f, import.meta.url), "utf8");
function box(lang, files) {
  const b = { MIGLANG: lang }; b.window = b; vm.createContext(b);
  for (const f of files) vm.runInContext(read(f), b);
  return b;
}

test("the rule: a record's own fields, never its title", () => {
  const R = box("ar", ["data/regions.js"]).MIGREG;
  const et = { title_ar: "طرق في أديس أبابا", region_code: null, country_ar: "إثيوبيا", country_en: "Ethiopia", market: "africa" };
  assert.equal(JSON.stringify(R.intl(et)), JSON.stringify({ ar: "إثيوبيا", en: "Ethiopia" }));
  assert.equal(R.intlLabel(et), "دولية · إثيوبيا");
  assert.equal(R.intlLabel(et, "en"), "International · Ethiopia");
  assert.equal(R.intl({ region_code: "CAI", title_ar: "مشروع في دبي", country_ar: "" }), null, "an Egyptian governorate is local");
  assert.equal(R.intl({ region_code: "ALX", country_ar: "قطر" }), null, "an Egyptian governorate wins over a stray country");
  assert.equal(R.intl({ region_code: null, market: "local" }), null);
  assert.equal(R.intl({ region_code: null, title_ar: "توريد معدات إلى ألمانيا" }), null, "nothing in its fields: left as it is");
  for (const c of ["مصر", "جمهورية مصر العربية", " مصر "]) assert.equal(R.intl({ country_ar: c }), null, c);
  for (const c of ["Egypt", "Arab Republic of Egypt", "EG"]) assert.equal(R.intl({ country_en: c }), null, c);
  assert.equal(JSON.stringify(R.intl({ market: "gulf" })), JSON.stringify({ ar: "", en: "" }), "a market abroad without a country");
  assert.equal(R.intl({ market: "africa" }), null, "Africa may hold Egyptian rows");
  assert.equal(R.intl({ market: "arab" }), null, "the Arab group may hold Egyptian rows");
  assert.equal(R.intlLabel({ market: "europe" }), "دولية");
  assert.equal(R.intlLabel({ market: "europe" }, "en"), "International");
  assert.equal(R.intlLabel({ region_code: "GIZ" }), "");
  assert.equal(R.intl(null), null); assert.equal(R.intlLabel(undefined), "");
  assert.equal(box("en", ["data/regions.js"]).MIGREG.intlLabel(et), "International · Ethiopia", "the page's language by default");
});

test("the data: every award / notice / news item abroad is labelled, no Egyptian one", () => {
  const b = box("ar", ["data/regions.js", "data/real.js"]), R = b.MIGREG, D = b.REAL;
  assert.ok(D.awards.filter(a => R.intl(a)).length > 0);
  for (const a of D.awards) {
    if (R.by[a.region_code]) assert.equal(R.intl(a), null, a.title_ar);
    else if (a.country_ar && a.country_ar !== "مصر") assert.ok(R.intl(a), a.title_ar);
    else assert.equal(R.intl(a), null, a.title_ar);
  }
  for (const t of D.tenders_intl) assert.ok(R.intlLabel(t).startsWith("دولية · "), t.title_ar);
  for (const t of D.tenders) assert.equal(R.intl(t), null, "REAL.tenders is Egypt's list: " + t.title_ar);
  for (const n of D.news) if (R.by[n.region_code] || !(n.country_ar || n.country_en)) assert.equal(R.intl(n), null, n.title_ar);
});

test("winners: data/registry.js shows «دولية · <country>» where the governorate of a local award is, and keeps it in column 10", () => {
  const b = box("ar", ["data/regions.js", "data/real.js", "data/registry.js"]), REG = b.REG, A = b.REAL.awards;
  const ws = REG.awards.filter(w => /^RW-/.test(w[0]));
  assert.equal(ws.length, A.length);
  A.forEach((a, k) => {
    const w = ws[k];
    assert.equal(w[1], a.title_ar);
    if (b.MIGREG.intl(a)) {
      assert.equal(w[10], "دولية · " + a.country_ar);
      const c = w[3] && REG.c(w[3]); if (c && c[0] === "rc" + (k + 1)) assert.equal(c[3], w[10]);
      const g = w[2] && REG.a(w[2]); if (g && g[0] === "ra" + (k + 1)) assert.equal(g[3], w[10]);
    } else assert.equal(w[10], "");
  });
  const en = box("en", ["data/regions.js", "data/real.js", "data/registry.js"]);
  const k = A.findIndex(a => a.country_en === "Ethiopia");
  if (k > -1) assert.equal(en.REG.awards.filter(w => /^RW-/.test(w[0]))[k][10], "International · Ethiopia");
  const part = read("registry.part.py");
  assert.match(part, /function intlTag\(w\) \{ return w\[10\]/);
  assert.match(part, /<option value="INTL">دولية<\/option>/);
  assert.match(part, /rg === "INTL" \? !!w\[10\]/);
});

test("the opportunity lists, the home ticker and the awards strip use the same rule", () => {
  for (const f of ["pages.part.py", "home2.part.html"]) {
    const s = read(f);
    assert.match(s, /function intlPlace\(t\) \{ var x = window\.MIGREG && MIGREG\.intl \? MIGREG\.intl\(t\) : null; return x \? "دولية"/, f);
    assert.match(s, /t\.entity_ar \|\| "", intlPlace\(t\), MK\[t\.market\]/, f);
  }
  const h = read("home2.part.html");
  assert.match(h, /x\[2\] \? '<b class="nw-intl">دولية:<\/b> '/);
  assert.match(h, /function awWhere\(a\) \{ var x = window\.MIGREG && MIGREG\.intl \? MIGREG\.intl\(a\) : null;/);
  // a Gulf notice's place keeps its country, so the plan's GCC check still finds the state
  const pj = read("data/plan.js"), g0 = pj.indexOf("  var GCC_C = "), g1 = pj.indexOf("  function gccParse(");
  assert.ok(g0 > 0 && g1 > g0, "data/plan.js gccCode");
  const gb = {}; vm.createContext(gb); vm.runInContext(pj.slice(g0, g1) + "\nthis.gccCode = gccCode;", gb);
  const gccCode = gb.gccCode;
  assert.equal(gccCode("دولية · البحرين – المنامة"), "BH");
  assert.equal(gccCode("دولية · إثيوبيا – أديس أبابا"), "");
  // the generated pages (seo_build.part.py): the same rule in Python
  const sb = read("seo_build.part.py");
  assert.match(sb, /def intl_place\(L, gov, c_ar, c_en\):/);
  assert.equal((sb.match(/intl_place\(L, t\.get\('gov'\), t\.get\('country'\), t\.get\('country_en'\)\)/g) || []).length, 2);
});

test("«فرص السوق»: a market abroad reads «دولية · <market>», Egypt and the Africa / Arab groups do not", () => {
  const src = read("data/market-opps.js");
  const run = lang => { const ctx = { window: { MIGLANG: lang }, document: { getElementById: () => null, addEventListener() {} } }; vm.createContext(ctx); vm.runInContext(src, ctx); return ctx.window.MIG_OPPS._t; };
  const ar = run("ar"), en = run("en");
  assert.equal(ar.placeOf({ market: "sa" }), "دولية · السعودية");
  assert.equal(en.placeOf({ market: "sa" }), "International · Saudi Arabia");
  assert.equal(ar.placeOf({ market: "europe" }), "دولية · أوروبا");
  assert.equal(ar.placeOf({ market: "eg", governorate: "القاهرة" }), "مصر — القاهرة");
  for (const m of ["eg", "africa", "arab", "", "zz"]) assert.equal(ar.isIntl({ market: m }), false, m);
});
