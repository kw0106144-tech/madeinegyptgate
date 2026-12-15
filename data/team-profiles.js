/* «لوحة بروفايلات الشركات» — profiles-desk.html → /profiles-desk/ (owner 2026-12-15). ES5, no dependencies.
   One job only: add company profiles to the directory («دليل الشركات») — they go LIVE at once (owner decision) — and edit the
   profiles the team member added himself (owner / admin: any profile of this board). Never «verified» (the admins' job), never a phone,
   WhatsApp or e-mail in a field (the server refuses them: 422 invalid_contact). Every result shown is the SERVER's answer.
   Who: roles profiles | admin | manager | owner (GET /api/team/whoami; the server checks every call again). Anyone else → the lock box.
   Signed out → the e-mail-code sign-in of data/mig-api.js (window.MIGAPI.open).
   API (Worker, Bearer v2 session; JSON; errors {error, code, errors?:[{field, msg}]}):
     GET  /api/team/whoami                          → {role, profiles, team_page}
     GET  /api/team/profiles?q=&page=&all=1         → {items, total, page, limit}
     POST /api/team/profiles {item}                 → 201 {ok, id, state, item, publish_error?}
     PUT  /api/team/profiles/:id {item}             → {ok, id, state, item}  (403 not_yours: someone else's profile)
     POST /api/team/profiles/logo?name=  image body → {media:{url}}
   Governorates come from data/regions.js (window.MIGREG), sectors from window.MIGSECTORS. */
