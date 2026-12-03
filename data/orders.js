/* data/orders.js — «الطلبيات» on the tracking page (track.html) and wherever a buyer opens his request (owner decision 2026-11-29;
   worker/src/orders.js, migration 0017). window.MIGORDERS.mount(el, {ref, t}) draws, from the server's answer only:
     - the quotes of the request (each sent by a REGISTERED member from his dashboard): «✅ موافقة على العرض» / «✋ رفض»;
     - the purchase order once a quote is accepted (PO-<ref>-<n>, its printable page and PDF), the steps «اتبعت أمر الشراء → تم الشحن /
       جاري التسليم → تم التسليم → تم الاستلام», the buyer's «📦 تم الاستلام» button and then the ratings (the supplier and the platform,
       1–5 + a comment).
   API: GET /api/inquiries/:ref/orders?t= · POST …/quotes/:id/accept|decline · POST …/received · POST …/rate (t = the signed token of the
   tracking link, or the buyer's own sign-in through MIGAPI). Without the 0017 tables (503 orders_off) nothing is drawn. Nothing here is
   invented: prices and names are the server's. Arabic first with the English twin (T); every server string escaped. ES5. */
(function () {
  "use strict";
  var W = window;
  function T(a, e) { return W.MIGLANG === "en" ? e : a; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function A() { return W.MIGAPI; }
  /* a unit of the RFQ form in the page language (MIGAPI.ui.unit: «500 قطعة» → "500 piece" on an English page) */
  function un(v) { var U = A() && A().ui; return U && U.unit ? U.unit(v) : v; }
  function date(s, wt) { var U = A() && A().ui; return U && U.date ? U.date(s, wt) : String(s || "").slice(0, 10); }
  /* the server's bilingual message «عربي / English» → the page language; else the shared error text */
  function errMsg(e) {
    var m = e && e.body && e.body.error ? String(e.body.error) : "";
    if (m && m.indexOf(" / ") > 0) { var p = m.split(" / "); return W.MIGLANG === "en" ? p.slice(1).join(" / ") : p[0]; }
    var U = A() && A().ui; return U && U.errText ? U.errText(e) : (m || T("حصلت مشكلة، جرّب تاني.", "Something went wrong, try again."));
  }
  var CSS = ".mo{display:flex;flex-direction:column;gap:12px;margin-top:14px}.mo h3{font-size:1.05rem;font-weight:800;margin:4px 0 0}.mo .mo-q{border:1px solid var(--line,#ddd);border-radius:14px;padding:12px 14px;background:var(--surface,#fff);display:flex;flex-direction:column;gap:8px}"
    + ".mo .mo-q.on{border-color:var(--green,#0b5d3b);box-shadow:0 0 0 3px var(--green-soft,#e3f2ea)}.mo .mo-h{display:flex;flex-wrap:wrap;gap:6px 12px;justify-content:space-between;align-items:center}.mo .mo-h b{font-size:.98rem;overflow-wrap:anywhere}"
    + ".mo .mo-p{font-size:1.25rem;font-weight:900;color:var(--green,#0b5d3b)}.mo .mo-kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:6px;font-size:.86rem}.mo .mo-kv div{background:var(--sunken,#f5f5f5);border-radius:10px;padding:6px 10px;overflow-wrap:anywhere}"
    + ".mo .mo-kv span{display:block;color:var(--muted,#666);font-size:.74rem}.mo .mo-n{white-space:pre-line;background:var(--sunken,#f5f5f5);border-radius:10px;padding:8px 10px;font-size:.9rem;overflow-wrap:anywhere}"
    + ".mo .mo-b{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.mo .mo-t{display:inline-block;border-radius:99px;padding:1px 10px;font-size:.78rem;font-weight:800;background:var(--sunken,#eee);color:var(--muted,#555)}"
    + ".mo .mo-t.ok{background:#E3F7EA;color:#0B6B35}.mo .mo-t.w{background:#FFF4D6;color:#7A5A00}.mo .mo-t.x{background:#FDECEC;color:#B42318}.mo .mo-box{background:var(--sunken,#f5f5f5);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}"
    + ".mo textarea{font:inherit;width:100%;box-sizing:border-box;border:1px solid var(--line,#ddd);border-radius:10px;padding:8px 10px;min-height:60px;background:var(--surface,#fff);color:var(--fg,#222)}"
    + ".mo .mo-er{color:#B42318;font-weight:700;font-size:.88rem}.mo .mo-ok{color:#0B6B35;font-weight:700;font-size:.88rem}.mo .mo-steps{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,1fr);gap:6px}"
    + ".mo .mo-steps li{border:1px solid var(--line,#ddd);border-radius:10px;padding:8px;font-size:.8rem;text-align:center;color:var(--muted,#666);display:flex;flex-direction:column;gap:2px}.mo .mo-steps li.on{border-color:var(--green,#0b5d3b);background:var(--green-soft,#e3f2ea);color:var(--green,#0b5d3b);font-weight:800}"
    + ".mo .mo-stars{display:flex;gap:4px;flex-wrap:wrap;direction:ltr}.mo .mo-stars label{cursor:pointer;font-size:1.6rem;line-height:1;color:#c9c9c9;padding:2px}.mo .mo-stars input{position:absolute;opacity:0;width:1px;height:1px}"
    + ".mo .mo-stars label.on{color:#C09300}.mo .mo-stars input:focus-visible+span{outline:2px solid var(--green,#0b5d3b);border-radius:4px}.mo .mo-rf{display:flex;flex-direction:column;gap:6px;font-weight:700;font-size:.9rem}"
    + "@media (max-width:560px){.mo .mo-steps{grid-template-columns:1fr 1fr}.mo .mo-b .btn{flex:1 1 auto;justify-content:center;text-align:center}}";
  function css() { if (document.getElementById("mo-css")) return; var s = document.createElement("style"); s.id = "mo-css"; s.textContent = CSS; document.head.appendChild(s); }

  var STEPS = [["issued", "📄", "اتبعت أمر الشراء", "Purchase order issued", "issued_at"], ["shipped", "🚚", "تم الشحن / جاري التسليم", "Shipped / being delivered", "shipped_at"], ["delivered", "📦", "تم التسليم", "Delivered", "delivered_at"], ["received", "✅", "تم الاستلام", "Received", "received_at"]];
  var RANK = { issued: 0, shipped: 1, delivered: 2, received: 3 };
  function kv(rows) { rows = rows.filter(function (r) { return r[1]; }); return rows.length ? '<div class="mo-kv">' + rows.map(function (r) { return "<div><span>" + r[0] + '</span><bdi dir="auto">' + esc(r[1]) + "</bdi></div>"; }).join("") + "</div>" : ""; }
  function stars(n) { var s = ""; for (var i = 1; i <= 5; i++) s += i <= n ? "★" : "☆"; return '<span aria-label="' + esc(T(n + " من 5", n + " of 5")) + '">' + s + "</span>"; }
  function quoteCard(q, st) {
    var tag = q.decision === "accepted" ? '<span class="mo-t ok">' + T("✓ وافقت عليه", "✓ Accepted") + "</span>" : q.decision === "declined" ? '<span class="mo-t x">' + T("رفضته", "Declined") + "</span>" : q.expired ? '<span class="mo-t w">' + T("صلاحيته انتهت", "Validity passed") + "</span>" : "";
    var h = '<div class="mo-q' + (q.decision === "accepted" ? " on" : "") + '" data-q="' + esc(q.id) + '"><div class="mo-h"><div><b dir="auto">' + esc(q.from) + '</b><br><small class="muted">' + T("عضو مسجّل على المنصة", "Registered member") + " · " + esc(date(q.created_at, true)) + "</small></div>" + tag + "</div>"
      + (q.price ? '<div class="mo-p"><bdi dir="ltr">' + esc(q.price) + " " + esc(q.currency || "") + "</bdi></div>" : "")
      + kv([[T("أقل كمية", "Minimum order"), q.moq], [T("مدة التوريد", "Lead time"), q.lead_time], [T("العرض ساري لحد", "Valid until"), q.validity && /^\d{4}-\d{2}-\d{2}$/.test(q.validity) ? date(q.validity) : q.validity]])
      + (q.note ? '<div class="mo-n" dir="auto">' + esc(q.note) + "</div>" : "")
      + (q.decision === "declined" && q.decline_reason ? '<small class="muted">' + T("سببك: ", "Your reason: ") + esc(q.decline_reason) + "</small>" : "");
    if (q.can_accept) h += '<div class="mo-b"><button type="button" class="btn btn-green btn-sm" data-mo="acc" data-id="' + esc(q.id) + '">✅ ' + T("موافقة على العرض", "Accept this quote") + '</button><button type="button" class="btn btn-line btn-sm" data-mo="dec" data-id="' + esc(q.id) + '">✋ ' + T("رفض", "Decline") + "</button></div>";
    return h + '<p class="mo-er" role="alert" hidden></p></div>';
  }
  function orderCard(o) {
    var r = RANK[o.status] || 0, t = o.terms || {};
    var h = '<div class="mo-q on"><div class="mo-h"><div><b>' + T("أمر الشراء ", "Purchase order ") + '<bdi dir="ltr">' + esc(o.po_no) + '</bdi></b><br><small class="muted">' + esc(date(o.issued_at, true)) + " · " + T("المورّد: ", "Supplier: ") + '<bdi dir="auto">' + esc(o.supplier_name) + "</bdi></small></div>"
      + '<span class="mo-t ok">' + esc(T(STEPS[r][2], STEPS[r][3])) + "</span></div>"
      + '<ol class="mo-steps">' + STEPS.map(function (s, i) { return '<li class="' + (i <= r ? "on" : "") + '"><span aria-hidden="true">' + s[1] + "</span>" + esc(T(s[2], s[3])) + (o[s[4]] ? "<small>" + esc(date(o[s[4]])) + "</small>" : "") + "</li>"; }).join("") + "</ol>"
      + (o.price ? '<div class="mo-p"><bdi dir="ltr">' + esc(o.price) + " " + esc(o.currency || "") + "</bdi></div>" : "")
      + kv([[T("الموضوع", "Subject"), o.about], [T("الكمية", "Quantity"), un([t.quantity, t.unit].filter(Boolean).join(" "))], [T("مدة التوريد", "Lead time"), t.lead_time], [T("التسليم", "Delivery"), [t.delivery, t.city, W.MIGLANG === "en" ? t.governorate_en || t.governorate : t.governorate].filter(Boolean).join(" — ")]])
      + (o.ship_note ? '<div class="mo-n" dir="auto">' + T("ملاحظة المورّد: ", "Supplier's note: ") + esc(o.ship_note) + "</div>" : "")
      + '<div class="mo-b">' + (o.url ? '<a class="btn btn-line btn-sm" href="' + esc(o.url) + '" target="_blank" rel="noopener">📄 ' + T("أمر الشراء (للطباعة)", "Purchase order (printable)") + "</a>" : "") + (o.pdf_url ? '<a class="btn btn-line btn-sm" href="' + esc(o.pdf_url) + '" target="_blank" rel="noopener">PDF</a>' : "") + "</div>";
    if (o.status !== "received") h += '<div class="mo-box"><b>' + T("الطلبية وصلتك؟", "Did the order reach you?") + "</b><small class=\"muted\">" + T("لما تستلم الطلبية كاملة اضغط «تم الاستلام»، وبعدها قيّم المورّد والمنصة.", "Once you have received the whole order press «Received», then rate the supplier and the platform.") + '</small><div class="mo-b"><button type="button" class="btn btn-green btn-sm" data-mo="rcv">📦 ' + T("تم الاستلام", "Received") + "</button></div></div>";
    else if (!o.rated) h += rateForm();
    else if (o.rating) h += '<div class="mo-box"><b>' + T("تقييمك — شكراً!", "Your rating — thank you!") + "</b><div>" + T("المورّد: ", "Supplier: ") + stars(o.rating.supplier_stars) + (o.rating.supplier_comment ? ' <small dir="auto">' + esc(o.rating.supplier_comment) + "</small>" : "") + "</div>"
      + (o.rating.platform_stars ? "<div>" + T("المنصة: ", "Platform: ") + stars(o.rating.platform_stars) + (o.rating.platform_comment ? ' <small dir="auto">' + esc(o.rating.platform_comment) + "</small>" : "") + "</div>" : "") + "</div>";
    return h + '<p class="mo-er" role="alert" hidden></p></div>';
  }
  function starIn(name, label) {
    var s = '<fieldset class="mo-rf" style="border:0;padding:0;margin:0"><legend>' + label + '</legend><div class="mo-stars" role="radiogroup">';
    for (var i = 1; i <= 5; i++) s += '<label title="' + esc(T(i + " من 5", i + " of 5")) + '"><input type="radio" name="' + name + '" value="' + i + '" aria-label="' + esc(T(i + " من 5", i + " of 5")) + '"><span aria-hidden="true">★</span></label>';
    return s + "</div></fieldset>";
  }
  function rateForm() {
    return '<form class="mo-box" data-mo-rate novalidate><b>' + T("قيّم الطلبية", "Rate the order") + "</b>"
      + starIn("ss", T("المورّد", "The supplier")) + '<label class="mo-rf">' + T("تعليق على المورّد (اختياري)", "Comment on the supplier (optional)") + '<textarea name="sc" maxlength="1000" dir="auto"></textarea></label>'
      + starIn("ps", T("منصة صنع في مصر", "Made in Egypt Gate")) + '<label class="mo-rf">' + T("تعليق على المنصة (اختياري)", "Comment on the platform (optional)") + '<textarea name="pc" maxlength="1000" dir="auto"></textarea></label>'
      + '<small class="muted">' + T("تقييمك للمورّد بيوصل للمورّد ولإدارة المنصة، وتقييمك للمنصة لإدارة المنصة بس. ماتكتبش أرقام تليفونات أو إيميلات.", "Your rating of the supplier reaches the supplier and the platform team; your rating of the platform reaches the platform team only. No phone numbers or e-mail addresses.") + "</small>"
      + '<p class="mo-er" role="alert" hidden></p><div class="mo-b"><button type="submit" class="btn btn-green btn-sm">⭐ ' + T("ابعت التقييم", "Send the rating") + "</button></div></form>";
  }
  function view(j) {
    var qs = j.quotes || [], latest = qs.filter(function (q) { return q.latest || q.decision === "accepted"; }), older = qs.filter(function (q) { return !q.latest && q.decision !== "accepted"; });
    var h = '<div class="mo" translate="no">';
    if (j.order) h += "<h3>📦 " + T("الطلبية", "The order") + "</h3>" + orderCard(j.order);
    if (latest.length) {
      h += "<h3>💰 " + T("عروض الأسعار على طلبك", "Quotes on your request") + " (" + latest.length + ")</h3>";
      if (j.can_accept) h += '<p class="note2" style="margin:0">' + T("العروض دي جاية من مصانع وشركات مسجّلة على المنصة، من لوحة التحكم بتاعتهم. وافق على العرض المناسب والمنصة هتبعت أمر شراء للمورّد ولك على الإيميل — تقدر توافق على عرض واحد بس للطلب.", "These quotes come from factories and companies registered on the platform, sent from their dashboard. Accept the one that suits you and the platform sends a purchase order to the supplier and to you by e-mail — one quote per request.") + "</p>";
      h += latest.map(function (q) { return quoteCard(q); }).join("");
      if (older.length) h += "<details><summary>" + T("نسخ أقدم من العروض (المورّد بعت بعدها عرض معدّل)", "Older versions (the supplier later sent a revised quote)") + " (" + older.length + ")</summary>" + older.map(function (q) { return quoteCard(q); }).join("") + "</details>";
    } else if (!j.order) h += '<p class="note2" style="margin:0">💰 ' + T("لسه مفيش عروض أسعار على طلبك. أول ما مصنع مسجّل يبعت عرض من لوحة التحكم بتاعته هيظهر هنا وهيوصلك على الإيميل، وتقدر توافق عليه من هنا.", "No quotes on your request yet. As soon as a registered factory sends one from its dashboard it appears here and reaches you by e-mail, and you can accept it here.") + "</p>";
    /* owner 2026-11-29: the buyer sees the quote and the product only (no supplier contact before a purchase order); his next step is the registration */
    if (qs.length) h += '<p class="note2" style="margin:0">' + esc(T("للتعامل المباشر مع المورّدين والحصول على عروض أكتر ومتابعة المناقصات، يرجى التسجيل في المنصة.", "For direct dealing with suppliers, more quotes and following tenders, please register on the platform.")) + ' <a href="register.html"><b>' + esc(T("صفحة التسجيل ←", "The registration page →")) + "</b></a></p>";
    return h + "</div>";
  }
  function mount(el, o) {
    if (!el || !o || !o.ref || !A()) return;
    css();
    var st = { ref: String(o.ref).toUpperCase(), t: o.t || "", j: null, busy: false };
    var path = function (p) { return "/inquiries/" + encodeURIComponent(st.ref) + p; };
    var q = function () { return st.t ? "?t=" + encodeURIComponent(st.t) : ""; };
    function post(p, body) { body = body || {}; if (st.t) body.t = st.t; return A().request(path(p), { method: "POST", body: body, auth: !!(A().token && A().token()) }); }
    function load() {
      return A().request(path("/orders") + q(), { auth: !!(A().token && A().token()) }).then(function (j) { st.j = j; el.innerHTML = view(j); el.hidden = false; }, function (e) { if (e && (e.code === "orders_off" || e.code === "not_found" || e.code === "offline")) { el.innerHTML = ""; el.hidden = true; return; } el.innerHTML = '<p class="mo-er" role="alert">' + esc(errMsg(e)) + "</p>"; });
    }
    function fail(node, e) { st.busy = false; var b = node && node.querySelector(".mo-er"); if (b) { b.hidden = false; b.textContent = errMsg(e); } [].forEach.call(el.querySelectorAll("button"), function (x) { x.disabled = false; }); }
    function toast(m) { var U = A().ui; if (U && U.toast) U.toast(m); }
    /* after a step: the page draws itself again when it asked to (track.html: the timeline + this panel), else this panel alone */
    function after(m) { st.busy = false; toast(m); if (typeof o.changed === "function") { try { o.changed(); return; } catch (x) {} } return load(); }
    el.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-mo]"); if (!b || st.busy) return;
      var k = b.getAttribute("data-mo"), id = b.getAttribute("data-id"), card = b.closest(".mo-q") || b.closest(".mo-box");
      var qq = null; (st.j && st.j.quotes || []).forEach(function (x) { if (String(x.id) === String(id)) qq = x; });
      if (k === "acc") {
        if (!W.confirm(T("هتوافق على عرض «" + (qq ? qq.from : "") + "»" + (qq && qq.price ? " بسعر " + qq.price + " " + (qq.currency || "") : "") + "؟\nالمنصة هتبعت أمر شراء للمورّد ولك على الإيميل، ومش هتقدر توافق على عرض تاني على نفس الطلب.", "Accept the quote of «" + (qq ? qq.from : "") + "»" + (qq && qq.price ? " at " + qq.price + " " + (qq.currency || "") : "") + "?\nThe platform sends a purchase order to the supplier and to you by e-mail; you cannot accept another quote on this request."))) return;
        st.busy = true; b.disabled = true;
        post("/quotes/" + encodeURIComponent(id) + "/accept").then(function (j) { if (!j || j.ok !== true) throw { code: "bad_response" }; return after(T("✓ اتبعت أمر الشراء ", "✓ Purchase order ") + (j.order ? j.order.po_no : "") + T(" للمورّد ولك على الإيميل.", " was sent to the supplier and to you by e-mail.")); }, function (x) { fail(card, x); });
        return;
      }
      if (k === "dec") {
        if (card.querySelector(".mo-dec")) { card.querySelector(".mo-dec textarea").focus(); return; }
        card.insertAdjacentHTML("beforeend", '<div class="mo-box mo-dec"><label class="mo-rf">' + T("سبب الرفض (اختياري — بيوصل للمورّد، وممكن يبعتلك عرض معدّل)", "Reason (optional — it reaches the supplier, who may send a revised quote)") + '<textarea maxlength="300" dir="auto"></textarea></label><div class="mo-b"><button type="button" class="btn btn-line btn-sm" data-mo="dec-go" data-id="' + esc(id) + '" style="color:#B42318;border-color:#F3C9C9">✋ ' + T("تأكيد الرفض", "Confirm the decline") + '</button><button type="button" class="btn btn-line btn-sm" data-mo="dec-x">' + T("رجوع", "Back") + "</button></div></div>");
        card.querySelector(".mo-dec textarea").focus(); return;
      }
      if (k === "dec-x") { var bx = b.closest(".mo-dec"); if (bx) bx.parentNode.removeChild(bx); return; }
      if (k === "dec-go") {
        var why = (card.querySelector(".mo-dec textarea") || { value: "" }).value.replace(/^\s+|\s+$/g, ""); st.busy = true; b.disabled = true;
        post("/quotes/" + encodeURIComponent(id) + "/decline", { reason: why }).then(function (j) { if (!j || j.ok !== true) throw { code: "bad_response" }; return after(T("اتسجّل رفضك ووصل للمورّد.", "Your decline was recorded and the supplier was told.")); }, function (x) { fail(b.closest(".mo-q"), x); });
        return;
      }
      if (k === "rcv") {
        if (!W.confirm(T("تأكيد: الطلبية وصلتك كاملة؟", "Confirm: did the whole order reach you?"))) return;
        st.busy = true; b.disabled = true;
        post("/received").then(function (j) { if (!j || j.ok !== true) throw { code: "bad_response" }; return after(T("✓ اتسجّل الاستلام — قيّم المورّد والمنصة تحت.", "✓ Receipt recorded — rate the supplier and the platform below.")); }, function (x) { fail(b.closest(".mo-q"), x); });
      }
    });
    el.addEventListener("change", function (e) {
      var r = e.target; if (!r || r.type !== "radio") return;
      var g = r.closest(".mo-stars"); if (!g) return;
      [].forEach.call(g.querySelectorAll("label"), function (l) { var i = l.querySelector("input"); l.className = +i.value <= +r.value ? "on" : ""; });
    });
    el.addEventListener("submit", function (e) {
      var f = e.target; if (!f.hasAttribute || !f.hasAttribute("data-mo-rate")) return;
      e.preventDefault(); if (st.busy) return;
      var pick = function (n) { var x = f.querySelector('input[name="' + n + '"]:checked'); return x ? +x.value : 0; }, ss = pick("ss"), ps = pick("ps"), er = f.querySelector(".mo-er");
      if (!ss || !ps) { er.hidden = false; er.textContent = T("اختار عدد النجوم للمورّد وللمنصة (من 1 لـ 5).", "Choose the stars for the supplier and for the platform (1 to 5)."); return; }
      var btn = f.querySelector("button[type=submit]"); st.busy = true; btn.disabled = true;
      post("/rate", { supplier_stars: ss, platform_stars: ps, supplier_comment: f.elements.sc.value, platform_comment: f.elements.pc.value }).then(function (j) { if (!j || j.ok !== true) throw { code: "bad_response" }; return after(T("شكراً على تقييمك ⭐", "Thank you for your rating ⭐")); }, function (x) { fail(f, x); });
    });
    return load();
  }
  W.MIGORDERS = { mount: mount, v: 1 };
})();
