# /tax-records.js: the platform's own published records linked to the master taxonomy (khaled 2026-12-12 22:20: «اي ضغطه علي اي قطاع
# يظهر كل حاجه فيه شركات او مناقصات او طلبيات»). Built at deploy time from the data files the public pages already show, matched to a node
# through the existing legacy map (schema-taxonomy/seed-master-taxonomy.sql, tax_legacy_map: the record's own category → node_id).
# Links only: nothing is written to D1, no record and no category is changed, and a removed file removes the links.
#   - companies: only the ones that have their own public page (profiles.part.py fac-paths.js), so the platform's own country, once each
#   - tenders / RFQs: the platform's local lists (data/oldtend.js MIGTEND, data/oldrfq.js MIGRFQ), the same rows tenders.html / rfqs.html
#     show, linked to their own #no-<ref>; the international notices (REAL.tenders_intl) are not here
#   - projects: data/projects.js MIG.PROJECTS, linked to project.html#<id>
# Only what those pages publish: a name or title, a place, a date. No contact detail, no buyer, no RFQ body.
# Format (read by data/master-taxonomy.js, ES5): window.MIGTAXREC = { v, r: [[type, node, title, place, date, status, href], ...] }
#   type c company / t tender / r RFQ / p project; date: a tender's or RFQ's closing date (ISO) when published, else its publish date;
#   status: "x" the row itself says ended (old tender list «منتهية»), else ""; the page works out open / ended from the date (MIGOPEN).
import sqlite3 as _rsql, json as _rjson, subprocess as _rsub, glob as _rglob

REC_PLATFORM = 'EG'
REC_COMPANY_PAGES = 'egypt'  # company.html#<MIGOLDFAC row> / company.html#x<MIGFACX.list row> (company.part.py), clean URLs after seo_prepare
REC_OPP_HASH = 'raw'  # oldlists.part.py openHash: tenders.html#<ref> / rfqs.html#<ref> (the row's own ref, URI-encoded)
REC_LISTS = {'c_old': 'data/oldfac.js:MIGOLDFAC[i][1] (sector)', 'c_x': 'data/facx.js:MIGFACX.list[i][1] (sector)', 'c_dir': 'data/factories.js:MIGFAC[].sector_ar / sector_en',
             't': 'data/oldtend.js:MIGTEND[i][6] (tender sector)', 'r': 'data/oldrfq.js:MIGRFQ[i][9] (RFQ category)',
             'p': 'data/projects.js:MIG.SECTORS'}


def _rec_map():
    """(list, category) → node id, from the legacy map; a deprecated node goes to its replacement, an unknown one is dropped"""
    db = _rsql.connect(':memory:')
    # Egypt keeps the whole unified taxonomy (tables, seed, r5-r7) in one migration, worker/migrations/0018_unified_taxonomy.sql
    for f in [B + 'worker/migrations/0018_unified_taxonomy.sql']:
        db.executescript(open(f, encoding='utf-8').read())
    nodes = {i: (st, rb) for i, st, rb in db.execute('SELECT id, status, replaced_by FROM tax_nodes')}
    def live(n):
        seen = 0
        while n and n in nodes and nodes[n][0] == 'deprecated' and seen < 10: n = nodes[n][1]; seen += 1
        return n if n in nodes and nodes[n][0] != 'deprecated' else None
    ws = lambda s: re.sub(r'\s+', ' ', s or '').strip()
    m = {}
    for lst, k, en, nid in db.execute("SELECT list, legacy_key, legacy_label_en, node_id FROM tax_legacy_map WHERE platform = ? AND node_id IS NOT NULL AND node_id != '' AND match NOT IN ('none', 'excluded')", (REC_PLATFORM,)):
        n = live(nid)
        if not n: continue
        for key in (k, en):
            if key: m.setdefault((lst, key), n); m.setdefault((lst, ws(key)), n)
    groups = {}
    for i, g in db.execute("SELECT id, group_id FROM tax_nodes WHERE level = 1 AND status != 'deprecated'"): groups.setdefault(g, []).append(i)
    return m, ws, groups


