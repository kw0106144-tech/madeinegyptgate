"""«التحديث اليومي»: merge researched news, procurement / award news, project news, events and videos into
data/real.js, data/projects.js, data/videos.js and the English dictionary data/i18n-en.js — Made in Egypt Gate.
With market.json it also updates the last closes of REAL.market (EGX stocks and indices).
Every input item must be real and verified (see tools/daily_media/PLAYBOOK.md); this script only validates, de-duplicates
and writes. Usage (repo root): python3 -I tools/daily_media/merge.py . <dir with new-*.json and / or market.json>"""
import json, re, sys, os, datetime, urllib.request
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sources'))
import sealing  # tools/sources/sealing.py: a tender's / award's source is locked, never written readable (owner 2026-12-17)
SKEY = lambda u: sealing.page_key({}, u, ())   # the hashed «same source page» key: a locked row keeps only these (source_key)
REPO, M = sys.argv[1], sys.argv[2]
TODAY = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=2)).strftime('%Y-%m-%d')  # Cairo date
if re.match(r'^\d{4}-\d{2}-\d{2}$', os.environ.get('MIG_TODAY', '')): TODAY = os.environ['MIG_TODAY']  # the tests pin the day (worker/test/daily-offers.test.mjs)
EGYPT_AR = re.compile(r'مصر|المصري|مصري')
EGYPT_EN = re.compile(r'egypt|misr(?![a-z])|masr', re.I)
GOV = dict(re.findall(r'\["([A-Z]{3})", "([\u0600-\u06FF][^"]*)"', open(REPO + '/data/regions.js', encoding='utf-8').read()))  # [code, Arabic name] (not the code lists)
AR = re.compile(r'[\u0600-\u06FF]')
PHONE = re.compile(r'(\+?\d[\d \-]{8,}\d)')
MAIL = re.compile(r'[\w.+-]+@[\w-]+\.[\w.]+')

TAILS = {}
def load_js(path, var):
    """line 1 = comment, line 2 = window.VAR=<JSON>; — any later lines (data/real.js: REAL_EN) are kept as they are"""
    s = open(path, encoding='utf-8').read()
    head, rest = s.split('\n', 1)
    line, _, tail = rest.partition('\n')
    pre = 'window.%s=' % var
    assert line.startswith(pre), path
    TAILS[path] = tail
    return head, json.loads(line[len(pre):].rstrip().rstrip(';'))

def dump_js(path, head, var, obj):
    tail = TAILS.get(path, '')
    open(path, 'w', encoding='utf-8').write(head + '\n' + 'window.%s=' % var + json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + ';\n' + tail)

def read(name):
    p = os.path.join(M, name)
    return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else []

def clean(t):
    return re.sub(r'\s+', ' ', (t or '')).strip()

def safe(*texts):
    for t in texts:
        if MAIL.search(t or ''):
            return False
    return True

dhead, D = load_js(REPO + '/data/i18n-en.js', 'I18N_EN')
rhead, R = load_js(REPO + '/data/real.js', 'REAL')
vhead, V = load_js(REPO + '/data/videos.js', 'MIGVIDS')
added = {'news': 0, 'awards': 0, 'projects': 0, 'events': 0, 'videos': 0, 'dict': 0}
drop = []
MISS = []
REGS = tuple(GOV)

NUM = re.compile(r'[0-9\u0660-\u0669][0-9\u0660-\u0669,.:%/\-]*')
def tr(ar, en):
    ar, en = clean(ar), clean(en)
    if not (ar and en and AR.search(ar)) or AR.search(en): return
    if EGYPT_AR.search(ar) and not EGYPT_EN.search(en):
        drop.append(('dict', ar[:60], 'English must say Egypt / Egyptian')); return
    na, ne = NUM.findall(ar), NUM.findall(en)
    if na:  # the browser looks numbers up as {n}, in order
        if na != ne:  # the English keeps its own numbers as written
            k = NUM.sub('{n}', ar)
            if k not in D: D[k] = en; added['dict'] += 1
            return
        ar, en = NUM.sub('{n}', ar), NUM.sub('{n}', en)
    if ar not in D:
        D[ar] = en; added['dict'] += 1

CUR, CUR_CODE, AWARD_KEY = 'estimated_value_egp', 'EGP', 'value_egp_million'
# the award page shows EGP / USD / EUR millions; any other currency stays as value_million + currency
AWARD_EXTRA = lambda v, vm, cur, a: dict([('value_usd_million', vm if cur == 'USD' else money(a.get('value_usd_million')))] + ([('value_eur_million', vm)] if cur == 'EUR' else []))
KIND_STORE = {'gov': 'gov', 'semi-gov': 'public-company', 'private': 'private'}
COUNTRY_EN = 'Egypt'
GCC = ('United Arab Emirates', 'Saudi Arabia', 'Kuwait', 'Qatar', 'Bahrain', 'Oman')
def EN_RULE(t):
    """the generator's English rule: an Arabic text that says مصر / مصري has an English twin that says Egypt / Egyptian"""
    for k in ('title', 'summary', 'entity', 'winner', 'awarding_entity', 'name', 'update'):
        ar, en = clean(t.get(k + '_ar')), clean(t.get(k + '_en'))
        if ar and en and EGYPT_AR.search(ar) and not EGYPT_EN.search(en): return '%s_en must say Egypt / Egyptian (the Arabic says مصر)' % k
    return None
# ---- procurement (owner 2026-11-28): every day, tenders (government / semi-government), RFQs and procurement requests (public and
# private) and contract awards (public and private), for three markets: local (this country), Gulf (the other GCC countries) and
# international (Africa, Asia, Europe). PLAYBOOK «Procurement». One rule set for every item:
#   - required fields (below), dates YYYY-MM-DD, the source page https (an official or reputable page opened on the day of the update);
#   - publish date not in the future; a tender / RFQ still open (closing date today or later) and closing after it was published;
#   - no duplicate: the same reference number + entity, the same title + entity, or the same notice / source page;
#   - no e-mail, phone number or person's name / contact line in any text;
#   - no «status» field: the pages derive open / closing soon / closed from closing_date, so a status is never stored as text.
DAY = re.compile(r'^\d{4}-\d{2}-\d{2}$')
HTTPS = re.compile(r'^https://[^\s/]+\.[^\s/]+')
PHONE2 = re.compile(r'(?:\+|00)\d[\d \-]{7,}\d|(?<![\w/.\-])0\d{8,10}(?![\w/.\-])')
PERSON_AR = re.compile(r'(?:^|[\s(،,:؛])(?:(?:الأستاذ|الأستاذة|المهندس|المهندسة|الدكتور|الدكتورة|السيد/|السيدة/)\s+|د\.\s*|م/\s*)[ء-ي]{2,}|للتواصل|للاستفسار|ضابط الاتصال|مسؤول الاتصال|مسئول الاتصال|الشخص المسؤول')
PERSON_EN = re.compile(r'\b(?:Mr|Mrs|Ms|Miss|Dr|Eng)\.?\s+[A-Z][a-z]+|\bcontact person\b|\battn\b|\battention:', re.I)
KINDS = ('gov', 'semi-gov', 'private')            # who buys: a government body, a government-owned / semi-government company, a private company
CATS = ('tender', 'rfq')                         # a tender (open / limited / practice) or a request for quotation / procurement request
INTL_MARKETS = ('gulf', 'africa', 'asia', 'europe')   # the markets the pages and plans know (Arab countries go to their continent)
CURRENCY = re.compile(r'^[A-Z]{3}$')

def bad_text(*texts):
    for t in texts:
        t = clean(t) if isinstance(t, str) else ''
        if MAIL.search(t): return 'e-mail in text'
        if PHONE2.search(t): return 'phone number in text'
        if PERSON_AR.search(t) or PERSON_EN.search(t): return "a person's name or contact line in text"
    return None

