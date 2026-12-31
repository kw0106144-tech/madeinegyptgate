# «شراكات صناعية» — /partners/ (owner 2026-12-31: «ضيفها في منصات المناقصات وميد إن»). The members' partnership board: an alliance to bid
# for a tender (the items one factory cannot cover), idle production capacity offered or needed, an export agent / distributor, an
# expansion partner. The team reviews every post before it goes live; the board never shows the company or any contact; a join request is
# a short message; once the poster accepts, the team introduces the two sides. Server: worker/src/partners.js (/api/me/partners*,
# migration 0023). Behind the owner's switch partners_board (OFF by default; data/flags.js): off → a short notice only, and the menu
# button and the tender pages' «دوّر على شريك» box are hidden. Logic: data/partners.js (ES5, T(ar, en) in code). noindex
# (seo/config.json noindex_static), never in a sitemap. Texts are DRAFTS until the owner approves them.
_pt_json = __import__('json')
_pt_sec = [[x['slug'], x.get('t_ar') or x['ar'], x.get('t_en') or x['en']] for x in _pt_json.load(open(B + 'seo/sectors.json', encoding='utf-8'))['sectors']]
_pt_gov = [[x['slug'], x['ar'], x['en']] for x in _pt_json.load(open(B + 'seo/governorates.json', encoding='utf-8'))['governorates']]
_pt_lists = '<script>window.PT_SECT=%s;window.PT_GOV=%s;</script>' % (_pt_json.dumps(_pt_sec, ensure_ascii=False, separators=(',', ':')), _pt_json.dumps(_pt_gov, ensure_ascii=False, separators=(',', ':')))
PAGES['partners'] = ('شراكات صناعية: تحالفات المناقصات والطاقة الإنتاجية ووكلاء التصدير – صنع في مصر', 'partners', globals().get('COMMON_CSS', '') + '''
html:not(.mig-on-partners_board) #ptApp { display: none !important; } /* until data/flags.js says the switch is on */
.pth { background: linear-gradient(120deg, #4a0510 0%, #8E0B20 60%, #A50E26 100%); color: #fff; }
.pth .wrap { padding-block: 28px 26px; display: flex; flex-direction: column; gap: 8px; }
.pth .crumb { font-size: .8rem; opacity: .85; } .pth .crumb a { color: #fff; }
.pth h1 { font-size: clamp(1.35rem, 3vw, 2rem); font-weight: 900; color: #fff; margin: 0; }
.pth p { opacity: .93; max-width: 62em; margin: 0; line-height: 1.9; }
.ptw { padding-block: 22px 70px; display: flex; flex-direction: column; gap: 16px; }
.pt4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.pt4 div { background: var(--surface); border: 1px solid var(--line); border-radius: 16px; padding: 14px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.pt4 b { font-weight: 900; } .pt4 span { font-size: .88rem; line-height: 1.8; opacity: .85; }
.ptc { background: var(--surface); border: 1px solid var(--line); border-radius: 18px; padding: 18px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.ptc h2 { font-size: 1.1rem; font-weight: 900; margin: 0; } .ptc h3 { font-size: 1rem; font-weight: 900; margin: 0; }
.ptc p { margin: 0; line-height: 1.9; }
.ptst { border-radius: 14px; padding: 12px 14px; font-weight: 700; line-height: 1.8; margin: 0; }
.ptst.warn { background: #FFF4D6; color: #7A5A00; } .ptst.err { background: #FDECEC; color: #8E0B20; } .ptst.ok { background: #E3F7EA; color: #0B6B35; } .ptst.info { background: #E8F1FB; color: #0B3B66; }
.pttabs { display: flex; flex-wrap: wrap; gap: 6px; }
.pttabs button { font: inherit; font-weight: 800; border: 1px solid var(--line); background: var(--sunken, #f4f5f7); color: var(--fg); border-radius: 999px; padding: 8px 14px; cursor: pointer; min-height: 40px; }
.pttabs button[aria-selected="true"] { background: #8E0B20; color: #fff; border-color: #8E0B20; }
.ptbtn { font: inherit; font-weight: 800; border: 0; border-radius: 12px; padding: 10px 16px; min-height: 44px; cursor: pointer; background: #8E0B20; color: #fff; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.ptbtn.l { background: var(--sunken, #f4f5f7); color: var(--fg); border: 1px solid var(--line); }
.ptbtn[disabled] { opacity: .6; cursor: not-allowed; }
.pta { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.ptf { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.ptf label { display: flex; flex-direction: column; gap: 4px; font-weight: 800; font-size: .9rem; min-width: 0; }
.ptf input, .ptf select, .ptf textarea { font: inherit; border: 1px solid var(--line); border-radius: 10px; padding: 10px; background: var(--bg, #fff); color: var(--fg); min-height: 44px; min-width: 0; }
.ptf textarea { min-height: 110px; resize: vertical; }
.ptf .full { grid-column: 1 / -1; }
.ptflt { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: 8px; }
.ptflt input, .ptflt select { font: inherit; border: 1px solid var(--line); border-radius: 10px; padding: 9px; min-height: 44px; min-width: 0; background: var(--bg, #fff); color: var(--fg); }
.ptl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.ptp { border: 1px solid var(--line); border-radius: 14px; padding: 14px; display: flex; flex-direction: column; gap: 8px; min-width: 0; background: var(--bg, #fff); }
.ptp h3 { overflow-wrap: anywhere; } .ptp p { overflow-wrap: anywhere; font-size: .93rem; }
.ptchip { display: inline-block; border-radius: 999px; padding: 2px 10px; font-size: .78rem; font-weight: 800; background: var(--sunken, #f4f5f7); white-space: nowrap; }
.ptchip.k { background: #FDECEC; color: #8E0B20; } .ptchip.ok { background: #E3F7EA; color: #0B6B35; } .ptchip.w { background: #FFF4D6; color: #7A5A00; }
.ptmeta { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: .82rem; opacity: .9; }
.ptkv { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 12px; font-size: .9rem; margin: 0; }
.ptkv dt { font-weight: 800; opacity: .8; } .ptkv dd { margin: 0; overflow-wrap: anywhere; }
.ptreq { border-top: 1px dashed var(--line); padding-top: 8px; display: flex; flex-direction: column; gap: 6px; }
.ptnote { font-size: .85rem; opacity: .85; line-height: 1.8; margin: 0; }
@media (max-width: 860px) { .pt4 { grid-template-columns: repeat(2, minmax(0, 1fr)); } .ptl { grid-template-columns: minmax(0, 1fr); } .ptflt { grid-template-columns: 1fr 1fr; } }
@media (max-width: 560px) { .ptf, .ptflt { grid-template-columns: minmax(0, 1fr); } .pt4 { gap: 8px; } .pt4 div { padding: 10px; } .pt4 span { display: none; } .ptbtn { flex: 1 1 auto; } }
''', '''
<section class="pth"><div class="wrap"><nav class="crumb"><a href="home.html">الرئيسية</a> › شراكات صناعية</nav><h1>شراكات صناعية</h1><p>دوّر على شريك من المصانع الأعضاء: تحالف لدخول مناقصة، أو طاقة إنتاجية فاضية أو مطلوبة، أو وكيل للتصدير، أو شريك توسعة. كل إعلان بيراجعه فريق المنصة قبل ما ينزل، والتعارف بيتم عن طريق المنصة.</p></div></section>
<main class="wrap ptw" id="top">
  <div class="pt4">
    <div><b>🤝 تحالف لدخول مناقصة</b><span>مناقصة كبيرة وفيها بنود مش عندك؟ دوّر على مصنع يغطيها وادخلوا سوا.</span></div>
    <div><b>🏭 طاقة إنتاجية</b><span>عندك خطوط فاضية تصنّع عليها لغيرك، أو محتاج مصنع ينتجلك.</span></div>
    <div><b>🌍 وكيل للتصدير</b><span>دوّر على وكيل أو موزّع يفتحلك سوق برّه مصر.</span></div>
    <div><b>📈 شريك توسعة</b><span>خط إنتاج جديد أو توسعة لمصنع قائم مع شريك صناعي.</span></div>
  </div>
  <section class="ptc" data-mig-off="partners_board" data-mig-own="1" hidden><h2>شراكات صناعية</h2><p class="ptst info">الخدمة دي مش متاحة دلوقتي.</p></section>
  <div id="ptApp" data-mig-feature="partners_board" translate="no" aria-live="polite"></div>
</main>
''' + _pt_lists + '''
<script src="data/mig-api.js"></script>
<script src="data/partners.js"></script>
''', '')
en_add([('شراكات صناعية: تحالفات المناقصات والطاقة الإنتاجية ووكلاء التصدير – صنع في مصر', 'Industrial partnerships: tender alliances, production capacity and export agents – Made in Egypt Gate'),
        ('شراكات صناعية', 'Industrial partnerships'),
        ('دوّر على شريك من المصانع الأعضاء: تحالف لدخول مناقصة، أو طاقة إنتاجية فاضية أو مطلوبة، أو وكيل للتصدير، أو شريك توسعة. كل إعلان بيراجعه فريق المنصة قبل ما ينزل، والتعارف بيتم عن طريق المنصة.',
         'Find a partner among member factories: an alliance to bid for a tender, idle or needed production capacity, an export agent, or an expansion partner. The platform team reviews every post before it goes live, and introductions go through the platform.'),
        ('🤝 تحالف لدخول مناقصة', '🤝 Tender alliance'), ('مناقصة كبيرة وفيها بنود مش عندك؟ دوّر على مصنع يغطيها وادخلوا سوا.', 'A big tender with items you do not make? Find a factory that covers them and bid together.'),
        ('🏭 طاقة إنتاجية', '🏭 Production capacity'), ('عندك خطوط فاضية تصنّع عليها لغيرك، أو محتاج مصنع ينتجلك.', 'You have idle lines to manufacture for others, or you need a factory to produce for you.'),
        ('🌍 وكيل للتصدير', '🌍 Export agent'), ('دوّر على وكيل أو موزّع يفتحلك سوق برّه مصر.', 'Find an agent or distributor to open a market outside Egypt.'),
        ('📈 شريك توسعة', '📈 Expansion partner'), ('خط إنتاج جديد أو توسعة لمصنع قائم مع شريك صناعي.', 'A new production line or an expansion of an existing factory with an industrial partner.'),
        ('الخدمة دي مش متاحة دلوقتي.', 'This service is not available right now.'),
        ('🤝 تحالفات المناقصات', '🤝 Tender alliances'), ('🌍 وكلاء التصدير', '🌍 Export agents'), ('➕ انشر إعلان شراكة', '➕ Post a partnership')])
SEO['partners'] = ('شراكات صناعية بين المصانع الأعضاء في منصة صنع في مصر: تحالفات لدخول المناقصات، وطاقة إنتاجية، ووكلاء تصدير، وشركاء توسعة.', 'شراكات صناعية, تحالف مناقصات, طاقة إنتاجية, تصنيع لدى الغير, وكيل تصدير, صنع في مصر', 'WebPage', [], 'weekly', '0.3')
