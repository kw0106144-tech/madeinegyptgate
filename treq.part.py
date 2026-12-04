# «طلب مناقصة محددة» (owner 2026-12-04: «زر علي كل المنصات اسمو طلب مناقصه محدده بحيث لو العميل داس يجي في الداش بورد اشعار بطلبو ويكون فورم كامل
# علي المنصه»). /tender-request/: the full form, sent through MIGINQ.send (data/mig-forms.js: the same checks and Turnstile as the contact form)
# as a contact request with payload.form = "tender_request"; the team gets it like every contact request, and the operator's Tender Desk
# (tenders.elhousenigroup.com, worker/src/rfqhub.js → worker/src/tenderdesk.js) lists it with a notification. ES5; texts by T(ar, en).
HEROS['tender-request'] = ('m3.jpg', 'طلب مناقصة محددة', 'طلب مناقصة محددة', 'قولنا المناقصة اللي بتدوّر عليها، وفريق المنصة هيلاقيها ويبعتلك تفاصيلها وكراستها.')
en_add([('طلب مناقصة محددة – صنع في مصر', 'Request a specific tender – Made in Egypt'), ('طلب مناقصة محددة', 'Request a specific tender'), ('📌 طلب مناقصة محددة', '📌 Request a specific tender'),
        ('قولنا المناقصة اللي بتدوّر عليها، وفريق المنصة هيلاقيها ويبعتلك تفاصيلها وكراستها.', 'Tell us the tender you are looking for; the platform team will find it and send you its details and documents.')])