def dk(*parts):
    return '|'.join(re.sub(r'[\sـ]+', ' ', clean(p if isinstance(p, str) else '')).lower() for p in parts)

def money(v):
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0 else None

def proc_common(t, closing=True):
    """the checks every tender / RFQ / award shares; returns the reason to drop it, or None"""
    if not isinstance(t, dict): return 'not an object'
    if 'status' in t: return 'status is never an input (the pages derive it from closing_date)'
    if t.get('kind') not in KINDS: return 'kind %r (gov|semi-gov|private)' % (t.get('kind'),)
    if not HTTPS.match(clean(t.get('source_url'))): return 'source_url is not https'
    if t.get('detail_url') and not HTTPS.match(clean(t['detail_url'])): return 'detail_url is not https'
    if not (clean(t.get('title_ar')) and AR.search(clean(t.get('title_ar'))) and clean(t.get('title_en')) and not AR.search(clean(t.get('title_en')))): return 'title_ar / title_en'
    if not (clean(t.get('sector_ar')) and clean(t.get('sector_en'))): return 'sector_ar / sector_en'
    if closing:
        pd, cd = clean(t.get('publish_date')), clean(t.get('closing_date'))
        if not (DAY.match(pd) and DAY.match(cd)): return 'publish_date / closing_date not YYYY-MM-DD'
        if pd > TODAY: return 'publish_date %s is in the future (today %s)' % (pd, TODAY)
        if cd < TODAY: return 'closing_date %s is before today (%s): the pages count it as closed (open through its closing day, owner 2026-12-04)' % (cd, TODAY)
        if cd < pd: return 'closing_date before publish_date'
        if t.get('category') not in CATS: return 'category %r (tender|rfq)' % (t.get('category'),)
        if not clean(t.get('ref')): return 'ref (the notice number) is missing'
        if not clean(t.get('procurement_type')) and t.get('category') == 'rfq': return 'procurement_type (as published) is missing'
    v = t.get('estimated_value', t.get('value_million'))
    if v is not None and money(v) is None: return 'value is not a positive number'
    if money(v) is not None and not CURRENCY.match(clean(t.get('currency'))): return 'currency (ISO code, e.g. %s, USD) is missing' % CUR_CODE
    why = EN_RULE(t)
    if why: return why
    return bad_text(t.get('title_ar'), t.get('title_en'), t.get('title_original'), t.get('entity_ar'), t.get('entity_en'), t.get('winner_ar'),
                    t.get('winner_en'), t.get('awarding_entity_ar'), t.get('awarding_entity_en'), t.get('city'), t.get('summary_ar'), t.get('summary_en'))

def market_of(t):
    """local / gulf / africa / asia / europe, with the country checked against the market"""
    mk = t.get('market') or 'local'
    if mk == 'local':
        if t.get('region_code') not in REGS + (None, ''): return mk, 'region_code %r' % (t.get('region_code'),)
        return mk, None
    if mk not in INTL_MARKETS: return mk, 'market %r (local|%s)' % (mk, '|'.join(INTL_MARKETS))
    ce = clean(t.get('country_en'))
    if not (clean(t.get('country_ar')) and ce): return mk, 'country_ar / country_en'
    if ce.lower() == COUNTRY_EN.lower(): return mk, 'this country is market «local», not %s' % mk
    if mk == 'gulf' and ce not in GCC: return mk, '%s is not a GCC country (market gulf)' % ce
    if mk != 'gulf' and ce in GCC: return mk, '%s is a GCC country: market gulf' % ce
    if t.get('region_code'): return mk, 'region_code is for local items only'
    return mk, None

# ---- news (industry news; «مشتريات» = procurement news and requests, public and private; «مشروعات» = project news of the Gulf and
# abroad — projects of this country go to new-projects.json). Optional market (local|gulf|africa|asia|europe) + country_ar / country_en.
NEWS_CATS = set(n['category_ar'] for n in R['news']) | {'مشتريات', 'مشروعات'}
seen_url = set(n['url'] for n in R['news'])
seen_title = set(clean(n['title_ar']) for n in R['news'])
for n in read('new-news.json'):
    ta, sa, te, se = clean(n.get('title_ar')), clean(n.get('summary_ar')), clean(n.get('title_en')), clean(n.get('summary_en'))
    url, date = clean(n.get('url')), clean(n.get('date'))
    mk, mwhy = market_of(n) if n.get('market') not in (None, '', 'local') else ('local', None)
    why = None
    if not (ta and sa and te and se and HTTPS.match(url) and DAY.match(date)): why = 'missing field (or the url is not https)'
    elif date > TODAY: why = 'future date'
    elif url in seen_url or ta in seen_title: why = 'duplicate'
    elif n.get('category_ar') not in NEWS_CATS: why = 'category ' + str(n.get('category_ar'))
    elif n.get('category_ar') == 'مشروعات' and mk == 'local': why = 'a local project goes into new-projects.json'
    elif mwhy: why = mwhy
    elif 'status' in n: why = 'status is never an input'
    elif not safe(ta, sa) or PHONE2.search(ta + ' ' + sa): why = 'contact in text'
    elif EN_RULE({'title_ar': ta, 'title_en': te, 'summary_ar': sa, 'summary_en': se}): why = EN_RULE({'title_ar': ta, 'title_en': te, 'summary_ar': sa, 'summary_en': se})
    elif n.get('region_code') and n['region_code'] not in GOV: why = 'region'
    if why: drop.append(('news', ta[:60], why)); continue
    seen_url.add(url); seen_title.add(ta)
    item = {'title_ar': ta, 'summary_ar': sa, 'source_name': clean(n.get('source_name')), 'date': date,
            'category_ar': n['category_ar'], 'region_code': n.get('region_code') or None, 'url': url,
            'image_file': '', 'image_url': clean(n.get('image_source_url'))}
    if mk != 'local':
        item.update({'market': mk, 'country_ar': clean(n['country_ar']), 'country_en': clean(n['country_en']), 'region_code': None})
        tr(n['country_ar'], n['country_en'])
    R['news'].append(item)
    tr(ta, te); tr(sa, se); added['news'] += 1
    if n['category_ar'] == 'مشروعات': tr('مشروعات', 'Projects')
R['news'].sort(key=lambda n: n['date'], reverse=True)
tr('مشتريات', 'Procurement')

# ---- the official contacts of a project's owner (data/projects.js element 17; owner 2026-12-05: for PAYING members only — the site
# build locks them, tools/opp_split.js): the rules are tools/project_contacts.py (deploy/stage.py checks the same); a contact that
# breaks one is dropped with its reason, the others of the same project are kept
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # tools/ (next to this script's folder)
import project_contacts as PCR
def contacts_ok(cs, label):
    if cs in (None, '', []): return []
    if not isinstance(cs, list): drop.append(('project-contacts', str(label)[:60], 'contacts must be a list')); return []
    out = []
    for c in cs:
        pr = PCR.problems(c, TODAY)
        if pr: drop.append(('project-contacts', str(label)[:60], '; '.join(pr))); continue
        c = dict((k, clean(c[k]) if isinstance(c[k], str) else c[k]) for k in PCR.KEYS if c.get(k))
        if c.get('official_email'): c['official_email'] = c['official_email'].lower()
        out.append(c)
    if len(out) > PCR.MAX_PER_PROJECT: drop.append(('project-contacts', str(label)[:60], 'more than %d: the first %d kept' % (PCR.MAX_PER_PROJECT, PCR.MAX_PER_PROJECT)))
    return out[:PCR.MAX_PER_PROJECT]

