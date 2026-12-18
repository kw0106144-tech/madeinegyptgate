// Rich parts of an SEO override from the team's SEO hub (owner 2026-12-18): formatted body, gallery, logo, company links.
import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeHtml, validateRich } from "../_lib/seo-rich.js";
import { validateOverride } from "../_lib/seo-api.js";
import { rewriteHtml as rw } from "../_lib/seo-edge.js";
import { allowList } from "../_lib/seo-privacy.js";
import { getHTMLRewriter } from "./helpers.mjs";

const { HR } = getHTMLRewriter();
const PAGE = `<!doctype html><html lang="ar"><head><title>ق</title></head><body><div class="pbar"><div class="plogo"><span class="plogo-av">م</span></div><h1 data-seo="h1">مصنع</h1></div><p class="lead" data-seo="intro">مقدمة</p><p>نص</p></body></html>`;
const out = (o, path = "/factories/x/", page = PAGE) => rw(new Response(page, { headers: { "Content-Type": "text/html" } }), o, null, { HTMLRewriter: HR, path }).text();
const SITE = "https://madeinegyptgate.com";

test("sanitizeHtml keeps the formatting subset and drops everything dangerous", () => {
  const h = sanitizeHtml('<h1 style="x">عنوان</h1><div onclick="a()">سطر <b>قوي</b> <i>مائل</i></div><script>alert(1)</script><ul><li>أ</li><li>ب<li>ج</ul>'
    + '<a href="javascript:alert(1)">ضار</a> <a href="https://ex.com/p?a=1&b=2">رابط</a> <a href="/factories/">داخلي</a><img src="http://x/i.png" onerror=1><img src="https://cdn.x/i.png" alt="صورة">'
    + '<iframe src="https://e.vil"></iframe><!-- c --><p></p><table><tr><td>خلية</td></tr></table>');
  assert.match(h, /^<h2>عنوان<\/h2><p>سطر <strong>قوي<\/strong> <em>مائل<\/em><\/p>/);
  assert.ok(!/script|onclick|onerror|iframe|javascript|style=|<p><\/p>|<table|http:\/\/x/.test(h), h);
  assert.match(h, /<ul><li>أ<\/li><li>ب<li>ج<\/li><\/li><\/ul>/);
  assert.match(h, /ضار <a href="https:\/\/ex.com\/p\?a=1&amp;b=2" target="_blank" rel="noopener">رابط<\/a> <a href="\/factories\/">داخلي<\/a>/);
  assert.match(h, /<img src="https:\/\/cdn.x\/i.png" alt="صورة" loading="lazy" decoding="async">/);
  assert.match(h, /خلية/);
  assert.equal(sanitizeHtml('<p>a < b & "c"</p>'), "<p>a &lt; b &amp; &quot;c&quot;</p>");
});

test("validateRich: contacts are refused everywhere; links must be on the right host", () => {
  const al = allowList();
  const ok = validateRich({ body_html: "<h2>منتجاتنا</h2><p>حديد</p>", gallery: [{ url: "https://cdn.x/a.jpg", alt: "خط إنتاج" }, { url: "https://cdn.x/c.pdf", name: "كتالوج" }],
    logo: "https://cdn.x/l.png", logo_alt: "شعار", links: { website: "example.com", facebook: "https://facebook.com/acme", x: "https://twitter.com/acme" } }, al);
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.fields.gallery[1].type, "pdf");
  assert.equal(ok.fields.links.website, "https://example.com/");
  const f = (b) => validateRich(b, al).errors.map(e => e.field);
  assert.deepEqual(f({ body_html: "<p>كلمنا 01012345678</p>" }), ["body_html"]);
  assert.deepEqual(f({ body_html: '<a href="mailto:a@b.com">راسلنا</a>' }), ["body_html"]);
  assert.deepEqual(f({ body_html: "<p>sales@acme-steel.com</p>" }), ["body_html"]);
  assert.deepEqual(f({ gallery: [{ url: "https://x/a.jpg", alt: "واتساب 01112345678" }] }), ["gallery"]);
  assert.deepEqual(f({ gallery: [{ url: "javascript:1" }] }), ["gallery"]);
  assert.deepEqual(f({ logo: "http://x/l.png" }), ["logo"]);
  assert.deepEqual(f({ links: { facebook: "https://evil.com/fb" } }), ["links.facebook"]);
  const vo = validateOverride({ title: "عنوان", body_html: "<p>نص</p>" }, SITE);
  assert.deepEqual(Object.keys(vo.fields).sort(), ["body_html", "title"]);
});

test("edge: body replaces the intro, gallery and links follow it, the logo fills .plogo, CSS once in head", async () => {
  const h = await out({ h1: "مصنع النور", body_html: "<h2>عن المصنع</h2><p>نص <script>x</script></p>", gallery: [{ url: "https://cdn.x/a.jpg", alt: "خط" }, { url: "https://cdn.x/c.pdf", type: "pdf", name: "كتالوج" }],
    logo: "https://cdn.x/l.png", links: { website: "https://acme.com/", linkedin: "https://linkedin.com/company/acme" } });
  assert.ok(!h.includes("مقدمة"), h);
  assert.match(h, /<div class="seo-rich" data-seo="intro"><h2>عن المصنع<\/h2><p>نص <\/p><\/div><div data-seo="extras"><section class="seo-gal"><h2>الصور والملفات<\/h2>/);
  assert.match(h, /📄 كتالوج/);
  assert.match(h, /<nav class="seo-links" aria-label="روابط الشركة"><a href="https:\/\/acme.com\/"[^>]*>الموقع الرسمي<\/a><a [^>]*>لينكدإن<\/a><\/nav>/);
  assert.match(h, /<div class="plogo"><img src="https:\/\/cdn.x\/l.png" alt="شعار مصنع النور"/);
  assert.equal((h.match(/data-seo="rich"/g) || []).length, 1);
  assert.ok(h.indexOf('data-seo="rich"') < h.indexOf("</head>"));
  const en = await out({ gallery: [{ url: "https://cdn.x/a.jpg" }], links: { x: "https://x.com/a" } }, "/en/factories/x/");
  assert.match(en, /مقدمة<\/p><div data-seo="extras"><section class="seo-gal"><h2>Pictures and files<\/h2>/);
  assert.match(en, />X \(Twitter\)<\/a>/);
  const ix = await out({ body_html: "<p>جديد</p>", ix: 1 }, "/x/", `<html><head></head><body><h1 data-seo="h1">ع</h1><p>نص</p></body></html>`);
  assert.match(ix, /<h1 data-seo="h1">ع<\/h1><div class="seo-rich" data-seo="intro"><p>جديد<\/p><\/div>/);
  const plain = await out({ title: "ت" });
  assert.ok(!plain.includes("seo-rich") && !plain.includes('data-seo="rich"'));
});
