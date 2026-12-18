/* master-taxonomy.html: «التصنيف الموحد لمنصات Made in» v0.3-r8 on the Egypt platform (ES5, no dependencies). Ported from madeinuaegate
   data/master-taxonomy.js (commit fe7009d). Reads GET /api/taxonomy/* through window.MIGAPI (data/mig-api.js; the Worker janna-lookup,
   worker/src/taxonomy.js) and writes nothing: the Egypt page has no change-request forms. Four tabs: the tree (a lazy, keyboard-navigable
   tree with search and a details panel, a bottom sheet on a phone; groups -> sectors -> ... -> items), search, the classification rules
   (one primary sector per product, supplier activities, end uses, product families; the two disputed records; the review of the names in
   several sectors) and the change log. The UAE page's legacy-category browser and RFQ review tabs are not part of the Egypt page. Until
   migration 0019_unified_taxonomy.sql is applied the API answers 503 taxonomy_off and the page says so. Every value is escaped.
   Visitors (the API's /stats says public, not admin; as on madeinuaegate commit 7cd45ee) get the five level tiles, the tree and search
   only: no version line (the element is removed), no status, review, pending or decision wording, no legacy codes, and no empty notes;
   the rules and change-log tabs and the technical view are for this platform's signed-in staff (the API answers 403 to anyone else). */