# ---- project news: new projects (data/projects.js MIG.PROJECTS_REAL)
PJ = REPO + '/data/projects.js'
pj_lines = open(PJ, encoding='utf-8').read().split('\n')
PJI = [i for i, l in enumerate(pj_lines) if l.startswith('MIG.PROJECTS_REAL = ')][0]
P = json.loads(pj_lines[PJI][len('MIG.PROJECTS_REAL = '):].rstrip().rstrip(';'))
REGNAME = dict((k, 'محافظة ' + v) for k, v in GOV.items())
SECT = ["سكني", "تجاري", "بنية تحتية", "صناعي", "صحي", "تعليمي", "ضيافة وسياحة", "طاقة ومرافق"]
for l in pj_lines:
    if l.startswith('MIG.SECTORS = '): SECT = json.loads(l[len('MIG.SECTORS = '):].rstrip().rstrip(';'))
seen_p = set(p[15] for p in P if p[15]) | set(clean(p[1]) for p in P) | sealing.project_keys(REPO)
nxt = max(int(p[0][1:]) for p in P) + 1
for p in read('new-projects.json'):
    name, url, date, upd = clean(p.get('name_ar')), clean(p.get('source_url')), clean(p.get('update_date')), clean(p.get('update_ar'))
    why = None
    if not (name and HTTPS.match(url) and re.match(r'^\d{4}-\d{2}-\d{2}$', date) and upd): why = 'missing field (or the source is not https)'
    elif date > TODAY: why = 'future date'
    elif url in seen_p or sealing.hkey(url) in seen_p or name in seen_p: why = 'duplicate'
    elif p.get('region_code') not in REGS: why = 'region'
    elif p.get('sector_ar') not in SECT: why = 'sector ' + str(p.get('sector_ar'))
    elif not isinstance(p.get('stage'), int) or not 0 <= p['stage'] <= 6: why = 'stage'
    elif bad_text(name, upd, p.get('name_en'), p.get('update_en')): why = bad_text(name, upd, p.get('name_en'), p.get('update_en'))
    elif EN_RULE(p): why = EN_RULE(p)
    if why: drop.append(('project', name[:60], why)); continue
    seen_p.add(url); seen_p.add(name)
    v = p.get('value_egp_million'); v = v if isinstance(v, (int, float)) and v > 0 else None
    na = 'لم يُعلن'
    pid = 'r%03d' % nxt; nxt += 1
    row = [pid, name, REGNAME[p['region_code']], clean(p.get('city')), p['sector_ar'], p['stage'], v, clean(p.get('owner_ar')) or na,
           clean(p.get('contractor_ar')) or na, clean(p.get('consultant_ar')) or na, clean(p.get('start')), clean(p.get('end')), 0, [],
           [[date, upd]], url, 'img/gov/gv-%s.jpg' % p['region_code']]
    cs = contacts_ok(p.get('contacts'), name)
    if cs: row.append(cs)
    P.append(row)
    tr(name, p.get('name_en')); tr(upd, p.get('update_en')); tr(p.get('city'), p.get('city_en'))
    for k in ('owner', 'contractor', 'consultant'): tr(p.get(k + '_ar'), p.get(k + '_en'))
    added['projects'] += 1
# the official contacts of an EXISTING project's owner / main company (owner 2026-12-05, members only): project-contacts.json =
# [{"id": "r015", "contacts": [{name_ar, name_en, role_ar, role_en, official_tel?, official_email?, website, source_url, checked}]}]
# — they REPLACE the project's element 17; an empty list removes them (a number that changed, a page that is gone)
PJID = dict((p[0], p) for p in P)
added['project_contacts'] = 0
for x in read('project-contacts.json'):
    pid = clean(x.get('id')) if isinstance(x, dict) else ''
    if pid not in PJID: drop.append(('project-contacts', pid or '?', 'no such project id')); continue
    if x.get('contacts') == []:
        del PJID[pid][17:]; added['project_contacts'] += 1; continue
    if len(PJID[pid]) < 17: drop.append(('project-contacts', pid, 'the project row is shorter than 17 fields')); continue
    cs = contacts_ok(x.get('contacts'), pid)
    if not cs: continue
    del PJID[pid][17:]
    PJID[pid].append(cs); added['project_contacts'] += 1
pj_lines[PJI] = 'MIG.PROJECTS_REAL = ' + json.dumps(P, ensure_ascii=False, separators=(',', ':')) + ';'

# ---- events (appended: event ids are positional)
seen_ev = set((e['name_en'] or '').lower() for e in R['events']) | set(e['id'] for e in R['events'])
for e in sorted(read('new-events.json'), key=lambda e: e.get('start_date', '')):
    sd, ed = clean(e.get('start_date')), clean(e.get('end_date')) or clean(e.get('start_date'))
    why = None
    if not (e.get('name_ar') and e.get('name_en') and re.match(r'^\d{4}-\d{2}-\d{2}$', sd) and clean(e.get('url')).startswith('http')): why = 'missing field'
    elif sd <= TODAY: why = 'past/today'
    elif ed < sd: why = 'end before start'
    elif e['id'] in seen_ev or e['name_en'].lower() in seen_ev: why = 'duplicate'
    elif e.get('region_code') not in GOV: why = 'region'
    elif not safe(e.get('about_ar', ''), e.get('about_en', '')): why = 'contact in text'
    if why: drop.append(('event', e.get('name_en', '')[:60], why)); continue
    seen_ev.add(e['id']); seen_ev.add(e['name_en'].lower())
    ag_ar = [clean(a) for a in (e.get('agenda_ar') or []) if clean(a)]
    ag_en = [clean(a) for a in (e.get('agenda_en') or []) if clean(a)]
    R['events'].append({'id': e['id'], 'name_ar': clean(e['name_ar']), 'name_en': clean(e['name_en']), 'start_date': sd, 'end_date': ed,
                        'city': clean(e.get('city')), 'region_code': e['region_code'], 'venue': clean(e.get('venue')),
                        'organizer': clean(e.get('organizer')), 'sector_ar': clean(e.get('sector_ar')), 'url': clean(e['url']),
                        'about_ar': clean(e.get('about_ar')), 'agenda_ar': ag_ar, 'agenda_generic': False,
                        'source_url': clean(e.get('source_url')) or clean(e['url']), 'image_file': '', 'notes': None})
    tr(e['name_ar'], e['name_en']); tr(e.get('city'), e.get('city_en')); tr(e.get('venue'), e.get('venue_en'))
    tr(e.get('sector_ar'), e.get('sector_en')); tr(e.get('about_ar'), e.get('about_en'))
    for a, b in zip(ag_ar, ag_en): tr(a, b)
    added['events'] += 1

# ---- videos
VCATS = set(v['category_ar'] for v in V)
seen_v = set(v['id'] for v in V)
new_v = []
for v in read('new-videos.json'):
    vid = clean(v.get('id'))
    why = None
    if not re.match(r'^[A-Za-z0-9_-]{11}$', vid) or not v.get('title_ar') or not v.get('title_en'): why = 'missing field'
    elif vid in seen_v: why = 'duplicate'
    elif v.get('category_ar') not in VCATS: why = 'category ' + str(v.get('category_ar'))
    if why: drop.append(('video', vid, why)); continue
    seen_v.add(vid)
    new_v.append({'id': vid, 'url': 'https://www.youtube.com/watch?v=' + vid, 'title_original': clean(v.get('title_original')),
                  'title_ar': clean(v['title_ar']), 'title_en': clean(v['title_en']), 'channel': clean(v.get('channel')),
                  'date': clean(v.get('date')), 'duration': clean(v.get('duration')), 'category_ar': v['category_ar'],
                  'governorate': v.get('governorate') or '', 'thumb': 'img/yt/%s.jpg' % vid, 'lang': v.get('lang') or 'ar',
                  'verified_oembed': True, 'source_url': 'https://www.youtube.com/watch?v=' + vid})
    tr(v['title_ar'], v['title_en']); added['videos'] += 1
