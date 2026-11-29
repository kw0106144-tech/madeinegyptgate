/* data/dash-orders.js — «📦 أوامر الشراء» in the member's dashboard (owner decision 2026-11-29; worker/src/orders.js, migration 0017).
   Registers itself with the dashboard's MIGDASH.addTab (dash.part.html), after «طلباتي»:
     - as a SUPPLIER: the purchase orders the platform issued when a buyer accepted his quote (sent from «طلبات واردة لي»), with the
       buttons «🚚 تم الشحن / جاري التسليم» and «📦 تم التسليم» (an optional note reaches the buyer), the printable order and its PDF,
       and the buyer's rating of him once given;
     - as a BUYER: the purchase orders of his own requests, with their status and the link to the request's tracking page (where he
       confirms receipt and rates).
   API: GET /api/me/orders → {as_supplier, as_buyer} · POST /api/me/orders/:po_no/shipped|delivered {note}. 503 orders_off → an honest note.
   The e-mailed link opens dashboard.html#tab=porders&ref=PO-… (that order is opened and highlighted). Arabic first with the English
   twin (T); every server string escaped. ES5, no dependencies. */
(function () {
  "use strict";
  var W = window, M = W.MIGDASH;
  if (!M || !M.addTab) return;
  var T = M.T, esc = M.esc, A = M.api, U = M.ui;
  var S = { d: null, busy: false, focus: (function () { var m = /[#&]ref=(PO-[A-Za-z0-9-]{6,30})/.exec(location.hash || ""); return m ? m[1].toUpperCase() : ""; })() };
  var STEPS = [["issued", "📄", "اتبعت أمر الشراء", "Purchase order issued", "issued_at"], ["shipped", "🚚", "تم الشحن / جاري التسليم", "Shipped / being delivered", "shipped_at"], ["delivered", "📦", "تم التسليم", "Delivered", "delivered_at"], ["received", "✅", "تم الاستلام (المشتري)", "Received (buyer)", "received_at"]];
  var RANK = { issued: 0, shipped: 1, delivered: 2, received: 3 };
  var CSS = ".po-st{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.po-st li{border:1px solid var(--line);border-radius:10px;padding:8px;font-size:.8rem;text-align:center;color:var(--muted);display:flex;flex-direction:column;gap:2px}"
    + ".po-st li.on{border-color:var(--green);background:var(--green-soft);color:var(--green);font-weight:800}.po-pr{font-size:1.2rem;font-weight:900;color:var(--green)}.po-act{background:var(--sunken);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}"
    + ".po-act textarea{font:inherit;width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:10px;padding:8px 10px;min-height:54px;background:var(--surface);color:var(--fg)}.po-stars{color:#C09300;letter-spacing:1px}"
    + "@media (max-width:560px){.po-st{grid-template-columns:1fr 1fr}.po-act .tools .btn{flex:1 1 auto;justify-content:center}}";
  function css() { if (document.getElementById("po-css")) return; var s = document.createElement("style"); s.id = "po-css"; s.textContent = CSS; document.head.appendChild(s); }
  function date(s, wt) { return U && U.date ? U.date(s, wt) : String(s || "").slice(0, 10); }
  function errMsg(e) { var m = e && e.body && e.body.error ? String(e.body.error) : ""; if (m && m.indexOf(" / ") > 0) { var p = m.split(" / "); return W.MIGLANG === "en" ? p.slice(1).join(" / ") : p[0]; } return U && U.errText ? U.errText(e) : m; }
  function stars(n) { var s = ""; for (var i = 1; i <= 5; i++) s += i <= n ? "★" : "☆"; return '<span class="po-stars" aria-label="' + esc(T(n + " من 5", n + " of 5")) + '">' + s + "</span>"; }
  function load() {
    if (S.d && !S.d.err) return Promise.resolve(S.d);
    return A.request("/me/orders").then(function (j) { S.d = { sup: j.as_supplier || [], buy: j.as_buyer || [] }; return S.d; }, function (e) { S.d = { err: e }; return S.d; });
  }
  function kv(rows) { rows = rows.filter(function (r) { return r[1]; }); return rows.length ? '<div class="kv">' + rows.map(function (r) { return "<div><span>" + r[0] + '</span><bdi dir="auto">' + esc(r[1]) + "</bdi></div>"; }).join("") + "</div>" : ""; }
  function card(o, side) {
    var r = RANK[o.status] || 0, t = o.terms || {}, foc = S.focus && S.focus === String(o.po_no).toUpperCase();
    var h = '<details class="inq' + (foc ? " fx" : "") + '" data-po="' + esc(o.po_no) + '"' + (foc || (side === "sup" && r < 2) ? " open" : "") + '><summary><div><b dir="auto">' + esc(o.about || o.po_no) + '</b><span class="sub"><bdi dir="ltr" class="num">' + esc(o.po_no) + "</bdi> · " + esc(date(o.issued_at)) + " · "
      + (side === "sup" ? T("المشتري: ", "Buyer: ") + '<bdi dir="auto">' + esc([o.buyer_name, o.buyer_company].filter(Boolean).join(" — ") || "—") + "</bdi>" : T("المورّد: ", "Supplier: ") + '<bdi dir="auto">' + esc(o.supplier_name) + "</bdi>")
      + '</span></div><span class="mig-st s-ok">' + esc(T(STEPS[r][2], STEPS[r][3])) + '</span></summary><div class="ib">'
      + '<ol class="po-st">' + STEPS.map(function (s, i) { return '<li class="' + (i <= r ? "on" : "") + '"><span aria-hidden="true">' + s[1] + "</span>" + esc(T(s[2], s[3])) + (o[s[4]] ? "<small>" + esc(date(o[s[4]])) + "</small>" : "") + "</li>"; }).join("") + "</ol>"
      + (o.price ? '<div class="po-pr"><bdi dir="ltr">' + esc(o.price) + " " + esc(o.currency || "") + "</bdi></div>" : "")
      + kv([[T("رقم الطلب", "Request"), o.ref], [T("الكمية", "Quantity"), (function (q) { return U && U.unit ? U.unit(q) : q; })([t.quantity, t.unit].filter(Boolean).join(" "))], [T("أقل كمية", "Minimum order"), t.moq], [T("مدة التوريد", "Lead time"), t.lead_time], [T("التسليم", "Delivery"), [t.delivery, t.city, W.MIGLANG === "en" ? t.governorate_en || t.governorate : t.governorate].filter(Boolean).join(" — ")], [T("مطلوب قبل", "Needed by"), t.needed_by]])
      + ((o.items || []).length ? '<div class="kv">' + o.items.map(function (it) { return "<div><span>" + T("بند", "Item") + '</span><bdi dir="auto">' + esc(it.name) + (it.qty ? " × " + esc(it.qty) + (it.unit ? " " + esc(U && U.unit ? U.unit(it.unit) : it.unit) : "") : "") + "</bdi></div>"; }).join("") + "</div>" : "")
      + (o.ship_note ? '<div class="msg" dir="auto">' + T("ملاحظة الشحن: ", "Shipping note: ") + esc(o.ship_note) + "</div>" : "")
      + (o.rating ? '<div class="okbox">' + T("تقييم المشتري", "The buyer's rating") + (side === "sup" ? "" : T(" (تقييمك)", " (yours)")) + ": " + stars(o.rating.supplier_stars) + (o.rating.supplier_comment ? '<div class="msg" dir="auto" style="margin-top:6px">' + esc(o.rating.supplier_comment) + "</div>" : "") + "</div>" : "")
      + '<div class="tools">' + (o.url ? '<a class="btn btn-line btn-sm" href="' + esc(o.url) + '" target="_blank" rel="noopener">📄 ' + T("أمر الشراء (للطباعة)", "Purchase order (printable)") + "</a>" : "") + (o.pdf_url ? '<a class="btn btn-line btn-sm" href="' + esc(o.pdf_url) + '" target="_blank" rel="noopener">PDF</a>' : "")
      + (side === "buy" && o.track ? '<a class="btn btn-green btn-sm" href="' + esc(o.track) + '">' + (o.status === "received" ? (o.rated ? T("صفحة الطلب", "Request page") : "⭐ " + T("قيّم الطلبية", "Rate the order")) : "📦 " + T("تابع وأكّد الاستلام", "Follow and confirm receipt")) + "</a>" : "") + "</div>";
    if (side === "sup" && r < 2) h += '<div class="po-act"><label class="f full">' + T("ملاحظة للمشتري (اختياري — شركة الشحن، ميعاد الوصول…)", "Note to the buyer (optional — carrier, expected arrival…)") + '<textarea maxlength="300" dir="auto" data-po-note></textarea><small>' + T("بتوصل للمشتري مع التحديث. ماتكتبش أرقام تليفونات شخصية.", "It reaches the buyer with the update. Don't write personal phone numbers.") + "</small></label>"
      + '<p class="er erbox" role="alert" hidden></p><div class="tools">' + (r < 1 ? '<button type="button" class="btn btn-line btn-sm" data-po-go="shipped" data-no="' + esc(o.po_no) + '">🚚 ' + T("تم الشحن / جاري التسليم", "Shipped / being delivered") + "</button>" : "")
      + '<button type="button" class="btn btn-green btn-sm" data-po-go="delivered" data-no="' + esc(o.po_no) + '">📦 ' + T("تم التسليم", "Delivered") + "</button></div></div>";
    else if (side === "sup" && r === 2) h += '<p class="note">' + T("مستنيين المشتري يأكّد الاستلام ويقيّم — بيوصله تذكير واحد تلقائي بعد 3 أيام.", "Waiting for the buyer to confirm receipt and rate — one automatic reminder reaches them after 3 days.") + "</p>";
    return h + "</div></details>";
  }
  function view() {
    css();
    var d = S.d, me = M.me() || {};
    var head = '<div class="ph"><div><span class="chip chip-gold">' + T("حسابي", "My account") + "</span><h1>" + T("أوامر الشراء", "Purchase orders") + "</h1><p>" + T("لما مشتري يوافق على عرض سعر اتبعت من لوحة التحكم، المنصة بتصدر أمر شراء للطرفين. المورّد بيحدّث الشحن والتسليم من هنا، والمشتري بيأكّد الاستلام ويقيّم من صفحة الطلب.", "When a buyer accepts a quote sent from the dashboard, the platform issues a purchase order to both parties. The supplier updates shipping and delivery here; the buyer confirms receipt and rates on the request page.") + "</p></div></div>";
    if (!d) return head + '<div class="dcard"><p class="note">⏳ ' + T("جارٍ التحميل…", "Loading…") + "</p></div>";
    if (d.err) return head + (d.err.code === "orders_off" ? '<div class="empty">' + T("أوامر الشراء لسه مش متفعّلة على المنصة.", "Purchase orders are not enabled on the platform yet.") + "</div>" : '<div class="erbox" role="alert">' + esc(errMsg(d.err)) + "</div>");
    var fac = M.lv() >= 1;
    return head
      + (fac || d.sup.length ? '<div class="dcard"><h2>🏭 ' + T("أوامر شراء وصلتني (كمورّد)", "Purchase orders I received (as supplier)") + "</h2>" + (d.sup.length ? '<div class="ilist">' + d.sup.map(function (o) { return card(o, "sup"); }).join("") + "</div>" : '<div class="empty">' + T("لسه مفيش أوامر شراء. لما مشتري يوافق على عرض بعته من «طلبات واردة لي» هيظهر هنا وهيوصلك على الإيميل.", "No purchase orders yet. When a buyer accepts a quote you sent from «Requests routed to me» it appears here and reaches you by e-mail.") + (fac ? '<a class="btn btn-line btn-sm" href="#incoming">' + T("طلبات واردة لي", "Requests routed to me") + "</a>" : "") + "</div>") + "</div>" : "")
      + '<div class="dcard"><h2>🛒 ' + T("أوامر شراء طلباتي (كمشتري)", "Purchase orders of my requests (as buyer)") + "</h2>" + (d.buy.length ? '<div class="ilist">' + d.buy.map(function (o) { return card(o, "buy"); }).join("") + "</div>" : '<div class="empty">' + T("مفيش أوامر شراء على طلباتك لسه. لما توافق على عرض سعر من صفحة طلبك هيظهر هنا.", "No purchase orders on your requests yet. When you accept a quote on your request's page it appears here.") + (me.email ? '<a class="btn btn-line btn-sm" href="#inquiries">' + T("طلباتي", "My requests") + "</a>" : "") + "</div>") + "</div>";
  }
  function done(panel) {
    if (!S.focus || !S.d || S.d.err) return;
    var el = panel && panel.querySelector('details[data-po="' + S.focus.replace(/"/g, "") + '"]'); S.focus = "";
    if (el) { el.open = true; setTimeout(function () { try { el.scrollIntoView({ block: "start", behavior: "smooth" }); } catch (x) { el.scrollIntoView(); } }, 80); }
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-po-go]"); if (!b || S.busy) return;
    var step = b.getAttribute("data-po-go"), no = b.getAttribute("data-no"), box = b.closest(".po-act"), note = box ? (box.querySelector("[data-po-note]") || { value: "" }).value.replace(/^\s+|\s+$/g, "") : "";
    if (!W.confirm(step === "shipped" ? T("تأكيد: الطلبية اتشحنت وفي الطريق للمشتري؟", "Confirm: the order has shipped and is on its way to the buyer?") : T("تأكيد: الطلبية اتسلّمت للمشتري؟", "Confirm: the order was delivered to the buyer?"))) return;
    S.busy = true; b.disabled = true;
    A.request("/me/orders/" + encodeURIComponent(no) + "/" + step, { method: "POST", body: { note: note } }).then(function (j) {
      if (!j || j.ok !== true) throw { code: "bad_response" };
      S.busy = false; S.d = null; S.focus = String(no).toUpperCase();
      if (U && U.toast) U.toast(j.already ? T("اتسجّل قبل كده.", "Already recorded.") : j.buyer_notified ? T("✓ اتسجّل ووصل للمشتري تلقائي.", "✓ Recorded; the buyer was told automatically.") : T("✓ اتسجّل وظاهر للمشتري في صفحة طلبه.", "✓ Recorded and shown on the buyer's request page."));
      load().then(function () { M.render(); });
    }, function (x) { S.busy = false; b.disabled = false; var er = box && box.querySelector(".er"); if (er) { er.hidden = false; er.textContent = errMsg(x); } });
  });
  M.addTab({ key: "porders", icon: "📦", ar: "أوامر الشراء", en: "Purchase orders", level: 0, after: "inquiries", view: view, need: [load], done: done, legacy: ["po", "purchase-orders"] });
})();
