# -*- coding: utf-8 -*-
"""The official contacts of a project's owner / main company (owner decision 2026-12-05) — the ONE set of rules, used by
tools/daily_media/merge.py (refuses a bad value before it is written) and deploy/stage.py (refuses a build whose source data breaks
them, or whose public output carries any of them).

Where they live: data/projects.js MIG.PROJECTS_REAL element 17, a list of at most 3 objects:
  {"name_ar", "name_en"   the company / authority (never a person),
   "role_ar", "role_en"   its part in the project («المالك» / "Owner", «المطوّر» / "Developer" …),
   "official_tel"         optional: an Egyptian landline / switchboard, a 0800 toll-free number or a 5-digit hotline (15xxx–19xxx);
                          never a mobile (01x), never a foreign number,
   "official_email"       optional: a generic mailbox (info@, contact@, customerservice@ …) on the company's own website domain;
                          never a person's mailbox, never a free-mail address,
   "website"              the company's official https website,
   "source_url"           the https page of that same website the values were read from,
   "checked"              YYYY-MM-DD, the day they were read there}
They are FOR PAYING MEMBERS ONLY: tools/opp_split.js locks element 17 (the public data/projects.js never carries it), the Worker
serves it from items.json L.p through GET /api/me/opps to a plan that includes the projects (worker/src/opp-lock.js), and the project
page (/projects/<id>/, seo_build.part.py project_contacts_box) shows it to that member only. Python 3.8+, no dependencies."""
import re, datetime
from urllib.parse import urlsplit

MAX_PER_PROJECT = 3
# Egypt: Cairo / Giza 02 + 8 digits, Alexandria 03 + 7, the other area codes + 7, 0800 toll-free, a 5-digit hotline 15xxx–19xxx
TEL_RX = re.compile(r'^(?:1[5-9]\d{3}|0800\d{7}|02[2-4]\d{7}|03\d{7}|0(?:13|15|40|45|46|47|48|50|55|57|62|64|65|66|68|69|82|84|86|88|92|93|95|96|97)\d{7})$')
MOBILE_RX = re.compile(r'^(?:\+?20|0)?1[0125]\d{8}$')
ROLE_RX = re.compile(r'^(?:info|contact|contactus|contact\.us|enquiries|enquiry|inquiries|inquiry|customerservice|customer\.service|'
                     r'customercare|customer\.care|cs|office|mail|general|hello|sales|marketing|communications|media|pr|press|invest|investment|'
                     r'headoffice|secretariat|webmaster)$')
FREE_MAIL_RX = re.compile(r'^(?:gmail|googlemail|yahoo|hotmail|outlook|live|icloud|aol|msn|ymail|mail|protonmail|yandex|gmx)\.', re.I)
DATE_RX = re.compile(r'^\d{4}-\d{2}-\d{2}$')
AR_RX = re.compile(r'[؀-ۿ]')
KEYS = ('name_ar', 'name_en', 'role_ar', 'role_en', 'official_tel', 'official_email', 'website', 'source_url', 'checked')


def reg_domain(host):
    """www.example.com.eg → example.com.eg; example.com → example.com"""
    h = (host or '').lower().split(':')[0].strip('.')
    h = h[4:] if h.startswith('www.') else h
    p = h.split('.')
    if len(p) >= 3 and p[-2] in ('com', 'net', 'org', 'co', 'gov', 'edu', 'ac', 'sci', 'eun') and len(p[-1]) == 2:
        return '.'.join(p[-3:])
    return '.'.join(p[-2:]) if len(p) >= 2 else ''


def tel_digits(t):
    """an official number as dialled in Egypt: +20 2 2461 1111 → 0224611111 (a hotline stays 5 digits)"""
    d = re.sub(r'\D', '', str(t or ''))
    if d.startswith('0020'):
        d = d[2:]
    if d.startswith('20') and len(d) in (10, 11, 12):
        d = '0' + d[2:]
    return d