V = sorted(V + new_v, key=lambda v: v.get('date') or '', reverse=True)

# -- tenders, RFQs and procurement requests of Egypt: a row of data/oldtend.js MIGTEND (the tenders list, /tenders/, the governorate
# pages, Janna) and its record in REAL.tenders (English title and entity, dates, the source page) — the generator joins them by title.
TL = open(REPO + '/data/oldtend.js', encoding='utf-8').read().split('\n')
TLI = [i for i, l in enumerate(TL) if l.startswith('window.MIGTEND=')][0]
MT = json.loads(TL[TLI][len('window.MIGTEND='):].rstrip().rstrip(';'))
SECTORS = dict((a, e) for a, e in json.loads(re.search(r'window\.MIGSECTORS = (\[.*?\]);', open(REPO + '/data/regions.js', encoding='utf-8').read()).group(1)))
KIND_LOCAL = {'gov': 'gov', 'semi-gov': 'public-company', 'private': 'private'}   # the pages' labels: government / public-sector company / request
seen_t = set()
for x in MT:
    if x: seen_t.update([dk(re.sub(r'^OFF:', '', x[0] or ''), x[4]), dk(x[3], x[4])])
for t in R['tenders']:
    if t:
        seen_t.update([dk(t.get('ref'), t.get('entity_ar')), dk(t.get('title_ar'), t.get('entity_ar'))])
        if t.get('detail_url'): seen_t.add(SKEY(t['detail_url']))
        seen_t.update(t.get('source_key') or [])
nxt_t = max([int(m.group(1)) for m in (re.search(r'(\d+)$', str((t or {}).get('id') or '')) for t in R['tenders']) if m] + [0]) + 1
new_mt = []
for t in sealing.unlabel_all(read('new-tenders.json')):
    if isinstance(t, dict) and t.get('sector_ar') in SECTORS and not t.get('sector_en'): t = dict(t, sector_en=SECTORS[t['sector_ar']])
    why = proc_common(t)
    if not why:
        mk, why = market_of(dict(t, market='local'))
    ent = clean(t.get('entity_ar')) if isinstance(t, dict) else ''
    if not why and not (ent and clean(t.get('entity_en'))): why = 'entity_ar / entity_en'
    elif not why and t.get('region_code') not in GOV: why = 'region_code (a governorate code of data/regions.js)'
    elif not why and t.get('sector_ar') not in SECTORS: why = 'sector_ar must be one of MIGSECTORS (data/regions.js): ' + str(t.get('sector_ar'))
    elif not why and not (clean(t.get('procurement_type')) and AR.search(clean(t['procurement_type'])) and clean(t.get('procurement_type_en'))): why = 'procurement_type (Arabic, as published) / procurement_type_en'
    elif not why and (dk(t.get('ref'), ent) in seen_t or dk(t.get('title_ar'), ent) in seen_t or (t.get('detail_url') and SKEY(t['detail_url']) in seen_t)): why = 'duplicate'
    if why: drop.append(('tender', clean(t.get('title_ar') if isinstance(t, dict) else '')[:60], why)); continue
    seen_t.update([dk(t.get('ref'), ent), dk(t.get('title_ar'), ent)]); t.get('detail_url') and seen_t.add(SKEY(t['detail_url']))
    ta, cd = clean(t['title_ar']), clean(t['closing_date'])
    soon = (datetime.date.fromisoformat(cd) - datetime.date.fromisoformat(TODAY)).days <= 7
    # field 2 is what every page recomputes from the deadline (field 9) on each visit; the merge writes the same rule, never a typed status
    row = [clean(t['ref']), clean(t['procurement_type']), 'تنتهي قريباً' if soon else 'سارية', ta, ent, GOV[t['region_code']], t['sector_ar'],
           '', '', cd, t['region_code'], clean(t['source_url']) if t['category'] == 'rfq' else '', 0, '']
    # field 11 is the source: an RFQ keeps it; a tender's stays empty, its source is locked (owner 2026-12-17)
    if clean(t.get('description_ar')): row += [clean(t['description_ar']), '']
    new_mt.append(row)
    rec = {'id': 'eg-tnd-%03d' % nxt_t, 'ref': clean(t['ref']), 'kind': KIND_LOCAL[t['kind']], 'title_ar': ta, 'title_en': clean(t['title_en']), 'entity_ar': ent,
           'entity_en': clean(t['entity_en']), 'region_code': t['region_code'], 'city': clean(t.get('city')), 'sector_ar': t['sector_ar'],
           'publish_date': clean(t['publish_date']), 'closing_date': cd, 'procurement_type': clean(t['procurement_type']),
           'bid_bond_egp': money(t.get('bid_bond_egp')), 'booklet_price_egp': money(t.get('booklet_price_egp')), 'source_url': clean(t['source_url']),
           'detail_url': clean(t.get('detail_url')), 'via': clean(t.get('via')), 'category': t['category']}
    if money(t.get('estimated_value')) is not None: rec.update({'estimated_value': money(t['estimated_value']), 'currency': clean(t['currency'])})
    nxt_t += 1
    R['tenders'].append(rec)   # appended: an opportunity's id comes from its record's id, its position never matters
    tr(ta, t['title_en']); tr(ent, t['entity_en']); tr(t.get('city'), t.get('city_en')); tr(t['procurement_type'], t['procurement_type_en'])
    if clean(t.get('description_ar')): tr(t['description_ar'], t.get('description_en'))
    for k in ('tenders' if t['category'] == 'tender' else 'rfqs', 'local'):
        added[k] = added.get(k, 0) + 1
if new_mt:
    TL[TLI] = 'window.MIGTEND=' + json.dumps(new_mt[::-1] + MT, ensure_ascii=False, separators=(',', ':')) + ';'   # newest first, as the list shows them
    open(REPO + '/data/oldtend.js', 'w', encoding='utf-8').write('\n'.join(TL))

# -- Gulf and international tenders / RFQs (REAL.tenders_intl; appended: their page ids «in<n>» are positional)
KIND_INTL = {'gov': 'gov', 'semi-gov': 'gov', 'private': 'pvt'}   # the labels the pages know for a tender abroad
seen_ti = set()
for t in R.get('tenders_intl', []):
    if t: seen_ti.update([dk(t.get('ref'), t.get('entity_ar')), dk(t.get('title_ar'), t.get('entity_ar')), SKEY(t.get('source_url'))] + (t.get('source_key') or []))
for t in sealing.unlabel_all(read('new-tenders-intl.json')):
    why = proc_common(t)
    mk = None
    if not why:
        mk, why = market_of(t)
        if not why and mk == 'local': why = 'a tender in Egypt goes into new-tenders.json'
    ent = clean(t.get('entity_ar')) if isinstance(t, dict) else ''
    if not why and not (ent and clean(t.get('entity_en'))): why = 'entity_ar / entity_en'
    if not why and (dk(t.get('ref'), ent) in seen_ti or dk(t.get('title_ar'), ent) in seen_ti or SKEY(t.get('source_url')) in seen_ti): why = 'duplicate'
    if why: drop.append(('tender-intl', clean(t.get('title_ar') if isinstance(t, dict) else '')[:60], why)); continue
    seen_ti.update([dk(t.get('ref'), ent), dk(t.get('title_ar'), ent), SKEY(t['source_url'])])
    v = money(t.get('estimated_value'))
    R.setdefault('tenders_intl', []).append({'ref': clean(t['ref']), 'market': mk, 'country_ar': clean(t['country_ar']), 'country_en': clean(t['country_en']),
        'city': clean(t.get('city')), 'kind': KIND_INTL[t['kind']], 'title_ar': clean(t['title_ar']), 'title_en': clean(t['title_en']), 'entity_ar': ent,
        'entity_en': clean(t['entity_en']), 'sector_ar': clean(t['sector_ar']), 'publish_date': clean(t['publish_date']), 'closing_date': clean(t['closing_date']),
        'estimated_value': v, 'currency': clean(t.get('currency')) if v else None, 'source_name': clean(t.get('source_name')), 'source_url': clean(t['source_url']),
        'procurement_type': clean(t.get('procurement_type')), 'category': t['category']})
    tr(t['title_ar'], t['title_en']); tr(ent, t['entity_en']); tr(t['sector_ar'], t['sector_en']); tr(t['country_ar'], t['country_en']); tr(t.get('city'), t.get('city_en'))
    for k in ('tenders' if t['category'] == 'tender' else 'rfqs', 'gulf' if mk == 'gulf' else 'intl'):
        added[k] = added.get(k, 0) + 1