(function () {
  "use strict";
  var box = document.getElementById("txBox");
  if (!box) return;
  /* the page language: window.MIGLANG (data/i18n.js; switching language reloads the page), else the document's lang */
  var EN = function () { return window.MIGLANG ? window.MIGLANG === "en" : (document.documentElement.getAttribute("lang") || "").indexOf("en") === 0; };
  var T = function (ar, en) { return EN() ? en : ar; };
  /* live since khaled's approval of 2026-12-12 23:39 Cairo; the API says where it runs (stats.env), and the wording follows it */
  var LIVE = false, ADMIN = false;
  /* khaled 2026-12-13 00:21-00:22: visitors of the live site see the tree, search and item details only; review tools and internal notes stay with a signed-in admin */
  var PUB = function () { return LIVE && !ADMIN; };
  function ET(sAr, sEn, lAr, lEn) { return LIVE ? T(lAr, lEn) : T(sAr, sEn); }
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var NM = function (o) { return o ? esc(T(o.ar || o.en || o.id, o.en || o.ar || o.id)) : ""; };
  var LEVEL = { 0: ["مجموعة", "Group"], 1: ["قطاع رئيسي", "Sector"], 2: ["قطاع فرعي", "Subsector"], 3: ["نشاط", "Activity"], 4: ["فئة", "Category"], 5: ["منتج / خدمة", "Product / service"] };
  var MATCH = { exact: ["مطابق", "Exact"], broader: ["أوسع", "Broader"], narrower: ["أضيق", "Narrower"], partial: ["جزئي", "Partial"], none: ["بدون قطاع واحد", "No single sector"], excluded: ["بُعد جهات الترسية", "Awarding-authority dimension"] };
  var KIND = { related: ["قطاع مرتبط", "Related sector"], related_node: ["بند مرتبط", "Related item"], boundary: ["حد عدم تكرار", "Boundary"], secondary_group: ["مجموعة ثانوية", "Secondary group"], also_replaced_by: ["بديل إضافي", "Also replaced by"] };
  var STATUS = { PROPOSED_PENDING_REVIEW: ["مقترح بانتظار المراجعة", "Proposed, pending review", "w"], PENDING_CLASSIFICATION: ["بانتظار التصنيف", "Pending classification", "x"] };
  var tab = "tree";
  var L = function (m, k) { var v = m[k]; return v ? T(v[0], v[1]) : esc(k); };

  /* every read goes through window.MIGAPI (data/mig-api.js: base /api, the signed-in Bearer token for the staff technical view);
     a plain XHR only when mig-api.js did not load */
  var OFF = function () { return T("التصنيف الموحد لسه مش متاح على المنصة — جرّب بعدين.", "The unified taxonomy is not available on the platform yet — please try later."); };
  function fail(e, cb) {
    var c = e && (e.code || (e.body && e.body.code));
    cb(c === "taxonomy_off" ? OFF() : c === "offline" ? (e.error || T("تعذر الاتصال بالمنصة", "Could not reach the platform")) : (e && (e.error || (e.body && e.body.error))) || T("تعذر التحميل", "Could not load"), null);
  }
  function get(path, cb) {
    var A = window.MIGAPI;
    if (A && A.request) { A.request("/taxonomy" + path).then(function (j) { cb(null, j); }, function (e) { fail(e, cb); }); return; }
    var x = new XMLHttpRequest();
    x.open("GET", (window.MIG_API_BASE || "/api") + "/taxonomy" + path, true);
    x.onreadystatechange = function () {
      if (x.readyState !== 4) return;
      var j = null; try { j = JSON.parse(x.responseText); } catch (e) { j = null; }
      if (x.status === 200 && j) cb(null, j); else fail(j || {}, cb);
    };
    x.send();
  }
  function badge(n) {
    if (PUB()) return '<span class="tx-k">' + esc(n.id) + "</span>" + '<span class="tx-k">' + L(LEVEL, n.level) + "</span>";
    var s = n.status === "deprecated" ? '<span class="tx-k x">' + T("موقوف", "Deprecated") + "</span>" : '<span class="tx-k w">' + T("مقترح", "Proposed") + "</span>";
    return '<span class="tx-k">' + esc(n.id) + "</span>" + '<span class="tx-k">' + L(LEVEL, n.level) + "</span>" + s;
  }
  function link(n) { return '<a data-id="' + esc(n.id) + '">' + NM(n) + "</a>"; }
  function err(m) { return '<p class="tx-er">' + esc(m) + "</p>"; }
  /* a readable source, never an internal file (owner review B); the file shows only in the admin's technical view */
  function src(r) {
    var h = esc(T(r.source_ar || r.source_en || "قائمة داخلية في المنصة", r.source_en || r.source_ar || "Platform internal list"));
    if (r.country_ar) h += '<span class="tx-m"> · ' + esc(T(r.country_ar, r.country_en)) + "</span>";
    if (r.tech_file) h += '<span class="tx-tech">' + T("عرض فني للإدارة: ", "Admin technical view: ") + esc(r.tech_file) + "</span>";
    return h;
  }
  function code(id, ar, en) { return id ? '<a class="tx-code" data-id="' + esc(id) + '"><code>' + esc(id) + "</code><span>" + esc(T(ar || en || "", en || ar || "")) + "</span></a>" : "—"; }
  function kb(lbl, cls) { return '<span class="tx-k ' + (cls || "") + '">' + lbl + "</span>"; }

  function header(cb) {
    get("/stats", function (e, j) {
      if (e) { var vr = document.getElementById("txVer"); if (vr) vr.style.display = "none"; box.innerHTML = err(e); return; }
      var c = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, dep = 0, leg = 0, i;
      for (i = 0; i < j.levels.length; i++) { if (j.levels[i].status === "deprecated") dep += j.levels[i].n; else c[j.levels[i].level] += j.levels[i].n; }
      for (i = 0; i < (j.legacy || []).length; i++) leg += j.legacy[i].n;
      var v = j.version || {};
      LIVE = j.env === "live"; ADMIN = !!j.admin;
      /* the version line is for staff only: a visitor's page has no version, status or review wording (the element is removed) */
      var txV = document.getElementById("txVer");
      if (PUB()) { if (txV) txV.parentNode.removeChild(txV); txV = null; }
      if (txV) txV.hidden = false;
      if (txV) txV.textContent = T("النسخة ", "Version ") + (v.version || "?") + ET(": معتمدة لبيئة التجربة فقط، وكل البنود «مقترح» حتى الاعتماد النهائي للمنصات الحية.", ": approved for staging only; every item stays proposed until final approval for the live platforms.",
        ": منشورة على المنصة الحية بموافقة خالد (12 ديسمبر 2026)، مع قراراته على الأسماء المكررة والقطاع الجديد S120. الأكواد والتصنيفات القديمة محفوظة كما هي.", ": published on the live platform with khaled's approval (12 December 2026), with his decisions on the repeated names and the new sector S120. Old codes and classifications are kept as they were.") +
        (j.revision ? T(" تصحيحات المراجعة (" + j.revision.version + ") على بيئة التجربة وتنتظر مراجعتك.", " Review fixes (" + j.revision.version + ") are on staging and await your review.") : "");
      var tiles = [[c[1], T("قطاع رئيسي", "sectors")], [c[2], T("قطاع فرعي", "subsectors")], [c[3], T("نشاط", "activities")], [c[4], T("فئة", "categories")],
        [c[5], T("منتج وخدمة", "products & services")], [dep, T("كود موقوف محفوظ", "deprecated codes kept")], [leg, T("ربط تصنيف قديم", "legacy mappings")], [j.awarding_authority, T("جهة ترسية (بُعد منفصل)", "awarding authorities")]];
      if (PUB()) tiles = tiles.slice(0, 5);
      var st = document.getElementById("txSt"), h = "";
      for (i = 0; i < tiles.length; i++) h += '<li class="tx-t"><b>' + esc(num(tiles[i][0])) + "</b><span>" + esc(tiles[i][1]) + "</span></li>";
      if (st) { st.innerHTML = h; st.hidden = false; }
      h = '<div class="tx-tabs" role="tablist">';
      var tabs = [["tree", "الشجرة", "Tree"], ["search", "بحث", "Search"], ["rules", "قواعد التصنيف والسجلات المختلف عليها", "Rules and disputed records"], ["changes", "سجل التغييرات", "Change log"]];
      if (PUB()) { tabs = tabs.slice(0, 2); if (tab !== "tree" && tab !== "search") tab = "tree"; }
      for (i = 0; i < tabs.length; i++) h += '<button type="button" role="tab" data-tab="' + tabs[i][0] + '" aria-selected="' + (tab === tabs[i][0]) + '">' + esc(T(tabs[i][1], tabs[i][2])) + "</button>";
      h += '</div><div id="txIn"></div>';
      box.innerHTML = h;
      cb();
    });
  }
  function inner(h) { var el = document.getElementById("txIn"); if (el) el.innerHTML = h; }

  /* ---- the sector tree (owner 2026-12-12 22:45): a lazy, keyboard-navigable tree with a details panel (a bottom sheet on a phone).
     Only the rows that are open are drawn; children load when a row opens; nothing here writes to the taxonomy. ---- */
  var TS = { nodes: {}, kids: {}, open: {}, sel: null, focus: null, loaded: false, mode: "tree", q: "", sk: null, hits: {}, sopen: {}, sres: null, tot: null, levels: [] };
  var MAXR = 800;
  var RTL = function () { return (document.documentElement.getAttribute("dir") || "rtl") === "rtl"; };
  var CHEV = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var SRCH = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m13 13 4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  var TREEI = '<svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="14" height="10" rx="3"/><rect x="28" y="19" width="14" height="10" rx="3"/><rect x="28" y="33" width="14" height="10" rx="3"/><path d="M13 16v8a3 3 0 0 0 3 3h12M13 24v10a3 3 0 0 0 3 3h12"/></g></svg>';
  function parentOf(id) { var n = TS.nodes[id]; if (!n || n.level === 0) return null; return n.level === 1 ? n.group_id : id.slice(0, id.length - 3); }
  function put(n) { var o = TS.nodes[n.id] || {}, k; for (k in n) if (n.hasOwnProperty(k)) o[k] = n[k]; TS.nodes[n.id] = o; return o; }
  function setKids(pid, rows) { var a = [], i; for (i = 0; i < rows.length; i++) { put(rows[i]); a.push(rows[i].id); } TS.kids[pid] = a; }
  function kidsOf(id) { return TS.mode === "search" ? (TS.sk[id] || null) : (TS.kids[id] || null); }
  function isOpen(id) { return TS.mode === "search" ? !!TS.sopen[id] : !!TS.open[id]; }
  function setOpen(id, v) { if (TS.mode === "search") TS.sopen[id] = v; else TS.open[id] = v; }
  function hasKids(n) { return n.level === 0 ? true : (n.kids || 0) > 0; }
  function hl(s) {
    s = String(s == null ? "" : s);
    if (TS.mode !== "search" || !TS.q) return esc(s);
    var i = s.toLowerCase().indexOf(TS.q.toLowerCase());
    return i < 0 ? esc(s) : esc(s.slice(0, i)) + '<mark class="tt-hl">' + esc(s.slice(i, i + TS.q.length)) + "</mark>" + esc(s.slice(i + TS.q.length));
  }
  function num(n) { n = Number(n || 0); return n.toLocaleString ? n.toLocaleString("en-US") : String(n); }
  function visible() {
    var out = [], root = TS.mode === "search" ? TS.sk.ROOT : TS.kids.ROOT;
    function walk(ids, depth) {
      var i, id, k;
      for (i = 0; i < ids.length && out.length < MAXR; i++) {
        id = ids[i]; out.push({ id: id, depth: depth, pos: i + 1, size: ids.length });
        k = kidsOf(id);
        if (isOpen(id) && k && k.length) walk(k, depth + 1);
      }
    }
    walk(root || [], 0);
    return out;
  }
  function row(v) {
    var n = TS.nodes[v.id], c = n.counts || {}, open = isOpen(v.id), kids = hasKids(n), sel = TS.sel === v.id, hit = TS.mode === "search" && TS.hits[v.id];
    var h = '<div role="treeitem" class="tt-row' + (hit ? " tt-hit" : "") + (n.status === "deprecated" ? " tt-dep" : "") + '" id="tt-' + esc(v.id.replace(/\./g, "-")) + '" data-tt="' + esc(v.id) + '" aria-level="' + (v.depth + 1) +
      '" aria-setsize="' + v.size + '" aria-posinset="' + v.pos + '" aria-selected="' + sel + '"' + (kids ? ' aria-expanded="' + open + '"' : "") + ' tabindex="' + (TS.focus === v.id ? 0 : -1) + '" style="--d:' + v.depth + '">';
    h += kids ? '<button type="button" class="tt-tog" data-ttt="' + esc(v.id) + '" tabindex="-1" aria-label="' + esc(open ? T("طي", "Collapse") : T("توسيع", "Expand")) + '">' + CHEV + "</button>" : '<span class="tt-tog tt-leaf" aria-hidden="true"></span>';
    h += '<span class="tt-nm"><span class="tt-ar">' + hl(T(n.ar || n.en || n.id, n.en || n.ar || n.id)) + '</span><span class="tt-en" dir="' + (EN() ? "rtl" : "ltr") + '">' + hl(T(n.en || "", n.ar || "")) + "</span></span>";
    h += '<span class="tt-meta">';
    if (RECN && RECN[v.id]) h += '<span class="tt-c tt-g" title="' + esc(T("شركات ومناقصات وطلبات ومشروعات منشورة على المنصة", "Companies, tenders, requests and projects published on this platform")) + '">' + num(RECN[v.id].all) + " " + T("سجل", "records") + "</span>";
    if (n.level < 5 && c.products) h += '<span class="tt-c" title="' + esc(T("المنتجات والخدمات تحته", "Products and services below")) + '">' + num(c.products) + " " + T("منتج", "prod.") + "</span>";
    h += '<code class="tt-code" dir="ltr">' + hl(v.id) + "</code>";
    if (c.linked) h += '<span class="tt-c tt-g" title="' + esc(T("سجلات مرتبطة", "Linked records")) + '">' + num(c.linked) + " " + T("مرتبط", "linked") + "</span>";
    if (c.pending && !LIVE) h += '<span class="tt-c tt-w" title="' + esc(T("بنود في مراجعة الأسماء المكررة بانتظار الاعتماد", "Items in the duplicate-name review, pending approval")) + '">' + num(c.pending) + " " + T("بانتظار المراجعة", "pending") + "</span>";
    if (n.status === "deprecated") h += '<span class="tt-c">' + T("موقوف", "Deprecated") + "</span>";
    return h + "</span></div>";
  }
  function drawTree() {
    var el = document.getElementById("ttTree"); if (!el) return;
    var v = visible(), h = "", i, had = el.contains(document.activeElement);
    if (!v.length) { el.innerHTML = '<p class="tx-m tt-empty">' + (TS.mode === "search" ? T("لا نتائج لهذا البحث.", "No results for this search.") : "…") + "</p>"; return; }
    if (!TS.focus || !TS.nodes[TS.focus]) TS.focus = v[0].id;
    var found = false, hasSel = false; for (i = 0; i < v.length; i++) { if (v[i].id === TS.focus) found = true; if (v[i].id === TS.sel) hasSel = true; }
    if (!found) TS.focus = hasSel ? TS.sel : v[0].id;
    for (i = 0; i < v.length; i++) h += row(v[i]);
    if (v.length >= MAXR) h += '<p class="tx-m tt-empty">' + T("تم عرض أول " + MAXR + " صف. اطوِ بعض الفروع أو استخدم البحث.", "Showing the first " + MAXR + " rows. Collapse some branches or search.") + "</p>";
    el.innerHTML = h;
    if (had) focusRow(TS.focus);
  }
  function rowEl(id) { return id ? document.getElementById("tt-" + id.replace(/\./g, "-")) : null; }
  function focusRow(id) {
    var r = rowEl(id); if (!r) return;
    var old = rowEl(TS.focus); if (old && old !== r) old.setAttribute("tabindex", "-1");
    TS.focus = id; r.setAttribute("tabindex", "0"); r.focus();
  }
  function load(id, cb) {
    if (TS.kids[id]) { cb(); return; }
    get("/tree?parent=" + encodeURIComponent(id), function (e, j) { if (e) { msg(e, true); return; } setKids(id, j.children); cb(); });
  }
  function toggle(id) {
    var n = TS.nodes[id]; if (!n || !hasKids(n)) return;
    if (isOpen(id)) { setOpen(id, false); drawTree(); return; }
    if (TS.mode === "search" && !(TS.sk[id] && TS.sk[id].length)) { load(id, function () { TS.sk[id] = TS.kids[id]; setOpen(id, true); drawTree(); }); return; }
    load(id, function () { setOpen(id, true); drawTree(); });
  }
  function msg(m, bad) { var el = document.getElementById("ttMsg"); if (el) { el.className = bad ? "tx-er" : "tx-m"; el.textContent = m || ""; } }
  function ancestors(id) {
    var a = [], n = TS.nodes[id], p;
    if (/^G\d/.test(id)) return a;
    for (p = 4; p < id.length; p += 3) a.push(id.slice(0, p));
    var sec = TS.nodes[id.slice(0, 4)]; a.unshift(sec ? sec.group_id : (n && n.group_id));
    return a;
  }
  /* open every ancestor of a node, loading children as needed, then select it (from search results, other tabs and the details panel) */
  function reveal(id) {
    if (TS.mode === "search") clearSearch(true);
    var a = ancestors(id), i = 0;
    (function next() {
      if (i >= a.length) { drawTree(); select(id, true); return; }
      var p = a[i++]; if (!p) { next(); return; }
      load(p, function () { TS.open[p] = true; next(); });
    })();
  }
  function crumbs(id) {
    var el = document.getElementById("ttCrumb"); if (!el) return;
    if (!id) { el.innerHTML = ""; return; }
    var a = ancestors(id).concat([id]), h = '<ol class="tt-bc">', i, n;
    for (i = 0; i < a.length; i++) { n = TS.nodes[a[i]]; if (!n) continue; h += "<li>" + (i < a.length - 1 ? '<a href="#" data-ttsel="' + esc(a[i]) + '">' : '<span aria-current="true">') + esc(T(n.ar || n.en, n.en || n.ar)) + (i < a.length - 1 ? "</a>" : "</span>") + "</li>"; }
    el.innerHTML = h + "</ol>";
  }
  function mobile() { return !(window.matchMedia && window.matchMedia("(min-width: 960px)").matches); }
  function select(id, scroll) {
    var old = rowEl(TS.sel); if (old) old.setAttribute("aria-selected", "false");
    TS.sel = id; var r = rowEl(id), of = rowEl(TS.focus);
    if (of && of !== r) of.setAttribute("tabindex", "-1");
    if (r) { r.setAttribute("aria-selected", "true"); r.setAttribute("tabindex", "0"); if (scroll && r.scrollIntoView) r.scrollIntoView({ block: "nearest" }); }
    TS.focus = id; crumbs(id); details(id);
    if (mobile()) sheet(true);
  }
  function sheet(on) {
    var d = document.getElementById("ttDet"), b = document.getElementById("ttBack"); if (!d) return;
    if (on) { d.className = "tt-det open"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); if (b) b.className = "tt-back open"; document.documentElement.className += " tt-lock"; var c = document.getElementById("ttClose"); if (c) c.focus(); }
    else { d.className = "tt-det"; d.removeAttribute("role"); d.removeAttribute("aria-modal"); if (b) b.className = "tt-back"; document.documentElement.className = document.documentElement.className.replace(/\s*tt-lock/g, ""); var r = rowEl(TS.sel); if (r) r.focus(); }
  }
  function li(a, cls) { return a.length ? '<ul class="tt-ul' + (cls ? " " + cls : "") + '">' + a.join("") + "</ul>" : ""; }
  function pick(n) { return '<a href="#" data-ttsel="' + esc(n.id) + '">' + esc(T(n.ar || n.en || n.id, n.en || n.ar || n.id)) + '</a> <code class="tt-code" dir="ltr">' + esc(n.id) + "</code>"; }
  function chip(n) { return '<li><a href="#" data-ttsel="' + esc(n.id) + '"><span>' + esc(T(n.ar || n.en || n.id, n.en || n.ar || n.id)) + '</span><code class="tt-code" dir="ltr">' + esc(n.id) + "</code></a></li>"; }
  function cnt(title, n) { return title + ' <span class="tt-n">' + num(n) + "</span>"; }
  function secn(title, body, note) { return body ? '<section class="tt-sec"><h3>' + title + "</h3>" + (note ? '<p class="tx-sub">' + note + "</p>" : "") + body + "</section>" : ""; }
  function tile(v, l, cls) { return '<div class="tt-tile' + (cls ? " " + cls : "") + '"><b>' + esc(v) + "</b><span>" + l + "</span></div>"; }
  var ETYPE = { member: ["موردون ومصانع (أنشطة)", "Suppliers and factories (activities)"], product: ["منتجات مسجلة", "Registered products"] };
  var RROLE = { PRIMARY_PRODUCT: ["القطاع الأساسي المقترح", "Recommended primary"], RELATED_PROCUREMENT: ["علاقة مشتريات", "Related procurement"], SUPPLIER_ACTIVITY: ["نشاط مورد", "Supplier activity"], APPLICATION_END_USE: ["مجال استخدام", "End use"], SEPARATE_PRODUCT: ["منتج مستقل", "Separate product"], PENDING_HUMAN_REVIEW: ["بانتظار المراجعة", "Pending review"] };
  var PROLE = { CANONICAL_PRODUCT: ["المنتج الأساسي", "Canonical product"], INDUSTRY_PROCUREMENT_RELATION: ["علاقة صناعة ومشتريات", "Industry / procurement relation"], APPLICATION_END_USE: ["مجال استخدام", "End use"] };
  /* the platform's published records by node (/tax-records.js, built by records-index.part.py from the data the public pages show):
     companies, tenders, requests for quotation and projects, matched to a node through their own published category. Links only. */
  var REC = null, RECN = null, RECW = [], RECALL = {};
  var RTYPE = { c: ["الشركات والمصانع", "Companies and factories"], t: ["المناقصات", "Tenders"], r: ["طلبات عروض الأسعار", "Requests for quotation"], p: ["المشروعات", "Projects"] };
  function recIndex() {
    var sg = {}, g, i, r, id, c;
    for (g in REC.g) if (REC.g.hasOwnProperty(g)) for (i = 0; i < REC.g[g].length; i++) sg[REC.g[g][i]] = g;
    RECN = {};
    for (i = 0; i < REC.r.length; i++) {
      r = REC.r[i]; id = r[1];
      while (id) {
        c = RECN[id] || (RECN[id] = { all: 0 }); c.all++; c[r[0]] = (c[r[0]] || 0) + 1;
        id = id.length > 4 ? id.slice(0, id.length - 3) : id.charAt(0) === "S" ? sg[id] : null;
      }
    }
  }
  function recLoad(cb) {
    if (REC) { cb(); return; }
    RECW.push(cb); if (RECW.length > 1) return;
    var s = document.createElement("script"), done = function (ok) {
      REC = ok && window.MIGTAXREC && window.MIGTAXREC.r ? window.MIGTAXREC : { r: [], g: {}, failed: 1 }; recIndex();
      var w = RECW, i; RECW = []; for (i = 0; i < w.length; i++) w[i]();
    };
    s.src = "/tax-records.js"; s.async = true;
    s.onload = function () { done(true); }; s.onerror = function () { done(false); };
    document.body.appendChild(s);
  }
  function recOpen(r) {
    if (r[0] !== "t" && r[0] !== "r" || !r[4] || r[5] === "p") return r[5] === "x" ? false : null;
    return window.MIGOPEN ? MIGOPEN(r[4]) : r[4] >= new Date(Date.now() + 144e5).toISOString().slice(0, 10);
  }
  function recLine(r) {
    var o = recOpen(r), st = "", d = "";
    if (r[0] === "t" || r[0] === "r") {
      st = o === true ? '<span class="tt-c tt-g">' + T(r[0] === "t" ? "سارية" : "مفتوح", "Open") + "</span>" : o === false ? '<span class="tt-c tt-st">' + T(r[0] === "t" ? "منتهية" : "مغلق", "Closed") + "</span>" :
        '<span class="tt-c tt-st">' + T("الموعد غير منشور", "No deadline published") + "</span>";
      if (r[4]) d = '<span>' + (r[5] === "p" ? T("نُشر ", "Published ") : T("آخر موعد ", "Deadline ")) + '<span dir="ltr">' + esc(r[4]) + "</span></span>";
    }
    var m = st + (r[3] ? "<span>" + esc(r[3]) + "</span>" : "") + d;
    return '<li class="tt-rec"><a href="/' + esc(r[6]) + '">' + esc(r[2]) + "</a>" + (m ? '<span class="tt-rm">' + m + "</span>" : "") + "</li>";
  }
  function recShow(id) {
    var el = document.getElementById("ttRec"); if (!el) return;
    if (!REC) { el.innerHTML = '<p class="tx-m">…</p>'; recLoad(function () { if (TS.sel === id) recShow(id); }); return; }
    var sg = /^G/.test(id) ? (REC.g[id] || []) : null, by = { c: [], t: [], r: [], p: [] }, i, r, k, h = "", tot = 0, a, ty = ["c", "t", "r", "p"], max;
    for (i = 0; i < REC.r.length; i++) { r = REC.r[i]; if (r[1] === id || r[1].indexOf(id + ".") === 0 || (sg && sg.indexOf(r[1].slice(0, 4)) >= 0)) { by[r[0]].push(r); tot++; } }
    var title = T("سجلات المنصة في هذا البند", "This platform's records under this item");
    if (REC.failed) { el.innerHTML = secn(title, '<p class="tx-er">' + T("تعذر تحميل السجلات الآن. حدّث الصفحة.", "The records could not be loaded. Reload the page.") + "</p>"); return; }
    if (!tot) { el.innerHTML = secn(title, '<p class="tx-m">' + T("لا توجد شركات أو مناقصات أو طلبات أو مشروعات منشورة على المنصة تحت هذا البند حتى الآن.", "No company, tender, request or project published on this platform is filed under this item yet.") + "</p>"); return; }
    var rank = function (x) { var o = recOpen(x); return o === true ? 2 : o === false ? 0 : 1; };
    for (k = 0; k < ty.length; k++) {
      a = by[ty[k]]; if (!a.length) continue;
      if (ty[k] === "t" || ty[k] === "r") a.sort(function (x, y) { return rank(y) - rank(x) || (y[4] < x[4] ? -1 : y[4] > x[4] ? 1 : 0); });
      max = RECALL[id + ":" + ty[k]] ? a.length : 5;
      var li2 = []; for (i = 0; i < a.length && i < max; i++) li2.push(recLine(a[i]));
      h += '<h4 class="tt-rh">' + cnt(T(RTYPE[ty[k]][0], RTYPE[ty[k]][1]), a.length) + "</h4>" + li(li2) +
        (a.length > max ? '<button type="button" class="tt-more" data-rmore="' + ty[k] + '">' + T("عرض الكل", "Show all") + " (" + a.length + ")</button>" : "");
    }
    el.innerHTML = secn(cnt(title, tot), h + '<details class="tt-why"><summary>' + T("من أين تأتي هذه السجلات؟", "Where do these records come from?") + "</summary><p>" + T("كل سجل هنا مربوط بهذا البند من تصنيفه المنشور على المنصة، ويفتح صفحته. حالة المناقصة أو الطلب من آخر موعد منشور له.",
      "Each record is linked here by its own published category and opens its page. A tender's or request's status comes from its published deadline.") + "</p></details>");
    el.onclick = function (ev) { var b = ev.target; while (b && b !== el && !(b.getAttribute && b.getAttribute("data-rmore"))) b = b.parentNode; if (!b || b === el) return; RECALL[id + ":" + b.getAttribute("data-rmore")] = 1; recShow(id); };
  }
  function details(id) {
    var el = document.getElementById("ttDetIn"); if (!el) return;
    el.innerHTML = '<p class="tx-m">…</p>';
    get("/node?id=" + encodeURIComponent(id), function (e, j) {
      if (TS.sel !== id) return;
      if (e) { el.innerHTML = err(e); return; }
      var n = j.node, c = j.counts || {}, h = "", i, a, x, lvl = n.level;
      x = { id: n.id, level: n.level, ar: n.ar, en: n.en }; if (n.group_id) x.group_id = n.group_id; put(x);
      h += '<div class="tt-dh"><p class="tt-lv">' + L(LEVEL, lvl) + '</p><h2 class="tt-dt">' + esc(T(n.ar || n.en, n.en || n.ar)) + '</h2><p class="tt-de" dir="' + (EN() ? "rtl" : "ltr") + '">' + esc(T(n.en || "", n.ar || "")) + "</p>" +
        '<div class="tx-bs"><code class="tt-code" dir="ltr">' + esc(n.id) + "</code>" + (lvl === 0 ? "" : n.status === "deprecated" ? kb(T("موقوف", "Deprecated"), "") : LIVE ? "" : kb(T("مقترح، معتمد للتجربة فقط", "Proposed, approved for staging only"), "")) + (c.pending && !LIVE ? kb(esc(c.pending) + " " + T("بانتظار المراجعة", "pending review"), "w") : "") + "</div></div>";
      h += '<div class="tt-tiles">' + tile(j.children.length, T("بند فرعي", "children")) + (lvl < 3 && j.activities ? tile(j.activities.length, T("نشاط", "activities")) : "") +
        (lvl < 5 ? tile(lvl === 0 ? c.products : j.products_total, T("منتج وخدمة", "products & services")) : "") + (!c.linked ? "" : tile(c.linked || 0, T("سجل مرتبط", "linked records"), c.linked ? "g" : "")) + (PUB() && !c.rfqs ? "" : tile(c.rfqs || 0, T("طلب شراء أساسي", "RFQs (primary)"))) + "</div>" + '<div id="ttRec"></div>';
      x = T(n.description_ar, n.description_en); if (x) h += secn(T("الوصف", "Description"), "<p>" + esc(x) + "</p>");
      if (j.path && j.path.length) h += secn(T("البند الأب", "Parent"), "<p>" + pick(j.path[j.path.length - 1]) + "</p>");
      if (n.replaced_by) h += secn(T("حل محله", "Replaced by"), '<p><a href="#" data-ttsel="' + esc(n.replaced_by) + '">' + esc(n.replaced_by) + "</a></p>");
      a = []; for (i = 0; i < j.children.length && i < 60; i++) a.push(chip(j.children[i]));
      h += secn(cnt(T("البنود الفرعية", "Children"), j.children.length), li(a, "tt-chips"));
      if (j.activities && j.activities.length && lvl < 3) { a = []; for (i = 0; i < j.activities.length && i < 40; i++) a.push(chip(j.activities[i])); h += secn(cnt(T("الأنشطة", "Activities"), j.activities.length), li(a, "tt-chips"), j.activities.length > 40 ? T("يُعرض أول 40.", "First 40 shown.") : ""); }
      if (j.products && j.products.length && lvl < 5) { a = []; for (i = 0; i < j.products.length; i++) a.push(chip(j.products[i])); h += secn(cnt(T("المنتجات والخدمات", "Products and services"), j.products_total), li(a, "tt-chips"), j.products_total > j.products.length ? T("يُعرض أول " + j.products.length + " من " + j.products_total + ". الباقي في الشجرة.", "First " + j.products.length + " of " + j.products_total + " shown; the rest are in the tree.") : ""); }
      a = []; if (j.linked_by_type) for (i = 0; i < j.linked_by_type.length; i++) { x = j.linked_by_type[i]; a.push("<li>" + L(ETYPE, x.entity_type) + ": <b>" + esc(x.n) + "</b>" + (x.entity_type === "product" && !PUB() ? ' <span class="tx-m">· ' + T("كل منتج له قطاع أساسي واحد", "each product has one primary sector") + "</span>" : "") + "</li>"); }
      if (j.procurement && j.procurement.application_links && !PUB()) a.push("<li>" + T("روابط مجال استخدام: ", "End-use links: ") + "<b>" + esc(j.procurement.application_links) + "</b> " + '<span class="tx-m">' + T("(منفصلة عن القطاع الأساسي)", "(kept apart from the primary sector)") + "</span></li>");
      h += secn(T("الجهات والسجلات المرتبطة", "Linked entities and records"), a.length ? li(a) : PUB() ? "" : '<p class="tx-m">' + T("لا سجلات مرتبطة بهذا البند حتى الآن.", "No records linked to this item yet.") + "</p>");
      a = []; for (i = 0; i < j.related.length; i++) { x = j.related[i]; a.push("<li>" + L(KIND, x.kind) + ": " + (/^G\d/.test(x.id) ? esc(x.id) : pick(x)) + "</li>"); }
      if (j.procurement) {
        if (j.procurement.rfqs_primary || j.procurement.rfqs_related) a.push("<li>" + T("طلبات شراء قطاعها الأساسي هنا: ", "RFQs with this primary sector: ") + "<b>" + esc(j.procurement.rfqs_primary) + "</b>" + (j.procurement.rfqs_related ? T(" · كقطاع مرتبط: ", " · as a related sector: ") + "<b>" + esc(j.procurement.rfqs_related) + "</b>" : "") + "</li>");
        for (i = 0; i < j.procurement.source_categories.length; i++) { x = j.procurement.source_categories[i]; a.push("<li>" + T("فئة مصدر الشراء ", "Procurement source category ") + "<code dir=\"ltr\">" + esc(x.source_category) + "</code>: " + esc(x.n) + "</li>"); }
      }
      h += PUB() ? secn(T("قطاعات مرتبطة", "Related sectors"), li(a)) : secn(T("فئات المشتريات والقطاعات المرتبطة", "Related procurement categories and sectors"), a.length ? li(a) : '<p class="tx-m">' + T("لا يوجد", "None") + "</p>");
      a = [];
      for (i = 0; i < (j.product_roles || []).length; i++) { x = j.product_roles[i]; a.push("<li>" + T("دور المنتج: ", "Product role: ") + "<b>" + L(PROLE, x.role) + "</b> · " + T("يُصنف المنتج في ", "filed under ") + '<code dir="ltr">' + esc(x.canonical_node_id) + "</code><span class=\"tx-sub\">" + esc(x.basis_ar) + "</span></li>"); }
      for (i = 0; i < (j.decisions || []).length; i++) { x = j.decisions[i]; a.push("<li>" + kb(ET("قرار خالد للتجربة", "khaled's staging decision", "قرار خالد", "khaled's decision"), "ok") + " " + T("السجل ", "Record ") + '<code dir="ltr">' + esc(x.entity_id) + "</code>: " + T("القطاع الأساسي ", "primary ") + esc(x.primary_sector_id) + (x.related_sector_id ? T("، علاقة مرتبطة ", ", related ") + esc(x.related_sector_id) : "") + "</li>"); }
      for (i = 0; i < (j.review_items || []).length && i < 20; i++) { x = j.review_items[i]; a.push("<li>" + kb(esc(x.status === "PENDING_HUMAN_REVIEW" ? T("يحتاج مراجعة بشرية", "Needs human review") : x.status === "SEPARATE_PRODUCTS_RECOMMENDED" ? T("منتجان مختلفان", "Separate products") : T("توصية بانتظار الاعتماد", "Recommendation pending approval")), "w") + " " + esc(T(x.name_ar || x.name_en, x.name_en)) + ' <code dir="ltr">' + esc(x.node_id) + "</code> · " + L(RROLE, x.recommended_role) + (x.recommended_sector_id ? T(" · المقترح ", " · recommended ") + esc(x.recommended_sector_id) : "") + "</li>"); }
      if (!LIVE || j.admin) h += secn(T("حالة التصنيف", "Classification status"), a.length ? li(a) : '<p class="tx-m">' + T("لا توجد قرارات أو مراجعات معلقة على هذا البند.", "No decisions or pending reviews on this item.") + "</p>",
        ET("كل البنود «مقترح» ومعتمدة لبيئة التجربة فقط. لا يُطبق أي تعديل تلقائياً.", "Every item is proposed and approved for staging only. Nothing is applied automatically.",
          "النسخة منشورة بموافقة خالد. أي تعديل جديد يُسجل كطلب بانتظار المراجعة ولا يُطبق تلقائياً.", "This version is published with khaled's approval. Any new change is recorded as a request pending review and is never applied automatically."));
      a = []; for (i = 0; i < (PUB() ? 0 : (j.legacy || []).length) && i < 40; i++) { x = j.legacy[i]; a.push("<li><b>" + esc(x.platform) + "</b> · " + esc(x.legacy_key) + (x.legacy_label_en ? " / " + esc(x.legacy_label_en) : "") + ' <span class="tx-m">· ' + L(MATCH, x.match) + "</span><span class=\"tx-sub\">" + src(x) + "</span></li>"); }
      if (a.length) h += secn(T("التصنيفات القديمة المربوطة", "Legacy categories mapped here") + " (" + j.legacy.length + ")", li(a), j.legacy.length > 40 ? T("يُعرض أول 40.", "First 40 shown.") : "");
      if (j.admin) h += adminPanel(j);
      el.innerHTML = h;
      recShow(id);
    });
  }
  /* admin only (the platform's existing admin list): read the linked records, conflicts, pending suggestions and history; send a
     change REQUEST. A request waits for approval and is never applied to the tree here. */
  function adminPanel(j) {
    var A = j.admin_view || {}, n = j.node, h = '<section class="tt-sec tt-adm"><h3>' + T("أدوات الإدارة", "Admin tools") + '</h3><p class="tx-sub">' +
      T("عرض للقراءة فقط لفريق المنصة. لا يُعدّل شيء من هذه الصفحة: لا حذف ولا دمج ولا نقل.", "A read-only view for the platform team. Nothing is changed from this page: no deletion, merge or move.") + "</p>", i, a, x;
    a = []; for (i = 0; i < (A.linked_records || []).length; i++) { x = A.linked_records[i]; a.push("<li>" + esc(x.entity_type) + ' <code dir="ltr">' + esc(x.entity_id) + "</code> → <code dir=\"ltr\">" + esc(x.node_id) + "</code>" + (x.is_primary ? " " + kb(T("أساسي", "primary"), "ok") : "") + "</li>"); }
    h += "<details><summary>" + T("السجلات المرتبطة", "Linked records") + " (" + a.length + ")</summary>" + (li(a) || '<p class="tx-m">' + T("لا يوجد", "None") + "</p>") + "</details>";
    a = []; for (i = 0; i < (A.conflicts || []).length; i++) { x = A.conflicts[i]; a.push('<li class="tx-er">' + esc(x.entity_type) + " " + esc(x.entity_id) + ": " + esc(x.nodes) + "</li>"); }
    for (i = 0; i < (j.review_items || []).length; i++) { x = j.review_items[i]; a.push("<li>" + esc(x.n) + ". " + esc(T(x.name_ar || x.name_en, x.name_en)) + " · " + L(RROLE, x.recommended_role) + "<span class=\"tx-sub\">" + esc(x.rationale_ar) + "</span></li>"); }
    h += "<details><summary>" + T("التعيينات المكررة أو المتعارضة", "Duplicate or conflicting assignments") + " (" + a.length + ")</summary>" + (li(a) || '<p class="tx-m">' + T("لا يوجد", "None") + "</p>") + "</details>";
    a = []; for (i = 0; i < (A.pending_suggestions || []).length; i++) { x = A.pending_suggestions[i]; a.push("<li><code dir=\"ltr\">" + esc(x.entity_id) + "</code> " + esc(x.title || "") + ' <span class="tx-m">· ' + esc(x.status) + "</span></li>"); }
    h += "<details><summary>" + T("اقتراحات بانتظار المراجعة", "Pending suggestions") + " (" + a.length + ")</summary>" + (li(a) || '<p class="tx-m">' + T("لا يوجد", "None") + "</p>") + "</details>";
    a = []; for (i = 0; i < (A.history || []).length; i++) { x = A.history[i]; a.push("<li>#" + esc(x.id) + " · " + esc(x.at) + " · " + esc(x.action) + ' <code dir="ltr">' + esc(x.node_id) + "</code><span class=\"tx-sub\">" + (x.old_value ? esc(x.old_value) + " ← " : "") + esc(x.new_value) + "</span></li>"); }
    h += "<details><summary>" + T("سجل التغييرات", "Change history") + " (" + a.length + ")</summary>" + (li(a) || '<p class="tx-m">' + T("لا يوجد", "None") + "</p>") + "</details>";
    return h + "</section>";
  }
  function search2(v) {
    TS.q = v;
    if (v.length < 2) { if (TS.mode === "search") clearSearch(); return; }
    msg("…");
    get("/search?tree=1&q=" + encodeURIComponent(v), function (e, j) {
      if (e) { msg(e, true); return; }
      if (TS.q !== v) return;
      var sk = { ROOT: [] }, i, r, p, all = j.ancestors.concat(j.results), add = function (pid, id) { if (!sk[pid]) sk[pid] = []; if (sk[pid].indexOf(id) < 0) sk[pid].push(id); };
      for (i = 0; i < j.groups.length; i++) put(j.groups[i]);
      for (i = 0; i < all.length; i++) put(all[i]);
      TS.hits = {}; TS.sopen = {};
      for (i = 0; i < j.results.length; i++) TS.hits[j.results[i].id] = true;
      for (i = 0; i < all.length; i++) {
        r = all[i]; p = r.level === 1 ? r.group_id : r.id.slice(0, r.id.length - 3);
        add(p, r.id); TS.sopen[p] = true;
        add("ROOT", r.group_id); TS.sopen[r.group_id] = true;
      }
      for (p in sk) if (sk.hasOwnProperty(p)) sk[p].sort(function (a, b) { var A = TS.nodes[a], B = TS.nodes[b]; if (A.level === 0) return (A.sort_order || 0) - (B.sort_order || 0); return a < b ? -1 : a > b ? 1 : 0; });
      TS.sk = sk; TS.mode = "search"; TS.focus = null;
      msg(j.total ? T(j.total + " نتيجة", j.total + " results") + (j.total > j.shown ? T("، يُعرض أول " + j.shown + ". اكتب كلمة أدق.", "; the first " + j.shown + " are shown. Narrow the search.") : T("، والفروع التي تحتويها مفتوحة.", "; the branches holding them are open.")) : T("لا نتائج.", "No results."));
      drawTree();
    });
  }
  function clearSearch(keepInput) {
    TS.mode = "tree"; TS.q = ""; TS.sk = null; TS.hits = {}; msg("");
    if (!keepInput) { var q = document.getElementById("ttQ"); if (q) q.value = ""; }
    drawTree();
  }
  function expandAll() {
    if (TS.mode === "search") { var k; for (k in TS.sk) if (TS.sk.hasOwnProperty(k)) TS.sopen[k] = true; drawTree(); return; }
    var s = TS.sel;
    if (s && /^S/.test(s)) {
      msg("…");
      get("/tree?all=1&parent=" + encodeURIComponent(s), function (e, j) {
        if (e) { msg(e, true); return; }
        var by = {}, i, r, p;
        for (i = 0; i < j.nodes.length; i++) { r = j.nodes[i]; put(r); p = r.id.slice(0, r.id.length - 3); if (!by[p]) by[p] = []; by[p].push(r.id); }
        for (p in by) if (by.hasOwnProperty(p)) TS.kids[p] = by[p];
        TS.open[s] = true; for (i = 0; i < j.nodes.length; i++) if (j.nodes[i].kids) TS.open[j.nodes[i].id] = true;
        msg(T("فُتحت كل فروع البند المحدد.", "Every branch under the selected item is open.")); drawTree();
      });
      return;
    }
    if (s && /^G/.test(s)) { TS.open[s] = true; msg(""); drawTree(); return; }
    var g = TS.kids.ROOT || [], i2; for (i2 = 0; i2 < g.length; i2++) TS.open[g[i2]] = true;
    msg(T("فُتحت كل المجموعات. لفتح كل فروع قطاع، حدده ثم اضغط «توسيع الكل».", "Every group is open. To open every branch of a sector, select it and press Expand all."));
    drawTree();
  }
  function collapseAll() { if (TS.mode === "search") TS.sopen = {}; else TS.open = {}; msg(""); drawTree(); }
  function keys(ev) {
    var k = ev.key, v = visible(), i, at = -1, n, fwd = RTL() ? "ArrowLeft" : "ArrowRight", back = RTL() ? "ArrowRight" : "ArrowLeft";
    for (i = 0; i < v.length; i++) if (v[i].id === TS.focus) at = i;
    if (at < 0) return;
    n = TS.nodes[TS.focus];
    if (k === "ArrowDown") { if (at < v.length - 1) focusRow(v[at + 1].id); }
    else if (k === "ArrowUp") { if (at > 0) focusRow(v[at - 1].id); }
    else if (k === "Home") focusRow(v[0].id);
    else if (k === "End") focusRow(v[v.length - 1].id);
    else if (k === fwd) { if (hasKids(n) && !isOpen(n.id)) toggle(n.id); else if (isOpen(n.id) && at < v.length - 1 && v[at + 1].depth > v[at].depth) focusRow(v[at + 1].id); }
    else if (k === back) { if (hasKids(n) && isOpen(n.id)) toggle(n.id); else { var p = parentOf(n.id); if (p && rowEl(p)) focusRow(p); } }
    else if (k === "Enter" || k === " ") select(TS.focus);
    else return;
    ev.preventDefault();
  }
  function tree(selId) {
    TS.mode = "tree"; TS.q = ""; TS.sk = null;
    var h = '<div class="tt">' +
      '<div class="tt-sum" id="ttSum"></div>' +
      '<div class="tt-bar"><div class="tt-q"><label class="tt-vh" for="ttQ">' + T("بحث في الشجرة", "Search the tree") + "</label>" + SRCH + '<input type="search" id="ttQ" autocomplete="off" placeholder="' + esc(T("ابحث باسم القطاع أو المنتج أو بالرمز", "Search a sector, product or code")) + '">' +
      '<button type="button" class="tt-x" id="ttX" aria-label="' + esc(T("مسح البحث", "Clear search")) + '">×</button></div>' +
      '<div class="tt-acts"><button type="button" class="tx-btn" id="ttE">' + T("توسيع الكل", "Expand all") + '</button><button type="button" class="tx-btn" id="ttC">' + T("طي الكل", "Collapse all") + "</button></div></div>" +
      '<p id="ttMsg" class="tx-m" role="status" aria-live="polite"></p>' +
      '<div class="tt-main"><div class="tt-tree" id="ttTree" role="tree" aria-label="' + esc(T("شجرة القطاعات", "Sector tree")) + '"><p class="tx-m tt-empty">…</p></div>' +
      '<div class="tt-back" id="ttBack"></div><aside class="tt-det" id="ttDet" aria-label="' + esc(T("تفاصيل البند", "Item details")) + '"><div class="tt-sh"><span class="tt-grab" aria-hidden="true"></span><button type="button" class="tx-btn tt-close" id="ttClose">' + T("إغلاق", "Close") + '</button></div><nav id="ttCrumb" class="tt-crumb" aria-label="' + esc(T("مسار البند المحدد", "Path of the selected item")) + '"></nav><div id="ttDetIn"><div class="tt-hint">' + TREEI + "<p>" +
      T("اختر قطاعاً أو منتجاً من الشجرة لترى تفاصيله وفروعه والشركات والمناقصات والطلبات المنشورة تحته.", "Pick a sector or product in the tree to see its details, its branches and the companies, tenders and requests filed under it.") + "</p></div></div></aside></div></div>";
    inner(h);
    var tr = document.getElementById("ttTree"), det = document.getElementById("ttDet"), q = document.getElementById("ttQ"), tm = 0;
    tr.onclick = function (ev) {
      var t = ev.target;
      while (t && t !== tr && !t.getAttribute("data-ttt") && !t.getAttribute("data-tt")) t = t.parentNode;
      if (!t || t === tr) return;
      if (t.getAttribute("data-ttt")) { TS.focus = t.getAttribute("data-ttt"); toggle(t.getAttribute("data-ttt")); }
      else select(t.getAttribute("data-tt"));
    };
    tr.onkeydown = keys;
    det.onclick = function (ev) {
      var t = ev.target;
      while (t && t !== det && !t.getAttribute("data-ttsel")) t = t.parentNode;
      if (t && t !== det) { ev.preventDefault(); reveal(t.getAttribute("data-ttsel")); }
    };
    det.onkeydown = function (ev) { if (ev.key === "Escape" && mobile()) sheet(false); };
    document.getElementById("ttCrumb").onclick = det.onclick;
    document.getElementById("ttClose").onclick = function () { sheet(false); };
    document.getElementById("ttBack").onclick = function () { sheet(false); };
    document.getElementById("ttE").onclick = expandAll;
    document.getElementById("ttC").onclick = collapseAll;
    document.getElementById("ttX").onclick = function () { clearSearch(); q.focus(); };
    q.oninput = function () { clearTimeout(tm); var v = q.value.replace(/^\s+|\s+$/g, ""); tm = setTimeout(function () { search2(v); }, 250); };
    var go = function () {
      var s = TS.tot, lv = {}, i;
      for (i = 0; i < TS.levels.length; i++) lv[TS.levels[i].level] = TS.levels[i].n;
      document.getElementById("ttSum").innerHTML = PUB() ? "" : '<div class="tt-tiles tt-top">' + tile((TS.kids.ROOT || []).length, T("مجموعة", "groups")) + tile(lv[1] || 0, T("قطاع رئيسي", "sectors")) + tile(lv[3] || 0, T("نشاط", "activities")) +
        tile(lv[5] || 0, T("منتج وخدمة", "products & services")) + (PUB() && !s.linked ? "" : tile(s.linked, T("سجل مرتبط", "linked records"), s.linked ? "g" : "")) + (LIVE ? "" : tile(s.pending, T("بند بانتظار المراجعة", "items pending review"), s.pending ? "w" : "")) + "</div>";
      crumbs(TS.sel); drawTree();
      recLoad(function () { if (document.getElementById("ttTree")) drawTree(); });
      if (selId) reveal(selId); else if (TS.sel) select(TS.sel);
    };
    if (TS.loaded) { go(); return; }
    get("/tree", function (e, j) {
      if (e) { inner(err(e)); return; }
      var i, g;
      TS.kids.ROOT = [];
      for (i = 0; i < j.groups.length; i++) { g = j.groups[i]; put({ id: g.id, level: 0, ar: g.ar, en: g.en, kids: g.kids, counts: g.counts, sort_order: g.sort_order }); TS.kids.ROOT.push(g.id); setKids(g.id, g.sectors); }
      TS.tot = j.totals; TS.levels = j.levels; TS.loaded = true;
      go();
    });
  }
  function search() {
    inner('<div class="tx-bar"><input type="search" id="txQ" placeholder="' + esc(T("ابحث باسم قطاع أو منتج أو خدمة", "Search a sector, product or service")) + '"></div><div id="txR"></div>');
    var q = document.getElementById("txQ"), tm = 0;
    q.oninput = function () {
      clearTimeout(tm);
      tm = setTimeout(function () {
        var v = q.value.replace(/^\s+|\s+$/g, ""), out = document.getElementById("txR");
        if (v.length < 2) { out.innerHTML = ""; return; }
        get("/search?q=" + encodeURIComponent(v), function (e, j) {
          if (e) { out.innerHTML = err(e); return; }
          var h = '<ul class="tx-l">', i;
          for (i = 0; i < j.results.length; i++) h += "<li>" + link(j.results[i]) + " " + badge(j.results[i]) + "</li>";
          out.innerHTML = j.results.length ? h + "</ul>" : '<p class="tx-m">' + T("لا نتائج", "No results") + "</p>";
        });
      }, 250);
    };
    q.focus();
  }
  function sec(id, ar) { return id ? "<code>" + esc(id) + "</code> " + esc(ar || "") : "—"; }
  function words(a) { return a && a.length ? esc(a.map(function (w) { return "«" + w + "»"; }).join("، ")) : '<span class="tx-m">' + T("لا كلمة في النص", "No word in the text") + "</span>"; }
  function rules() {
    get("/rules", function (e, j) {
      if (e) { inner(err(e)); return; }
      var h = "", i, k, r, d, x, row;
      h += "<h3>" + T("القواعد الدائمة (قرار خالد، 12 ديسمبر 2026)", "Standing rules (khaled, 12 Dec 2026)") + '</h3><ol class="tx-l">';
      for (i = 0; i < j.rules.length; i++) { r = j.rules[i]; h += "<li><b>" + esc(T(r.name_ar, r.name_en)) + ":</b> " + esc(T(r.rule_ar, r.rule_en)) + "</li>"; }
      h += "</ol><h3>" + T("مواسير HDPE: بند أساسي واحد، والبنود الأخرى باقية كعلاقات", "HDPE pipes: one primary item, the others kept as relations") + '</h3><div class="tx-tw"><table class="tx-tb"><tr><th>' +
        T("البند", "Item") + "</th><th>" + T("دوره", "Role") + "</th><th>" + T("يُصنف المنتج في", "Product is filed under") + "</th><th>" + T("السبب", "Basis") + "</th></tr>";
      for (i = 0; i < j.roles.length; i++) { r = j.roles[i]; h += "<tr><td>" + sec(r.node_id, r.ar) + "</td><td>" + esc(r.role_ar) + "</td><td><code>" + esc(r.canonical_node_id) + "</code></td><td>" + esc(r.basis_ar) + "</td></tr>"; }
      h += "</table></div>";
      h += "<h3>" + T("السجلان المختلف عليهما وقرار خالد", "The two disputed records and khaled's decision") + "</h3>" +
        '<p class="tx-sub">' + ET("المحرك والمراجع معروضان جنباً إلى جنب مع النص الأصلي. القرار من خالد ومعتمد لبيئة التجربة فقط، وسجل الخلاف نفسه محفوظ كما هو.", "Engine and reviewer side by side with the original text. The decision is khaled's, approved for staging only; the dispute record itself is kept as it was.",
          "المحرك والمراجع معروضان جنباً إلى جنب مع النص الأصلي. القرار من خالد ومنشور، وسجل الخلاف نفسه محفوظ كما هو.", "Engine and reviewer side by side with the original text. The decision is khaled's and published; the dispute record itself is kept as it was.") + "</p>";
      for (i = 0; i < j.disputes.length; i++) {
        d = j.disputes[i];
        h += '<div class="tx-n"><p><b>' + T("السجل ", "Record ") + "<code>" + esc(d.entity_id) + "</code></b> " + (d.owner_decision ? kb(ET("قرار خالد: معتمد للتجربة", "khaled's decision: approved for staging", "قرار خالد: معتمد", "khaled's decision: approved"), "ok") : kb(esc(d.status === "PENDING_HUMAN_APPROVAL" ? T("بانتظار الموافقة البشرية", "Pending human approval") : T("تقرر", "Decided")), d.status === "PENDING_HUMAN_APPROVAL" ? "w" : "")) + "</p>";
        if (d.owner_decision) { x = d.owner_decision;
          h += '<div class="tx-rc"><b>' + T("القرار", "Decision") + "</b><dl class=\"tx-dl\"><dt>" + T("القطاع الأساسي", "Primary sector") + "</dt><dd>" + sec(x.primary_sector, x.primary_ar) + "</dd>" +
            (x.related_sector ? "<dt>" + T("علاقة مرتبطة (ليست قطاعاً أساسياً)", "Related (not a primary sector)") + "</dt><dd>" + sec(x.related_sector, x.related_ar) + "</dd>" : "") +
            (x.not_primary_sector && x.not_primary_sector !== x.related_sector ? "<dt>" + T("ليس قطاعاً أساسياً", "Not the primary sector") + "</dt><dd>" + sec(x.not_primary_sector, x.not_primary_ar) + "</dd>" : "") +
            "<dt>" + T("الأساس", "Basis") + "</dt><dd>" + esc(x.basis_ar) + "</dd><dt>" + T("صاحب القرار والوقت", "Decided by and when") + "</dt><dd>" + esc(x.by) + " · " + esc(x.at) + " · " + ET("نطاقه: بيئة التجربة", "scope: staging", "نطاقه: المنصة الحية", "scope: live") + "</dd></dl></div>"; }
        h += "<p><b>" + T("السؤال: ", "Question: ") + "</b>" + esc(d.question_ar) + "</p><p><b>" + T("قاعدة خالد: ", "khaled's rule: ") + "</b>" + esc(d.owner_rule_ar) + "</p>";
        row = function (label, a) { return "<tr><th>" + label + "</th><td>" + a + "</td></tr>"; };
        h += '<div class="tx-tw"><table class="tx-tb"><tr><th colspan="2">' + T("النص الأصلي كما في السجل", "Original text as recorded") + "</th></tr>" +
          row(T("العنوان", "Title"), esc(d.original.title)) +
          row(T("الوصف", "Description"), d.original.description ? esc(d.original.description) : '<span class="tx-m">' + T("لا يوجد وصف في السجل", "No description in the record") + "</span>") +
          row(T("الكمية أو البند", "Quantity or item"), d.original.quantity_or_item ? esc(d.original.quantity_or_item) : '<span class="tx-m">' + T("غير مذكور", "Not given") + "</span>") +
          row(T("النشر والإغلاق", "Posted and closing"), esc(d.original.posted || "—") + " · " + esc(d.original.deadline || T("لا موعد إغلاق في السجل", "no closing date in the record"))) +
          row(T("المصدر", "Source"), esc(d.original.source_name_ar || "") + " · <code>" + esc(d.original.source_record_id || "") + "</code>" + (d.original.source_url && /^https:\/\//.test(d.original.source_url) ? ' · <a href="' + esc(d.original.source_url) + '" target="_blank" rel="noopener nofollow">' + T("الرابط الأصلي", "Original link") + "</a>" : "")) +
          row(T("فحص المصدر الأصلي", "Original source check"), d.source_check ? esc(d.source_check.checked_at) + " — " + esc(d.source_check.evidence) : '<span class="tx-m">' + T("لم يُفحص", "Not checked") + "</span>") +
          row(T("المواصفات المستخرجة", "Specifications found"), (d.specifications.found && d.specifications.found.length ? esc(d.specifications.found.map(function (s2) { return s2.ar || s2.label || s2.value || s2; }).join("، ")) : '<span class="tx-m">' + T("لا مواصفات في النص", "No specifications in the text") + "</span>") +
            (d.specifications.materials.length ? '<span class="tx-sub">' + T("المواد: ", "Materials: ") + esc(d.specifications.materials.join("، ")) + "</span>" : "")) +
          "</table></div>";
        h += '<div class="tx-tw"><table class="tx-tb"><tr><th></th><th>' + T("توصية المحرك", "Engine recommendation") + "</th><th>" + T("توصية المراجع", "Reviewer recommendation") + "</th></tr>" +
          "<tr><th>" + T("القطاع", "Sector") + "</th><td>" + sec(d.engine.sector, d.engine.ar) + "</td><td>" + sec(d.reviewer.sector, d.reviewer.ar) + "</td></tr>" +
          "<tr><th>" + T("الكلمات في النص", "Words in the text") + "</th><td>" + words(d.engine.words) + "</td><td>" + words(d.reviewer.words_in_text) + "</td></tr>" +
          "<tr><th>" + T("الأساس", "Basis") + "</th><td>" + esc(d.engine.score) + "/100 " + esc(d.engine.band_ar || "") + '<span class="tx-sub">' + esc(d.engine.reason || "") + "</span></td><td>" + esc(d.reviewer.rationale || "") + (d.reviewer.evidence ? '<span class="tx-sub">' + esc(d.reviewer.evidence) + "</span>" : "") + "</td></tr>" +
          "</table></div>";
        h += '<p class="tx-wn"><b>' + T("ما ينقص لاتخاذ القرار: ", "Missing for a decision: ") + "</b>" + esc(d.missing_ar) + "</p></div>";
      }
      x = j.duplicates;
      h += "<h3>" + T("أسماء منتجات موجودة في أكثر من قطاع", "Product names in more than one sector") + "</h3><p>" +
        T("الإجمالي ", "Total ") + "<b>" + esc(x.total) + "</b> · " + T("تقرر ", "decided ") + "<b>" + esc(x.decided) + "</b> · " + T("بانتظار قرارك ", "pending your decision ") + "<b>" + esc(x.pending) + "</b></p>" +
        '<p class="tx-sub">' + T("لم يُحسم أي منها آلياً. كل بند باقٍ في مكانه حتى تقرر قطاعه الأساسي.", "None was resolved automatically. Every item stays where it is until its primary sector is decided.") + "</p>" +
        '<div class="tx-tw"><table class="tx-tb"><tr><th>' + T("المنتج", "Product") + "</th><th>" + T("القطاعات", "Sectors") + "</th><th>" + T("الحالة", "State") + "</th></tr>";
      for (i = 0; i < x.groups.length && i < 60; i++) {
        r = x.groups[i];
        h += "<tr><td>" + esc(T(r.name_ar || r.name_en, r.name_en)) + "</td><td>" + esc(r.sectors.join("، ")) + "</td><td>" + (r.decided ? T("تقرر: ", "Decided: ") + "<code>" + esc(r.canonical) + "</code>" : '<span class="tx-m">' + T("بانتظار قرارك", "Pending your decision") + "</span>") + "</td></tr>";
      }
      h += "</table></div>" + (x.groups.length > 60 ? '<p class="tx-sub">' + T("يُعرض أول 60 من ", "Showing the first 60 of ") + esc(x.groups.length) + "</p>" : "");
      h += review167(j.review);
      h += "<p>" + (j.violations.length ? '<span class="tx-er">' + T("منتجات لها أكثر من قطاع أساسي: ", "Products with more than one primary: ") + esc(j.violations.length) + "</span>" : T("لا يوجد منتج له أكثر من قطاع أساسي.", "No product has more than one primary sector.")) + "</p>";
      inner(h);
      var rs = document.getElementById("txRvS");
      if (rs) rs.onchange = function () { RVF = rs.value; var l = document.getElementById("txRvL"), w = document.createElement("div"); w.innerHTML = review167(j.review); l.parentNode.replaceChild(w.querySelector("#txRvL"), l); };
    });
  }
  /* the review of the names in more than one sector (owner 22:43): original sectors, recommendation, rationale, status; nothing applied */
  var RVF = "";
  function RVC(k) { return k === "PENDING_HUMAN_REVIEW" || k === "PENDING_RULE" ? "w" : (k === "APPROVED" || k === "KEPT_SEPARATE" ? "ok" : ""); }
  function review167(v) {
    if (!v || !v.available) return '<p class="tx-m">' + T("مراجعة الأسماء المكررة غير متاحة على هذه النسخة.", "The duplicate-name review is not available on this copy.") + "</p>";
    var dd = v.decisions > 0, h = "<h3>" + (dd ? T("الأسماء الموجودة في أكثر من قطاع: قرارات خالد", "Names in more than one sector: khaled's decisions") : T("مراجعة الأسماء الموجودة في أكثر من قطاع: توصيات بانتظار اعتمادك", "Review of names in more than one sector: recommendations pending your approval")) + "</h3>", k, i, r, n;
    h += '<p class="tx-sub">' + (dd ? T("لكل اسم: القطاعات الأصلية، وقرار خالد، والقطاع الأساسي إن وُجد، وسببه. لا حذف ولا دمج ولا نقل لأي بند: البند الأصلي يبقى في مكانه ويظهر دوره بجانبه. ما ينتظر قاعدة عامة أو مراجعة يظهر بحالته.", "For each name: the original sectors, khaled's decision, the primary sector if any, and why. No item is deleted, merged or moved: each original item stays where it is with its role beside it. What waits on a general rule or a review shows with its status.") :
      T("لكل اسم: القطاعات الأصلية، والقطاع الأساسي المقترح، والسبب، والحالة. لم يُطبق أي شيء على الشجرة: لا حذف ولا دمج ولا نقل، والأسماء العامة باقية للمراجعة البشرية.", "For each name: the original sectors, the recommended primary sector, the rationale and the status. Nothing is applied to the tree: no deletion, merge or move; generic names stay for human review.")) + "</p>";
    h += '<div class="tx-bs">' + kb(T("الإجمالي ", "Total ") + esc(v.total), "");
    for (k in v.counts) if (v.counts.hasOwnProperty(k)) h += kb(esc(T((v.statuses[k] || {}).ar || k, (v.statuses[k] || {}).en || k)) + " " + esc(v.counts[k]), RVC(k));
    h += '</div><div class="tx-filt"><label class="tx-fl">' + T("الحالة", "Status") + '<select id="txRvS"><option value="">' + T("الكل", "All") + "</option>";
    for (k in v.statuses) if (v.statuses.hasOwnProperty(k) && v.counts[k]) h += '<option value="' + esc(k) + '"' + (RVF === k ? " selected" : "") + ">" + esc(T(v.statuses[k].ar, v.statuses[k].en)) + "</option>";
    h += '</select></label></div><div class="tx-cards" id="txRvL" style="display:flex">';
    for (i = 0; i < v.rows.length; i++) {
      r = v.rows[i];
      if (RVF && r.status !== RVF) continue;
      h += '<div class="tx-rc"><div class="tx-rh"><h3>' + esc(r.n) + ". " + esc(T(r.name_ar || r.name_en, r.name_en)) + (r.name_ar ? '<span class="tx-sub">' + esc(r.name_en) + "</span>" : "") + "</h3>" +
        kb(esc(T(r.status_ar, (v.statuses[r.status] || {}).en || r.status)), RVC(r.status)) + '</div><dl class="tx-dl">' +
        "<dt>" + T("القطاعات الأصلية", "Original sectors") + "</dt><dd>" + esc(r.original_sectors.join("، ")) + "</dd>" +
        "<dt>" + (r.decision ? T("القطاع الأساسي", "Primary sector") : T("القطاع الأساسي المقترح", "Recommended primary sector")) + "</dt><dd>" + (r.recommended_sector_id ? sec(r.recommended_sector_id, r.sector_ar) + (r.recommended_node_id ? '<span class="tx-sub">' + T("البند: ", "Item: ") + "<code>" + esc(r.recommended_node_id) + "</code></span>" : "") : '<span class="tx-m">' + T("لا توصية: ", "No recommendation: ") + esc(T(r.status_ar, r.status)) + "</span>") + "</dd>" +
        (r.decision ? "<dt>" + T("قرار خالد", "khaled's decision") + "</dt><dd>" + esc(r.decision.basis_ar) + (r.decision.at ? '<span class="tx-sub">' + esc(r.decision.by) + " · " + esc(r.decision.at) + "</span>" : "") + "</dd>" : "") +
        "<dt>" + (r.decision ? T("التوصية الأصلية وسببها", "Original recommendation and rationale") : T("السبب", "Rationale")) + "</dt><dd>" + (r.decision && r.recommendation && r.recommendation.node_id ? "<code>" + esc(r.recommendation.node_id) + "</code> " : "") + esc(r.rationale_ar) + (r.policy ? '<span class="tx-sub tx-wn">' + T("سؤال سياسة: ", "Policy question: ") + esc(r.policy) + "</span>" : "") + "</dd>" +
        "<dt>" + T("دور كل بند", "Role of each item") + "</dt><dd><ul class=\"tx-l\">";
      for (k = 0; k < r.nodes.length; k++) { n = r.nodes[k]; h += "<li><code>" + esc(n.node_id) + "</code> " + esc(n.sector_ar || n.sector_id) + " · " + esc(n.role_ar) + "</li>"; }
      h += "</ul></dd></dl></div>";
    }
    return h + "</div>";
  }
  function changes() {
    get("/changes", function (e, j) {
      if (e) { inner(err(e)); return; }
      var h = '<div class="tx-tw"><table class="tx-tb"><tr><th>#</th><th>' + T("النوع", "Kind") + "</th><th>" + T("البند", "Item") + "</th><th>" + T("التغيير", "Change") + "</th></tr>", i, r;
      for (i = 0; i < j.rows.length; i++) { r = j.rows[i]; h += "<tr><td>" + r.id + "</td><td>" + esc(r.action) + "</td><td>" + esc(r.node_id) + "</td><td>" + (r.old_value ? esc(r.old_value) + " ← " : "") + esc(r.new_value) + "</td></tr>"; }
      inner(h + "</table></div>");
    });
  }
  function show(sel) {
    var b = box.querySelectorAll("[data-tab]"), i;
    for (i = 0; i < b.length; i++) b[i].setAttribute("aria-selected", String(b[i].getAttribute("data-tab") === tab));
    if (PUB() && tab !== "tree" && tab !== "search") tab = "tree";
    if (tab === "tree") tree(sel); else if (tab === "search") search(); else if (tab === "rules") rules(); else changes();
  }
  box.onclick = function (ev) {
    var t = ev.target;
    while (t && t !== box && !t.getAttribute("data-tab") && !t.getAttribute("data-id") && !t.getAttribute("data-tab-go")) t = t.parentNode;
    if (!t || t === box) return;
    if (t.getAttribute("data-tab")) { tab = t.getAttribute("data-tab"); show(); }
    else if (t.getAttribute("data-tab-go")) { tab = "tree"; show(); }
    else if (t.getAttribute("data-id")) { ev.preventDefault(); tab = "tree"; show(t.getAttribute("data-id")); }
  };
  header(show);
})();