def _rec_rows():
    js = ("var vm=require('vm'),fs=require('fs'),c={};c.window=c;c.MIG={};c.document={addEventListener:function(){},querySelector:function(){return null}};vm.createContext(c);"
          "['regions','factories','facx','oldfac','oldtend','oldrfq','projects','lists'].forEach(function(f){var p=process.argv[1]+'data/'+f+'.js';if(fs.existsSync(p))vm.runInContext(fs.readFileSync(p,'utf8'),c)});"
          "var rf=c.MIGLIST&&c.MIGLIST.rfqs?c.MIGLIST.rfqs().map(function(a){return a[0]}):(c.MIGRFQ||[]);"
          "process.stdout.write(JSON.stringify({old:c.MIGOLDFAC||[],facx:(c.MIGFACX&&c.MIGFACX.list)||[],dir:(c.MIGFAC||[]).map(function(f){return f&&{slug:f.slug,ar:f.name_ar,en:f.name_en,sec:f.sector_ar,sece:f.sector_en,rg:f.region_code||''}}),"
          "tend:c.MIGTEND||[],rfq:rf,proj:(c.MIG&&c.MIG.PROJECTS)||[],reg:c.REGIONS||c.MIGREG||null}))")
    r = _rsub.run(['node', '-e', js, B], capture_output=True, text=True)
    if r.returncode: raise SystemExit('records index: reading the data files failed:\n' + r.stderr[-1500:])
    return _rjson.loads(r.stdout)


def _rec_iso(s):
    s = str(s or '').strip()
    if re.match(r'^\d{4}-\d\d-\d\d$', s): return s
    m = re.match(r'^(\d{1,2})/(\d{1,2})/(\d{4})$', s)
    return '%s-%02d-%02d' % (m.group(3), int(m.group(2)), int(m.group(1))) if m else ''


def _rec_key(s):
    """the same key as site.py MIGOPPKEY, so tenders.html / rfqs.html #no-<key> opens the row"""
    return re.sub(r'^-+|-+$', '', re.sub(r'[^a-z0-9_-]+', '-', str(s if s is not None else '').lower()))


def _rec_opp(page, ref, k):
    """the list page's own link to one row: #no-<key> (MIGOPPKEY) or, on Egypt (REC_OPP_HASH raw), #<ref> as oldlists.part.py openHash reads it"""
    if globals().get('REC_OPP_HASH') == 'raw':
        from urllib.parse import quote as _rq
        return page + '.html#' + _rq(str(ref), safe='')
    return page + '.html#no-' + k


def _rec_seo_href(h):
    """Egypt: the same clean URL every other page links to (seo_rewrite_links, after seo_prepare), without its leading "/" (the page adds it)"""
    f = globals().get('seo_rewrite_links')
    if not f: return h
    m = re.search(r'href="([^"]*)"', f('<a href="%s">x</a>' % h, mark_h1=False))
    return (m.group(1) if m else h).lstrip('/')


def _rec_company_paths(OUT):
    """profiles.part.py fac-paths.js: the public page of every directory company (MIGFACURL x: slug → page, m: row → page)"""
    s = open(OUT + 'fac-paths.js', encoding='utf-8').read()
    i = s.index('window.MIGFACURL=') + len('window.MIGFACURL=')
    return _rjson.JSONDecoder().raw_decode(s[i:])[0]