# -- contract awards, public and private, local / Gulf / international (REAL.awards, newest first)
seen_aw = set()
for a in R['awards']:
    if a:
        seen_aw.update([SKEY(a.get('source_url')), dk(a.get('title_ar')), dk(a.get('title_ar'), a.get('awarding_entity_ar'))] + (a.get('source_key') or []))
        if a.get('ref'): seen_aw.add(dk(a['ref'], a.get('awarding_entity_ar')))
for a in sealing.unlabel_all(read('new-awards.json')):
    why = proc_common(a, closing=False)
    mk = None
    if not why:
        mk, why = market_of(a)
    t, w, ent, url, date = [clean(a.get(k)) if isinstance(a, dict) else '' for k in ('title_ar', 'winner_ar', 'awarding_entity_ar', 'source_url', 'date')]
    if not why and not (w and clean(a.get('winner_en')) and ent and clean(a.get('awarding_entity_en'))): why = 'winner_ar/en and awarding_entity_ar/en (an award names its winner)'
    elif not why and not DAY.match(date): why = 'date (the day the award was published) not YYYY-MM-DD'
    elif not why and date > TODAY: why = 'future date'
    elif not why and mk == 'local' and a.get('region_code') not in REGS: why = 'region_code (one of %s)' % ' '.join(REGS)
    elif not why and (SKEY(url) in seen_aw or dk(t) in seen_aw or dk(t, ent) in seen_aw or (a.get('ref') and dk(a['ref'], ent) in seen_aw)): why = 'duplicate'
    if why: drop.append(('award', t[:60], why)); continue
    seen_aw.update([SKEY(url), dk(t), dk(t, ent)]); a.get('ref') and seen_aw.add(dk(a['ref'], ent))
    vm, cur = money(a.get('value_million')), clean(a.get('currency'))
    v = vm if cur == CUR_CODE else money(a.get(AWARD_KEY))
    row = {'title_ar': t, 'winner_ar': w, 'awarding_entity_ar': ent, AWARD_KEY: v, 'region_code': a.get('region_code') if mk == 'local' else None,
           'city': clean(a.get('city')), 'date': date, 'source_url': url}
    row.update(AWARD_EXTRA(v, vm, cur, a))
    row.update({'market': mk, 'kind': KIND_STORE[a['kind']], 'ref': clean(a.get('ref')), 'sector_ar': clean(a['sector_ar'])})
    if vm is not None: row.update({'value_million': vm, 'currency': cur})
    if mk != 'local': row.update({'country_ar': clean(a['country_ar']), 'country_en': clean(a['country_en'])})
    R['awards'].insert(0, row)
    tr(t, a['title_en']); tr(w, a['winner_en']); tr(ent, a['awarding_entity_en']); tr(a['sector_ar'], a['sector_en']); tr(a.get('city'), a.get('city_en'))
    if mk != 'local': tr(a['country_ar'], a['country_en'])
    for k in ('awards', 'local' if mk == 'local' else 'gulf' if mk == 'gulf' else 'intl'):
        added[k] = added.get(k, 0) + 1

# ---- market closes (REAL.market): market.json = [{symbol, close, change_pct, as_of_date, source_url}], read from each row's
# source page on the day of the update (PLAYBOOK «Market prices»). Only rows that exist are updated (never added or removed);
# names, units and every other field stay. Optional per item: cross_check_url (https or null; a row's old cross-check is
# cleared otherwise, because it checked the old reading), and change_basis / note (required when the row has them).
MDAY = re.compile(r'^\d{4}-\d{2}-\d{2}$')
def num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and v == v and abs(v) != float('inf')
mrep, mseen = [], set()
MROWS = dict((m.get('symbol'), m) for m in R.get('market', []))
for q in read('market.json'):
    q = q if isinstance(q, dict) else {}
    sym = clean(q.get('symbol')) if isinstance(q.get('symbol'), str) else ''
    c, p, d, u = q.get('close'), q.get('change_pct'), clean(str(q.get('as_of_date') or '')), clean(str(q.get('source_url') or ''))
    row = MROWS.get(sym)
    why = None
    if not row: why = 'unknown symbol'
    elif sym in mseen: why = 'symbol twice in market.json'
    elif not (num(c) and c > 0): why = 'close %r is not a positive number' % (c,)
    elif not (num(p) and -30 <= p <= 30): why = 'change_pct %r is not a number between -30 and 30' % (p,)
    elif not MDAY.match(d): why = 'as_of_date %r is not YYYY-MM-DD' % d
    elif d > TODAY: why = 'as_of_date %s is in the future (today %s)' % (d, TODAY)
    elif d < (row.get('as_of_date') or ''): why = 'as_of_date %s is older than the stored %s' % (d, row.get('as_of_date'))
    elif not re.match(r'^https://[^\s/]+\.[^\s/]+', u): why = 'source_url is not https'
    elif q.get('cross_check_url') is not None and not re.match(r'^https://[^\s/]+\.[^\s/]+', clean(str(q.get('cross_check_url')))): why = 'cross_check_url is not https'
    else:
        for k in ('change_basis', 'note'):
            if k in row and row[k] and not clean(str(q.get(k) or '')): why = 'the row has %s: give the new one for this reading' % k
            elif q.get(k) is not None and not safe(str(q.get(k))): why = 'contact in %s' % k
    if why: drop.append(('market', sym or '?', why)); mrep.append('DROP  %-14s %s' % (sym or '?', why)); continue
    mseen.add(sym)
    old = (row.get('close'), row.get('change_pct'), row.get('as_of_date'))
    row['close'], row['change_pct'], row['as_of_date'], row['source_url'] = c, p, d, u
    if q.get('cross_check_url') is not None: row['cross_check_url'] = clean(q['cross_check_url'])
    elif row.get('cross_check_url'): row['cross_check_url'] = None
    for k in ('change_basis', 'note'):
        if q.get(k) is not None and clean(str(q[k])): row[k] = clean(str(q[k]))
    added['market'] = added.get('market', 0) + 1
    mrep.append('OK    %-14s %s %s%% (%s)  ->  %s %s%% (%s)  %s' % (sym, old[0], old[1], old[2], c, p, d, u))
if mrep:
    for m in R.get('market', []):
        if m.get('symbol') not in mseen: mrep.append('SAME  %-14s %s %s%% (%s)  not updated' % (m.get('symbol'), m.get('close'), m.get('change_pct'), m.get('as_of_date')))
    rep = 'Market update %s (today %s): %d of %d rows updated\n' % (REPO, TODAY, len(mseen), len(R.get('market', []))) + '\n'.join(mrep) + '\n'
    open(os.path.join(M, 'market-report.txt'), 'w', encoding='utf-8').write(rep)
    print(rep, end='')