def problems(c, today=None):
    """one contact object → a list of problems (empty = valid)"""
    today = today or (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=2)).strftime('%Y-%m-%d')
    if not isinstance(c, dict):
        return ['not an object']
    out = []
    extra = [k for k in c if k not in KEYS]
    if extra:
        out.append('unknown field(s) %s' % ', '.join(sorted(extra)))
    for k in ('name_ar', 'role_ar'):
        if not (isinstance(c.get(k), str) and AR_RX.search(c[k])):
            out.append('%s must be Arabic text' % k)
    for k in ('name_en', 'role_en'):
        if not (isinstance(c.get(k), str) and c[k].strip() and not AR_RX.search(c[k])):
            out.append('%s must be English text' % k)
    web, src = str(c.get('website') or ''), str(c.get('source_url') or '')
    own = reg_domain(urlsplit(web).netloc) if web.startswith('https://') else ''
    if not own:
        out.append('website must be the https address of the company\'s own site')
    if not src.startswith('https://') or not own or reg_domain(urlsplit(src).netloc) != own:
        out.append('source_url must be an https page of the company\'s own site (%s)' % (own or 'no website'))
    t, e = c.get('official_tel') or '', str(c.get('official_email') or '').strip()
    if not (t or e):
        out.append('needs official_tel or official_email')
    if t:
        d = tel_digits(t)
        if MOBILE_RX.match(re.sub(r'\D', '', str(t))) or MOBILE_RX.match(d):
            out.append('official_tel %s is a mobile number (never)' % t)
        elif not TEL_RX.match(d):
            out.append('official_tel %s is not an Egyptian landline / switchboard, 0800 toll-free or 5-digit hotline' % t)
    if e:
        m = re.match(r'^([a-z0-9._%+-]+)@([a-z0-9.-]+\.[a-z]{2,})$', e)
        if not m or e != e.lower():
            out.append('official_email %s is not a plain lower-case address' % e)
        elif FREE_MAIL_RX.match(m.group(2)) or reg_domain(m.group(2)) != own:
            out.append('official_email %s is not on the company\'s own website domain (%s)' % (e, own or 'none'))
        elif not ROLE_RX.match(m.group(1)):
            out.append('official_email %s is not a generic company mailbox (a person\'s mailbox never)' % e)
    ck = str(c.get('checked') or '')
    if not DATE_RX.match(ck) or ck > today:
        out.append('checked must be the YYYY-MM-DD day the values were read (not in the future)')
    return out


def project_problems(row, today=None):
    """a data/projects.js row → [(project id, problem)] for its element 17"""
    if not isinstance(row, list) or len(row) <= 17:
        return []
    cs, pid = row[17], str(row[0])
    if not isinstance(cs, list):
        return [(pid, 'element 17 must be a list of contact objects')]
    out = [(pid, 'more than %d contacts' % MAX_PER_PROJECT)] if len(cs) > MAX_PER_PROJECT else []
    for c in cs:
        out += [(pid, '%s: %s' % ((c.get('name_en') if isinstance(c, dict) else '') or '?', p)) for p in problems(c, today)]
    return out


def needles(rows):
    """every contact value of the source rows, as the strings that must never appear in public output: the e-mail, the number as
    written, its digits, its national form (a 5-digit hotline only as written: such short numbers occur in other texts too)"""
    out = set()
    for r in rows or []:
        if not (isinstance(r, list) and len(r) > 17 and isinstance(r[17], list)):
            continue
        for c in r[17]:
            if not isinstance(c, dict):
                continue
            e = str(c.get('official_email') or '').strip().lower()
            if e:
                out.add(e)
            t = str(c.get('official_tel') or '').strip()
            if t:
                d = tel_digits(t)
                if len(d) > 5:
                    out.update(x for x in (t, d, re.sub(r'\D', '', t)) if len(x) > 5)
    return out
