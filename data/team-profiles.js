/* «لوحة بروفايلات الشركات» — profiles-desk.html → /profiles-desk/ (owner 2026-12-15, 2026-12-16). ES5, no dependencies.
   One job only: company profiles of the directory («دليل الشركات») — they go LIVE at once (owner decision) — added and edited by the
   profiles team (owner / admin: any profile of this board), and since 2026-12-16 edited by the company itself with the user name +
   password the team gave it. Never «verified» (the admins' job). Every result shown is the SERVER's answer.
   Four buttons (owner 2026-12-16): «🖼️ ميديا» (product cards with photos, a photo gallery, YouTube videos), «🔗 السوشيال», «📞 الأرقام»
   (phones + WhatsApp), «✉️ الإيميل». Phones / e-mails go in their own fields only — the texts (about, products) still refuse them.
   Who: team roles profiles | admin | manager | owner (GET /api/team/whoami), or a company account («pc1» token, sessionStorage mig-pc).
   API (Worker; JSON; errors {error, code, errors?:[{field, msg}]}):
     team:    GET /api/team/whoami · GET /api/team/profiles?q=&page=&all=1 · POST /api/team/profiles {item} · PUT /api/team/profiles/:id {item}
              POST /api/team/profiles/logo|media?name= (image body) → {media}
              GET|PUT|DELETE /api/team/profiles/:id/client {username, password} → {client}   (the company's account)
     company: POST /api/team/client/login {username, password} → {token} · GET|PUT /api/team/client/profile · POST /api/team/client/logo|media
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
  var SOCIAL = [["facebook", "فيسبوك", "Facebook"], ["instagram", "إنستجرام", "Instagram"], ["linkedin", "لينكدإن", "LinkedIn"], ["x", "X (تويتر)", "X (Twitter)"], ["youtube", "يوتيوب", "YouTube"], ["tiktok", "تيك توك", "TikTok"]];
  var GOVS = ((window.MIGREG && window.MIGREG.list) || []).map(function (g) { var en = (g[3] || []).filter(function (x) { return !/[؀-ۿ]/.test(x); })[0] || g[1]; return [g[0], g[1], en]; });
  var SECTORS = (window.MIGSECTORS || []).map(function (s) { return [s[0], s[1] || s[0]]; });
  var PCK = "mig-pc";
  var S = { role: "", user: null, client: null, view: "add", edit: null, mine: null, q: "", all: false, busy: false, res: null, err: null,
    logo: "", up: "", panel: "", draft: null, pm: null, gallery: null, acct: null, acctBusy: false, acctMsg: null, clientForm: false, eafid: null };

  function esc(x) { return String(x == null ? "" : x).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function line(s) { return String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim(); }
  function isArr(x) { return Object.prototype.toString.call(x) === "[object Array]"; }
  function pcTok() { try { return window.sessionStorage.getItem(PCK) || ""; } catch (e) { return ""; } }
  function pcSet(t) { try { if (t) window.sessionStorage.setItem(PCK, t); else window.sessionStorage.removeItem(PCK); } catch (e) {} }
  function token() { return S.client ? pcTok() : (A && A.token && A.token()) || ""; }
  function call(method, path, body, raw, tok) {
    return new Promise(function (res, rej) {
      if (!window.fetch) { rej({ code: "offline" }); return; }
      var h = { Accept: "application/json" }, tk = tok !== undefined ? tok : token();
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
  var FIELD_NAME = { name: T("اسم الشركة", "Company name"), sector: T("القطاع", "Sector"), type: T("النوع", "Type"), gov: T("المحافظة", "Governorate"), website: T("الموقع", "Website"), logo: T("اللوجو", "Logo"),
    description: T("النبذة", "About"), products: T("المنتجات", "Products"), phones: T("الأرقام", "Phones"), whatsapp: T("واتساب", "WhatsApp"), emails: T("الإيميل", "E-mail"), social: T("السوشيال", "Social links"),
    videos: T("الفيديوهات", "Videos"), gallery: T("معرض الصور", "Photo gallery"), pmedia: T("ميديا المنتجات", "Product media"), username: T("اسم المستخدم", "User name"), password: T("الباسورد", "Password") };
  function errText(e) {
    if (!e) return T("حصلت مشكلة، جرّب تاني.", "Something went wrong, please try again.");
    var c = String(e.code || "");
    if (c === "offline") return T("ماقدرناش نوصل للسيرفر، ومحصلش أي حفظ. البيانات لسه في الفورم — جرّب تاني.", "We couldn't reach the server; nothing was saved. Your data is still in the form — try again.");
    if (e.status === 401 && c !== "wrong") return T("الجلسة انتهت. ادخل تاني، ومحصلش أي حفظ.", "Your session ended. Sign in again; nothing was saved.");
    if (c === "invalid_contact" || c === "contact_in_text") return T("الأرقام والإيميلات تتكتب في أزرارها بس («📞 الأرقام» و«✉️ الإيميل»)، مش في النبذة أو المنتجات.", "Phones and e-mails go in their own buttons only (📞 Phones, ✉️ E-mail), not in the texts.");
    if (c === "not_yours") return T("تقدر تعدّل البروفايلات اللي إنت ضفتها بس.", "You can edit only the profiles you added.");
    if (c === "rate_limited") return T("محاولات كتير — استنى شوية وجرّب تاني.", "Too many entries — wait a little and try again.");
    if (c === "clients_off") return T("حسابات الشركات لسه مش متفعّلة على السيرفر — كلّم الإدارة.", "Company accounts are not enabled on the server yet — ask the admins.");
    var msg = e.error || c;
    if (e.errors && e.errors.length) msg = e.errors.map(function (x) { return (FIELD_NAME[x.field] ? FIELD_NAME[x.field] + ": " : "") + (x.msg || x.code || ""); }).join(" · ");
    return msg;
  }

  function paintWho() {
    if (!whoEl) return;
    var who = S.client ? T("حساب الشركة: ", "Company account: ") + S.client.username : S.user ? S.user.email || "" : "";
    whoEl.innerHTML = who ? '<span class="tm-c">' + esc(who) + "</span> " + '<button class="btn btn-sm btn-line" type="button" data-act="logout">' + esc(T("خروج", "Sign out")) + "</button>" : "";
  }
  function box(html) { app.innerHTML = '<div class="tm-card">' + html + "</div>"; }
  function signInBox() {
    var h = "<h2>" + esc(T("ادخل اللوحة", "Sign in")) + "</h2>"
      + '<p class="tm-lead">' + esc(T("فريق البروفايلات: ادخل بإيميلك وهيوصلك كود. الشركات: ادخلوا باسم المستخدم والباسورد اللي استلمتوهم من فريق المنصة.", "Profiles team: sign in with your e-mail and you will get a code. Companies: sign in with the user name and password the platform team gave you.")) + "</p>"
      + '<div class="tm-acts"><button class="btn btn-green" type="button" data-act="login">' + esc(T("دخول الفريق", "Team sign-in")) + "</button>"
      + '<button class="btn btn-line" type="button" data-act="c-show">🏭 ' + esc(T("دخول الشركات", "Company sign-in")) + "</button></div>";
    if (S.clientForm) h += '<form id="tpCLogin" class="tm-grid" autocomplete="on" novalidate style="margin-top:14px">'
      + fld(T("اسم المستخدم", "User name"), '<input name="username" autocomplete="username" dir="ltr" maxlength="40" required>', true)
      + fld(T("الباسورد", "Password"), '<input name="password" type="password" autocomplete="current-password" dir="ltr" maxlength="128" required>', true)
      + '<div class="tm-f wide"><div class="tm-acts"><button class="btn btn-green tm-big" type="submit"' + (S.busy ? " disabled" : "") + ">" + esc(S.busy ? T("جارٍ الدخول…", "Signing in…") : T("دخول", "Sign in")) + "</button></div></div></form>";
    if (S.err) h += '<p class="tm-res draft" role="alert">⚠️ ' + esc(S.err) + "</p>";
    box(h);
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
  /* the value shown in the form: what the user typed (S.draft, kept across repaints), else the saved profile */
  function val(it, k) {
    var v = S.draft && Object.prototype.hasOwnProperty.call(S.draft, k) ? S.draft[k] : it && it[k] != null ? it[k] : "";
    return isArr(v) ? v.join("\n") : v;
  }
  function soc(it, k) { var d = S.draft && S.draft["s_" + k] != null ? S.draft["s_" + k] : it && it.social && it.social[k] || ""; return d; }

  function tabs() {
    if (S.client) return "";
    return '<div class="tm-tabs" role="tablist">'
      + '<button class="tm-tab" type="button" role="tab" aria-selected="' + (S.view === "add" ? "true" : "false") + '" data-act="v-add">➕ ' + esc(S.edit ? T("تعديل بروفايل", "Edit a profile") : T("إضافة بروفايل", "Add a profile")) + "</button>"
      + '<button class="tm-tab" type="button" role="tab" aria-selected="' + (S.view === "mine" ? "true" : "false") + '" data-act="v-mine">📋 ' + esc(T("بروفايلاتي", "My profiles")) + (S.mine ? ' <span class="n">' + esc(S.mine.total) + "</span>" : "") + "</button></div>";
  }
  function imgTag(u, h) { return '<img src="' + esc(u) + '" alt="" loading="lazy" style="height:' + (h || 64) + 'px;max-width:120px;object-fit:cover;border-radius:8px;border:1px solid var(--line);background:#fff">'; }
  function panelBtn(k, icon, ar, en, n) {
    var on = S.panel === k;
    return '<button class="btn ' + (on ? "btn-green" : "btn-line") + '" type="button" data-act="panel" data-k="' + k + '" aria-expanded="' + (on ? "true" : "false") + '">' + icon + " " + esc(T(ar, en)) + (n ? ' <span class="n">' + n + "</span>" : "") + "</button>";
  }
  function panelBox(k, inner) { return '<div class="tm-f wide tp-panel" data-panel="' + k + '"' + (S.panel === k ? "" : ' hidden') + ' style="border:2px dashed var(--line);border-radius:14px;padding:14px">' + inner + "</div>"; }
  var BADGE_AR = "موثّق وعضو في الجمعية المصرية للتنمية الصناعية", BADGE_EN = "Verified member of the Egypt Industrial Development Association";
  function eafidOn(it) { return S.eafid != null ? S.eafid : !!(it && +it.eafid_member); }
  /* «🏅 موثّق وعضو في الجمعية المصرية» (owner 2026-12-16): the team's button; the company's own account only sees it */
  function eafidRow(it) {
    var on = eafidOn(it);
    if (S.client) return on ? '<div class="tm-f wide"><span class="tm-res" style="display:inline-block">🏅 ' + esc(T(BADGE_AR, BADGE_EN)) + "</span></div>" : "";
    return '<div class="tm-f wide"><button class="btn ' + (on ? "btn-green" : "btn-line") + ' tm-big" type="button" data-act="eafid" aria-pressed="' + (on ? "true" : "false") + '">'
      + (on ? "✅ 🏅 " : "⬜ 🏅 ") + esc(T("موثّق وعضو في الجمعية المصرية", "Verified · member of the Egyptian association")) + "</button>"
      + '<small class="tm-lead" style="margin:4px 0 0">' + esc(T("دوس عليه لو الشركة عضو فعلاً في الجمعية المصرية للتنمية الصناعية — بيظهر علامة 🏅 واضحة على صفحة الشركة.", "Press it only if the company really is a member of the association — a clear 🏅 badge shows on its page.")) + "</small></div>";
  }
  function mediaPanel(it) {
    var pm = S.pm || [], g = S.gallery || [];
    var h = "<h3 style=\"margin:0 0 6px\">🖼️ " + esc(T("ميديا المنتجات", "Product media")) + "</h3>"
      + '<p class="tm-lead" style="margin:0 0 10px">' + esc(T("لكل منتج: اسمه، وصف قصير، وصور (لحد 6 صور، الصورة ٣٠٠×٣٠٠ على الأقل).", "For each product: its name, a short description and photos (up to 6, at least 300×300).")) + "</p>";
    pm.forEach(function (p, i) {
      h += '<div class="tm-grid" style="border:1px solid var(--line);border-radius:12px;padding:10px;margin-bottom:10px">'
        + fld(T("اسم المنتج", "Product name"), '<input data-pm="' + i + '" data-pk="name" maxlength="120" value="' + esc(p.name) + '" dir="auto">', true)
        + fld(T("وصف قصير", "Short description"), '<input data-pm="' + i + '" data-pk="desc" maxlength="600" value="' + esc(p.desc) + '" dir="auto">', false)
        + '<div class="tm-f wide"><span class="tm-acts">' + (p.images || []).map(function (u, j) { return '<span style="position:relative;display:inline-block">' + imgTag(u) + '<button class="btn btn-sm btn-line" type="button" data-act="pm-img-x" data-i="' + i + '" data-j="' + j + '" aria-label="' + esc(T("شيل الصورة", "Remove photo")) + '" style="position:absolute;top:-8px;inset-inline-end:-8px;min-height:0;padding:0 6px">×</button></span>'; }).join("")
        + ((p.images || []).length < 6 ? '<label class="btn btn-sm btn-line" style="cursor:pointer">📷 ' + esc(T("ضيف صور", "Add photos")) + '<input type="file" data-up="pm" data-i="' + i + '" accept="image/jpeg,image/png,image/webp" multiple hidden></label>' : "")
        + '<button class="btn btn-sm btn-line" type="button" data-act="pm-x" data-i="' + i + '">🗑️ ' + esc(T("امسح المنتج", "Remove product")) + "</button></span></div></div>";
    });
    h += '<div class="tm-acts" style="margin-bottom:14px"><button class="btn btn-line" type="button" data-act="pm-add">➕ ' + esc(T("ضيف منتج", "Add a product")) + "</button></div>";
    h += "<h3 style=\"margin:8px 0 6px\">📸 " + esc(T("معرض صور الشركة", "Company photo gallery")) + "</h3>"
      + '<p class="tm-lead" style="margin:0 0 8px">' + esc(T("صور المصنع وخطوط الإنتاج — لحد 20 صورة.", "Photos of the factory and its lines — up to 20.")) + "</p>"
      + '<div class="tm-acts" style="margin-bottom:14px">' + g.map(function (u, j) { return '<span style="position:relative;display:inline-block">' + imgTag(u, 72) + '<button class="btn btn-sm btn-line" type="button" data-act="g-x" data-j="' + j + '" aria-label="' + esc(T("شيل الصورة", "Remove photo")) + '" style="position:absolute;top:-8px;inset-inline-end:-8px;min-height:0;padding:0 6px">×</button></span>'; }).join("")
      + (g.length < 20 ? '<label class="btn btn-sm btn-line" style="cursor:pointer">📷 ' + esc(T("ضيف صور", "Add photos")) + '<input type="file" data-up="g" accept="image/jpeg,image/png,image/webp" multiple hidden></label>' : "") + "</div>";
    h += fld(T("فيديوهات يوتيوب (كل رابط في سطر، لحد 10)", "YouTube videos (one link per line, up to 10)"), '<textarea name="videos" class="sm" dir="ltr" placeholder="https://www.youtube.com/watch?v=">' + esc(val(it, "videos") || (it && it.video && !(S.draft && S.draft.videos != null) && !(it.videos && it.videos.length) ? it.video : "")) + "</textarea>", false, true);
    if (S.up) h += '<p class="tm-load">⏳ ' + esc(T("جارٍ رفع الصور…", "Uploading photos…")) + "</p>";
    return h;
  }
  function form() {
    var it = S.edit || {}, sectors = SECTORS.slice();
    if (it.sector && !sectors.some(function (s) { return s[0] === it.sector; })) sectors.unshift([it.sector, it.sector]);
    if (!S.pm) S.pm = (it.pmedia || []).map(function (p) { return { name: p.name || "", desc: p.desc || "", images: (p.images || []).slice() }; });
    if (!S.gallery) S.gallery = (it.gallery || []).slice();
    var logo = S.logo || it.logo || "", nSoc = 0, k;
    for (k in (it.social || {})) if (it.social[k]) nSoc++;
    var title = S.client ? T("بروفايل شركتك: ", "Your company profile: ") + (it.name || "") : S.edit ? T("تعديل بروفايل: ", "Edit profile: ") + (it.name || "") : T("إضافة بروفايل شركة جديد", "Add a new company profile");
    var h = "<h2>" + esc(title) + "</h2>"
      + '<p class="tm-lead">' + esc(T("أي تعديل بينزل على الموقع على طول. الأرقام والإيميلات تتكتب في أزرارها بس.", "Every change goes live at once. Phones and e-mails go in their own buttons only.")) + "</p>"
      + '<form id="tpForm" class="tm-grid" autocomplete="off" novalidate>'
      + fld(T("اسم الشركة (عربي)", "Company name (Arabic)"), '<input name="name" maxlength="160" required value="' + esc(val(it, "name")) + '" dir="auto">', true)
      + fld(T("اسم الشركة (إنجليزي)", "Company name (English)"), '<input name="name_en" maxlength="160" value="' + esc(val(it, "name_en")) + '" dir="ltr">', false)
      + fld(T("النوع", "Type"), '<select name="type" required>' + opt(TYPES.map(function (t) { return [t[0], t[0], t[1]]; }), val(it, "type"), T("اختار…", "Choose…")) + "</select>", true)
      + fld(T("القطاع", "Sector"), '<select name="sector" required>' + opt(sectors.map(function (s) { return [s[0], s[0], s[1]]; }), val(it, "sector"), T("اختار…", "Choose…")) + "</select>", true)
      + fld(T("المحافظة", "Governorate"), '<select name="gov" required>' + opt(GOVS, val(it, "gov"), T("اختار…", "Choose…")) + "</select>", true)
      + fld(T("العنوان / المنطقة", "Address / area"), '<input name="location" maxlength="160" value="' + esc(val(it, "location")) + '" dir="auto">', false)
      + fld(T("الموقع الإلكتروني", "Website"), '<input name="website" type="url" maxlength="300" placeholder="https://" value="' + esc(val(it, "website")) + '" dir="ltr">', false)
      + fld(T("اللوجو", "Logo"), '<span class="tm-acts">' + (logo ? imgTag(logo, 56) : "") + '<input type="file" id="tpLogo" accept="image/jpeg,image/png,image/webp">' + (S.up === "logo" ? " ⏳" : "") + "</span>", false)
      + fld(T("نبذة عن الشركة (عربي)", "About the company (Arabic)"), '<textarea name="description" maxlength="2000" dir="auto">' + esc(val(it, "description")) + "</textarea>", false, true)
      + fld(T("نبذة (إنجليزي)", "About (English)"), '<textarea name="description_en" maxlength="2000" dir="ltr">' + esc(val(it, "description_en")) + "</textarea>", false, true)
      + fld(T("المنتجات (كل منتج في سطر)", "Products (one per line)"), '<textarea name="products" class="sm" dir="auto">' + esc(val(it, "products")) + "</textarea>", false)
      + fld(T("المنتجات بالإنجليزي (كل منتج في سطر)", "Products in English (one per line)"), '<textarea name="products_en" class="sm" dir="ltr">' + esc(val(it, "products_en")) + "</textarea>", false)
      + eafidRow(it)
      + '<div class="tm-f wide"><div class="tm-acts">'
      + panelBtn("media", "🖼️", "ميديا", "Media", (S.pm.length + S.gallery.length) || "")
      + panelBtn("social", "🔗", "السوشيال", "Social links", nSoc || "")
      + panelBtn("phones", "📞", "الأرقام", "Phones", ((it.phones || []).length + (it.whatsapp || []).length) || "")
      + panelBtn("emails", "✉️", "الإيميل", "E-mail", (it.emails || []).length || "") + "</div></div>"
      + panelBox("media", mediaPanel(it))
      + panelBox("social", '<h3 style="margin:0 0 8px">🔗 ' + esc(T("لينكات السوشيال", "Social links")) + '</h3><div class="tm-grid">' + SOCIAL.map(function (s) { return fld(EN ? s[2] : s[1], '<input name="s_' + s[0] + '" type="url" maxlength="300" placeholder="https://" value="' + esc(soc(it, s[0])) + '" dir="ltr">', false); }).join("") + "</div>")
      + panelBox("phones", '<h3 style="margin:0 0 8px">📞 ' + esc(T("أرقام الشركة", "Company phones")) + '</h3><div class="tm-grid">'
        + fld(T("أرقام التليفون (كل رقم في سطر، لحد 5)", "Phone numbers (one per line, up to 5)"), '<textarea name="phones" class="sm" dir="ltr" placeholder="0223456789">' + esc(val(it, "phones")) + "</textarea>", false)
        + fld(T("أرقام واتساب (كل رقم في سطر، لحد 3)", "WhatsApp numbers (one per line, up to 3)"), '<textarea name="whatsapp" class="sm" dir="ltr" placeholder="01001234567">' + esc(val(it, "whatsapp")) + "</textarea>", false) + "</div>"
        + '<p class="tm-lead" style="margin:8px 0 0">' + esc(T("الأرقام دي بتظهر لزوار صفحة الشركة. حطوا أرقام الشركة اللي موافقة تتنشر بس.", "These numbers are shown to visitors of the company page. Use only numbers the company agrees to publish.")) + "</p>")
      + panelBox("emails", '<h3 style="margin:0 0 8px">✉️ ' + esc(T("إيميلات الشركة", "Company e-mails")) + "</h3>"
        + fld(T("الإيميلات (كل إيميل في سطر، لحد 5)", "E-mails (one per line, up to 5)"), '<textarea name="emails" class="sm" dir="ltr" placeholder="info@company.com">' + esc(val(it, "emails")) + "</textarea>", false, true)
        + '<p class="tm-lead" style="margin:8px 0 0">' + esc(T("الإيميلات دي بتظهر لزوار صفحة الشركة.", "These e-mails are shown to visitors of the company page.")) + "</p>")
      + '<div class="tm-f wide"><div class="tm-acts"><button class="btn btn-green tm-big" type="submit"' + (S.busy || S.up ? " disabled" : "") + ">" + esc(S.busy ? T("جارٍ الحفظ…", "Saving…") : S.edit ? T("💾 احفظ التعديل", "💾 Save changes") : T("✅ أضف البروفايل", "✅ Add the profile")) + "</button>"
      + (S.edit && !S.client ? '<button class="btn btn-line" type="button" data-act="cancel">' + esc(T("إلغاء التعديل", "Cancel editing")) + "</button>" : "") + "</div></div></form>";
    if (S.err) h += '<p class="tm-res draft" role="alert">⚠️ ' + esc(S.err) + "</p>";
    if (S.res) h += resBox(S.res);
    if (S.edit && !S.client) h += acctBox();
    return h;
  }
  /* «🔐 حساب الشركة» — the team gives the company a user name + password to edit its own profile */
  function acctBox() {
    var a = S.acct, h = '<div class="tm-card" style="margin-top:16px;border:2px solid var(--line)"><h3 style="margin:0 0 6px">🔐 ' + esc(T("حساب الشركة (عشان تعدّل بروفايلها بنفسها)", "Company account (to edit its own profile)")) + "</h3>";
    if (a === null) return h + '<p class="tm-load">⏳ ' + esc(T("جارٍ التحميل…", "Loading…")) + "</p></div>";
    if (a && a.username) h += '<p class="tm-lead" style="margin:0 0 8px">' + esc(T("اسم المستخدم: ", "User name: ")) + '<b dir="ltr">' + esc(a.username) + "</b>" + (a.disabled ? " — " + esc(T("موقوف", "stopped")) : "") + (a.last_login ? " · " + esc(T("آخر دخول: ", "Last sign-in: ")) + esc(String(a.last_login).slice(0, 16).replace("T", " ")) : " · " + esc(T("لسه مادخلش", "not signed in yet"))) + "</p>";
    else h += '<p class="tm-lead" style="margin:0 0 8px">' + esc(T("مفيش حساب للشركة لسه. اختار اسم مستخدم وباسورد وسلّمهم للعميل.", "No company account yet. Choose a user name and password and hand them to the client.")) + "</p>";
    h += '<form id="tpAcct" class="tm-grid" autocomplete="off" novalidate>'
      + fld(T("اسم المستخدم (إنجليزي)", "User name"), '<input name="username" dir="ltr" maxlength="40" value="' + esc((a && a.username) || "") + '" placeholder="company-name" autocomplete="off">', true)
      + fld(a && a.username ? T("باسورد جديد (سيبه فاضي لو مش هتغيّره)", "New password (blank keeps the old one)") : T("الباسورد (8 حروف على الأقل)", "Password (at least 8 characters)"), '<span class="tm-acts" style="flex-wrap:nowrap"><input name="password" dir="ltr" maxlength="128" autocomplete="new-password" style="flex:1"><button class="btn btn-sm btn-line" type="button" data-act="pw-gen">🎲 ' + esc(T("اعمل باسورد", "Generate")) + "</button></span>", !(a && a.username))
      + '<div class="tm-f wide"><div class="tm-acts"><button class="btn btn-green" type="submit"' + (S.acctBusy ? " disabled" : "") + ">" + esc(a && a.username ? T("💾 احفظ الحساب", "💾 Save the account") : T("➕ اعمل حساب للشركة", "➕ Create the account")) + "</button>"
      + (a && a.username && !a.disabled ? '<button class="btn btn-line" type="button" data-act="acct-off">⛔ ' + esc(T("أوقف الحساب", "Stop the account")) + "</button>" : "") + "</div></div></form>";
    if (S.acctMsg) h += '<p class="tm-res' + (S.acctMsg.ok ? "" : " draft") + '" role="status">' + S.acctMsg.html + "</p>";
    return h + "</div>";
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
      h += "<tr><td><b dir=\"auto\">" + esc(it.name) + "</b>" + (+it.eafid_member ? ' <span title="' + esc(T(BADGE_AR, BADGE_EN)) + '">🏅</span>' : "") + (it.url ? '<br><a href="' + esc(it.url) + '" target="_blank" rel="noopener"><small>' + esc(T("الصفحة ↗", "Page ↗")) + "</small></a>" : "") + "</td><td>" + esc(it.sector) + "</td><td>" + esc(st) + "</td><td>"
        + ((S.role !== "profiles" || it.created_by === String((S.user && S.user.email) || "").toLowerCase()) ? '<button class="btn btn-sm btn-line" type="button" data-act="edit" data-id="' + esc(it.id) + '">✏️ ' + esc(T("تعديل", "Edit")) + "</button>" : "") + "</td></tr>";
    });
    return h + "</tbody></table></div>";
  }
  /* keep what the user typed across repaints */
  function snap() {
    if (S.noSnap) { S.noSnap = false; return; }
    var f = document.getElementById("tpForm"); if (!f) return;
    var d = {}, i, el;
    for (i = 0; i < f.elements.length; i++) { el = f.elements[i]; if (el.name && el.type !== "file") d[el.name] = el.value; }
    var pms = f.querySelectorAll("[data-pm]");
    for (i = 0; i < pms.length; i++) { el = pms[i]; var n = +el.getAttribute("data-pm"); if (S.pm && S.pm[n]) S.pm[n][el.getAttribute("data-pk")] = el.value; }
    S.draft = d;
  }
  function paint() {
    snap(); paintWho();
    app.innerHTML = tabs() + '<div class="tm-card">' + (S.view === "add" ? form() : list()) + "</div>";
  }
  function freshForm() { S.noSnap = true; S.eafid = null; S.draft = null; S.pm = null; S.gallery = null; S.logo = ""; S.panel = ""; S.acct = null; S.acctMsg = null; }
  function loadMine() {
    if (S.client) return;
    var p = "/team/profiles?limit=100" + (S.q ? "&q=" + encodeURIComponent(S.q) : "") + (S.all ? "&all=1" : "");
    call("GET", p).then(function (j) { S.mine = j; if (S.view === "mine") paint(); else paintTabsOnly(); }, function (e) { S.mine = { items: [], total: 0 }; S.err = errText(e); paint(); });
  }
  function loadAcct() {
    if (!S.edit || S.client) return;
    S.acct = null;
    call("GET", "/team/profiles/" + encodeURIComponent(S.edit.id) + "/client").then(function (j) { S.acct = j.client || false; paint(); }, function (e) { S.acct = false; S.acctMsg = { ok: false, html: "⚠️ " + esc(errText(e)) }; paint(); });
  }
  function paintTabsOnly() { var t = app.querySelector(".tm-tabs"); if (t) { var d = document.createElement("div"); d.innerHTML = tabs(); t.parentNode.replaceChild(d.firstChild, t); } }
  function lines(s, max) { return String(s || "").split(/[\n،,]+/).map(line).filter(function (x) { return x; }).slice(0, max || 30); }
  function collect(f) {
    snap();
    var d = S.draft || {}, g = function (n) { return d[n] != null ? d[n] : ""; };
    var social = {}; SOCIAL.forEach(function (s) { var u = line(g("s_" + s[0])); if (u) social[s[0]] = u; });
    var it = { name: line(g("name")), name_en: line(g("name_en")), type: g("type"), sector: g("sector"), gov: g("gov"), location: line(g("location")), website: line(g("website")),
      description: String(g("description") || "").trim(), description_en: String(g("description_en") || "").trim(), products: lines(g("products")), products_en: lines(g("products_en")),
      social: social, phones: lines(g("phones"), 5), whatsapp: lines(g("whatsapp"), 3), emails: lines(g("emails"), 5), videos: String(g("videos") || "").split(/\s+/).filter(function (x) { return x; }).slice(0, 10),
      eafid_member: eafidOn(S.edit) ? 1 : 0, gallery: (S.gallery || []).slice(), pmedia: (S.pm || []).filter(function (p) { return line(p.name) || (p.images || []).length; }).map(function (p) { return { name: line(p.name), desc: line(p.desc), images: (p.images || []).slice() }; }) };
    if (S.logo) it.logo = S.logo;
    if (S.client) delete it.eafid_member;
    if (S.edit) {
      var o = {}, k;
      for (k in it) if (Object.prototype.hasOwnProperty.call(it, k)) {
        var a = it[k], b = S.edit[k], empty = isArr(a) ? [] : typeof a === "object" ? {} : typeof a === "number" ? 0 : "";
        if (typeof a === "number") b = +b || 0;
        if (JSON.stringify(a) !== JSON.stringify(b == null || b === "" ? empty : b)) o[k] = a;
      }
      return o;
    }
    if (!it.eafid_member) delete it.eafid_member;
    for (var k2 in it) if (Object.prototype.hasOwnProperty.call(it, k2)) { var v = it[k2]; if (v === "" || (isArr(v) && !v.length) || (v && typeof v === "object" && !isArr(v) && !Object.keys(v).length)) delete it[k2]; }
    return it;
  }
  function submit(f) {
    if (S.busy || S.up) return;
    var it = collect(f);
    if (!S.edit && (!it.name || !it.type || !it.sector || !it.gov)) { S.err = T("الاسم والنوع والقطاع والمحافظة مطلوبين.", "Name, type, sector and governorate are required."); S.res = null; paint(); return; }
    if (S.edit && !Object.keys(it).length) { S.err = T("مفيش تعديل.", "Nothing changed."); paint(); return; }
    S.busy = true; S.err = null; S.res = null; paint();
    var p = S.client ? call("PUT", "/team/client/profile", { item: it }) : S.edit ? call("PUT", "/team/profiles/" + encodeURIComponent(S.edit.id), { item: it }) : call("POST", "/team/profiles", { item: it });
    p.then(function (r) {
      var wasEdit = !!S.edit;
      S.busy = false; S.res = r; freshForm();
      S.edit = wasEdit ? r.item || null : null;
      if (S.edit && !S.client) loadAcct();
      S.mine = null; loadMine(); paint();
    }, function (e) { S.busy = false; S.err = errText(e); paint(); });
  }
  function upPath(kind) { return S.client ? "/team/client/" + (kind === "logo" ? "logo" : "media") : "/team/profiles/" + (kind === "logo" ? "logo" : "media"); }
  function uploadOne(file, kind) {
    return call("POST", upPath(kind) + "?name=" + encodeURIComponent(file.name || "image"), undefined, file).then(function (j) { return (j && j.media && (j.media.public_url || j.media.url)) || ""; });
  }
  /* upload a set of files one after the other; done(urls) */
  function uploadMany(files, kind, room, done) {
    var list = [], i;
    for (i = 0; i < files.length && list.length < room; i++) {
      if (files[i].size > 5 * 1048576) { S.err = T("صورة أكبر من 5 ميجا اتشالت: ", "A photo larger than 5 MB was skipped: ") + files[i].name; continue; }
      list.push(files[i]);
    }
    if (!list.length) { paint(); return; }
    snap(); S.up = kind; paint();
    var out = [], k = 0;
    (function next() {
      if (k >= list.length) { S.up = ""; done(out); paint(); return; }
      uploadOne(list[k++], kind).then(function (u) { if (u) out.push(u); next(); }, function (e) { S.err = errText(e); S.up = ""; done(out); paint(); });
    })();
  }
  function acctSave(f) {
    if (S.acctBusy || !S.edit) return;
    var u = line(f.elements.username.value).toLowerCase(), pw = f.elements.password.value || "";
    S.acctBusy = true; S.acctMsg = null; snap(); paint();
    call("PUT", "/team/profiles/" + encodeURIComponent(S.edit.id) + "/client", { username: u, password: pw }).then(function (j) {
      S.acctBusy = false; S.acct = j.client || false;
      S.acctMsg = { ok: true, html: "✅ " + esc(T("اتحفظ. سلّم العميل البيانات دي:", "Saved. Hand these to the client:")) + '<br><span dir="ltr">' + esc(T("الرابط: ", "Link: ")) + esc(location.origin + "/profiles-desk/") + "<br>" + esc(T("اسم المستخدم: ", "User name: ")) + "<b>" + esc(j.client && j.client.username || u) + "</b>" + (pw ? "<br>" + esc(T("الباسورد: ", "Password: ")) + "<b>" + esc(pw) + "</b>" : "") + "</span><br><small>" + esc(T("الباسورد مش بيتعرض تاني بعد ما تقفل الصفحة.", "The password is not shown again once you leave this page.")) + "</small>" };
      paint();
    }, function (e) { S.acctBusy = false; S.acctMsg = { ok: false, html: "⚠️ " + esc(errText(e)) }; paint(); });
  }
  function genPw() {
    var c = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789", out = "", i, r = new Uint32Array(12);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(r); else for (i = 0; i < 12; i++) r[i] = Math.floor(Math.random() * 1e9);
    for (i = 0; i < 12; i++) out += c.charAt(r[i] % c.length);
    return out;
  }

  app.addEventListener("submit", function (ev) {
    var t = ev.target; if (!t) return;
    if (t.id === "tpForm") { ev.preventDefault(); submit(t); }
    else if (t.id === "tpAcct") { ev.preventDefault(); acctSave(t); }
    else if (t.id === "tpCLogin") { ev.preventDefault(); clientLogin(t); }
  });
  app.addEventListener("change", function (ev) {
    var t = ev.target; if (!t) return;
    if (t.id === "tpLogo" && t.files && t.files[0]) uploadMany([t.files[0]], "logo", 1, function (u) { if (u[0]) S.logo = u[0]; });
    var up = t.getAttribute && t.getAttribute("data-up");
    if (up === "g" && t.files) uploadMany(t.files, "media", 20 - (S.gallery || []).length, function (u) { S.gallery = (S.gallery || []).concat(u).slice(0, 20); });
    if (up === "pm" && t.files) { var i = +t.getAttribute("data-i"); if (S.pm && S.pm[i]) uploadMany(t.files, "media", 6 - (S.pm[i].images || []).length, function (u) { S.pm[i].images = (S.pm[i].images || []).concat(u).slice(0, 6); }); }
    if (t.id === "tpAll") { S.all = !!t.checked; S.mine = null; paint(); loadMine(); }
  });
  var qTimer = null;
  app.addEventListener("input", function (ev) { if (ev.target && ev.target.id === "tpQ") { S.q = line(ev.target.value); clearTimeout(qTimer); qTimer = setTimeout(function () { S.mine = null; loadMine(); }, 400); } });
  document.addEventListener("click", function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest("[data-act]") : null; if (!b) return;
    var act = b.getAttribute("data-act"), i, j;
    if (act === "v-add") { S.view = "add"; S.res = null; S.err = null; paint(); }
    else if (act === "v-mine") { snap(); S.view = "mine"; S.err = null; paint(); if (!S.mine) loadMine(); }
    else if (act === "panel") {
      var k = b.getAttribute("data-k"); S.panel = S.panel === k ? "" : k;
      var ps = app.querySelectorAll(".tp-panel"); for (i = 0; i < ps.length; i++) { if (ps[i].getAttribute("data-panel") === S.panel) ps[i].removeAttribute("hidden"); else ps[i].setAttribute("hidden", ""); }
      var bs = app.querySelectorAll('[data-act="panel"]'); for (i = 0; i < bs.length; i++) { var on = bs[i].getAttribute("data-k") === S.panel; bs[i].className = "btn " + (on ? "btn-green" : "btn-line"); bs[i].setAttribute("aria-expanded", on ? "true" : "false"); }
    }
    else if (act === "eafid") { snap(); S.eafid = !eafidOn(S.edit); paint(); }
    else if (act === "pm-add") { snap(); S.pm = (S.pm || []).concat([{ name: "", desc: "", images: [] }]).slice(0, 30); paint(); }
    else if (act === "pm-x") { snap(); i = +b.getAttribute("data-i"); S.pm.splice(i, 1); paint(); }
    else if (act === "pm-img-x") { snap(); i = +b.getAttribute("data-i"); j = +b.getAttribute("data-j"); if (S.pm[i]) S.pm[i].images.splice(j, 1); paint(); }
    else if (act === "g-x") { snap(); j = +b.getAttribute("data-j"); S.gallery.splice(j, 1); paint(); }
    else if (act === "pw-gen") { var pf = app.querySelector('#tpAcct input[name="password"]'); if (pf) pf.value = genPw(); }
    else if (act === "acct-off") {
      if (!S.edit || S.acctBusy) return;
      S.acctBusy = true; snap(); paint();
      call("DELETE", "/team/profiles/" + encodeURIComponent(S.edit.id) + "/client").then(function (j2) { S.acctBusy = false; S.acct = j2.client || false; S.acctMsg = { ok: true, html: "⛔ " + esc(T("الحساب اتوقف. اعمل باسورد جديد عشان يرجع يشتغل.", "The account is stopped. Set a new password to turn it back on.")) }; paint(); },
        function (e) { S.acctBusy = false; S.acctMsg = { ok: false, html: "⚠️ " + esc(errText(e)) }; paint(); });
    }
    else if (act === "cancel") { S.edit = null; freshForm(); S.res = null; S.err = null; paint(); }
    else if (act === "edit") { var id = b.getAttribute("data-id"); (S.mine && S.mine.items || []).forEach(function (it) { if (it.id === id) S.edit = it; }); freshForm(); S.res = null; S.err = null; S.view = "add"; app.innerHTML = ""; paint(); loadAcct(); try { window.scrollTo(0, 0); } catch (e) {} }
    else if (act === "login") { if (A && A.open) A.open({ title: T("دخول فريق البروفايلات", "Profiles team sign-in") }).then(boot, function () {}); }
    else if (act === "c-show") { S.clientForm = true; S.err = null; signInBox(); var u = app.querySelector('#tpCLogin input[name="username"]'); if (u) u.focus(); }
    else if (act === "switch" || act === "logout") {
      if (S.client) { pcSet(""); S.client = null; S.edit = null; freshForm(); paintWho(); signInBox(); return; }
      var p = A && A.logout && token() ? A.logout() : Promise.resolve(); Promise.resolve(p).then(null, function () {}).then(function () { S.user = null; paintWho(); if (act === "switch" && A && A.open) A.open({ title: T("دخول فريق البروفايلات", "Profiles team sign-in") }).then(boot, function () {}); else signInBox(); });
    }
  });
  function clientLogin(f) {
    if (S.busy) return;
    var u = line(f.elements.username.value).toLowerCase(), pw = f.elements.password.value || "";
    if (!u || !pw) { S.err = T("اكتب اسم المستخدم والباسورد.", "Type the user name and password."); signInBox(); return; }
    S.busy = true; S.err = null; signInBox();
    call("POST", "/team/client/login", { username: u, password: pw }, undefined, "").then(function (j) {
      S.busy = false; pcSet(j.token); bootClient();
    }, function (e) { S.busy = false; S.err = e && e.code === "wrong" ? T("اسم المستخدم أو الباسورد غلط.", "Wrong user name or password.") : errText(e); signInBox(); });
  }
  function bootClient() {
    S.client = { username: "" };
    box('<p class="tm-load">⏳ ' + esc(T("جارٍ التحميل…", "Loading…")) + "</p>");
    call("GET", "/team/client/profile").then(function (j) {
      S.client = { username: j.username || "" }; S.edit = j.item; freshForm(); S.view = "add"; app.innerHTML = ""; paint();
    }, function (e) { pcSet(""); S.client = null; S.err = e && e.status === 401 ? T("الجلسة انتهت، ادخل تاني.", "Your session ended, sign in again.") : errText(e); S.clientForm = true; paintWho(); signInBox(); });
  }

  function boot() {
    box('<p class="tm-load">⏳ ' + esc(T("جارٍ التحميل…", "Loading…")) + "</p>");
    if (pcTok()) { bootClient(); return; }
    if (!A || !(A.token && A.token())) { signInBox(); return; }
    call("GET", "/team/whoami").then(function (w) {
      S.user = w.user || null; S.role = String(w.role || "");
      if (!OK[S.role] && !w.profiles) { paintWho(); lockBox(); return; }
      paint(); loadMine();
    }, function (e) { if (e && e.status === 401) signInBox(); else if (e && e.status === 403) lockBox(); else box('<p class="tm-res draft">⚠️ ' + esc(errText(e)) + "</p>"); });
  }
  boot();
})();
