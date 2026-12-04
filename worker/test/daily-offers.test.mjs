// The retail offers of the daily update (owner 2026-11-29; tools/daily_media/merge.py,
// PLAYBOOK «Retail offers»): new-offers.json is validated (a retailer's own page already cited in the data, the price on the page, the
// validity dates, the discount computed, no contact), an expired offer is removed on every run, and the pages hide an expired offer
// by today's date on their own (site.py EARLY_JS MIGOFFEROK, src/open.js offerCurrent). The tool runs on a COPY of the data files in a temporary folder.
// Run: cd worker && npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { offerCurrent, OFFER_DAYS } from "../src/open.js";
import { earlyBox } from "./early-js.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const day = n => new Date(Date.now() + 2 * 3600e3 + n * 864e5).toISOString().slice(0, 10);   // the tool's date (MIG_TODAY below), n days from today
const offersOf = file => { const b = {}; b.window = b; vm.createContext(b); vm.runInContext(readFileSync(file, "utf8"), b); return b.MIGOFFERS; };
const GOOD = { id: "seoudi-test-oil-1l", product_ar: "زيت دوار الشمس للاختبار", product_en: "Test Sunflower Oil", brand: "Test", made_in_egypt: true, category_ar: "بقالة", category_en: "Grocery", size_unit: "1 L",
  price_egp: 125, old_price_egp: 200, store_ar: "أسواق سعودي", store_en: "Seoudi Market", cities_ar: ["القاهرة"], region_codes: ["CAI"], valid_from: day(-1), valid_to: day(3),
  source_url: "https://seoudisupermarket.com/en/test-oil", source_checked: day(0), note: "كمية محدودة" };

