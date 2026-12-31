/* data/acc-partners.js — «شراكات صناعية / Industrial partnerships» in the Control Center (/admin/#partners; owner 2026-12-31; migration 0023).
   Loaded by the Control Center page after data/acc.js; registers itself with MIGACC.use() in «المحتوى» with the permission content.publish
   (the Worker checks it on every call). API (worker/src/partners.js, acc.js): GET /api/admin/cc/partners?status= ·
   POST /api/admin/cc/partners/:id {status: live | rejected | closed, note}. Every member post waits here until the team publishes it;
   a rejection needs its reason (the member sees it). The company's name and e-mail are shown to the team only: the board never shows them.
   Introductions after an accepted request arrive by e-mail to the team (template team_needs_alert). Arabic first with the English twin
   (X.T), every server string escaped (X.h). ES5, no dependencies. */
(function () {
  "use strict";
  var W = window;
  function start(X) {
    var T = X.T, h = X.h, trim = X.trim;
    var API = "/admin/cc/partners";
    var MORE = { partners_off: ["الشراكات الصناعية محتاجة ملف قاعدة البيانات 0023_partners.sql (GitHub ← Actions ← d1-migrate).", "Industrial partnerships need the database file 0023_partners.sql (GitHub → Actions → d1-migrate)."],
      expired: ["الإعلان ده انتهى ميعاده: مايتنشرش.", "This post has expired: it cannot go live."] };
    Object.keys(MORE).forEach(function (k) { if (!X.ERRS[k]) X.ERRS[k] = MORE[k]; });
    var KIND = { tender_alliance: ["تحالف لدخول مناقصة", "Tender alliance"], capacity_offer: ["طاقة إنتاجية متاحة", "Capacity available"], capacity_need: ["مطلوب طاقة إنتاجية", "Capacity needed"],
      export_agent: ["وكيل أو موزّع للتصدير", "Export agent / distributor"], expansion: ["شريك توسعة", "Expansion partner"] };
    var STATUS = { pending: ["مستني المراجعة", "Waiting for review", "p"], live: ["منشور", "Live", "ok"], rejected: ["مرفوض", "Rejected", "x"], closed: ["مقفول", "Closed", "g"] };
    function L(p) { return p ? T(p[0], p[1]) : ""; }
    function rowH(r) {
      var s = STATUS[r.status] || [r.status, r.status, "g"], m = r.member || {}, acts = "";
      if (r.status === "pending" && !r.expired) acts += X.btn("ptLive", h(T("✓ انشر", "✓ Publish")), "s", ' data-id="' + h(r.id) + '"');
      if (r.status === "pending") acts += X.btn("ptNo", h(T("✕ ارفض", "✕ Reject")), "l s", ' data-id="' + h(r.id) + '"');
      if (r.status === "live") acts += X.btn("ptClose", h(T("اقفل", "Close")), "l s", ' data-id="' + h(r.id) + '"');
      var txt = '<b dir="auto">' + h(r.title) + '</b><br><small dir="auto">' + h(r.body) + "</small>"
        + (r.needs ? '<br><small dir="auto"><b>' + h(T("محتاج: ", "Needs: ")) + "</b>" + h(r.needs) + "</small>" : "")
        + (r.offers ? '<br><small dir="auto"><b>' + h(T("بيقدّم: ", "Brings: ")) + "</b>" + h(r.offers) + "</small>" : "")
        + (r.tender_ref ? '<br><small><a href="' + h(r.tender_ref) + '" target="_blank" rel="noopener" dir="ltr">' + h(r.tender_ref) + "</a></small>" : "");
      return "<tr><td><code dir=\"ltr\">" + h(r.id) + "</code><br><small>" + h(L(KIND[r.kind]) || r.kind) + "</small></td><td>" + txt + "</td><td><b dir=\"auto\">" + h(m.company || "—") + '</b><br><small dir="ltr">' + h(m.email || "") + "</small>"
        + (m.plan ? "<br><small>" + h(m.plan) + "</small>" : "") + "</td><td>" + h([r.sector, r.gov].filter(Boolean).join(" · ") || "—") + "</td><td>" + X.fdh(r.created_at, true)
        + '<br><small class="' + (r.expired ? "bad" : "mut") + '">' + h(r.expired ? T("انتهى", "Expired") : T("لحد: ", "Until: ")) + (r.expired ? "" : X.fdh(r.expires_at)) + "</small></td><td>"
        + X.tag(L(s), s[2]) + (r.review_note ? '<br><small dir="auto">' + h(r.review_note) + "</small>" : "") + "<br><small>" + h(T("طلبات: ", "Requests: ") + r.requests + " · " + T("مقبولة: ", "accepted: ") + r.accepted) + '</small></td><td class="acts2">' + acts + "</td></tr>";
    }
    function run(arg) {
      var c = X.cur(); c.st.f = arg === "all" ? "" : "pending";
      X.head(T("شراكات صناعية", "Industrial partnerships"), h(T("كل إعلان شراكة بيستنى هنا لحد ما الفريق ينشره. ماينزلش إعلان فيه وعد بأرباح أو بيانات تواصل. لما صاحب الإعلان يقبل طلب، بيوصلكم إيميل تعرّفوا الطرفين ببعض.", "Every partnership post waits here until the team publishes it. Nothing with promised profits or contact details goes live. When a poster accepts a request, you get an e-mail to introduce the two sides.")),
        X.btn("ptAll", h(c.st.f ? T("كل الإعلانات", "All posts") : T("المستنية بس", "Waiting only")), "l s") + X.btn("ptRf", h(T("↻ تحديث", "↻ Refresh")), "l s"));
      X.setCt(X.loadingH());
      var paint = function (j) {
        if (!X.alive(c)) return;
        var it = j && j.items ? j.items : [];
        if (j && j.available === false) { X.setCt(X.cardH("", '<p class="note">' + h(L(MORE.partners_off)) + "</p>")); return; }
        X.setCt(X.cardH("", '<div class="tbl-s"><table><thead><tr><th>' + h(T("الرقم والنوع", "No. & kind")) + "</th><th>" + h(T("الإعلان", "Post")) + "</th><th>" + h(T("الشركة (للفريق بس)", "Company (team only)")) + "</th><th>" + h(T("القطاع والمحافظة", "Sector & governorate")) + "</th><th>" + h(T("التاريخ", "Date")) + "</th><th>" + h(T("الحالة", "Status")) + "</th><th></th></tr></thead><tbody>"
          + (it.length ? it.map(rowH).join("") : X.emptyRow(7, T("مفيش إعلانات", "No posts"))) + "</tbody></table></div>"));
      };
      var load = function () { X.GET(API + (c.st.f ? "?status=" + c.st.f : "")).then(paint, function (e) { if (X.alive(c)) X.setCt(X.errH(e)); }); };
      var set = function (id, status, note) {
        return X.POST(API + "/" + X.enc(id), { status: status, note: note || "" }).then(function () {
          X.toast(status === "live" ? T("اتنشر الإعلان ✓ — وصاحبه اتبلّغ", "Published ✓ — the member was told") : status === "rejected" ? T("اترفض الإعلان — وصاحبه شاف السبب", "Rejected — the member sees the reason") : T("اتقفل الإعلان", "Post closed"));
          load();
        }, function (e) { X.toast(X.errText ? X.errText(e) : T("ماتنفذش", "Failed"), 1); });
      };
      c.on.ptRf = load;
      c.on.ptAll = function () { X.go("partners", c.st.f ? "all" : ""); };
      c.on.ptLive = function (b) { if (X.sure(T("تنشر الإعلان ده؟ اتأكد إنه مافيهوش بيانات تواصل ولا وعد بأرباح.", "Publish this post? Make sure it has no contact details and no promised profits."))) set(b.getAttribute("data-id"), "live"); };
      c.on.ptClose = function (b) { if (X.sure(T("تقفل الإعلان ده؟ هيختفي من اللوحة.", "Close this post? It leaves the board."))) set(b.getAttribute("data-id"), "closed"); };
      c.on.ptNo = function (b) {
        var id = b.getAttribute("data-id"), n = trim(W.prompt(T("سبب الرفض (صاحب الإعلان بيشوفه):", "Why is it rejected (the member sees it):")) || "");
        if (n.length < 5) { if (n) X.toast(T("اكتب السبب (5 حروف على الأقل)", "Write the reason (5 characters at least)"), 1); return; }
        set(id, "rejected", n);
      };
      load();
    }
    X.section("partners", { ar: "شراكات صناعية", en: "Industrial partnerships", group: "المحتوى", group_en: "Content", perm: "content.publish", run: run });
  }
  if (W.MIGACC && W.MIGACC.use) W.MIGACC.use(start);
  else { W.MIGACC_PLUGINS = W.MIGACC_PLUGINS || []; if (W.MIGACC_PLUGINS.push) W.MIGACC_PLUGINS.push(start); }
})();
