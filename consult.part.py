# «استشارات» — /consult/ (owner 2026-12-30: «زر اسمه استشارات ويبقي فيه خانة قراءة الكراسات وتفريغ المتطلبات وبناء هيكل العرض الفني»;
# members by plan; Claude from Anthropic). The members' tender-booklet desk: upload a booklet (PDF / Word / text) → «📖 قراءة الكراسة»
# (summary, exclusion risks, clarification questions), «📋 تفريغ المتطلبات» (the compliance matrix, evaluation, BOQ without prices,
# documents, staff, hidden costs), «🧩 هيكل العرض الفني» (the technical proposal's outline mapped to the requirements). Server:
# worker/src/consult.js (/api/me/consult, migration 0022); the model's key stays on the server. Behind the owner's switch consult_tool
# (OFF by default; data/flags.js): off → a short notice only, and the menu button is hidden on every page. Logic: data/consult.js (ES5,
# T(ar, en) in code); this file holds the shell. noindex (seo/config.json noindex_static), never in a sitemap. Texts are DRAFTS until the
# owner approves them.
PAGES['consult'] = ('استشارات: قراءة الكراسات وتفريغ المتطلبات – صنع في مصر', 'consult', globals().get('COMMON_CSS', '') + '''
.csh { background: linear-gradient(120deg, #4a0510 0%, #8E0B20 60%, #A50E26 100%); color: #fff; }
.csh .wrap { padding-block: 28px 26px; display: flex; flex-direction: column; gap: 8px; }
.csh .crumb { font-size: .8rem; opacity: .85; } .csh .crumb a { color: #fff; }
.csh h1 { font-size: clamp(1.35rem, 3vw, 2rem); font-weight: 900; color: #fff; margin: 0; }
.csh p { opacity: .93; max-width: 62em; margin: 0; line-height: 1.9; }
html:not(.mig-on-consult_tool) #csApp { display: none !important; } /* until data/flags.js says the switch is on */
.csw { padding-block: 22px 70px; display: flex; flex-direction: column; gap: 16px; }
.cs3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.cs3 a { display: flex; flex-direction: column; gap: 6px; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; padding: 16px; color: var(--fg); text-decoration: none; min-width: 0; }
.cs3 a b { font-size: 1.02rem; font-weight: 900; } .cs3 a span { font-size: .9rem; line-height: 1.8; opacity: .85; }
.cs3 a:hover, .cs3 a.on { border-color: #8E0B20; box-shadow: 0 0 0 2px rgba(142,11,32,.12); }
.csc { background: var(--surface); border: 1px solid var(--line); border-radius: 18px; padding: 18px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.csc h2 { font-size: 1.1rem; font-weight: 900; margin: 0; } .csc h3 { font-size: 1rem; font-weight: 900; margin: 6px 0 0; }
.csc p, .csc li { margin: 0; line-height: 1.9; }
.csst { border-radius: 14px; padding: 12px 14px; font-weight: 700; line-height: 1.8; }
.csst.warn { background: #FFF4D6; color: #7A5A00; } .csst.err { background: #FDECEC; color: #8E0B20; } .csst.ok { background: #E3F7EA; color: #0B6B35; } .csst.info { background: #E8F1FB; color: #0B3B66; }
.csa { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.csbtn { font: inherit; font-weight: 800; border: 0; border-radius: 12px; padding: 11px 16px; min-height: 44px; cursor: pointer; background: #8E0B20; color: #fff; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.csbtn.l { background: var(--sunken, #f4f5f7); color: var(--fg); border: 1px solid var(--line); }
.csbtn[disabled] { opacity: .6; cursor: not-allowed; }
.csf { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 10px; }
.csf label { display: flex; flex-direction: column; gap: 4px; font-weight: 800; font-size: .9rem; min-width: 0; }
.csf input, .csf select, .csf textarea { font: inherit; border: 1px solid var(--line); border-radius: 10px; padding: 10px; background: var(--bg, #fff); color: var(--fg); min-height: 44px; min-width: 0; }
.csf .full { grid-column: 1 / -1; }
.cstabs { display: flex; flex-wrap: wrap; gap: 6px; border-bottom: 1px solid var(--line); padding-bottom: 8px; }
.cstabs button { font: inherit; font-weight: 800; border: 1px solid var(--line); background: var(--sunken, #f4f5f7); color: var(--fg); border-radius: 999px; padding: 8px 14px; cursor: pointer; min-height: 40px; }
.cstabs button[aria-selected="true"] { background: #8E0B20; color: #fff; border-color: #8E0B20; }
.cskv { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 6px 14px; margin: 0; }
.cskv dt { font-weight: 800; opacity: .8; } .cskv dd { margin: 0; overflow-wrap: anywhere; }
.cstw { overflow-x: auto; border: 1px solid var(--line); border-radius: 12px; }
.cst { width: 100%; min-width: 620px; border-collapse: collapse; font-size: .9rem; } /* a phone scrolls the table sideways instead of squeezing the text */
.cst th, .cst td { padding: 8px 10px; border-bottom: 1px solid var(--line); text-align: start; vertical-align: top; line-height: 1.7; }
.cst th { background: var(--sunken, #f4f5f7); font-weight: 900; white-space: nowrap; }
.cst td.ref { font-size: .8rem; opacity: .75; white-space: nowrap; }
.cschip { display: inline-block; border-radius: 999px; padding: 1px 9px; font-size: .78rem; font-weight: 800; background: var(--sunken, #f4f5f7); white-space: nowrap; }
.cschip.m { background: #FDECEC; color: #8E0B20; }
.csol { margin: 0; padding-inline-start: 22px; display: flex; flex-direction: column; gap: 10px; }
.csol li b { display: block; } .csol ul { margin: 4px 0 0; padding-inline-start: 18px; }
.csh2 { display: flex; flex-direction: column; gap: 8px; }
.cshi { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; }
.cshi .t { font-weight: 800; overflow-wrap: anywhere; min-width: 0; } .cshi .d { font-size: .82rem; opacity: .75; }
.csnote { font-size: .85rem; opacity: .85; line-height: 1.8; margin: 0; }
@media (max-width: 760px) { .cs3, .csf { grid-template-columns: minmax(0, 1fr); } .csbtn { flex: 1 1 auto; } .cskv { grid-template-columns: minmax(0, 1fr); } .cskv dt { margin-top: 6px; } }
@media print { .site-hdr, .util, footer, .csh, .cs3, #csForm, #csHist, .cstabs, .csa, .jnl-btn { display: none !important; } .cs-pane { display: block !important; } }
''', '''
<section class="csh"><div class="wrap"><nav class="crumb"><a href="home.html">الرئيسية</a> › استشارات</nav><h1>استشارات</h1><p>ارفع كراسة الشروط، والمنصة تقراها لك وتطلّع: المتطلبات كلها في جدول، ونقاط الاستبعاد، ومعايير التقييم، وهيكل العرض الفني اللي يرد على كل متطلب.</p></div></section>
<main class="wrap csw" id="top">
  <nav class="cs3" aria-label="أقسام الاستشارات">
    <a href="#read" data-cs-tab="read"><b>📖 قراءة الكراسات</b><span>ملخص الكراسة: الجهة والمرجع والنطاق والمواعيد والتأمين وطريقة التقديم، ونقاط الاستبعاد، والأسئلة اللي تستاهل تتبعت للجهة.</span></a>
    <a href="#reqs" data-cs-tab="reqs"><b>📋 تفريغ المتطلبات</b><span>كل شرط في الكراسة في جدول امتثال، ومعايير التقييم، وجدول الكميات من غير أسعار، والمستندات والكوادر المطلوبة.</span></a>
    <a href="#outline" data-cs-tab="outline"><b>🧩 بناء هيكل العرض الفني</b><span>ترتيب أقسام العرض الفني لنفس المناقصة، وإيه اللي يتكتب في كل قسم، وأنهي متطلب بيرد عليه.</span></a>
  </nav>
  <section class="csc" data-mig-off="consult_tool" data-mig-own="1" hidden><h2>الاستشارات</h2><p class="csst info">الخدمة دي مش متاحة دلوقتي.</p></section>
  <div id="csApp" data-mig-feature="consult_tool" translate="no" aria-live="polite"></div>
</main>
<script src="data/mig-api.js"></script>
<script src="data/consult.js"></script>
''', '')
en_add([('استشارات: قراءة الكراسات وتفريغ المتطلبات – صنع في مصر', 'Consultations: tender booklets and requirements – Made in Egypt Gate'), ('استشارات', 'Consultations'),
        ('ارفع كراسة الشروط، والمنصة تقراها لك وتطلّع: المتطلبات كلها في جدول، ونقاط الاستبعاد، ومعايير التقييم، وهيكل العرض الفني اللي يرد على كل متطلب.',
         'Upload a tender booklet and the platform reads it for you: every requirement in a table, the exclusion risks, the evaluation criteria, and a technical proposal outline that answers each requirement.'),
        ('أقسام الاستشارات', 'Consultation sections'),
        ('📖 قراءة الكراسات', '📖 Reading tender booklets'), ('📋 تفريغ المتطلبات', '📋 Requirements extraction'), ('🧩 بناء هيكل العرض الفني', '🧩 Technical proposal outline'),
        ('ملخص الكراسة: الجهة والمرجع والنطاق والمواعيد والتأمين وطريقة التقديم، ونقاط الاستبعاد، والأسئلة اللي تستاهل تتبعت للجهة.',
         'A summary of the booklet: the issuer, reference, scope, dates, bid bond and how to submit, the exclusion risks, and the questions worth sending to the issuer.'),
        ('كل شرط في الكراسة في جدول امتثال، ومعايير التقييم، وجدول الكميات من غير أسعار، والمستندات والكوادر المطلوبة.',
         'Every condition of the booklet in a compliance table, the evaluation criteria, the bill of quantities without prices, and the documents and staff required.'),
        ('ترتيب أقسام العرض الفني لنفس المناقصة، وإيه اللي يتكتب في كل قسم، وأنهي متطلب بيرد عليه.',
         'The order of the technical proposal\'s sections for this tender, what to write in each one, and which requirements it answers.'),
        ('الاستشارات', 'Consultations'), ('الخدمة دي مش متاحة دلوقتي.', 'This service is not available right now.')])
SEO['consult'] = ('استشارات للأعضاء على منصة صنع في مصر: قراءة كراسات الشروط وتفريغ المتطلبات وبناء هيكل العرض الفني.', 'استشارات, كراسة الشروط, تفريغ المتطلبات, العرض الفني, مناقصات, صنع في مصر', 'WebPage', [], 'monthly', '0.3')
