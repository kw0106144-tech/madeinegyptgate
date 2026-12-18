/* pf-box.js — the runtime box of a company profile made on «لوحة بروفايلات الشركات» (owner 2026-12-16). ES5, no dependencies.
   The generated profile page (seo_build.part.py pf_box) holds an empty <div id="pfBox" data-cid="c-…" data-lang="ar|en">. This script reads
   the published Control Center overlay (window.MIGOVL_DATA, from /data/overlay.js) and draws the company's own contact buttons (phones,
   WhatsApp, e-mails — the owner's decision for these profiles), its social links, product cards with photos, its photo gallery and its
   YouTube videos. Nothing of it is in the static HTML or the JSON-LD of the page. No record / nothing to show → the box stays hidden. */
(function () {
  "use strict";
  var box = document.getElementById("pfBox");
  if (!box || box.getAttribute("data-done")) return;
  box.setAttribute("data-done", "1");
  var cid = box.getAttribute("data-cid") || "", EN = box.getAttribute("data-lang") === "en";
  if (!/^c-[a-z0-9]{8}$/.test(cid)) return;
  function T(a, e) { return EN ? e : a; }
  function esc(x) { return String(x == null ? "" : x).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function isArr(x) { return Object.prototype.toString.call(x) === "[object Array]"; }
  function arr(x) { return isArr(x) ? x : []; }
  function okImg(u) { return typeof u === "string" && /^\/media\/u\/[0-9]{4}\/[a-z0-9]+\.(?:jpg|jpeg|png|webp)$/i.test(u); }
  function okUrl(u) { return typeof u === "string" && /^https:\/\/[^\s"'<>`\\]+$/i.test(u) && u.length < 400; }
  function digits(p) { return String(p || "").replace(/[^\d+]/g, ""); }
  function wa(p) {
    var d = digits(p).replace(/^\+/, "");
    if (/^0(10|11|12|15)\d{8}$/.test(d)) d = "2" + d;   // an Egyptian mobile written locally → +20…
    return /^\d{8,15}$/.test(d) ? "https://wa.me/" + d : "";
  }
  function ytId(u) { var m = /[?&]v=([A-Za-z0-9_-]{11})/.exec(String(u || "")); return m ? m[1] : ""; }
  function find(d) {
    var c = d && d.c && d.c.fac, a = c && c.a, i;
    if (!isArr(a)) return null;
    for (i = 0; i < a.length; i++) if (a[i] && a[i].id === cid) return a[i];
    return null;
  }
  var SOC = { facebook: ["فيسبوك", "Facebook"], instagram: ["إنستجرام", "Instagram"], linkedin: ["لينكدإن", "LinkedIn"], x: ["X", "X"], youtube: ["يوتيوب", "YouTube"], tiktok: ["تيك توك", "TikTok"] };
  var CARD = "card2", GRID = "display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px";
  var IMG = "width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:10px;border:1px solid var(--line,#e5e7eb);background:#fff;display:block";
  /* «موثّق وعضو في الجمعية المصرية» (owner 2026-12-16): a clear badge right under the company's name, and on top of the box */
  function badge(r) {
    if (!(+r.eafid_member)) return "";
    var txt = T("موثّق وعضو في الجمعية المصرية للتنمية الصناعية", "Verified member of the Egypt Industrial Development Association");
    try {
      var h1 = document.querySelector("h1");
      if (h1 && !document.getElementById("pfBadge")) {
        var b = document.createElement("div");
        b.id = "pfBadge";
        b.setAttribute("style", "display:inline-flex;align-items:center;gap:8px;margin:10px 0 0;padding:8px 14px;border-radius:999px;background:#E7F6EC;color:#15803D;border:2px solid #15803D;font-weight:800;font-size:1rem;line-height:1.4");
        b.innerHTML = '<span aria-hidden="true" style="font-size:1.35rem">🏅</span><span>' + esc(txt) + "</span>";
        h1.parentNode.insertBefore(b, h1.nextSibling);
      }
    } catch (e) { /* the box below still shows it */ }
    return '<div class="' + CARD + '" style="display:flex;align-items:center;gap:12px;border:2px solid #15803D;background:#E7F6EC;color:#15803D"><span aria-hidden="true" style="font-size:2rem">🏅</span><b style="font-size:1.1rem">' + esc(txt) + "</b></div>";
  }
  /* [2026-12-18] the board's logo and photos at the top of the page: the build knows only the directory's own media, so a logo or a
     gallery uploaded on «لوحة بروفايلات الشركات» used to stay out of the header (initials + «لم تُضف صور…» box). */
  function head(r) {
    try {
      var name = (document.querySelector("h1") || {}).textContent || "";
      var lg = document.querySelector(".plogo");
      if (lg && okImg(r.logo)) lg.innerHTML = '<img src="' + esc(r.logo) + '" alt="' + esc(T("شعار ", "Logo of ") + name) + '" style="width:100%;height:100%;object-fit:contain;display:block;background:#fff">';
      var hero = document.querySelector(".fp-hero.fp-empty"), g = arr(r.gallery).filter(okImg), i, th = "";
      if (!g.length) { var pm = arr(r.pmedia); for (i = 0; i < pm.length && g.length < 6; i++) g = g.concat(arr(pm[i] && pm[i].images).filter(okImg)); }
      if (!hero || !g.length) return;
      for (i = 1; i < g.length && i < 5; i++) th += '<a href="' + esc(g[i]) + '" target="_blank" rel="noopener" style="flex:1;min-width:0;display:block"><img src="' + esc(g[i]) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;border-radius:10px;border:2px solid rgba(255,255,255,.85)"></a>';
      hero.className = hero.className.replace(/\bfp-empty\b/, "").replace(/\s+$/, "") + " fp-pf";
      hero.setAttribute("aria-label", T("صور ", "Photos of ") + name);
      hero.innerHTML = '<a href="' + esc(g[0]) + '" target="_blank" rel="noopener" style="position:absolute;inset:0;display:block"><img src="' + esc(g[0]) + '" alt="' + esc(name) + '" fetchpriority="high" style="width:100%;height:100%;object-fit:cover;display:block"></a>'
        + (th ? '<div style="position:absolute;inset-inline-end:14px;top:14px;display:flex;gap:8px;width:min(46%,360px);height:22%;min-height:56px">' + th + "</div>" : "");
      hero.style.position = "relative"; hero.style.overflow = "hidden";
    } catch (e) { /* the page keeps its own header */ }
  }
  function draw(r) {
    var h = badge(r), k, i;
    var tel = arr(r.phones), wap = arr(r.whatsapp), em = arr(r.emails), so = r.social && typeof r.social === "object" ? r.social : {};
    var acts = [];
    for (i = 0; i < tel.length; i++) { var t = digits(tel[i]); if (t.length >= 7) acts.push('<a class="btn btn-line" href="tel:' + esc(t) + '" dir="ltr">📞 ' + esc(tel[i]) + "</a>"); }
    for (i = 0; i < wap.length; i++) { var w = wa(wap[i]); if (w) acts.push('<a class="btn btn-green" href="' + esc(w) + '" target="_blank" rel="noopener nofollow" dir="ltr">🟢 ' + esc(T("واتساب ", "WhatsApp ")) + esc(wap[i]) + "</a>"); }
    for (i = 0; i < em.length; i++) if (/^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(em[i])) acts.push('<a class="btn btn-line" href="mailto:' + esc(em[i]) + '" dir="ltr">✉️ ' + esc(em[i]) + "</a>");
    var soc = [];
    for (k in SOC) if (Object.prototype.hasOwnProperty.call(SOC, k) && okUrl(so[k])) soc.push('<a class="btn btn-sm btn-line" href="' + esc(so[k]) + '" target="_blank" rel="noopener nofollow">' + esc(T(SOC[k][0], SOC[k][1])) + "</a>");
    if (acts.length || soc.length) h += '<div class="' + CARD + '"><h2>' + esc(T("تواصل مع الشركة", "Contact the company")) + '</h2><div style="display:flex;flex-wrap:wrap;gap:8px">' + acts.join("") + "</div>"
      + (soc.length ? '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">' + soc.join("") + "</div>" : "") + "</div>";
    head(r);
    var pm = arr(r.pmedia), cards = [], chips = [];
    for (i = 0; i < pm.length && i < 30; i++) {
      var p = pm[i] || {}, im = arr(p.images).filter(okImg);
      if (!p.name) continue;
      if (!im.length) { chips.push('<div style="border:1px solid var(--line,#e5e7eb);border-radius:12px;padding:10px 12px;background:var(--surface,#fff)"><b style="display:block" dir="auto">📦 ' + esc(p.name) + "</b>" + (p.desc ? '<small dir="auto">' + esc(p.desc) + "</small>" : "") + "</div>"); continue; }
      cards.push('<div style="border:1px solid var(--line,#e5e7eb);border-radius:12px;padding:8px;background:var(--surface,#fff)">' + (im[0] ? '<a href="' + esc(im[0]) + '" target="_blank" rel="noopener"><img src="' + esc(im[0]) + '" alt="' + esc(p.name) + '" loading="lazy" style="' + IMG + '"></a>' : "")
        + (im.length > 1 ? '<div style="display:flex;gap:4px;margin-top:4px">' + im.slice(1, 6).map(function (u) { return '<a href="' + esc(u) + '" target="_blank" rel="noopener" style="flex:1"><img src="' + esc(u) + '" alt="" loading="lazy" style="' + IMG + '"></a>'; }).join("") + "</div>" : "")
        + '<b style="display:block;margin-top:6px" dir="auto">' + esc(p.name) + "</b>" + (p.desc ? '<small dir="auto">' + esc(p.desc) + "</small>" : "") + "</div>");
    }
    if (cards.length || chips.length) h += '<div class="' + CARD + '"><h2>' + esc(T("منتجات الشركة", "The company's products")) + "</h2>"
      + (cards.length ? '<div style="' + GRID + '">' + cards.join("") + "</div>" : "")
      + (chips.length ? '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px' + (cards.length ? ";margin-top:12px" : "") + '">' + chips.join("") + "</div>" : "") + "</div>";
    var g = arr(r.gallery).filter(okImg);
    if (g.length) h += '<div class="' + CARD + '"><h2>' + esc(T("صور الشركة", "Company photos")) + '</h2><div style="' + GRID + '">' + g.slice(0, 20).map(function (u) { return '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt="" loading="lazy" style="' + IMG + '"></a>'; }).join("") + "</div></div>";
    var v = arr(r.videos); if (!v.length && r.video) v = [r.video];
    var vids = [];
    for (i = 0; i < v.length && i < 10; i++) { var id = ytId(v[i]); if (id) vids.push('<a href="https://www.youtube.com/watch?v=' + id + '" target="_blank" rel="noopener" style="position:relative;display:block"><img src="https://i.ytimg.com/vi/' + id + '/hqdefault.jpg" alt="' + esc(T("فيديو", "Video")) + '" loading="lazy" style="width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:10px;display:block"><span style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:2.4rem">▶️</span></a>'); }
    if (vids.length) h += '<div class="' + CARD + '"><h2>' + esc(T("فيديوهات", "Videos")) + '</h2><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px">' + vids.join("") + "</div></div>";
    if (!h) return;
    box.innerHTML = '<div class="sx-main" style="display:flex;flex-direction:column;gap:14px;margin-bottom:18px">' + h + "</div>";
    box.removeAttribute("hidden");
  }
  function go() { try { var r = find(window.MIGOVL_DATA); if (r) draw(r); } catch (e) { /* nothing shown */ } }
  if (window.MIGOVL_DATA) { go(); return; }
  var s = document.createElement("script");
  s.src = "/data/overlay.js?t=" + Math.floor(new Date().getTime() / 60000);
  s.async = true; s.onload = go;
  document.head.appendChild(s);
})();
