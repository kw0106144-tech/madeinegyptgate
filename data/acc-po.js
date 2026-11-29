/* data/acc-po.js — «📦 الطلبيات وأوامر الشراء / Orders & purchase orders» in the Control Center (/admin/#pipeline; owner decision
   2026-11-29: «احنا كادارة يجيلنا ايه الطلبيات اللي تمت وحالتها ومدي رضاء المشتري عن المنصة وعملاءها»; worker/src/orders.js, migration
   0017). Loaded by the Control Center page after data/acc.js; registers itself with MIGACC.use() in «التواصل» with the permission
   orders.read (the Worker checks it on every call; the CSV is admin-only).
   API: GET /api/admin/cc/purchase-orders?from=&to=&q=&stage= → {available, stages, labels, total, counts, reached, ratings:{platform,
   supplier, suppliers:[…]}, items, items_total, completed} · GET /api/admin/cc/purchase-orders.csv (same filters).
   Every request's stage: طلب بدون عروض → وصلته عروض → اتوافق (أمر شراء) → تم الشحن → تم التسليم → تم الاستلام → اتقيّم. Every number is
   counted by the server from the data. Arabic first with the English twin (X.T); every server string escaped (X.h). ES5. */
(function () {
  "use strict";
  var W = window;
  function start(X) {
    var T = X.T, h = X.h, API = "/admin/cc/purchase-orders";
    if (!X.ERRS.orders_off) X.ERRS.orders_off = ["الطلبيات محتاجة ملف قاعدة البيانات 0017_orders.sql (GitHub ← Actions ← d1-migrate).", "Orders need the database file 0017_orders.sql (GitHub → Actions → d1-migrate)."];
    var ST = { request: "g", quotes: "p", accepted: "ok", shipped: "ok", delivered: "ok", received: "ok", rated: "ok" };
    function lab(j, s) { var l = j && j.labels && j.labels[s]; return l ? T(l[0], l[1]) : s; }
    function stars(n) { if (!n) return "—"; var s = ""; for (var i = 1; i <= 5; i++) s += i <= n ? "★" : "☆"; return '<span title="' + h(n + "/5") + '" style="color:#C09300;letter-spacing:1px">' + s + "</span>"; }
    function avg(x) { return x && x.avg != null ? '<b class="num">' + h(String(x.avg)) + "</b>/5 <small class=\"mut\">(" + h(X.nf(x.n)) + ")</small>" : '<span class="mut">' + h(T("لسه مفيش تقييمات", "No ratings yet")) + "</span>"; }
    function rowH(j, r) {
      return "<tr><td><code dir=\"ltr\">" + h(r.ref) + "</code><br><small class=\"mut\">" + X.fdh(r.created_at) + "</small></td><td dir=\"auto\">" + h(X.cut ? X.cut(r.about, 80) : r.about) + (r.buyer_company ? '<br><small class="mut" dir="auto">' + h(r.buyer_company) + "</small>" : "") + "</td>"
        + "<td>" + X.tag(lab(j, r.stage), ST[r.stage] || "g") + "</td><td class=\"num\">" + h(X.nf(r.quotes)) + (r.suppliers_quoting ? ' <small class="mut">(' + h(X.nf(r.suppliers_quoting)) + T(" مورّد", " suppliers") + ")</small>" : "") + "</td>"
        + "<td>" + (r.po_no ? '<code dir="ltr">' + h(r.po_no) + "</code><br><small dir=\"auto\">" + h(r.supplier_name) + "</small>" : "—") + "</td><td dir=\"ltr\">" + (r.price ? h(r.price + " " + r.currency) : "—") + "</td>"
        + "<td>" + (r.issued_at ? X.fdh(r.issued_at) : "—") + (r.received_at ? '<br><small class="mut">' + h(T("استلام: ", "Received: ")) + "</small>" + X.fdh(r.received_at) : "") + "</td>"
        + "<td>" + (r.rated_at ? T("المورّد ", "Supplier ") + stars(r.supplier_stars) + "<br>" + T("المنصة ", "Platform ") + stars(r.platform_stars) + (r.platform_comment || r.supplier_comment ? '<br><small dir="auto">' + h([r.supplier_comment, r.platform_comment].filter(Boolean).join(" · ")) + "</small>" : "") : "—") + "</td></tr>";
    }
    function table(j, rows, empty) {
      return '<div class="tbl-s"><table><thead><tr><th>' + h(T("الطلب", "Request")) + "</th><th>" + h(T("الموضوع / المشتري", "Subject / buyer")) + "</th><th>" + h(T("المرحلة", "Stage")) + "</th><th>" + h(T("العروض", "Quotes")) + "</th><th>" + h(T("أمر الشراء / المورّد", "Purchase order / supplier")) + "</th><th>" + h(T("السعر", "Price")) + "</th><th>" + h(T("التواريخ", "Dates")) + "</th><th>" + h(T("التقييم", "Rating")) + "</th></tr></thead><tbody>"
        + (rows.length ? rows.map(function (r) { return rowH(j, r); }).join("") : X.emptyRow(8, empty)) + "</tbody></table></div>";
    }
    function run() {
      var c = X.cur(); c.st.f = c.st.f || { from: "", to: "", q: "", stage: "" };
      var F = c.st.f;
      var path = function (base) { return base + X.qs({ from: F.from, to: F.to, q: F.q, stage: F.stage }); };
      X.head(T("الطلبيات وأوامر الشراء", "Orders & purchase orders"), h(T("كل طلب ومرحلته: العروض (من لوحة تحكم الأعضاء بس) ← الموافقة وأمر الشراء ← الشحن ← التسليم ← الاستلام ← التقييم، ومتوسط رضا المشترين", "Every request and its stage: quotes (from members' dashboards only) → acceptance and purchase order → shipped → delivered → received → rated, and the buyers' average satisfaction")),
        X.btn("poRf", h(T("↻ تحديث", "↻ Refresh")), "l s") + (X.can("orders.read") && /^(owner|admin|manager)$/.test(X.role()) ? X.btn("poCsv", "⬇ CSV", "l s") : ""));
      X.setCt(X.loadingH());
      var paint = function (j) {
        if (!X.alive(c)) return;
        if (!j || j.available === false) { X.setCt(X.cardH("", '<p class="note">' + h(T(X.ERRS.orders_off[0], X.ERRS.orders_off[1])) + "</p>")); return; }
        var tiles = j.stages.map(function (s) { var on = F.stage === s; return '<button type="button" class="btn ' + (on ? "" : "l") + ' s" data-a="poSt" data-v="' + h(s) + '" aria-pressed="' + (on ? "true" : "false") + '" style="display:inline-flex;flex-direction:column;align-items:flex-start;gap:2px;min-width:120px"><b class="num" style="font-size:1.3rem">' + h(X.nf(j.counts[s])) + "</b><small>" + h(lab(j, s)) + '</small><small class="mut">' + h(T("وصلوا للمرحلة دي: ", "reached: ") + X.nf(j.reached[s])) + "</small></button>"; }).join("");
        var filt = '<div class="acts2" style="flex-wrap:wrap;gap:8px;align-items:center"><label>' + h(T("من", "From")) + ' <input type="date" id="poF" data-c="poF" value="' + h(F.from) + '"></label><label>' + h(T("لحد", "To")) + ' <input type="date" id="poT" data-c="poT" value="' + h(F.to) + '"></label>'
          + '<input type="search" id="poQ" value="' + h(F.q) + '" placeholder="' + h(T("رقم طلب، أمر شراء، شركة…", "Request no., PO no., company…")) + '" aria-label="' + h(T("بحث", "Search")) + '">' + X.btn("poGo", h(T("بحث", "Search")), "s") + (F.stage || F.q || F.from || F.to ? X.btn("poClr", h(T("كل الطلبات", "All requests")), "l s") : "") + "</div>";
        var sup = (j.ratings.suppliers || []).length ? '<div class="tbl-s"><table><thead><tr><th>' + h(T("المورّد", "Supplier")) + "</th><th>" + h(T("متوسط التقييم", "Average rating")) + "</th><th>" + h(T("عدد التقييمات", "Ratings")) + "</th></tr></thead><tbody>"
          + j.ratings.suppliers.map(function (s) { return '<tr><td dir="auto">' + h(s.supplier_name) + "</td><td>" + stars(Math.round(s.avg)) + ' <b class="num">' + h(String(s.avg)) + "</b></td><td class=\"num\">" + h(X.nf(s.n)) + "</td></tr>"; }).join("") + "</tbody></table></div>" : '<p class="note">' + h(T("لسه مفيش تقييمات للمورّدين.", "No supplier ratings yet.")) + "</p>";
        X.setCt(X.cardH(T("المراحل", "Stages") + " (" + X.nf(j.total) + ")", '<div class="acts2" style="flex-wrap:wrap;gap:8px">' + tiles + "</div>" + filt)
          + X.cardH(T("رضا المشترين", "Buyer satisfaction"), X.kvH([[T("متوسط تقييم المنصة", "Platform average"), avg(j.ratings.platform), "", 1], [T("متوسط تقييم المورّدين", "Suppliers' average"), avg(j.ratings.supplier), "", 1]]) + sup)
          + X.cardH((F.stage ? lab(j, F.stage) : T("كل الطلبات القابلة للتوريد", "All supply requests")) + " (" + X.nf(j.items_total) + ")", table(j, j.items || [], T("مفيش طلبات في المرحلة دي", "No requests at this stage")) + (j.items_total > (j.items || []).length ? '<p class="note">' + h(T("بيظهر أحدث 300 — الملف CSV فيه الكل.", "The newest 300 are shown — the CSV holds them all.")) + "</p>" : ""))
          + X.cardH(T("الطلبيات اللي تمت (اتستلمت)", "Completed orders (received)") + " (" + X.nf((j.completed || []).length) + ")", table(j, j.completed || [], T("لسه مفيش طلبيات اتستلمت", "No order received yet"))));
      };
      var load = function () { X.GET(path(API)).then(paint, function (e) { if (X.alive(c)) X.setCt(X.errH(e)); }); };
      c.on.poRf = load;
      c.on.poSt = function (b) { var v = b.getAttribute("data-v"); F.stage = F.stage === v ? "" : v; load(); };
      c.on.poGo = function () { var q = document.getElementById("poQ"); F.q = q ? X.trim(q.value) : ""; load(); };
      c.on.poClr = function () { F.stage = ""; F.q = ""; F.from = ""; F.to = ""; load(); };
      c.ch.poF = function (t) { F.from = t.value; load(); };
      c.ch.poT = function (t) { F.to = t.value; load(); };
      c.on.poCsv = function () {
        X.toast(T("جارٍ التجهيز…", "Preparing…"));
        X.GET(path(API + ".csv"), { raw: true, timeout: 120000 }).then(function (j) {
          if (!j || !j.blob) throw X.E("bad_response", "");
          var a = document.createElement("a"), u = URL.createObjectURL(j.blob); a.href = u; a.download = j.name || "purchase-orders-" + X.today() + ".csv"; document.body.appendChild(a); a.click();
          setTimeout(function () { URL.revokeObjectURL(u); if (a.parentNode) a.parentNode.removeChild(a); }, 1000); X.toast(T("تم التصدير ✓", "Exported ✓"));
        }, function (e) { X.toast(X.errText(e), 1); });
      };
      load();
    }
    X.section("pipeline", { ar: "📦 الطلبيات وأوامر الشراء", en: "📦 Orders & purchase orders", group: "التواصل", group_en: "Communication", perm: "orders.read", run: run });
  }
  if (W.MIGACC && W.MIGACC.use) W.MIGACC.use(start);
  else { W.MIGACC_PLUGINS = W.MIGACC_PLUGINS || []; if (W.MIGACC_PLUGINS.push) W.MIGACC_PLUGINS.push(start); }
})();