# ---- retail offers (data/offers.js MIGOFFERS; owner 2026-11-29: the daily update covers the offers section too). PLAYBOOK «Retail
# offers». new-offers.json = offers read TODAY on a retailer's own offer page / leaflet; gone-offers.json = ["id", …] offers that the
# retailer's page no longer shows. Every run (with or without input) PRUNES the offers that have ENDED by the pages' own rule
# (seo_build.part.py, site.py EARLY_JS MIGOFFEROK): valid_to before today, or — a leaflet without an end date — checked more than
# offer_default_days (seo/config.json, 14) ago. The pages hide them by today's date anyway; the data does not keep them.
# Rules for a new offer:
#   - the source is the OWN page of a retailer of OFFER_STORES (a new retailer = the owner's word + one entry there);
#   - image_source_url (optional) = the product picture on the retailer's own site or its own image host: it becomes img/offers/<id>.jpg
#     (a 480 px white square); a renewed offer keeps the picture it has;
#   - the price is the number on that page, a positive number; old_price_egp (when the page shows it) is above it; the discount is
#     COMPUTED here from the two, never typed; nothing is estimated;
#   - valid_from / valid_to as the page says (YYYY-MM-DD); an offer that already ended is refused; a price without an end date has
#     valid_to null and stays current for offer_default_days after source_checked (send it again, checked again, to keep it);
#   - source_checked = the day the page was opened (today or yesterday); no e-mail, phone or person in any text; an id seen before
#     UPDATES that offer (a renewed leaflet: new price / dates) when its source_checked is newer, else it is a duplicate.
OFFERS_JS = REPO + '/data/offers.js'
# The retailers whose OWN pages an offer may come from (owner 2026-12-04: «العروض كل حاجه في اي منتج» — offers of every product category,
# not food only). One entry per retailer: (store_ar exactly as in the data, store_en, its own domains, its own site, the image hosts its
# own product pages use, its cities / governorates as its own site lists them). Each site was opened and its prices read; a new
# retailer = the owner's word + one entry here (never an aggregator, a blog, social media or a screenshot).
OFFER_STORES = [
    ('أسواق سعودي', 'Seoudi Market', ('seoudisupermarket.com',), 'https://seoudisupermarket.com/', (), ['القاهرة', 'الجيزة'], ['Cairo', 'Giza'], ['CAI', 'GIZ']),
    ('سبينيز مصر', 'Spinneys Egypt', ('spinneys-egypt.com',), 'https://spinneys-egypt.com/', (), ['القاهرة', 'الجيزة', 'الإسكندرية'], ['Cairo', 'Giza', 'Alexandria'], ['CAI', 'GIZ', 'ALX']),
    ('جورميه إيجيبت', 'Gourmet Egypt', ('gourmetegypt.com',), 'https://gourmetegypt.com/', (), ['القاهرة', 'الجيزة'], ['Cairo', 'Giza'], ['CAI', 'GIZ']),
    ('مترو ماركت', 'Metro Markets', ('metro-markets.com',), 'https://www.metro-markets.com/', ('metro-website-images.s3.eu-west-1.amazonaws.com/',),
     ['القاهرة', 'الجيزة', 'الإسكندرية', 'المنصورة', 'الإسماعيلية', 'الغردقة', 'شرم الشيخ'], ['Cairo', 'Giza', 'Alexandria', 'Mansoura', 'Ismailia', 'Hurghada', 'Sharm El Sheikh'],
     ['CAI', 'GIZ', 'ALX', 'DKH', 'ISM', 'BBA', 'JSN']),
    ('بي تك', 'B.TECH', ('btech.com',), 'https://btech.com/', (), ['القاهرة', 'الجيزة', 'الإسكندرية', 'متجر إلكتروني'], ['Cairo', 'Giza', 'Alexandria', 'Online Store'], ['CAI', 'GIZ', 'ALX']),
    ('راية شوب', 'Raya Shop', ('rayashop.com',), 'https://www.rayashop.com/', (), ['متجر إلكتروني'], ['Online Store'], []),
    ('هومزمارت', 'Homzmart', ('homzmart.com',), 'https://homzmart.com/', ('eg-rv.homzmart.net/',), ['القاهرة', 'الجيزة'], ['Cairo', 'Giza'], ['CAI', 'GIZ']),
    ('محجوب للسيراميك والأدوات الصحية', 'Mahgoub (mahgoub.com)', ('mahgoub.com',), 'https://www.mahgoub.com/', ('mahgoubceramic.storage.googleapis.com/',), ['متجر إلكتروني'], ['Online Store'], []),
    ('مؤسسة مصطفى السلاب', 'Mostafa El Sallab Establishment', ('elsallab.com',), 'https://elsallab.com/', ('cdn.shopify.com/s/files/1/0369/8235/8155/',),
     ['القاهرة', 'الجيزة', 'متجر إلكتروني'], ['Cairo', 'Giza', 'Online Store'], ['CAI', 'GIZ']),
    ('إن يور شو (متجر إلكتروني)', 'IN YOUR SHOE (online store)', ('inyourshoe.com',), 'https://inyourshoe.com/', ('cdn.shopify.com/s/files/1/0050/2729/9397/',), ['متجر إلكتروني'], ['Online Store'], []),
    ('بافو مصر (متجر إلكتروني)', 'PAVO Egypt (online store)', ('bypavo.com',), 'https://bypavo.com/', ('cdn.shopify.com/s/files/1/0130/1125/5355/',), ['متجر إلكتروني'], ['Online Store'], []),
    ('نايل ستوك', 'Nile Stock', ('nilestock.com',), 'https://nilestock.com/', (), ['القاهرة', 'الجيزة', 'الإسكندرية', 'المنصورة', 'متجر إلكتروني'], ['Cairo', 'Giza', 'Alexandria', 'Mansoura', 'Online Store'], ['CAI', 'GIZ', 'ALX', 'DKH']),
    ('أريكا (متجر إلكتروني)', 'ariika (online store)', ('ariika.com',), 'https://ariika.com/', ('cdn.shopify.com/s/files/1/0015/5094/2267/',), ['متجر إلكتروني'], ['Online Store'], []),
    ('نيلينز', 'Nillens', ('nillens.com',), 'https://nillens.com/', ('cdn.shopify.com/s/files/1/0200/1890/',), ['القاهرة', 'الجيزة', 'متجر إلكتروني'], ['Cairo', 'Giza', 'Online Store'], ['CAI', 'GIZ']),
]
OFFER_SOURCES = dict((d, st[0]) for st in OFFER_STORES for d in st[2])   # own domain -> store_ar
STORE_BY_AR = dict((st[0], st) for st in OFFER_STORES)
OFFER_ID = re.compile(r'^[a-z0-9]+(?:-[a-z0-9]+)*$')
try: OFFER_DAYS = int(json.load(open(REPO + '/seo/config.json', encoding='utf-8')).get('offer_default_days', 14))
except Exception: OFFER_DAYS = 14
def day_add(d, n): return (datetime.datetime.strptime(d, '%Y-%m-%d') + datetime.timedelta(days=n)).strftime('%Y-%m-%d')
def offer_end(o):
    """the last day the pages list the offer: its valid_to, else offer_default_days after it was checked ('' when neither is a date)"""
    vt = o.get('valid_to')
    if isinstance(vt, str) and DAY.match(vt): return vt
    base = [d for d in (o.get('source_checked'), o.get('valid_from')) if isinstance(d, str) and DAY.match(d)]
    return day_add(max(base), OFFER_DAYS) if base else ''
def offer_host(u):
    m = re.match(r'^https://([^/\s:?#]+)', clean(u) if isinstance(u, str) else '')
    h = m.group(1).lower() if m else ''
    for k in OFFER_SOURCES:
        if h == k or h.endswith('.' + k): return k
    return ''
