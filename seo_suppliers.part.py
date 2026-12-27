# -*- coding: utf-8 -*-
"""SUPREG — «تسجيل الموردين» /supplier-registration/ + /en/supplier-registration/ (owner 2026-12-27: «أضيف القسم»).

Loaded by seo_build.part.py («# SUPREG hook» lines: the loader at the end of _seo_build_module, the page spec in plan_pages, the CSS in
emit_assets, the site map). One page, open to every visitor: the bodies and companies that take suppliers all year round, and how each
one does it. The items come from seo/supplier-registration.json (Arabic + English, no source, portal address, phone or e-mail in it: the
source is not shown to visitors, owner 2026-12-17). A standing registration is not a tender and has no closing date; the page says so.
To add an item, add a row to the JSON; the count and the structured data follow.
"""

SUPREG_CSS = ('.sr-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}'
              '.sr-card{display:flex;flex-direction:column;gap:8px}.sr-card h2{font-size:1.08rem;margin:0}.sr-card h3{font-size:.95rem;margin:0;color:var(--green)}'
              '.sr-card p{margin:0}.sr-top{display:flex;flex-wrap:wrap;gap:6px;justify-content:space-between}'
              '.sr-top span{font-size:.76rem;font-weight:700;border-radius:99px;padding:2px 10px;background:var(--sunken);color:var(--muted)}'
              '.sr-top .on{background:var(--green-soft);color:var(--green)}@media(max-width:380px){.sr-list{grid-template-columns:1fr}}')

PATH = '/supplier-registration/'


def supreg_module(H):
    """H = the namespace of seo_build.part.py's _seo_build_module (its locals() at the end): the helpers are taken by name"""
    import json
    esc, X, B = H['esc'], H['X'], H['B']
    crumbs, home_crumb, hero, mk_title, mk_desc, abs_url, static_url = (H['crumbs'], H['home_crumb'], H['hero'], H['mk_title'], H['mk_desc'],
                                                                          H['abs_url'], H['static_url'])
    items = json.load(open(B + 'seo/supplier-registration.json', encoding='utf-8'))['items']

    def render(L):
        k = 'en' if L == 'en' else 'ar'
        P = '/en' if L == 'en' else ''
        url = abs_url(P + PATH)
        h1 = X(L, 'تسجيل الموردين', 'Supplier registration')
        ch, crumb_ld = crumbs([home_crumb(L), (h1, P + PATH)], L, url)
        intro = X(L, 'جهات وشركات في مصر تستقبل الموردين طوال العام، وطريقة التسجيل عند كل منها. هذه قنوات تسجيل دائمة وليست مناقصات، وليس لها موعد إغلاق.',
                  'Bodies and companies in Egypt that take suppliers all year round, and how to register with each. These are standing registration channels, not tenders, and have no closing date.')
        acts = ('<div class="sx-acts"><a class="btn btn-gold" href="%s">%s</a></div>'
                % (esc(static_url('contact', L)), X(L, 'اسأل فريق المنصة عن التسجيل', 'Ask the platform team about registering')))
        cards = ''.join('<article class="card2 sr-card" id="%s"><div class="sr-top"><span class="on">%s</span><span>%s</span></div><h2>%s</h2><h3>%s</h3><p>%s</p></article>'
                        % (esc(i['id']), X(L, 'متاح دائمًا', 'Always open'), esc(i['kind_' + k]), esc(i['name_' + k]), esc(i['title_' + k]), esc(i['detail_' + k])) for i in items)
        body = hero(L, ch, h1, intro, acts=acts) + '<div class="wrap sx-main"><div class="sr-list">%s</div></div>' % cards
        page_ld = {"@context": "https://schema.org", "@type": "ItemList", "@id": url + '#list', "url": url, "name": h1, "numberOfItems": len(items),
                   "itemListElement": [{"@type": "ListItem", "position": n + 1, "name": i['name_' + k], "url": url + '#' + i['id']} for n, i in enumerate(items)]}
        meta = {'title': mk_title([X(L, 'تسجيل الموردين لدى الجهات والشركات في مصر', 'Supplier registration with bodies and companies in Egypt')], L, suffix=False),
                'desc': mk_desc([X(L, 'تسجيل الموردين في مصر: طريقة التسجيل لدى %s. قنوات دائمة بلا موعد إغلاق.', 'Supplier registration in Egypt: how to register with %s. Standing channels with no closing date.')
                                 % X(L, '، ', ', ').join(i['name_' + k] for i in items)], L, ''),
                'h1': h1, 'og_type': 'website', 'page_type': 'CollectionPage', 'jsonld_crumbs': crumb_ld, 'jsonld_page': page_ld, 'about_id': url + '#list', 'kw': '',
                'keywords': X(L, 'تسجيل الموردين، تسجيل مورد، موردين مصر', 'supplier registration, vendor registration, Egypt suppliers')}
        return body, meta

    return {'css': SUPREG_CSS, 'path': PATH, 'render': render, 'key': lambda: ('supreg', items)}
