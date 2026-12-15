# -*- coding: utf-8 -*-
# «لوحة بروفايلات الشركات» — profiles-desk.html → /profiles-desk/ (owner 2026-12-15: a dashboard on Made in Egypt responsible ONLY for
# adding company profiles). A new profile goes live at once; the team member edits only the profiles he added (owner / admin: any).
# Logic: data/team-profiles.js · styles: data/team.css (inlined here). Endpoints: /api/team/profiles* (Worker, acc-team.js →
# content.js profileSave / profileMine). Roles: profiles | admin | owner (the Worker re-checks every call); anyone else → the lock box.
# noindex,nofollow and kept out of the sitemaps (below).
import os as _tpd_os, re as _tpd_re


def _tpd_css():
    f = B + 'data/team.css'
    return open(f, encoding='utf-8').read() if _tpd_os.path.exists(f) else ''


TEAM_PROFILES_BODY = '''
<div class="tm-root" id="tpRoot" translate="no">
<section class="tm-top"><div class="wrap"><div class="tm-hd"><nav class="crumb" id="tpCrumb"><a href="home.html">الرئيسية</a> › <span>بروفايلات الشركات</span></nav>
<h1 id="tpH1">لوحة بروفايلات الشركات</h1>
<p id="tpLead">ضيف بروفايلات الشركات لدليل منصة صنع في مصر. البروفايل بينزل على الموقع على طول، وتقدر تعدّل البروفايلات اللي إنت ضفتها.</p></div>
<div class="tm-who" id="tpWho"></div></div></section>
<main class="wrap tm-main" id="top"><div id="tpApp" aria-live="polite"><div class="tm-card"><p class="tm-load">⏳ جارٍ التحميل…</p></div></div>
<noscript><p class="muted">اللوحة دي محتاجة JavaScript. This board needs JavaScript.</p></noscript></main>
</div>
<script src="data/team-profiles.js"></script>
'''

PAGES['profiles-desk'] = ('لوحة بروفايلات الشركات – صنع في مصر', '', globals().get('COMMON_CSS', '') + _tpd_css(), TEAM_PROFILES_BODY, '')

if 'seo_static_head' in globals():
    _tpd_static_head = seo_static_head

    def seo_static_head(key, title, *a, **k):
        h = _tpd_static_head(key, title, *a, **k)
        if key == 'profiles-desk':
            h = _tpd_re.sub(r'<meta name="robots" content="[^"]*"', '<meta name="robots" content="noindex,nofollow"', h, count=1)
        return h
if 'seo_files' in globals():
    _tpd_seo_files = seo_files

    def seo_files(OUT, keys):
        return _tpd_seo_files(OUT, [k for k in keys if k != 'profiles-desk'])
