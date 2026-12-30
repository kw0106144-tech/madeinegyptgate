/* data/consult.js — «استشارات» (/consult/, consult.part.py; owner 2026-12-30). A member uploads a tender booklet (PDF / Word .docx /
   text); the Worker (worker/src/consult.js, POST /api/me/consult) has Claude from Anthropic read it and answers a stream of NDJSON lines
   ({"t":"wait"} … then {"t":"done",id,title,result} or {"t":"error",code,error}); the model's key never reaches the browser. Three
   tabs over one result: «📖 قراءة الكراسة» (summary, exclusion risks, clarification questions, hidden costs, what the booklet does not
   say), «📋 تفريغ المتطلبات» (the compliance matrix with a CSV download, evaluation criteria, BOQ without prices, documents, staff),
   «🧩 هيكل العرض الفني» (the technical proposal's sections and the requirements each answers). The member's last analyses come from
   GET /api/me/consult; a deleted one is gone for him (DELETE). Every text from the result is escaped. The plan's monthly allowance is the
   Control Center matrix key «consult» (the server enforces it; this file only shows it). ES5, T(ar, en). */
(function () {
  "use strict";
  var W = window, D = document, A = W.MIGAPI;
  var host = D.getElementById("csApp");
  if (!host || !A) return;
  function en() { return W.MIGLANG === "en"; }
  function T(ar, e) { return en() ? e : ar; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function half(s) { s = String(s || ""); var i = s.indexOf(" / "); return i < 0 ? s : (en() ? s.slice(i + 3) : s.slice(0, i)); }
  function day(iso) { var d = new Date(iso); if (isNaN(d.getTime())) return ""; try { return d.toLocaleDateString(en() ? "en-GB" : "ar-EG", { year: "numeric", month: "short", day: "numeric" }); } catch (e) { return String(iso).slice(0, 10); } }
  var TABS = ["read", "reqs", "outline"], tab = "read", state = null, cur = null, busy = false;
  var CAT = { technical: ["فني", "Technical"], administrative: ["إداري", "Administrative"], financial: ["مالي", "Financial"], legal: ["قانوني", "Legal"],
    quality: ["جودة", "Quality"], hse: ["سلامة وبيئة", "HSE"], staff: ["كوادر", "Staff"], other: ["أخرى", "Other"] };
  var REASON = { feature_off: ["الخدمة دي مش متاحة دلوقتي.", "This service is not available right now."],
    consult_off: ["الخدمة بتتجهّز ولسه مش متاحة.", "The service is being prepared and is not available yet."],
    key_off: ["الخدمة بتتجهّز ولسه مش متاحة.", "The service is being prepared and is not available yet."],
    closed: ["الخدمة واقفة النهارده، جرّب بكرة.", "The service is paused for today; try again tomorrow."] };
  var STOP = { refused: ["الكراسة دي ماتقريتش. جرّب ملف تاني.", "This booklet could not be read. Try another file."],
    too_long: ["الكراسة طويلة جداً على تحليل واحد. ارفع الجزء الفني أو الشروط بس.", "The booklet is too long for one analysis. Upload the technical part or the conditions only."],
    no_result: ["مقدرناش نطلّع نتيجة مرتبة. جرّب تاني.", "We could not produce an ordered result. Try again."] };

  function pickTab(t) {
    if (TABS.indexOf(t) < 0) t = "read";
    tab = t;
    var a = D.querySelectorAll("[data-cs-tab]"), i;
    for (i = 0; i < a.length; i++) { var on = a[i].getAttribute("data-cs-tab") === t; a[i].className = on ? "on" : ""; if (on) a[i].setAttribute("aria-current", "true"); else a[i].removeAttribute("aria-current"); }
    var b = host.querySelectorAll(".cstabs button"), p = host.querySelectorAll(".cs-pane");
    for (i = 0; i < b.length; i++) b[i].setAttribute("aria-selected", b[i].getAttribute("data-t") === t ? "true" : "false");
    for (i = 0; i < p.length; i++) p[i].hidden = p[i].getAttribute("data-t") !== t;
  }
  function hashTab() { var h = String(W.location.hash || "").replace("#", ""); return TABS.indexOf(h) >= 0 ? h : ""; }

  /* ---------- the frame: who, the allowance, the upload form, the result, the history ---------- */
  function draw() {
    if (!A.token()) {
      host.innerHTML = '<section class="csc"><h2>' + T("سجّل دخولك الأول", "Sign in first") + '</h2><p>' + T("الاستشارات للأعضاء المسجلين في باقات المنصة. سجّل دخولك وارجع للصفحة دي.", "Consultations are for members on the platform's plans. Sign in and come back to this page.") +
        '</p><div class="csa"><button type="button" class="csbtn" id="csIn">' + T("تسجيل الدخول", "Sign in") + '</button><a class="csbtn l" href="/register/#plans" data-mig-buy>' + T("الباقات", "The plans") + '</a></div></section>';
      var b = D.getElementById("csIn"); if (b) b.onclick = function () { A.login({ next: W.location.pathname + W.location.hash }); };
      return;
    }
    if (!state) { host.innerHTML = '<p class="csst info">' + T("جاري التحميل…", "Loading…") + '</p>'; return; }
    var h = "";
    if (!state.ready) h += '<p class="csst warn">' + esc(T.apply(null, REASON[state.reason] || REASON.consult_off)) + '</p>';
    else if (state.allowance === 0) h += '<section class="csc"><p class="csst warn">' + T("الاستشارات مش ضمن باقتك الحالية.", "Consultations are not part of your current plan.") + '</p><div class="csa"><a class="csbtn" href="/register/#plans" data-mig-buy>' + T("شوف الباقات", "See the plans") + '</a></div></section>';
    else {
      var left = state.allowance < 0 ? T("بلا حد", "unlimited") : String(state.left) + " " + T("من", "of") + " " + String(state.allowance);
      h += '<section class="csc" id="csForm"><h2>' + T("ارفع الكراسة", "Upload the booklet") + '</h2>' +
        '<p class="csnote">' + T("الرصيد المتبقي الشهر ده: ", "Left this month: ") + '<b>' + esc(left) + '</b> · ' + T("PDF أو Word ‏(.docx) أو نص، لحد ", "PDF, Word (.docx) or text, up to ") + esc(state.max_mb) + ' ' + T("ميجا", "MB") + '. ' +
        T("الملف نفسه مش بيتحفظ؛ النتيجة بس بتتحفظ لك ", "The file itself is not kept; only the result is kept for you for ") + esc(state.keep_days) + ' ' + T("يوم.", "days.") + '</p>' +
        '<form class="csf" id="csUp"><label class="full">' + T("ملف الكراسة", "Booklet file") + '<input type="file" name="file" accept=".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required></label>' +
        '<label>' + T("ركّز على (اختياري)", "Focus on (optional)") + '<input type="text" name="focus" maxlength="600" placeholder="' + esc(T("مثلاً: البنود الكهربائية بس", "e.g. the electrical items only")) + '"></label>' +
        '<label>' + T("لغة النتيجة", "Result language") + '<select name="lang"><option value="ar"' + (en() ? "" : " selected") + '>العربية</option><option value="en"' + (en() ? " selected" : "") + '>English</option></select></label>' +
        '<div class="csa full"><button class="csbtn" type="submit" id="csGo">' + T("حلّل الكراسة", "Analyse the booklet") + '</button><span class="csnote" id="csWait" aria-live="polite"></span></div></form>' +
        '<p class="csnote">' + T("القراءة آلية: راجع كل بند على الكراسة الأصلية قبل ما تقدّم، والمرجع (رقم البند أو الصفحة) جنب كل سطر عشان تلاقيه بسرعة.", "The reading is automatic: check every item against the original booklet before you bid; the reference (clause or page) beside each line helps you find it.") + '</p></section>';
    }
    h += '<div id="csRes"></div>';
    var it = state.items || [];
    if (it.length) {
      h += '<section class="csc" id="csHist"><h2>' + T("تحليلاتك السابقة", "Your earlier analyses") + '</h2><div class="csh2">';
      for (var i = 0; i < it.length; i++) {
        var x = it[i], st = x.status === "done" ? "" : (x.status === "running" ? T(" · شغّال", " · running") : T(" · ماكملش", " · did not finish"));
        h += '<div class="cshi"><div><div class="t">' + esc(x.title || x.file_name || T("كراسة", "Booklet")) + '</div><div class="d">' + esc(day(x.created_at)) + esc(st) + '</div></div><div class="csa">' +
          (x.status === "done" ? '<button type="button" class="csbtn l" data-open="' + esc(x.id) + '">' + T("افتح", "Open") + '</button>' : '') +
          '<button type="button" class="csbtn l" data-del="' + esc(x.id) + '">' + T("امسح", "Delete") + '</button></div></div>';
      }
      h += '</div></section>';
    }
    host.innerHTML = h;
    var f = D.getElementById("csUp"); if (f) f.onsubmit = function (e) { e.preventDefault(); send(f); };
    var bs = host.querySelectorAll("[data-open]"), ds = host.querySelectorAll("[data-del]"), k;
    for (k = 0; k < bs.length; k++) bs[k].onclick = function () { openOne(this.getAttribute("data-open")); };
    for (k = 0; k < ds.length; k++) ds[k].onclick = function () { delOne(this.getAttribute("data-del")); };
    if (cur) show(cur);
  }
  function load() {
    if (!A.token()) { draw(); return; }
    A.request("/me/consult").then(function (j) { state = j; draw(); }, function (e) {
      state = null;
      host.innerHTML = '<p class="csst err">' + esc(e && e.status === 401 ? T("الجلسة انتهت، سجّل دخولك تاني.", "Your session ended; sign in again.") : half(e && e.error) || T("حصلت مشكلة، جرّب تاني.", "Something went wrong; try again.")) + '</p>';
    });
  }

  /* ---------- upload: XHR so the NDJSON lines arrive while the model reads (progress = the "wait" lines) ---------- */
  function send(f) {
    if (busy) return;
    var file = f.file && f.file.files && f.file.files[0], out = D.getElementById("csWait"), go = D.getElementById("csGo");
    if (!file) return;
    if (file.size > state.max_mb * 1048576) { out.textContent = T("الملف أكبر من المسموح.", "The file is larger than allowed."); return; }
    var fd = new FormData(); fd.append("file", file, file.name); fd.append("lang", f.lang.value); fd.append("focus", f.focus.value || "");
    var x = new XMLHttpRequest(), seen = 0, last = null, t0 = new Date().getTime();
    busy = true; go.disabled = true; out.textContent = T("جاري قراءة الكراسة… ممكن تاخد كام دقيقة، سيب الصفحة مفتوحة.", "Reading the booklet… this can take a few minutes; keep the page open.");
    function lines() {
      var s = x.responseText || "", i;
      while ((i = s.indexOf("\n", seen)) >= 0) { var l = s.slice(seen, i); seen = i + 1; if (!l) continue; try { last = JSON.parse(l); } catch (e) { continue; }
        if (last.t === "wait") out.textContent = T("جاري قراءة الكراسة… ", "Reading the booklet… ") + Math.round((new Date().getTime() - t0) / 1000) + T(" ثانية", " s"); }
    }
    x.open("POST", A.base + "/me/consult", true);
    x.setRequestHeader("Authorization", "Bearer " + A.token());
    x.onprogress = lines;
    x.onload = function () {
      busy = false; go.disabled = false;
      if (x.status !== 200) { var j = null; try { j = JSON.parse(x.responseText); } catch (e) {} out.textContent = half(j && j.error) || T("حصلت مشكلة، جرّب تاني.", "Something went wrong; try again."); return; }
      lines();
      var tail = (x.responseText || "").slice(seen); if (tail) { try { last = JSON.parse(tail); } catch (e) {} }
      if (last && last.t === "done") { out.textContent = ""; cur = { id: last.id, title: last.title, result: last.result }; f.reset(); refresh(); pickTab("read"); scrollRes(); }
      else if (last && last.t === "error") out.textContent = STOP[last.code] ? T.apply(null, STOP[last.code]) : (half(last.error) || T("حصلت مشكلة، جرّب تاني.", "Something went wrong; try again."));
      else out.textContent = T("الاتصال اتقطع قبل النتيجة. لو ظهرت في «تحليلاتك السابقة» افتحها من هناك.", "The connection dropped before the result. If it shows in «Your earlier analyses», open it there.");
    };
    x.onerror = function () { busy = false; go.disabled = false; out.textContent = T("الاتصال اتقطع. جرّب تاني.", "The connection dropped. Try again."); refresh(); };
    x.send(fd);
  }
  function refresh() { A.request("/me/consult").then(function (j) { state = j; draw(); }, function () {}); }
  function scrollRes() { var r = D.getElementById("csRes"); if (r && r.scrollIntoView) try { r.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) { r.scrollIntoView(); } }
  function openOne(id) {
    A.request("/me/consult/" + encodeURIComponent(id)).then(function (j) { cur = { id: j.item.id, title: j.item.title, result: j.item.result }; show(cur); pickTab(hashTab() || "read"); scrollRes(); },
      function (e) { alert(half(e && e.error) || T("مش لاقيين التحليل ده.", "This analysis was not found.")); });
  }
  function delOne(id) {
    if (!W.confirm(T("تمسح التحليل ده؟ مش هيرجع تاني، وهيفضل محسوب من رصيد الشهر.", "Delete this analysis? It cannot be restored, and it still counts in this month's allowance."))) return;
    A.request("/me/consult/" + encodeURIComponent(id), { method: "DELETE" }).then(function () { if (cur && cur.id === id) cur = null; refresh(); }, function (e) { alert(half(e && e.error) || T("حصلت مشكلة، جرّب تاني.", "Something went wrong; try again.")); });
  }

  /* ---------- the result ---------- */
  function table(cols, rows, cells) {
    if (!rows || !rows.length) return '<p class="csnote">' + T("الكراسة مافيهاش حاجة عن ده.", "The booklet says nothing about this.") + '</p>';
    var h = '<div class="cstw"><table class="cst"><thead><tr>';
    for (var i = 0; i < cols.length; i++) h += '<th scope="col">' + cols[i] + '</th>';
    h += '</tr></thead><tbody>';
    for (var r = 0; r < rows.length; r++) h += '<tr>' + cells(rows[r], r) + '</tr>';
    return h + '</tbody></table></div>';
  }
  function td(s, cls) { return '<td dir="auto"' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(s) + '</td>'; }
  function show(c) {
    var box = D.getElementById("csRes"); if (!box) return;
    var r = c.result || {}, s = r.summary || {}, h = '<section class="csc"><h2>' + esc(c.title || s.title || T("نتيجة التحليل", "The analysis")) + '</h2>';
    h += '<div class="cstabs" role="tablist">' +
      '<button type="button" role="tab" data-t="read">' + T("📖 قراءة الكراسة", "📖 The booklet") + '</button>' +
      '<button type="button" role="tab" data-t="reqs">' + T("📋 تفريغ المتطلبات", "📋 Requirements") + ' (' + (r.requirements || []).length + ')</button>' +
      '<button type="button" role="tab" data-t="outline">' + T("🧩 هيكل العرض الفني", "🧩 Proposal outline") + '</button></div>';
    /* 1 — reading */
    var KV = [["title", "العنوان", "Title"], ["issuer", "الجهة", "Issuer"], ["reference", "رقم المناقصة", "Reference"], ["scope", "النطاق", "Scope"], ["closing", "آخر موعد للتقديم", "Closing"],
      ["bid_bond", "التأمين الابتدائي", "Bid bond"], ["site_visit", "زيارة الموقع", "Site visit"], ["submission", "طريقة التقديم", "Submission"], ["duration", "مدة التنفيذ", "Duration"], ["language", "لغة العرض", "Bid language"]];
    var kv = "";
    for (var i = 0; i < KV.length; i++) if (s[KV[i][0]]) kv += '<dt>' + T(KV[i][1], KV[i][2]) + '</dt><dd>' + esc(s[KV[i][0]]) + '</dd>';
    h += '<div class="cs-pane" data-t="read"><h3>' + T("الملخص", "Summary") + '</h3>' + (kv ? '<dl class="cskv">' + kv + '</dl>' : '<p class="csnote">—</p>') +
      '<h3>' + T("⚠️ نقاط الاستبعاد", "⚠️ Exclusion risks") + '</h3>' + table([T("الخطر", "Risk"), T("ليه", "Why"), T("تتجنبه إزاي", "How to avoid"), T("المرجع", "Ref")], r.exclusion_risks, function (x) { return td(x.risk) + td(x.why) + td(x.avoid) + td(x.ref, "ref"); }) +
      '<h3>' + T("❓ أسئلة استيضاح للجهة", "❓ Clarification questions") + '</h3>' + table([T("السؤال", "Question"), T("ليه", "Why")], r.clarifications, function (x) { return td(x.question) + td(x.why); }) +
      '<h3>' + T("💸 تكاليف ممكن تتنسي", "💸 Easy-to-miss costs") + '</h3>' + table([T("البند", "Item"), T("ليه", "Why")], r.hidden_costs, function (x) { return td(x.item) + td(x.why); });
    if (r.not_found && r.not_found.length) { h += '<h3>' + T("الكراسة ماذكرتش", "Not stated in the booklet") + '</h3><ul>'; for (i = 0; i < r.not_found.length; i++) h += '<li>' + esc(r.not_found[i]) + '</li>'; h += '</ul>'; }
    h += '</div>';
    /* 2 — requirements */
    h += '<div class="cs-pane" data-t="reqs" hidden><div class="csa"><button type="button" class="csbtn l" id="csCsv">' + T("⬇️ نزّل جدول الامتثال (CSV)", "⬇️ Download the compliance matrix (CSV)") + '</button><button type="button" class="csbtn l" id="csPr">' + T("🖨️ اطبع", "🖨️ Print") + '</button></div>' +
      '<h3>' + T("جدول الامتثال", "Compliance matrix") + '</h3>' + table(["#", T("التصنيف", "Category"), T("المتطلب", "Requirement"), T("إلزامي", "Mandatory"), T("الإثبات المطلوب", "Evidence"), T("المرجع", "Ref")], r.requirements, function (x) {
        var c = CAT[x.category] || CAT.other;
        return td(x.id) + '<td><span class="cschip">' + esc(T(c[0], c[1])) + '</span></td>' + td(x.text) + '<td>' + (x.mandatory ? '<span class="cschip m">' + T("إلزامي", "Mandatory") + '</span>' : '<span class="cschip">' + T("مفضّل", "Preferred") + '</span>') + '</td>' + td(x.evidence) + td(x.ref, "ref"); }) +
      '<h3>' + T("معايير التقييم", "Evaluation criteria") + '</h3>' + table([T("المعيار", "Criterion"), T("الوزن", "Weight"), T("تاخد فيه درجة عالية إزاي", "How to score well"), T("المرجع", "Ref")], r.evaluation, function (x) { return td(x.criterion) + td(x.weight) + td(x.score_well) + td(x.ref, "ref"); }) +
      '<h3>' + T("جدول الكميات (من غير أسعار)", "Bill of quantities (no prices)") + '</h3>' + table([T("البند", "Item"), T("الوحدة", "Unit"), T("الكمية", "Qty"), T("ملاحظات", "Notes"), T("المرجع", "Ref")], r.boq, function (x) { return td(x.item) + td(x.unit) + td(x.qty) + td(x.notes) + td(x.ref, "ref"); }) +
      '<h3>' + T("المستندات المطلوبة", "Required documents") + '</h3>' + table([T("المستند", "Document"), T("ملاحظات", "Notes"), T("المرجع", "Ref")], r.documents, function (x) { return td(x.name) + td(x.notes) + td(x.ref, "ref"); }) +
      '<h3>' + T("الكوادر المطلوبة", "Required staff") + '</h3>' + table([T("الوظيفة", "Role"), T("المؤهلات", "Qualifications"), T("المرجع", "Ref")], r.staff, function (x) { return td(x.role) + td(x.qualifications) + td(x.ref, "ref"); }) + '</div>';
    /* 3 — the technical proposal's outline */
    var o = r.proposal_outline || [], ol = "";
    for (i = 0; i < o.length; i++) {
      ol += '<li dir="auto"><b>' + esc(o[i].section) + '</b>' + (o[i].purpose ? '<span>' + esc(o[i].purpose) + '</span>' : '');
      var inc = o[i].include || [], cov = o[i].covers || [];
      if (inc.length) { ol += '<ul>'; for (var k = 0; k < inc.length; k++) ol += '<li>' + esc(inc[k]) + '</li>'; ol += '</ul>'; }
      if (cov.length) ol += '<span class="csnote">' + T("بيرد على: ", "Answers: ") + esc(cov.join("، ")) + '</span>';
      ol += '</li>';
    }
    h += '<div class="cs-pane" data-t="outline" hidden><p class="csnote">' + T("ده هيكل مقترح بيتبع ترتيب الكراسة ومعايير تقييمها؛ المحتوى نفسه بتكتبه شركتك من بياناتها الحقيقية. العرض الفني مافيهوش أسعار.", "A suggested outline that follows the booklet's order and evaluation criteria; your company writes the content itself from its real data. The technical proposal holds no prices.") + '</p>' +
      (ol ? '<ol class="csol">' + ol + '</ol>' : '<p class="csnote">—</p>') + '<div class="csa"><button type="button" class="csbtn l" data-print="1">' + T("🖨️ اطبع", "🖨️ Print") + '</button></div></div>';
    box.innerHTML = h + '</section>';
    var b = box.querySelectorAll(".cstabs button"), j;
    for (j = 0; j < b.length; j++) b[j].onclick = function () { var t = this.getAttribute("data-t"); pickTab(t); try { history.replaceState(null, "", "#" + t); } catch (e) {} };
    var cv = D.getElementById("csCsv"); if (cv) cv.onclick = function () { csv(c); };
    var ps = box.querySelectorAll("#csPr,[data-print]"); for (j = 0; j < ps.length; j++) ps[j].onclick = function () { W.print(); };
    pickTab(tab);
  }
  function csv(c) {
    var q = function (s) { s = String(s == null ? "" : s); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    var rows = [["#", T("التصنيف", "Category"), T("المتطلب", "Requirement"), T("إلزامي", "Mandatory"), T("الإثبات المطلوب", "Evidence"), T("المرجع", "Ref"), T("موقف الشركة", "Our status"), T("ملاحظات", "Notes")]];
    var r = (c.result && c.result.requirements) || [];
    for (var i = 0; i < r.length; i++) { var k = CAT[r[i].category] || CAT.other; rows.push([r[i].id, T(k[0], k[1]), r[i].text, r[i].mandatory ? T("نعم", "Yes") : T("لا", "No"), r[i].evidence, r[i].ref, "", ""]); }
    var out = "\ufeff" + rows.map(function (x) { return x.map(q).join(","); }).join("\r\n");
    var blob = new Blob([out], { type: "text/csv;charset=utf-8" }), a = D.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "requirements-" + String(c.id || "booklet") + ".csv"; D.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.parentNode && a.parentNode.removeChild(a); }, 1500);
  }

  /* ---------- start (the cards at the top and the menu's links switch the tab) ---------- */
  var top = D.querySelectorAll("[data-cs-tab]");
  for (var n = 0; n < top.length; n++) top[n].onclick = function (e) { e.preventDefault(); var t = this.getAttribute("data-cs-tab"); pickTab(t); try { history.replaceState(null, "", "#" + t); } catch (x) {} var r = D.getElementById(cur ? "csRes" : "csApp"); if (r && r.scrollIntoView) r.scrollIntoView(); };
  W.addEventListener("hashchange", function () { var t = hashTab(); if (t) pickTab(t); });
  W.addEventListener("mig:login", function () { state = null; load(); });
  W.addEventListener("mig:logout", function () { state = null; cur = null; draw(); });
  tab = hashTab() || "read"; pickTab(tab);
  load();
})();