(function () {
  "use strict";
  if (window.__MIG_PROF) return; window.__MIG_PROF = 1;
  var EN = window.MIGLANG === "en";
  function T(a, e) { return EN ? e : a; }
  var A = window.MIGAPI || null;
  var BASE = String(window.MIG_API_BASE || "/api").replace(/\/+$/, "");
  var app = document.getElementById("tpApp"), whoEl = document.getElementById("tpWho");
  if (!app) return;
  window.__seoDone = 1;
  if (EN) {
    var h1 = document.getElementById("tpH1"), ld = document.getElementById("tpLead"), cr = document.getElementById("tpCrumb");
    if (h1) h1.textContent = "Company profiles board";
    if (ld) ld.textContent = "Add company profiles to the Made in Egypt directory. A profile goes live on the site at once; you can edit the profiles you added.";
    if (cr) cr.innerHTML = '<a href="/">Home</a> › <span>Company profiles</span>';
    try { document.title = "Company profiles board – Made in Egypt Gate"; } catch (e) {}
  }
  try { if (!window.sessionStorage.getItem("janna-stage")) window.sessionStorage.setItem("janna-stage", "1"); } catch (e) {}
  var OK = { profiles: 1, admin: 1, manager: 1, owner: 1 };
  var TYPES = [["مصنع", "Factory"], ["شركة ومورد", "Company & supplier"]];
  var GOVS = ((window.MIGREG && window.MIGREG.list) || []).map(function (g) { var en = (g[3] || []).filter(function (x) { return !/[؀-ۿ]/.test(x); })[0] || g[1]; return [g[0], g[1], en]; });
  var SECTORS = (window.MIGSECTORS || []).map(function (s) { return [s[0], s[1] || s[0]]; });
  var S = { role: "", user: null, view: "add", edit: null, mine: null, q: "", all: false, busy: false, res: null, err: null, logo: "", logoBusy: false };

  function esc(x) { return String(x == null ? "" : x).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function line(s) { return String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim(); }
  function token() { return (A && A.token && A.token()) || ""; }
  function call(method, path, body, raw) {
    return new Promise(function (res, rej) {
      if (!window.fetch) { rej({ code: "offline" }); return; }
      var h = { Accept: "application/json" }, tk = token();
      if (tk) h.Authorization = "Bearer " + tk;
      if (raw) h["Content-Type"] = raw.type || "application/octet-stream"; else if (body !== undefined) h["Content-Type"] = "application/json";
      fetch(BASE + path, { method: method, headers: h, body: raw ? raw : body !== undefined ? JSON.stringify(body) : undefined, credentials: "same-origin", cache: "no-store" }).then(function (r) {
        var ct = (r.headers.get("content-type") || "").toLowerCase();
        if (ct.indexOf("json") < 0) throw { code: "offline", status: r.status };
        return r.json().then(function (j) { return { st: r.status, ok: r.ok, j: j || {} }; });
      }).then(function (x) {
        if (x.ok) { res(x.j); return; }
        rej({ code: x.j.code || "http_" + x.st, error: x.j.error || "", status: x.st, errors: x.j.errors || null });
      }).catch(function (e) { rej(e && e.code ? e : { code: "offline" }); });
    });
  }
  function errText(e) {
    if (!e) return T("حصلت مشكلة، جرّب تاني.", "Something went wrong, please try again.");
    var c = String(e.code || "");
    if (c === "offline") return T("ماقدرناش نوصل للسيرفر، ومحصلش أي حفظ. البيانات لسه في الفورم — جرّب تاني.", "We couldn't reach the server; nothing was saved. Your data is still in the form — try again.");
    if (e.status === 401) return T("الجلسة انتهت. ادخل تاني، ومحصلش أي حفظ.", "Your session ended. Sign in again; nothing was saved.");
    if (c === "invalid_contact" || c === "contact_in_text") return T("ممنوع أرقام تليفون أو واتساب أو إيميلات في بيانات البروفايل.", "No phone numbers, WhatsApp numbers or e-mail addresses in the profile.");
    if (c === "not_yours") return T("تقدر تعدّل البروفايلات اللي إنت ضفتها بس.", "You can edit only the profiles you added.");
    if (c === "rate_limited") return T("محاولات كتير — استنى شوية وجرّب تاني.", "Too many entries — wait a little and try again.");
    var msg = e.error || c;
    if (e.errors && e.errors.length) msg = e.errors.map(function (x) { return (FIELD_NAME[x.field] ? FIELD_NAME[x.field] + ": " : "") + (x.msg || x.code || ""); }).join(" · ");
    return msg;
  }
  var FIELD_NAME = { name: T("اسم الشركة", "Company name"), sector: T("القطاع", "Sector"), type: T("النوع", "Type"), gov: T("المحافظة", "Governorate"), website: T("الموقع", "Website"), logo: T("اللوجو", "Logo"), description: T("النبذة", "About"), products: T("المنتجات", "Products") };

  function paintWho() {
    if (!whoEl) return;
    whoEl.innerHTML = S.user ? '<span class="tm-c">' + esc(S.user.email || "") + "</span> " + '<button class="btn btn-sm btn-line" type="button" data-act="logout">' + esc(T("خروج", "Sign out")) + "</button>" : "";
  }
  function box(html) { app.innerHTML = '<div class="tm-card">' + html + "</div>"; }
  function signInBox() {
    box("<h2>" + esc(T("ادخل بحساب الفريق", "Sign in with your team account")) + '</h2><p class="tm-lead">' + esc(T("اللوحة دي لفريق إضافة البروفايلات. ادخل بإيميلك وهيوصلك كود.", "This board is for the profiles team. Sign in with your e-mail and you will get a code.")) + '</p><div class="tm-acts"><button class="btn btn-green" type="button" data-act="login">' + esc(T("دخول", "Sign in")) + "</button></div>");
  }
  function lockBox() {
    box("<h2>" + esc(T("غير مصرّح لك بدخول هذه الصفحة", "You are not allowed to open this page")) + '</h2><p class="tm-lead">' + esc(T("حسابك مش على فريق البروفايلات. اطلب من الإدارة تضيفك.", "Your account is not on the profiles team. Ask the admins to add you.")) + '</p><div class="tm-acts"><button class="btn btn-line" type="button" data-act="switch">' + esc(T("الدخول بحساب تاني", "Use another account")) + "</button></div>");
  }

  function opt(list, val, ph) {
    var h = '<option value="">' + esc(ph) + "</option>";
    list.forEach(function (o) { h += '<option value="' + esc(o[0]) + '"' + (String(val) === String(o[0]) ? " selected" : "") + ">" + esc(EN ? (o[2] || o[1]) : o[1]) + "</option>"; });
    return h;
  }
  function fld(lab, inner, req, wide) { return '<label class="tm-f' + (wide ? " wide" : "") + '"><span class="lb">' + esc(lab) + (req ? ' <span class="req">*</span>' : ' <span class="opt">' + esc(T("اختياري", "optional")) + "</span>") + "</span>" + inner + "</label>"; }
  function val(it, k) { return it && it[k] != null ? (Object.prototype.toString.call(it[k]) === "[object Array]" ? it[k].join("\n") : it[k]) : ""; }

  function tabs() {
    return '<div class="tm-tabs" role="tablist">'
      + '<button class="tm-tab" type="button" role="tab" aria-selected="' + (S.view === "add" ? "true" : "false") + '" data-act="v-add">➕ ' + esc(S.edit ? T("تعديل بروفايل", "Edit a profile") : T("إضافة بروفايل", "Add a profile")) + "</button>"
      + '<button class="tm-tab" type="button" role="tab" aria-selected="' + (S.view === "mine" ? "true" : "false") + '" data-act="v-mine">📋 ' + esc(T("بروفايلاتي", "My profiles")) + (S.mine ? ' <span class="n">' + esc(S.mine.total) + "</span>" : "") + "</button></div>";
  }
  function form() {
    var it = S.edit || {}, sectors = SECTORS.slice();
    if (it.sector && !sectors.some(function (s) { return s[0] === it.sector; })) sectors.unshift([it.sector, it.sector]);
    var logo = S.logo || it.logo || "";
    var h = "<h2>" + esc(S.edit ? T("تعديل بروفايل: ", "Edit profile: ") + (it.name || "") : T("إضافة بروفايل شركة جديد", "Add a new company profile")) + "</h2>"
      + '<p class="tm-lead">' + esc(T("البروفايل بينزل على الموقع على طول. ممنوع أي رقم تليفون أو واتساب أو إيميل في الخانات.", "The profile goes live at once. No phone, WhatsApp or e-mail in any field.")) + "</p>"
      + '<form id="tpForm" class="tm-grid" autocomplete="off" novalidate>'
      + fld(T("اسم الشركة (عربي)", "Company name (Arabic)"), '<input name="name" maxlength="160" required value="' + esc(val(it, "name")) + '" dir="auto">', true)
      + fld(T("اسم الشركة (إنجليزي)", "Company name (English)"), '<input name="name_en" maxlength="160" value="' + esc(val(it, "name_en")) + '" dir="ltr">', false)
      + fld(T("النوع", "Type"), '<select name="type" required>' + opt(TYPES.map(function (t) { return [t[0], t[0], t[1]]; }), val(it, "type"), T("اختار…", "Choose…")) + "</select>", true)
      + fld(T("القطاع", "Sector"), '<select name="sector" required>' + opt(sectors.map(function (s) { return [s[0], s[0], s[1]]; }), val(it, "sector"), T("اختار…", "Choose…")) + "</select>", true)
      + fld(T("المحافظة", "Governorate"), '<select name="gov" required>' + opt(GOVS, val(it, "gov"), T("اختار…", "Choose…")) + "</select>", true)
      + fld(T("العنوان / المنطقة", "Address / area"), '<input name="location" maxlength="160" value="' + esc(val(it, "location")) + '" dir="auto">', false)
      + fld(T("الموقع الإلكتروني", "Website"), '<input name="website" type="url" maxlength="300" placeholder="https://" value="' + esc(val(it, "website")) + '" dir="ltr">', false)
      + fld(T("فيديو يوتيوب", "YouTube video"), '<input name="video" type="url" maxlength="300" placeholder="https://www.youtube.com/watch?v=" value="' + esc(val(it, "video")) + '" dir="ltr">', false)
      + fld(T("اللوجو", "Logo"), '<span class="tm-acts">' + (logo ? '<img src="' + esc(logo) + '" alt="" style="max-height:56px;max-width:140px;border-radius:8px;border:1px solid var(--line);background:#fff">' : "") + '<input type="file" id="tpLogo" accept="image/jpeg,image/png,image/webp">' + (S.logoBusy ? " ⏳" : "") + "</span>", false, true)
      + fld(T("نبذة عن الشركة (عربي)", "About the company (Arabic)"), '<textarea name="description" maxlength="2000" dir="auto">' + esc(val(it, "description")) + "</textarea>", false, true)
      + fld(T("نبذة (إنجليزي)", "About (English)"), '<textarea name="description_en" maxlength="2000" dir="ltr">' + esc(val(it, "description_en")) + "</textarea>", false, true)
      + fld(T("المنتجات (كل منتج في سطر)", "Products (one per line)"), '<textarea name="products" class="sm" dir="auto">' + esc(val(it, "products")) + "</textarea>", false)
      + fld(T("المنتجات بالإنجليزي (كل منتج في سطر)", "Products in English (one per line)"), '<textarea name="products_en" class="sm" dir="ltr">' + esc(val(it, "products_en")) + "</textarea>", false)
      + '<div class="tm-f wide"><div class="tm-acts"><button class="btn btn-green tm-big" type="submit"' + (S.busy ? " disabled" : "") + ">" + esc(S.busy ? T("جارٍ الحفظ…", "Saving…") : S.edit ? T("💾 احفظ التعديل", "💾 Save changes") : T("✅ أضف البروفايل", "✅ Add the profile")) + "</button>"
      + (S.edit ? '<button class="btn btn-line" type="button" data-act="cancel">' + esc(T("إلغاء التعديل", "Cancel editing")) + "</button>" : "") + "</div></div></form>";
    if (S.err) h += '<p class="tm-res draft" role="alert">⚠️ ' + esc(S.err) + "</p>";
    if (S.res) h += resBox(S.res);
    return h;
  }
  function resBox(r) {
    var it = r.item || {}, ok = r.state === "published";
    return '<div class="tm-res' + (ok ? "" : " draft") + '" role="status"><b>' + esc(ok ? T("✅ البروفايل اتنشر على الموقع", "✅ The profile is live on the site") : T("اتحفظ — النشر هيتم في أقرب تحديث", "Saved — it will go live with the next update")) + "</b>"
      + "<span>" + esc(it.name || "") + "</span>"
      + (it.url ? '<a href="' + esc(it.url) + '" target="_blank" rel="noopener">' + esc(T("افتح صفحة الشركة ↗ (الصفحة الكاملة بتظهر بعد تحديث الموقع اليومي)", "Open the company page ↗ (the full page appears after the daily site update)")) + "</a>" : "") + "</div>";
  }
  function list() {
    var m = S.mine, h = '<div class="tm-h"><h2>' + esc(S.all ? T("كل بروفايلات اللوحة", "All profiles of this board") : T("البروفايلات اللي إنت ضفتها", "The profiles you added")) + "</h2>"
      + '<span class="tm-acts"><input class="tm-in" id="tpQ" placeholder="' + esc(T("بحث بالاسم…", "Search by name…")) + '" value="' + esc(S.q) + '" style="max-width:240px">'
      + (S.role !== "profiles" ? '<label><input type="checkbox" id="tpAll"' + (S.all ? " checked" : "") + "> " + esc(T("الكل", "All")) + "</label>" : "") + "</span></div>";
    if (!m) return h + '<p class="tm-load">⏳ ' + esc(T("جارٍ التحميل…", "Loading…")) + "</p>";
    if (!m.items.length) return h + '<p class="tm-lead">' + esc(T("لسه مفيش بروفايلات.", "No profiles yet.")) + "</p>";
    h += '<div class="tbl-s"><table class="tm-t" style="width:100%"><thead><tr><th>' + esc(T("الشركة", "Company")) + "</th><th>" + esc(T("القطاع", "Sector")) + "</th><th>" + esc(T("الحالة", "Status")) + "</th><th></th></tr></thead><tbody>";
    m.items.forEach(function (it) {
      var st = it.state === "published" ? T("منشور", "Live") : it.state === "hidden" ? T("مخفي", "Hidden") : T("في انتظار النشر", "Waiting to go live");
      h += "<tr><td><b dir=\"auto\">" + esc(it.name) + "</b>" + (it.url ? '<br><a href="' + esc(it.url) + '" target="_blank" rel="noopener"><small>' + esc(T("الصفحة ↗", "Page ↗")) + "</small></a>" : "") + "</td><td>" + esc(it.sector) + "</td><td>" + esc(st) + "</td><td>"
        + ((S.role !== "profiles" || it.created_by === String((S.user && S.user.email) || "").toLowerCase()) ? '<button class="btn btn-sm btn-line" type="button" data-act="edit" data-id="' + esc(it.id) + '">✏️ ' + esc(T("تعديل", "Edit")) + "</button>" : "") + "</td></tr>";
    });
    return h + "</tbody></table></div>";
  }
  function paint() {
    paintWho();
    app.innerHTML = tabs() + '<div class="tm-card">' + (S.view === "add" ? form() : list()) + "</div>";
  }
  function loadMine() {
    var p = "/team/profiles?limit=100" + (S.q ? "&q=" + encodeURIComponent(S.q) : "") + (S.all ? "&all=1" : "");
    call("GET", p).then(function (j) { S.mine = j; if (S.view === "mine") paint(); else paintTabsOnly(); }, function (e) { S.mine = { items: [], total: 0 }; S.err = errText(e); paint(); });
  }
  function paintTabsOnly() { var t = app.querySelector(".tm-tabs"); if (t) { var d = document.createElement("div"); d.innerHTML = tabs(); t.parentNode.replaceChild(d.firstChild, t); } }
  function collect(f) {
    var g = function (n) { var el = f.elements[n]; return el ? el.value : ""; };
    var lines = function (n) { return String(g(n) || "").split(/[\n،,]+/).map(line).filter(function (x) { return x; }).slice(0, 30); };
    var it = { name: line(g("name")), name_en: line(g("name_en")), type: g("type"), sector: g("sector"), gov: g("gov"), location: line(g("location")), website: line(g("website")), video: line(g("video")),
      description: String(g("description") || "").trim(), description_en: String(g("description_en") || "").trim(), products: lines("products"), products_en: lines("products_en") };
    if (S.logo) it.logo = S.logo;
    if (S.edit) { var o = {}; for (var k in it) if (Object.prototype.hasOwnProperty.call(it, k)) { var a = it[k], b = S.edit[k]; if (JSON.stringify(a) !== JSON.stringify(b == null ? (Object.prototype.toString.call(a) === "[object Array]" ? [] : "") : b)) o[k] = a; } return o; }
    for (var k2 in it) if (Object.prototype.hasOwnProperty.call(it, k2) && (it[k2] === "" || (it[k2] && it[k2].length === 0))) delete it[k2];
    return it;
  }
  function submit(f) {
    if (S.busy) return;
    var it = collect(f);
    if (!S.edit && (!it.name || !it.type || !it.sector || !it.gov)) { S.err = T("الاسم والنوع والقطاع والمحافظة مطلوبين.", "Name, type, sector and governorate are required."); S.res = null; paint(); return; }
    if (S.edit && !Object.keys(it).length) { S.err = T("مفيش تعديل.", "Nothing changed."); paint(); return; }
    S.busy = true; S.err = null; S.res = null; paint();
    var p = S.edit ? call("PUT", "/team/profiles/" + encodeURIComponent(S.edit.id), { item: it }) : call("POST", "/team/profiles", { item: it });
    p.then(function (r) {
      S.busy = false; S.res = r; S.logo = ""; if (S.edit) S.edit = r.item || null; else S.edit = null; if (!S.edit) { /* fresh form for the next company */ }
      S.mine = null; loadMine(); paint(); if (!S.edit) { var ff = document.getElementById("tpForm"); if (ff) ff.reset(); }
    }, function (e) { S.busy = false; S.err = errText(e); paint(); });
  }
  function upload(file) {
    if (!file) return;
    if (file.size > 5 * 1048576) { S.err = T("الصورة أكبر من 5 ميجا.", "The image is larger than 5 MB."); paint(); return; }
    S.logoBusy = true; S.err = null; paint();
    call("POST", "/team/profiles/logo?name=" + encodeURIComponent(file.name || "logo"), undefined, file).then(function (j) {
      S.logoBusy = false; S.logo = (j && j.media && (j.media.public_url || j.media.url)) || ""; paint();
    }, function (e) { S.logoBusy = false; S.err = errText(e); paint(); });
  }

  app.addEventListener("submit", function (ev) { if (ev.target && ev.target.id === "tpForm") { ev.preventDefault(); submit(ev.target); } });
  app.addEventListener("change", function (ev) {
    var t = ev.target;
    if (t && t.id === "tpLogo") upload(t.files && t.files[0]);
    if (t && t.id === "tpAll") { S.all = !!t.checked; S.mine = null; paint(); loadMine(); }
  });
  var qTimer = null;
  app.addEventListener("input", function (ev) { if (ev.target && ev.target.id === "tpQ") { S.q = line(ev.target.value); clearTimeout(qTimer); qTimer = setTimeout(function () { S.mine = null; loadMine(); }, 400); } });
  document.addEventListener("click", function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest("[data-act]") : null; if (!b) return;
    var act = b.getAttribute("data-act");
    if (act === "v-add") { S.view = "add"; S.res = null; S.err = null; paint(); }
    else if (act === "v-mine") { S.view = "mine"; S.err = null; paint(); if (!S.mine) loadMine(); }
    else if (act === "cancel") { S.edit = null; S.logo = ""; S.res = null; S.err = null; paint(); }
    else if (act === "edit") { var id = b.getAttribute("data-id"); (S.mine && S.mine.items || []).forEach(function (it) { if (it.id === id) S.edit = it; }); S.logo = ""; S.res = null; S.err = null; S.view = "add"; paint(); try { window.scrollTo(0, 0); } catch (e) {} }
    else if (act === "login") { if (A && A.open) A.open({ title: T("دخول فريق البروفايلات", "Profiles team sign-in") }).then(boot, function () {}); }
    else if (act === "switch" || act === "logout") { var p = A && A.logout && token() ? A.logout() : Promise.resolve(); Promise.resolve(p).then(null, function () {}).then(function () { S.user = null; paintWho(); if (act === "switch" && A && A.open) A.open({ title: T("دخول فريق البروفايلات", "Profiles team sign-in") }).then(boot, function () {}); else signInBox(); }); }
  });

  function boot() {
    box('<p class="tm-load">⏳ ' + esc(T("جارٍ التحميل…", "Loading…")) + "</p>");
    if (!A || !token()) { signInBox(); return; }
    call("GET", "/team/whoami").then(function (w) {
      S.user = w.user || null; S.role = String(w.role || "");
      if (!OK[S.role] && !w.profiles) { paintWho(); lockBox(); return; }
      paint(); loadMine();
    }, function (e) { if (e && e.status === 401) signInBox(); else if (e && e.status === 403) lockBox(); else box('<p class="tm-res draft">⚠️ ' + esc(errText(e)) + "</p>"); });
  }
  boot();
})();