PAGES['tender-request'] = ('طلب مناقصة محددة – صنع في مصر', 'rfq', COMMON_CSS + '''
.treq { max-width: 860px; margin: 0 auto; background: var(--surface); border: 1px solid var(--line); border-radius: 18px; padding: 22px; }
.treq h3 { margin: 18px 0 10px; color: var(--green); font-size: 1.05rem; }
.treq .g2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.treq .f { display: flex; flex-direction: column; gap: 5px; }
.treq .f.w { grid-column: 1 / -1; }
.treq label { font-weight: 700; font-size: .88rem; }
.treq label i { color: #b42318; font-style: normal; }
.treq input, .treq textarea { font: inherit; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--bg); color: var(--fg); }
.treq textarea { min-height: 130px; }
.treq .note { color: var(--muted); font-size: .88rem; }
.treq .bad { margin-top: 12px; padding: 12px; border-radius: 10px; background: #fde8e8; color: #b42318; }
@media (max-width: 640px) { .treq .g2 { grid-template-columns: 1fr; } }
''', '''%HERO%
<section class="sec"><div class="wrap"><form class="treq" id="treqForm" novalidate translate="no">
<p class="note" data-t="intro"></p>
<h3 data-t="s1"></h3><div class="g2">
<div class="f"><label><span data-t="name"></span> <i>*</i></label><input name="name" maxlength="120" required autocomplete="name"></div>
<div class="f"><label data-t="company"></label><input name="company" maxlength="160" autocomplete="organization"></div>
<div class="f"><label><span data-t="email"></span> <i>*</i></label><input name="email" type="email" maxlength="254" required dir="ltr" autocomplete="email"></div>
<div class="f"><label><span data-t="phone"></span> <i>*</i></label><input name="phone" type="tel" maxlength="30" required dir="ltr" autocomplete="tel"></div>
</div>
<h3 data-t="s2"></h3><div class="g2">
<div class="f w"><label><span data-t="title"></span> <i>*</i></label><input name="title" maxlength="160" required></div>
<div class="f"><label><span data-t="sector"></span> <i>*</i></label><input name="sector" maxlength="100" required></div>
<div class="f"><label data-t="region"></label><input name="region" maxlength="100"></div>
<div class="f"><label data-t="entity"></label><input name="entity" maxlength="160"></div>
<div class="f"><label data-t="ref"></label><input name="ref" maxlength="80" dir="ltr"></div>
<div class="f"><label data-t="value"></label><input name="value" maxlength="80"></div>
<div class="f"><label data-t="deadline"></label><input name="deadline" type="date"></div>
<div class="f w"><label data-t="keywords"></label><input name="keywords" maxlength="200"></div>
<div class="f w"><label><span data-t="details"></span> <i>*</i></label><textarea name="details" maxlength="3500" required></textarea></div>
</div>
<p style="margin-top:16px"><button class="btn btn-gold" type="submit" id="treqGo" data-t="send"></button></p>
<div class="bad" id="treqMsg" hidden></div>
</form><div id="treqRes" hidden></div></div></section>''', '''
var EN = window.MIGLANG === "en";
function T(a, e) { return EN ? e : a; }
var L = {
  intro: T("عايز مناقصة معيّنة ومش لاقيها على المنصة؟ اكتب لنا تفاصيلها، وفريق المنصة هيدوّر عليها ويبعتلك تفاصيلها وكراستها أول ما تتوفر.", "Looking for a specific tender you cannot find on the platform? Tell us about it; the platform team will look for it and send you its details and documents as soon as they are available."),
  s1: T("1. بياناتك", "1. Your details"), s2: T("2. المناقصة المطلوبة", "2. The tender you need"),
  name: T("الاسم", "Name"), company: T("الشركة / الجهة", "Company"), email: T("البريد الإلكتروني", "E-mail"), phone: T("الموبايل / واتساب", "Mobile / WhatsApp"),
  title: T("اسم المناقصة أو موضوعها", "Tender name or subject"), sector: T("القطاع", "Sector"), region: T("المحافظة / المدينة", "Governorate / city"),
  entity: T("الجهة الطارحة (لو معروفة)", "Issuing entity (if known)"), ref: T("رقم المناقصة (لو معروف)", "Tender number (if known)"),
  value: T("القيمة التقديرية", "Estimated value"), deadline: T("آخر موعد يناسبك", "Latest date that suits you"), keywords: T("كلمات بحث إضافية", "Extra search words"),
  details: T("تفاصيل اللي محتاجه", "What you need, in detail"), send: T("إرسال الطلب", "Send the request")
};
$$("#treqForm [data-t]").forEach(function (el) { el.textContent = L[el.getAttribute("data-t")] || ""; });
var F = $("#treqForm"), E = F.elements, M = $("#treqMsg"), q = /[?&]q=([^&]+)/.exec(location.search);
if (q) try { E["title"].value = decodeURIComponent(q[1].replace(/\\+/g, " ")).slice(0, 160); } catch (e) {}
if (window.MIGINQ && MIGINQ.prefill) try { MIGINQ.prefill({ name: '#treqForm [name="name"]', email: '#treqForm [name="email"]', phone: '#treqForm [name="phone"]', company: '#treqForm [name="company"]' }); } catch (e) {}
function bad(t, el) { M.textContent = t; M.hidden = false; if (el) try { el.focus(); } catch (x) {} }
F.addEventListener("submit", function (e) {
  e.preventDefault(); M.hidden = true;
  var v = function (n) { return (E[n].value || "").replace(/^\\s+|\\s+$/g, ""); };
  var need = ["name", "email", "phone", "title", "sector", "details"];
  for (var i = 0; i < need.length; i++) if (!v(need[i])) { bad(T("من فضلك اكتب: ", "Please fill in: ") + L[need[i]], E[need[i]]); return; }
  if (v("details").length < 20) { bad(T("اكتب تفاصيل أكتر شوية (20 حرف على الأقل).", "Please write a few more details (at least 20 characters)."), E["details"]); return; }
  var I = window.MIGINQ; if (!I || !I.send) { bad(T("تعذّر الإرسال، حدّث الصفحة وحاول تاني.", "Could not send; reload the page and try again.")); return; }
  var c = I.check ? I.check({ name: v("name"), email: v("email"), phone: v("phone") }) : ""; if (c) { bad(c); return; }
  I.send({ kind: "contact", name: v("name"), email: v("email"), phone: v("phone"), company: v("company"),
    message: (T("طلب مناقصة محددة: ", "Request a specific tender: ") + v("title") + "\\n\\n" + v("details")).slice(0, 3800),
    payload: { form: "tender_request", title: v("title").slice(0, 200), sector: v("sector"), region: v("region"), entity: v("entity"), tender_ref: v("ref"), value: v("value"), deadline: v("deadline"), keywords: v("keywords") } },
    { box: $("#treqRes"), btn: $("#treqGo"), form: F })["catch"](function () {});
});
''')
