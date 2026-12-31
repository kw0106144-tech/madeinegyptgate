/* data/partners.js — the «شراكات صناعية» page (/partners/, partners.part.py; owner 2026-12-31). Server: worker/src/partners.js under
   /api/me/partners* (switch partners_board, migration 0023). Three tabs: the board (live posts, anonymous: kind, sector, governorate,
   never the company), «انشر إعلان» (the post waits for the team's review), «إعلاناتي» (my posts with the join requests they received —
   accept / decline — and the requests I sent). ?tender=<this site's tender page> fills a tender alliance. #new / #mine / #<kind> open a
   tab. Every server string is escaped (h); Arabic first with the English twin (T). ES5, no dependencies besides data/mig-api.js. */
(function () {
  "use strict";
  var W = window, D = document, A = W.MIGAPI, root = D.getElementById("ptApp");
  if (!root || !A) return;
  function T(ar, en) { return W.MIGLANG === "en" ? en : ar; }
  function h(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function L(p) { return p ? T(p[0], p[1]) : ""; }
  var KIND = { tender_alliance: ["🤝 تحالف لدخول مناقصة", "🤝 Tender alliance"], capacity_offer: ["🏭 طاقة إنتاجية متاحة", "🏭 Capacity available"], capacity_need: ["🏭 مطلوب طاقة إنتاجية", "🏭 Capacity needed"],
    export_agent: ["🌍 وكيل أو موزّع للتصدير", "🌍 Export agent / distributor"], expansion: ["📈 شريك توسعة", "📈 Expansion partner"] };
  var KINDS = ["tender_alliance", "capacity_offer", "capacity_need", "export_agent", "expansion"];
  var ST = { pending: ["مستني مراجعة الفريق", "Waiting for the team's review", "w"], live: ["منشور", "Live", "ok"], rejected: ["ماتنشرش", "Not published", "k"], closed: ["مقفول", "Closed", ""], expired: ["انتهى ميعاده", "Expired", ""],
    sent: ["اتبعت", "Sent", "w"], accepted: ["اتقبل — الفريق هيعرّفكم ببعض", "Accepted — the team will introduce you", "ok"], declined: ["اعتذر", "Declined", ""], withdrawn: ["اتسحب", "Withdrawn", ""] };
  var SECT = W.PT_SECT || [], GOV = W.PT_GOV || [];
  function nameOf(list, slug) { for (var i = 0; i < list.length; i++) if (list[i][0] === slug) return T(list[i][1], list[i][2]); return slug || ""; }
  function opts(list, sel, any) { var o = '<option value="">' + h(any) + "</option>"; for (var i = 0; i < list.length; i++) o += '<option value="' + h(list[i][0]) + '"' + (list[i][0] === sel ? " selected" : "") + ">" + h(T(list[i][1], list[i][2])) + "</option>"; return o; }
  function kindOpts(sel, any) { var o = any ? '<option value="">' + h(any) + "</option>" : ""; for (var i = 0; i < KINDS.length; i++) o += '<option value="' + KINDS[i] + '"' + (KINDS[i] === sel ? " selected" : "") + ">" + h(L(KIND[KINDS[i]])) + "</option>"; return o; }
  function day(s) { s = String(s || ""); return s.slice(0, 10); }
  function chip(t, c) { return '<span class="ptchip' + (c ? " " + c : "") + '">' + h(t) + "</span>"; }
  function stat(k) { var s = ST[k] || [k, k, ""]; return chip(L(s), s[2]); }
  function msg(cls, t) { return '<p class="ptst ' + cls + '">' + t + "</p>"; }
  function qs(k) { var m = new RegExp("[?&]" + k + "=([^&#]*)").exec(W.location.search); try { return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : ""; } catch (e) { return ""; } }
  var S = { tab: "board", f: { kind: "", sector: "", gov: "", q: "" }, state: null, tender: qs("tender") };
  var H0 = (W.location.hash || "").replace("#", "");
  if (H0 === "new" || H0 === "mine") S.tab = H0;
  else if (H0 === "tender_alliance" || H0 === "export_agent") S.f.kind = H0;
  else if (H0 === "capacity") S.f.kind = "capacity_offer";
  if (S.tender) S.tab = "new";

  function shell(inner) {
    var tabs = [["board", T("لوحة الشراكات", "The board")], ["new", T("➕ انشر إعلان", "➕ Post")], ["mine", T("إعلاناتي وطلباتي", "My posts & requests")]], b = "";
    for (var i = 0; i < tabs.length; i++) b += '<button type="button" role="tab" data-tab="' + tabs[i][0] + '" aria-selected="' + (S.tab === tabs[i][0]) + '">' + h(tabs[i][1]) + "</button>";
    var st = S.state, lim = "";
    if (st && st.paid) lim = '<p class="ptnote">' + h(st.allowance < 0 ? T("إعلاناتك الشهر ده: بلا حد", "Your posts this month: unlimited") : st.allowance === 0 ? T("باقتك مافيهاش إعلانات شراكة", "Your plan has no partnership posts")
      : T("إعلاناتك الشهر ده: " + st.used + " من " + st.allowance, "Your posts this month: " + st.used + " of " + st.allowance)) + "</p>";
    root.innerHTML = '<section class="ptc"><div class="pttabs" role="tablist">' + b + "</div>" + lim + '<div id="ptIn">' + inner + "</div>"
      + '<p class="ptnote">' + h(T("قواعد اللوحة: مفيش أرقام تليفون ولا إيميلات ولا لينكات في الإعلانات والرسائل، ومفيش وعود بأرباح أو عوائد. أسماء الشركات مابتظهرش؛ لما صاحب الإعلان يقبل طلب، فريق المنصة بيعرّف الطرفين ببعض. المنصة مش طرف في أي اتفاق بينكم.",
        "Board rules: no phone numbers, e-mails or links in posts and messages, and no promised profits or returns. Company names are not shown; once a poster accepts a request, the platform team introduces the two sides. The platform is not a party to any agreement between you.")) + "</p></section>";
  }
  function setIn(x) { var e = D.getElementById("ptIn"); if (e) e.innerHTML = x; }
  function errMsg(e) {
    var c = e && e.code;
    if (c === "unauthorized") return signin();
    if (c === "full_login_required") return msg("warn", h(T("ادخل بكود على الإيميل (مش بلينك) علشان تستخدم اللوحة.", "Sign in with an e-mail code (not a link) to use the board."))) + '<p><button class="ptbtn" type="button" data-act="login">' + h(T("ادخل", "Sign in")) + "</button></p>";
    if (c === "feature_off" || c === "partners_off") return msg("info", h(T("الخدمة دي مش متاحة دلوقتي.", "This service is not available right now.")));
    if (c === "plan") return msg("warn", h(T("الشراكات الصناعية متاحة في باقات العضوية.", "Industrial partnerships come with the membership plans."))) + '<p><a class="ptbtn" href="/register/" data-mig-buy>' + h(T("شوف الباقات", "See the plans")) + "</a></p>";
    var el = e && e.body && e.body.errors && e.body.errors[0] ? " (" + h(e.body.errors[0].field) + ")" : "";
    return msg("err", h((e && e.message) || T("حصلت مشكلة — جرّب تاني", "Something went wrong — try again")) + el);
  }
  function signin() { return msg("info", h(T("ادخل بحساب شركتك علشان تشوف إعلانات الشراكة وتنشر إعلانك.", "Sign in with your company account to see partnership posts and publish yours."))) + '<p><button class="ptbtn" type="button" data-act="login">' + h(T("ادخل", "Sign in")) + "</button></p>"; }

  /* ---------- the board ---------- */
  function card(p) {
    var act = p.own ? chip(T("إعلانك", "Your post"), "ok") : p.asked ? chip(T("بعت طلب", "Request sent"), "ok") : '<button class="ptbtn" type="button" data-act="ask" data-id="' + h(p.id) + '">' + h(T("اطلب تنضم", "Ask to join")) + "</button>";
    return '<article class="ptp"><div class="ptmeta">' + chip(L(KIND[p.kind]) || p.kind, "k") + (p.sector ? chip(nameOf(SECT, p.sector)) : "") + (p.gov ? chip(nameOf(GOV, p.gov)) : "") + "</div>"
      + '<h3 dir="auto">' + h(p.title) + '</h3><p dir="auto">' + h(p.body) + "</p>"
      + (p.needs || p.offers ? '<dl class="ptkv">' + (p.needs ? "<dt>" + h(T("محتاج", "Needs")) + '</dt><dd dir="auto">' + h(p.needs) + "</dd>" : "") + (p.offers ? "<dt>" + h(T("بيقدّم", "Brings")) + '</dt><dd dir="auto">' + h(p.offers) + "</dd>" : "") + "</dl>" : "")
      + '<div class="ptmeta">' + h(T("مصنع عضو في المنصة", "A member factory")) + " · " + h(T("اتنشر ", "Posted ")) + h(day(p.created_at)) + (p.closing ? " · " + h(T("آخر ميعاد ", "Closes ")) + h(p.closing) : "")
      + (p.tender_ref ? ' · <a href="' + h(p.tender_ref) + '">' + h(T("صفحة المناقصة", "The tender page")) + "</a>" : "") + "</div>"
      + '<div class="pta" id="pa-' + h(p.id) + '">' + act + "</div></article>";
  }
  function board() {
    var f = S.f;
    var flt = '<form class="ptflt" data-act="filter"><input type="search" name="q" value="' + h(f.q) + '" placeholder="' + h(T("دوّر بكلمة: محولات، تعبئة، أدوية…", "Search a word: transformers, packaging…")) + '" aria-label="' + h(T("بحث", "Search")) + '">'
      + '<select name="kind" aria-label="' + h(T("النوع", "Kind")) + '">' + kindOpts(f.kind, T("كل الأنواع", "All kinds")) + "</select>"
      + '<select name="sector" aria-label="' + h(T("القطاع", "Sector")) + '">' + opts(SECT, f.sector, T("كل القطاعات", "All sectors")) + "</select>"
      + '<select name="gov" aria-label="' + h(T("المحافظة", "Governorate")) + '">' + opts(GOV, f.gov, T("كل المحافظات", "All governorates")) + "</select></form>";
    shell(flt + '<div id="ptList">' + msg("info", h(T("بنحمّل…", "Loading…"))) + "</div>");
    var q = []; for (var k in f) if (f[k]) q.push(k + "=" + encodeURIComponent(f[k]));
    A.request("/me/partners/board" + (q.length ? "?" + q.join("&") : "")).then(function (j) {
      S.state = j.state || S.state;
      var el = D.getElementById("ptList"); if (!el || S.tab !== "board") return;
      if (j.locked) { el.innerHTML = msg("warn", h(T("فيه " + (j.count || 0) + " إعلان شراكة منشور. اللوحة متاحة في باقات العضوية.", (j.count || 0) + " partnership posts are live. The board comes with the membership plans."))) + '<p><a class="ptbtn" href="/register/" data-mig-buy>' + h(T("شوف الباقات", "See the plans")) + "</a></p>"; return; }
      var it = j.items || [];
      el.innerHTML = it.length ? '<div class="ptl">' + it.map(card).join("") + "</div>" : msg("info", h(T("مفيش إعلانات بالشروط دي دلوقتي. انشر إعلانك إنت، والمصانع المناسبة تطلب تنضم.", "No posts match right now. Publish your own, and fitting factories can ask to join.")));
    }, function (e) { var el = D.getElementById("ptList"); if (el) el.innerHTML = errMsg(e); });
  }
  function ask(id) {
    var box = D.getElementById("pa-" + id); if (!box) return;
    box.innerHTML = '<form class="ptf" data-act="send" data-id="' + h(id) + '" style="width:100%"><label class="full">' + h(T("رسالتك لصاحب الإعلان: شركتك بتقدّم إيه للشراكة دي؟", "Your message to the poster: what does your company bring to this partnership?"))
      + '<textarea name="message" maxlength="800" required dir="auto"></textarea></label><div class="pta full"><button class="ptbtn" type="submit">' + h(T("ابعت الطلب", "Send the request")) + '</button><button class="ptbtn l" type="button" data-act="board">' + h(T("إلغاء", "Cancel")) + "</button></div></form>";
  }

  /* ---------- a new post ---------- */
  function form() {
    var st = S.state;
    if (st && st.paid && st.allowance === 0) { shell(errMsg({ code: "plan" })); return; }
    var t = S.tender, kind = t ? "tender_alliance" : (S.f.kind || "tender_alliance");
    shell('<form class="ptf" data-act="post">'
      + (t ? '<p class="full ptst info">' + h(T("الإعلان مربوط بالمناقصة دي: ", "This post is linked to this tender: ")) + '<a href="' + h(t) + '" dir="ltr">' + h(t) + "</a></p>" : "")
      + '<label>' + h(T("نوع الشراكة", "Partnership kind")) + '<select name="kind" required>' + kindOpts(kind) + "</select></label>"
      + '<label>' + h(T("آخر ميعاد (اختياري — ميعاد غلق المناقصة)", "Deadline (optional — the tender's closing day)")) + '<input type="date" name="closing"></label>'
      + '<label class="full">' + h(T("العنوان", "Title")) + '<input name="title" maxlength="120" required dir="auto" placeholder="' + h(T("مثال: تحالف لمناقصة توريد كابلات ومحولات", "e.g. An alliance for a cables and transformers tender")) + '"></label>'
      + '<label class="full">' + h(T("التفاصيل", "Details")) + '<textarea name="body" maxlength="2000" required dir="auto" placeholder="' + h(T("اشرح الفرصة: المطلوب، الكميات، الشروط المهمة.", "Explain the opportunity: what is needed, quantities, key conditions.")) + '"></textarea></label>'
      + '<label>' + h(T("محتاج إيه من الشريك", "What you need from the partner")) + '<textarea name="needs" maxlength="600" dir="auto"></textarea></label>'
      + '<label>' + h(T("إنت بتقدّم إيه", "What you bring")) + '<textarea name="offers" maxlength="600" dir="auto"></textarea></label>'
      + '<label>' + h(T("القطاع", "Sector")) + '<select name="sector">' + opts(SECT, "", T("— اختار —", "— choose —")) + "</select></label>"
      + '<label>' + h(T("المحافظة", "Governorate")) + '<select name="gov">' + opts(GOV, "", T("— اختار —", "— choose —")) + "</select></label>"
      + '<div class="full" id="ptMsg"></div><div class="pta full"><button class="ptbtn" type="submit">' + h(T("ابعت الإعلان للمراجعة", "Send the post for review")) + "</button></div>"
      + '<p class="ptnote full">' + h(T("فريق المنصة بيراجع الإعلان قبل ما ينزل. اسم شركتك مش هيظهر على اللوحة.", "The platform team reviews the post before it goes live. Your company's name is not shown on the board.")) + "</p></form>");
  }

  /* ---------- mine ---------- */
  function mine() {
    shell(msg("info", h(T("بنحمّل…", "Loading…"))));
    A.request("/me/partners").then(function (j) {
      S.state = j.state || S.state; if (S.tab !== "mine") return;
      var out = "<h3>" + h(T("إعلاناتي", "My posts")) + "</h3>", ps = j.posts || [], sent = j.sent || [];
      if (!ps.length) out += msg("info", h(T("لسه مانشرتش إعلانات.", "You have not posted yet.")));
      else out += '<div class="ptl">' + ps.map(function (p) {
        var rq = (p.requests || []).map(function (r) {
          return '<div class="ptreq"><div class="ptmeta">' + stat(r.status) + " · " + h(day(r.created_at)) + (r.company ? " · <b dir=\"auto\">" + h(r.company) + "</b>" : "") + '</div><p dir="auto">' + h(r.message) + "</p>"
            + (r.status === "sent" ? '<div class="pta"><button class="ptbtn" type="button" data-act="acc" data-id="' + h(r.id) + '">' + h(T("✓ اقبل", "✓ Accept")) + '</button><button class="ptbtn l" type="button" data-act="dec" data-id="' + h(r.id) + '">' + h(T("اعتذر", "Decline")) + "</button></div>" : "") + "</div>";
        }).join("");
        return '<article class="ptp"><div class="ptmeta">' + chip(L(KIND[p.kind]) || p.kind, "k") + stat(p.status) + '</div><h3 dir="auto">' + h(p.title) + "</h3>"
          + (p.review_note ? msg("err", h(T("سبب الرفض: ", "Reason: ")) + h(p.review_note)) : "")
          + '<div class="ptmeta">' + h(T("لحد ", "Until ")) + h(day(p.expires_at)) + "</div>"
          + (rq || '<p class="ptnote">' + h(T("مفيش طلبات انضمام لسه.", "No join requests yet.")) + "</p>")
          + '<div class="pta">' + (p.status === "live" || p.status === "pending" ? '<button class="ptbtn l" type="button" data-act="close" data-id="' + h(p.id) + '">' + h(T("اقفل الإعلان", "Close the post")) + "</button>" : "")
          + '<button class="ptbtn l" type="button" data-act="del" data-id="' + h(p.id) + '">' + h(T("امسح", "Delete")) + "</button></div></article>";
      }).join("") + "</div>";
      out += "<h3>" + h(T("طلبات بعتها", "Requests I sent")) + "</h3>";
      out += sent.length ? '<div class="ptl">' + sent.map(function (r) {
        return '<article class="ptp"><div class="ptmeta">' + chip(L(KIND[r.kind]) || r.kind || "—", "k") + stat(r.status) + '</div><h3 dir="auto">' + h(r.title || T("(الإعلان اتقفل)", "(the post was closed)")) + '</h3><p dir="auto">' + h(r.message) + "</p>"
          + (r.status === "sent" ? '<div class="pta"><button class="ptbtn l" type="button" data-act="wd" data-id="' + h(r.id) + '">' + h(T("اسحب الطلب", "Withdraw")) + "</button></div>" : "") + "</article>";
      }).join("") + "</div>" : msg("info", h(T("مابعتش طلبات انضمام.", "You have not sent join requests.")));
      setIn(out);
    }, function (e) { setIn(errMsg(e)); });
  }

  function go(tab) { S.tab = tab; if (tab === "board") board(); else if (tab === "new") form(); else mine(); }
  function after(p, ok) { p.then(function () { if (ok) ok(); }, function (e) { W.alert((e && e.message) || T("ماتنفذش", "Failed")); }); }
  root.addEventListener("click", function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest("[data-tab],[data-act]") : null;
    if (!b || b.tagName === "FORM") return;
    var tab = b.getAttribute("data-tab"), act = b.getAttribute("data-act"), id = b.getAttribute("data-id");
    if (tab) { go(tab); return; }
    if (act === "login") { A.open({ why: T("ادخل علشان تستخدم «شراكات صناعية»", "Sign in to use «Industrial partnerships»") }).then(function () { go(S.tab); }, function () {}); return; }
    if (act === "board") { board(); return; }
    if (act === "ask") { ask(id); return; }
    if (act === "acc" && W.confirm(T("تقبل الطلب ده؟ فريق المنصة هيتواصل معاكم يعرّفكم ببعض.", "Accept this request? The platform team will contact you both to introduce you."))) after(A.request("/me/partners/requests/" + id, { method: "POST", body: { action: "accept" } }), mine);
    if (act === "dec" && W.confirm(T("تعتذر عن الطلب ده؟", "Decline this request?"))) after(A.request("/me/partners/requests/" + id, { method: "POST", body: { action: "decline" } }), mine);
    if (act === "wd" && W.confirm(T("تسحب طلبك؟", "Withdraw your request?"))) after(A.request("/me/partners/requests/" + id, { method: "POST", body: { action: "withdraw" } }), mine);
    if (act === "close" && W.confirm(T("تقفل الإعلان؟ هيختفي من اللوحة.", "Close the post? It leaves the board."))) after(A.request("/me/partners/" + id, { method: "POST", body: { action: "close" } }), mine);
    if (act === "del" && W.confirm(T("تمسح الإعلان من صفحتك؟", "Delete the post from your page?"))) after(A.request("/me/partners/" + id, { method: "DELETE" }), mine);
  });
  root.addEventListener("change", function (ev) {
    var f = ev.target && ev.target.form;
    if (f && f.getAttribute("data-act") === "filter") { S.f.kind = f.kind.value; S.f.sector = f.sector.value; S.f.gov = f.gov.value; S.f.q = f.q.value; board(); }
  });
  root.addEventListener("submit", function (ev) {
    var f = ev.target, act = f.getAttribute("data-act"); ev.preventDefault();
    if (act === "filter") { S.f.q = f.q.value; S.f.kind = f.kind.value; S.f.sector = f.sector.value; S.f.gov = f.gov.value; board(); return; }
    var btn = f.querySelector("button[type=submit]"); if (btn) btn.disabled = true;
    var done = function () { if (btn) btn.disabled = false; };
    if (act === "send") {
      A.request("/me/partners/" + f.getAttribute("data-id") + "/request", { method: "POST", body: { message: f.message.value } }).then(function () {
        var box = D.getElementById("pa-" + f.getAttribute("data-id")); if (box) box.innerHTML = msg("ok", h(T("اتبعت طلبك ✓ — هيوصلك إشعار لما صاحب الإعلان يرد.", "Your request was sent ✓ — you will be notified when the poster answers.")));
      }, function (e) { done(); W.alert((e && e.message) || T("ماتنفذش", "Failed")); });
      return;
    }
    if (act === "post") {
      var body = { kind: f.kind.value, title: f.title.value, body: f.body.value, needs: f.needs.value, offers: f.offers.value, sector: f.sector.value, gov: f.gov.value, closing: f.closing.value, tender_ref: S.tender || "" };
      A.request("/me/partners", { method: "POST", body: body }).then(function (j) {
        S.state = j.state || S.state; S.tender = "";
        shell(msg("ok", h(T("اتبعت إعلانك للمراجعة ✓ — هيوصلك إشعار لما الفريق ينشره.", "Your post was sent for review ✓ — you will be notified when the team publishes it."))) + '<p><button class="ptbtn l" type="button" data-tab="mine">' + h(T("إعلاناتي", "My posts")) + "</button></p>");
      }, function (e) { done(); var m = D.getElementById("ptMsg"); if (m) m.innerHTML = errMsg(e); });
    }
  });
  function startUp() { if (!A.token()) { shell(signin()); return; } go(S.tab); }
  startUp();
})();