def offer_why(o, known):
    if not isinstance(o, dict): return 'not an object'
    oid = clean(o.get('id')) if isinstance(o.get('id'), str) else ''
    if not OFFER_ID.match(oid) or len(oid) > 120: return 'id (kebab-case: store-product-size)'
    for k in ('product_ar', 'product_en', 'store_ar', 'store_en', 'category_ar', 'category_en', 'size_unit'):
        if not (isinstance(o.get(k), str) and clean(o[k])): return k + ' is missing'
    if not AR.search(clean(o['product_ar'])) or AR.search(clean(o['product_en'])): return 'product_ar / product_en'
    host = offer_host(o.get('source_url'))
    if not host: return "source_url is not a page of a retailer the data cites (%s)" % ', '.join(sorted(OFFER_SOURCES))
    if OFFER_SOURCES[host] != clean(o['store_ar']): return 'store_ar %r is not the retailer of %s (%s)' % (clean(o['store_ar']), host, OFFER_SOURCES[host])
    pr, old = o.get('price_egp'), o.get('old_price_egp')
    if money(pr) is None: return 'price_egp is not a positive number (the price on the page; never an estimate)'
    if old is not None and (money(old) is None or old <= pr): return 'old_price_egp must be a number above price_egp (or null)'
    if 'discount_pct' in o and o['discount_pct'] is not None: return 'discount_pct is computed from the two prices: do not type it'
    vf, vt, sc = o.get('valid_from'), o.get('valid_to'), clean(str(o.get('source_checked') or ''))
    for k, v in (('valid_from', vf), ('valid_to', vt)):
        if v is not None and not (isinstance(v, str) and DAY.match(v)): return k + ' is not YYYY-MM-DD (or null)'
    if 'valid_to' not in o: return 'valid_to is missing (the last day of the offer as the page says; null only for a price without an end date)'
    if vt and vt < TODAY: return 'valid_to %s has passed (today %s): the offer has ended' % (vt, TODAY)
    if vf and vt and vf > vt: return 'valid_from after valid_to'
    if not DAY.match(sc): return 'source_checked (the day the page was opened) not YYYY-MM-DD'
    if sc > TODAY: return 'source_checked %s is in the future' % sc
    if sc < day_add(TODAY, -1): return 'source_checked %s: the page must be opened on the day of the update' % sc
    if not isinstance(o.get('made_in_egypt'), bool): return 'made_in_egypt (true|false)'
    rc = o.get('region_codes') or []
    if not isinstance(rc, list) or [c for c in rc if c not in REGS]: return 'region_codes (a list of governorate codes: CAI GIZ ALX …)'
    ci = o.get('cities_ar') or []
    if not isinstance(ci, list) or [c for c in ci if not isinstance(c, str)]: return 'cities_ar (a list of names)'
    for k in ('lat', 'lon'):
        if o.get(k) is not None and not num(o[k]): return k + ' is not a number'
    why = bad_text(o.get('product_ar'), o.get('product_en'), o.get('brand'), o.get('note'), o.get('branch_example'), o.get('branch_en'), o.get('size_unit'))
    if why: return why
    if o.get('image_source_url') and not offer_img_ok(o['image_source_url'], clean(o['store_ar'])): return "image_source_url is not on the retailer's own site or its own image host (OFFER_STORES)"
    cur = known.get(oid)
    if cur is not None and clean(str(cur.get('source_checked') or '')) >= sc: return 'duplicate (the same id, not checked later than the stored one)'
    return None
def offer_num(v):
    v = float(v); return int(v) if v == int(v) else round(v, 2)
def offer_img_ok(u, store_ar):
    """an offer's picture comes only from the retailer's OWN site or the image host its own product pages use (OFFER_STORES)"""
    m = re.match(r'^https://([^/\s:?#]+)(/[^\s]*)?$', clean(u) if isinstance(u, str) else '')
    st = STORE_BY_AR.get(store_ar)
    if not m or not st: return False
    h, path = m.group(1).lower(), m.group(2) or '/'
    return any(h == d or h.endswith('.' + d) for d in st[2]) or any((h + path).startswith(x) for x in st[4])