test("merge.py: a verified offer is added with its computed discount; expired, unsourced, typed-discount, contact and duplicate offers are refused; expired rows are removed", () => {
  const repo = mkdtempSync(join(tmpdir(), "mig-offers-")), scratch = join(repo, "in");
  try {
    mkdirSync(join(repo, "data")); mkdirSync(join(repo, "seo")); mkdirSync(scratch); copyFileSync(join(ROOT, "seo", "config.json"), join(repo, "seo", "config.json"));
    for (const f of ["real.js", "projects.js", "videos.js", "i18n-en.js", "offers.js", "oldtend.js", "regions.js"]) copyFileSync(join(ROOT, "data", f), join(repo, "data", f));
    /* the copy gets one offer that ended yesterday, one that ends today (still valid today) and one e-store price to be reported gone */
    const src = readFileSync(join(repo, "data", "offers.js"), "utf8"), nl = src.indexOf("\n"), rows = offersOf(join(repo, "data", "offers.js"));
    const before = rows.length, endedBefore = rows.filter(o => !offerCurrent(o.valid_to, o.source_checked || o.valid_from, day(0))).length;   // the committed data may hold offers that ended since the last daily update
    rows.push({ ...GOOD, id: "seoudi-ended-yesterday", product_ar: "عرض انتهى أمس", valid_to: day(-1), discount_pct: 37.5 }, { ...GOOD, id: "seoudi-ends-today", product_ar: "عرض آخر يوم", valid_to: day(0), discount_pct: 37.5 },
      { ...GOOD, id: "btech-gone-item", product_ar: "سعر لم يعد معروضاً", store_ar: "بي تك", valid_from: null, valid_to: null, source_url: "https://btech.com/en/x" },
      { ...GOOD, id: "btech-stale-undated", product_ar: "سعر بدون تاريخ نهاية اتفحص من 15 يوم", store_ar: "بي تك", valid_from: null, valid_to: null, source_url: "https://btech.com/en/y", source_checked: day(-15) },
      { ...GOOD, id: "btech-fresh-undated", product_ar: "سعر بدون تاريخ نهاية اتفحص من 14 يوم", store_ar: "بي تك", valid_from: null, valid_to: null, source_url: "https://btech.com/en/z", source_checked: day(-14) });
    writeFileSync(join(repo, "data", "offers.js"), src.slice(0, nl + 1) + "window.MIGOFFERS=" + JSON.stringify(rows) + ";\n");
    writeFileSync(join(scratch, "new-offers.json"), JSON.stringify([
      GOOD,
      { ...GOOD, id: "seoudi-test-oil-1l-b" },                                                                  // the same product, size, store and end date
      { ...GOOD, id: "seoudi-expired", product_ar: "عرض منتهٍ", valid_to: day(-1) },                              // already ended
      { ...GOOD, id: "blog-offer", product_ar: "عرض من مدونة", source_url: "https://offers-blog.example/seoudi" }, // not the retailer's own page
      { ...GOOD, id: "spinneys-as-seoudi", product_ar: "متجر آخر", source_url: "https://spinneys-egypt.com/offers" },         // the page is another retailer's
      { ...GOOD, id: "seoudi-typed-discount", product_ar: "خصم مكتوب", discount_pct: 50 },                        // the discount is computed, never typed
      { ...GOOD, id: "seoudi-no-price", product_ar: "بدون سعر", price_egp: null },
      { ...GOOD, id: "seoudi-old-below", product_ar: "سعر قديم أقل", old_price_egp: 10 },
      { ...GOOD, id: "seoudi-contact", product_ar: "عرض مع رقم", note: "للطلب اتصل 01012345678" },
      { ...GOOD, id: "seoudi-stale-check", product_ar: "فحص قديم", source_checked: day(-5) },
      { ...GOOD, id: "seoudi-no-end", product_ar: "بدون تاريخ نهاية", valid_to: undefined },
      { ...GOOD, id: "seoudi-foreign-picture", product_ar: "صورة من موقع آخر", image_source_url: "https://images.example/oil.jpg" },   // the picture must be the retailer's own
    ]));
    writeFileSync(join(scratch, "gone-offers.json"), JSON.stringify(["btech-gone-item", "no-such-offer"]));
    const py = () => spawnSync("python3", ["-I", join(ROOT, "tools/daily_media/merge.py"), repo, scratch], { encoding: "utf8", env: { ...process.env, MIG_TODAY: day(0) } });   // the tool's day = the test's day
    const run = py();
    assert.equal(run.status, 0, run.stderr);
    const out = offersOf(join(repo, "data", "offers.js")), ids = out.map(o => o.id);
    assert.equal(out.length, before - endedBefore + 3, "the new offer, the one that ends today and the undated one checked 14 days ago stay; the ended, the stale undated and the gone ones are removed");
    const got = out.find(o => o.id === GOOD.id);
    assert.ok(got); assert.equal(got.discount_pct, 37.5); assert.equal(got.price_egp, 125); assert.equal(got.old_price_egp, 200); assert.equal(got.img, ""); assert.equal(got.valid_to, day(3)); assert.equal(got.source_url, GOOD.source_url); assert.equal(got.source_checked, day(0));
    assert.ok(ids.includes("seoudi-ends-today")); assert.ok(ids.includes("btech-fresh-undated")); assert.ok(!ids.includes("seoudi-ended-yesterday")); assert.ok(!ids.includes("btech-stale-undated")); assert.ok(!ids.includes("btech-gone-item"));
    for (const id of ["seoudi-test-oil-1l-b", "seoudi-expired", "blog-offer", "spinneys-as-seoudi", "seoudi-typed-discount", "seoudi-no-price", "seoudi-old-below", "seoudi-contact", "seoudi-stale-check", "seoudi-no-end", "seoudi-foreign-picture"]) assert.ok(!ids.includes(id), "refused: " + id);
    assert.match(run.stdout, /image_source_url is not on the retailer's own site/);
    /* the outlets page's stores (MIGOUTLETS): every retailer of the data with its own site, kept after its offers ended */
    const ob = {}; ob.window = ob; vm.createContext(ob); vm.runInContext(readFileSync(join(repo, "data", "offers.js"), "utf8"), ob);
    const st = ob.MIGOUTLETS.map(x => x.store_ar);
    assert.ok(st.includes("أسواق سعودي") && st.includes("بي تك"), st.join(", "));
    for (const x of ob.MIGOUTLETS) assert.match(x.site, /^https:\/\/[^/]+\/$/, x.store_ar);
    for (const why of ["duplicate (the same product", "has passed", "not a page of a retailer the data cites", "is not the retailer of spinneys-egypt.com", "discount_pct is computed", "price_egp is not a positive number", "old_price_egp must be a number above", "phone number in text", "must be opened on the day of the update", "valid_to is missing", "offer-gone no-such-offer"]) assert.ok(run.stdout.includes(why), "reason printed: " + why);
    assert.match(run.stdout, new RegExp("offers: \\d+ in the data .* 1 added, 0 updated, " + (endedBefore + 2) + " expired removed, 1 gone removed")); assert.match(run.stdout, /'offers': 1/);
    assert.match(run.stdout, /EXPIRED offer removed: seoudi-ended-yesterday/); assert.match(run.stdout, /EXPIRED offer removed: btech-stale-undated .*no end date, checked/);
    /* the same id checked again later with a new price renews the row instead of adding one */
    writeFileSync(join(scratch, "new-offers.json"), JSON.stringify([{ ...GOOD, price_sar: 11, valid_to: day(9) }])); rmSync(join(scratch, "gone-offers.json"));
    assert.match(py().stdout, /duplicate \(the same id, not checked later/);
    /* the English of the new product is in the row itself; the store's name is in the dictionary */
    assert.equal(got.product_en, "Test Sunflower Oil");
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test("the committed offers: every one has its retailer's own page and a positive price; the pages and Janna hide an ended offer on their own", () => {
  const offers = offersOf(join(ROOT, "data", "offers.js"));
  assert.ok(offers.length > 0);
  for (const o of offers) {
    assert.match(o.source_url, /^https:\/\/(?:[a-z0-9-]+\.)*(?:seoudisupermarket\.com|spinneys-egypt\.com|gourmetegypt\.com|metro-markets\.com|inyourshoe\.com|bypavo\.com|nilestock\.com|ariika\.com|nillens\.com|mahgoub\.com|homzmart\.com|btech\.com|elsallab\.com|rayashop\.com)\//, o.id);
    assert.ok(o.price_egp > 0, o.id);
  }
  /* the outlets page never goes empty while the data knows stores: every store of an offer is one of MIGOUTLETS, with its own site */
  const ob = {}; ob.window = ob; vm.createContext(ob); vm.runInContext(readFileSync(join(ROOT, "data", "offers.js"), "utf8"), ob);
  const outl = new Set((ob.MIGOUTLETS || []).map(x => x.store_ar));
  for (const o of offers) assert.ok(outl.has(o.store_ar), "outlet of " + o.id);
  for (const x of ob.MIGOUTLETS) { assert.match(x.site, /^https:\/\/[^/]+\/$/, x.store_ar); assert.ok(x.store_en && (x.cities_ar || []).length, x.store_ar); }
  for (const o of offers) if (o.img) assert.match(o.img, /^img\/offers\/[a-z0-9-]+\.jpg$/, o.id);
  /* the Worker's rule (Janna's offers search) = the generated pages' (seo/config.json offer_default_days) = the app pages' (site.py EARLY_JS) */
  assert.equal(OFFER_DAYS, JSON.parse(readFileSync(join(ROOT, "seo", "config.json"), "utf8")).offer_default_days);
  assert.equal(offerCurrent("2026-11-29", "", "2026-11-29"), true, "an offer is current through its last day"); assert.equal(offerCurrent("2026-11-28", "", "2026-11-29"), false);
  assert.equal(offerCurrent("", "2026-11-15", "2026-11-29"), true); assert.equal(offerCurrent("", "2026-11-14", "2026-11-29"), false, "no end date: 14 days after it was checked"); assert.equal(offerCurrent("", "", "2026-11-29"), true);
  const b = earlyBox(Date.parse("2026-11-29T10:00:00Z"));
  for (const o of [{ valid_to: "2026-11-29" }, { valid_to: "2026-11-28" }, { valid_to: null, source_checked: "2026-11-15" }, { valid_to: null, source_checked: "2026-11-14" }, { valid_to: null, valid_from: "2026-11-20", source_checked: "2026-11-10" }, {}])
    assert.equal(b.MIGOFFEROK(o), offerCurrent(o.valid_to, [o.source_checked, o.valid_from].filter(Boolean).sort().pop(), "2026-11-29"), JSON.stringify(o));
  /* every list of offers on the app pages asks MIGOFFEROK; the generated hub lists the current ones and refreshes in the browser; Janna's search filters */
  for (const f of ["offers.part.py", "sellers.part.py", "home2.part.html"]) assert.match(readFileSync(join(ROOT, f), "utf8"), /MIGOFFEROK\(o\)/, f);
  assert.match(readFileSync(join(ROOT, "data", "janna.js"), "utf8"), /\.filter\(offOk\)/);
  assert.match(readFileSync(join(ROOT, "seo_build.part.py"), "utf8"), /cur = \[o for o in O if o\['current'\]\]/);
  assert.match(readFileSync(join(ROOT, "worker", "src", "index.js"), "utf8"), /offerCurrent\(DATA\.o\[i\]\[6\], DATA\.o\[i\]\[8\], today\)/);
});