def _rec_companies(OUT, d):
    """[(list, category, its other-language label, name, page)]: one row per company page, so each company once and only the ones the
    platform publishes a page for (the platform's own country)"""
    out = []
    if REC_COMPANY_PAGES == 'fac-paths':
        # the directory's public-source rows first, then the members' rows; fac-paths aliases a member row to the public-source page of the
        # same company, and the page dedupe in build_tax_records keeps it once
        fp = _rec_company_paths(OUT)
        for f in d['dir']:
            if f and f.get('slug') and fp.get('x', {}).get(f['slug']):
                out.append(('c_dir', f.get('sec'), f.get('sece'), f.get('ar') or f.get('en'), fp['x'][f['slug']] + '.html'))
        for i, o in enumerate(d['old']):
            if o and fp.get('m', {}).get(str(i)):
                out.append(('c_old', o[1] if len(o) > 1 else None, None, o[0], fp['m'][str(i)] + '.html'))
    elif REC_COMPANY_PAGES == 'egypt':
        # the directory's rows (MIGOLDFAC) first, then the researched factories (MIGFACX.list) not already in it, once each by name
        nm = lambda s: re.sub(r'\s+', ' ', str(s or '')).strip().lower()
        seen = set()
        for i, o in enumerate(d['old']):
            if o and o[0] and nm(o[0]) not in seen:
                seen.add(nm(o[0])); out.append(('c_old', o[1] if len(o) > 1 else None, None, o[0], 'company.html#' + str(i)))
        for i, f in enumerate(d.get('facx') or []):
            if f and f[0] and nm(f[0]) not in seen:
                seen.add(nm(f[0])); out.append(('c_x', f[1] if len(f) > 1 else None, None, f[0], 'company.html#x' + str(i)))
    elif REC_COMPANY_PAGES == 'companies/':
        # profiles.part.py PROFILE_MAP: the directory's entries (MIGLIST.dir(), duplicates already merged) → companies/<slug>.html
        ents, M = PROFILE_MAP
        for e in ents:
            kind, i, row = e[0], e[1], e[2]
            sl = M.get(kind, {}).get(str(i))
            if not sl: continue
            if kind == 'f': out.append(('c_dir', row.get('sector_ar'), row.get('sector_en'), row.get('name_ar'), 'companies/' + sl + '.html'))
            else: out.append(('c_old', row[1] if len(row) > 1 else None, None, row[0], 'companies/' + sl + '.html'))
    return out


def build_tax_records(OUT):
    m, ws, groups = _rec_map()
    d = _rec_rows()
    def node(lst, cat):
        if cat is None: return None
        return m.get((lst, cat)) or m.get((lst, ws(str(cat))))
    out, seen, miss = [], set(), {}
    def add(t, n, title, place, date, st, href, lst, cat):
        if not n: miss[t] = miss.get(t, 0) + 1; return
        k = (t, href, n)
        if not title or not href or k in seen: return
        seen.add(k); out.append([t, n, title, place or '', date or '', st, href])
    for lst, cat, cat2, name, href in _rec_companies(OUT, d):
        add('c', node(REC_LISTS[lst], cat) or node(REC_LISTS[lst], cat2), name, '', '', '', href, lst, cat)
    for x in d['tend']:
        if not x or not x[0]: continue
        k = _rec_key(x[0])
        if not k: continue
        cl = _rec_iso(x[9] if len(x) > 9 else '')
        add('t', node(REC_LISTS['t'], x[6] if len(x) > 6 else None), x[3], x[5] if len(x) > 5 else '', cl, 'x' if (not cl and len(x) > 2 and x[2] == 'منتهية') else '', _rec_opp('tenders', x[0], k), 't', x[6] if len(x) > 6 else None)
    for x in d['rfq']:
        if not x or not x[0]: continue
        k = _rec_key(x[0])
        if not k: continue
        cl = _rec_iso(x[6] if len(x) > 6 else '')
        add('r', node(REC_LISTS['r'], x[9] if len(x) > 9 else None), x[2], x[4] if len(x) > 4 else '', cl or _rec_iso(x[1]), '' if cl else 'p', _rec_opp('rfqs', x[0], k), 'r', x[9] if len(x) > 9 else None)
    for p in d['proj']:
        if not p or not p[0]: continue
        add('p', node(REC_LISTS['p'], p[4] if len(p) > 4 else None), p[1], p[2] if len(p) > 2 else '', '', '', 'project.html#' + str(p[0]), 'p', p[4] if len(p) > 4 else None)
    n = {}
    for r in out: n[r[0]] = n.get(r[0], 0) + 1
    if not n.get('c'): raise SystemExit('records index: no company was linked (check fac-paths.js and the legacy map)')
    if 'seo_rewrite_links' in globals():
        hc = {}
        out = [list(r[:6]) + [hc.setdefault(r[6], _rec_seo_href(r[6]))] for r in out]
    body = {'v': 1, 'p': REC_PLATFORM, 'g': groups, 'n': n, 'r': out}
    open(OUT + 'tax-records.js', 'w', encoding='utf-8').write(
        '/* the platform\'s published records by master-taxonomy node (records-index.part.py; links only, built at deploy) */\n'
        'window.MIGTAXREC=' + _rjson.dumps(body, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print('records index:', n, 'not linked (no mapped category):', miss)