def offer_picture(oid, u):
    """the retailer's product picture → img/offers/<id>.jpg: a 480 px white square JPG, the picture whole in the middle (as every row's)"""
    try:
        import io
        from PIL import Image
        req = urllib.request.Request(u, headers={'User-Agent': 'madeinegyptgate-daily-update'})
        with urllib.request.urlopen(req, timeout=30) as r:
            raw = r.read(8 * 1024 * 1024 + 1)
        if len(raw) > 8 * 1024 * 1024: return '', 'picture larger than 8 MB'
        im = Image.open(io.BytesIO(raw)); im.load()
        if im.mode in ('RGBA', 'LA', 'P'):
            im = im.convert('RGBA'); bg = Image.new('RGB', im.size, (255, 255, 255)); bg.paste(im, mask=im.split()[-1]); im = bg
        else:
            im = im.convert('RGB')
        from PIL import ImageChops   # the white margin around a product shot is trimmed, so the product fills the square like every row's
        box = ImageChops.difference(im, Image.new('RGB', im.size, (255, 255, 255))).convert('L').point(lambda v: 255 if v > 12 else 0).getbbox()
        if box and (box[2] - box[0]) * (box[3] - box[1]) < im.size[0] * im.size[1] * 0.9: im = im.crop(box)
        im.thumbnail((440, 440), Image.LANCZOS)
        out = Image.new('RGB', (480, 480), (255, 255, 255)); out.paste(im, ((480 - im.size[0]) // 2, (480 - im.size[1]) // 2))
        rel = 'img/offers/%s.jpg' % oid
        os.makedirs(os.path.join(REPO, 'img', 'offers'), exist_ok=True)
        out.save(os.path.join(REPO, rel), 'JPEG', quality=86, optimize=True, progressive=True)
        return rel, ''
    except Exception as e:
        return '', 'picture not saved: %s' % str(e)[:80]
ohead, OFF = load_js(OFFERS_JS, 'MIGOFFERS') if os.path.exists(OFFERS_JS) else ('', None)
if OFF is not None:
    off0 = json.dumps(OFF, ensure_ascii=False, sort_keys=True)
    otail = TAILS.get(OFFERS_JS, '')
    OUTLETS = []
    for l in otail.split('\n'):
        if l.startswith('window.MIGOUTLETS='):
            try: OUTLETS = json.loads(l[len('window.MIGOUTLETS='):].rstrip().rstrip(';'))
            except Exception: OUTLETS = []
    stores_seen = [o.get('store_ar') for o in OFF]   # a store stays on the outlets page once it had an offer, even when all of them ended
    gone = read('gone-offers.json')
    gone = set(clean(g) for g in gone if isinstance(g, str)) if isinstance(gone, list) else set()
    kept, pruned, removed = [], [], []
    for o in OFF:
        e = offer_end(o)
        if e and e < TODAY: pruned.append((o, e))
        elif o.get('id') in gone: removed.append(o)
        else: kept.append(o)
    for g in sorted(gone - set(o.get('id') for o in removed)): drop.append(('offer-gone', g, 'no such offer in the data'))
    OFF = kept
    known = dict((o.get('id'), o) for o in OFF)
    ended_by_id = dict((o.get('id'), o) for o, e in pruned)
    okey = lambda o: dk(o.get('store_ar'), o.get('product_ar'), o.get('size_unit'), str(o.get('valid_to') or ''))
    seen_o = dict((okey(o), o.get('id')) for o in OFF)
    for o in read('new-offers.json'):
        why = offer_why(o, known)
        if not why and seen_o.get(okey(o), clean(o['id'])) != clean(o['id']): why = 'duplicate (the same product, size, store and end date as %s)' % seen_o[okey(o)]
        if why: drop.append(('offer', clean(o.get('product_ar') if isinstance(o, dict) and isinstance(o.get('product_ar'), str) else '')[:60], why)); continue
        oid, pr, old = clean(o['id']), offer_num(o['price_egp']), (offer_num(o['old_price_egp']) if o.get('old_price_egp') is not None else None)
        prev = known.get(oid) or ended_by_id.get(oid) or {}   # an offer that ended and is read again today keeps its picture
        row = {'id': oid, 'product_ar': clean(o['product_ar']), 'product_en': clean(o['product_en']), 'brand': clean(o.get('brand')), 'made_in_egypt': o['made_in_egypt'],
               'category_ar': clean(o['category_ar']), 'size_unit': clean(o['size_unit']), 'price_egp': pr, 'old_price_egp': old,
               'discount_pct': round((old - pr) / old * 100, 1) if old else None, 'store_ar': clean(o['store_ar']), 'store_en': clean(o['store_en']),
               'cities_ar': [clean(c) for c in (o.get('cities_ar') or []) if clean(c)], 'region_codes': list(o.get('region_codes') or []),
               'branch_example': clean(o.get('branch_example')), 'lat': o.get('lat'), 'lon': o.get('lon'), 'approx': True if o.get('lat') is not None else None,
               'valid_from': o.get('valid_from') or None, 'valid_to': o.get('valid_to') or None, 'source_url': clean(o['source_url']), 'source_checked': clean(o['source_checked']),
               'note': clean(o.get('note')) or None, 'image_file': prev.get('image_file') or '', 'img': prev.get('img') or '',   # a renewed offer keeps its picture
               'category_en': clean(o['category_en']), 'branch_en': clean(o.get('branch_en'))}
        if not row['img'] and o.get('image_source_url'):   # a new offer (or one without a picture): the retailer's own product picture
            pic, why = offer_picture(oid, clean(o['image_source_url']))
            if pic: row['img'] = row['image_file'] = pic; added['offer_pictures'] = added.get('offer_pictures', 0) + 1
            else: drop.append(('offer-picture', oid, why))
        if oid in known:
            OFF[[x.get('id') for x in OFF].index(oid)] = row; added['offers_updated'] = added.get('offers_updated', 0) + 1
        else:
            ka = 'offers_updated' if oid in ended_by_id else 'offers'   # read again after it ended: renewed, not new
            OFF.insert(0, row); added[ka] = added.get(ka, 0) + 1
        known[oid] = row; seen_o[okey(row)] = oid
        tr(row['store_ar'], row['store_en']); tr(row['category_ar'], row['category_en']); tr(row['branch_example'], row['branch_en'])
        tr(row['size_unit'], o.get('size_unit_en')); tr(row['note'], o.get('note_en'))
        for c_ar, c_en in zip(o.get('cities_ar') or [], o.get('cities_en') or []): tr(c_ar, c_en)
    renewed = set(o.get('id') for o in OFF) & set(ended_by_id)
    if renewed: added['offers_renewed_after_end'] = len(renewed)
    pruned = [(o, e) for o, e in pruned if o.get('id') not in renewed]
    if pruned: added['offers_expired_removed'] = len(pruned)
    if removed: added['offers_gone_removed'] = len(removed)
    undated = [o for o in OFF if not o.get('valid_to')]
    print('offers: %d in the data (%d with an end date, %d without one%s); %d added, %d updated, %d expired removed, %d gone removed' % (
        len(OFF), len(OFF) - len(undated), len(undated), ': listed until %s … %s' % (min(offer_end(o) or '?' for o in undated), max(offer_end(o) or '?' for o in undated)) if undated else '',
        added.get('offers', 0), added.get('offers_updated', 0), len(pruned), len(removed)))
    for o, e in pruned: print('EXPIRED offer removed: %s (%s, ended %s%s)' % (o.get('id'), o.get('store_ar'), e, '' if o.get('valid_to') else ': no end date, checked %s' % o.get('source_checked')))
    for o in removed: print('GONE offer removed: %s (%s)' % (o.get('id'), o.get('store_ar')))
    # the outlets page (sellers.part.py): every retailer that has had an offer, with its own site and its cities (its own list plus the
    # cities of its offers in the data); live offers are counted by the page itself by today's date (MIGOFFEROK)
    out0 = json.dumps(OUTLETS, ensure_ascii=False, sort_keys=True)
    have = set(x.get('store_ar') for x in OUTLETS)
    for k in stores_seen + [o.get('store_ar') for o in OFF]:
        if k in STORE_BY_AR and k not in have: OUTLETS.append({'store_ar': k}); have.add(k)
    order = dict((st[0], i) for i, st in enumerate(OFFER_STORES))
    OUTLETS = sorted([x for x in OUTLETS if x.get('store_ar') in STORE_BY_AR], key=lambda x: order[x['store_ar']])
    for x in OUTLETS:
        st = STORE_BY_AR[x['store_ar']]
        ca, ce, rc = list(st[5]), list(st[6]), list(st[7])
        for o in OFF:
            if o.get('store_ar') != x['store_ar']: continue
            for c in o.get('cities_ar') or []:
                if c not in ca: ca.insert(len(ca) - (1 if ca and ca[-1] == 'متجر إلكتروني' else 0), c)
            for c in o.get('region_codes') or []:
                if c not in rc: rc.append(c)
        x.update({'store_en': st[1], 'site': st[3], 'cities_ar': ca, 'region_codes': rc})
        tr(st[0], st[1])
        for c_ar, c_en in zip(st[5], st[6]): tr(c_ar, c_en)
    if json.dumps(OFF, ensure_ascii=False, sort_keys=True) != off0 or json.dumps(OUTLETS, ensure_ascii=False, sort_keys=True) != out0 or 'window.MIGOUTLETS=' not in otail:
        TAILS[OFFERS_JS] = 'window.MIGOUTLETS=' + json.dumps(OUTLETS, ensure_ascii=False, separators=(',', ':')) + ';\n' + '\n'.join(l for l in otail.split('\n') if l and not l.startswith('window.MIGOUTLETS=')) + ('\n' if [l for l in otail.split('\n') if l and not l.startswith('window.MIGOUTLETS=')] else '')
        dump_js(OFFERS_JS, ohead, 'MIGOFFERS', OFF)
    print('outlets: %d stores on the outlets page (%s)' % (len(OUTLETS), ', '.join(x['store_en'] for x in OUTLETS)))

# the sources of the tenders / awards (not RFQs) go into data/sources-vault.jsonl, locked; data/real.js keeps none readable.
# Raises (and writes nothing) when they could not be locked.
sealing.unlabel_real(R)  # no portal / publisher name in a tender's entity or reference (owner 2026-12-17)
added['sources_locked'] = sealing.seal_real(R, REPO, ())
dump_js(REPO + '/data/real.js', rhead, 'REAL', R)
added['project_sources_locked'] = sealing.seal_projects(P, REPO)  # raises (and writes nothing below) when they could not be locked
pj_lines[PJI] = 'MIG.PROJECTS_REAL = ' + json.dumps(P, ensure_ascii=False, separators=(',', ':')) + ';'
open(PJ, 'w', encoding='utf-8').write('\n'.join(pj_lines))
dump_js(REPO + '/data/videos.js', vhead, 'MIGVIDS', V)
dump_js(REPO + '/data/i18n-en.js', dhead, 'I18N_EN', D)
for v in new_v:  # the video's picture, from YouTube
    f = os.path.join(REPO, v['thumb'])
    if not os.path.exists(f):
        try:
            with urllib.request.urlopen('https://i.ytimg.com/vi/%s/hqdefault.jpg' % v['id'], timeout=20) as r: open(f, 'wb').write(r.read())
        except Exception as e: drop.append(('thumb', v['id'], str(e)[:60]))
print(added)
for d in drop: print('DROP', *d)
