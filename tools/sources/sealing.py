"""«شيل المصادر من الملفات» (owner khaled 2026-12-17: the source of a tender or a contract award never stays readable in this PUBLIC
repository; RFQs keep theirs, as before). The sources are locked with the public key next to this file (lock.pub) into
data/sources-vault.jsonl (in data/ because the daily update commits data/ only; deploy/build.sh never publishes it); only the private key, kept by the owner outside every repository (madeinuaegate private-sources/README.md), opens them.
A locked row keeps `source_key`: the hashes of its «same notice / source page» keys, so tools/daily_media/merge.py still drops a
duplicate of it. merge.py calls seal_real() before it writes data/real.js; `python3 -I tools/sources/sealing.py <repo>` locks what a
data file still holds in plain text (run once on 2026-12-17; deploy/check.py fails the build when a tender's source is readable)."""
import hashlib, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
# a field of a tender / award row that names or links its source (the same test as functions/_lib/hide-source.js SOURCE_FIELD)
SOURCE_FIELD = re.compile(r'source|url|link|official|^via$|^portal$|^origin$', re.I)
KINDS = ('tenders', 'tenders_intl', 'awards')

def clean(t):
    return re.sub(r'\s+', ' ', re.sub('[\u200e\u200f\u202a-\u202e\u2066-\u2069]', '', t or '')).strip()

def dk(*parts):
    return '|'.join(re.sub(r'[\sـ]+', ' ', clean(p if isinstance(p, str) else '')).lower() for p in parts)

def host_of(u):
    m = re.match(r'^https://([^/\s:?#]+)', clean(u) if isinstance(u, str) else '')
    return m.group(1).lower() if m else ''

def hkey(raw):
    """the stored form of a «same notice / source page» key: a hash, never the link itself"""
    return ('k' + hashlib.sha256(raw.encode('utf-8')).hexdigest()[:24]) if raw else ''

def page_key(t, url, undated_hosts):
    """tools/daily_media/merge.py's «same notice / source page» key, hashed: the page's URL, except on an official dashboard
    (undated_hosts) whose ONE URL lists every notice: there the reference number + title"""
    url = clean(url) if isinstance(url, str) else ''
    if not url: return ''
    h = host_of(url)
    if any(h == x or h.endswith('.' + x) for x in undated_hosts):
        return hkey('dashboard|' + dk(t.get('ref'), t.get('title_ar')))
    return hkey(url)

def is_rfq(x):
    return isinstance(x, dict) and x.get('category') == 'rfq'

def source_fields(x):
    return [k for k in x if SOURCE_FIELD.search(k) and k != 'source_key']

def nested_sources(x):
    """the source fields inside a row's lists of objects (Egypt: a tender's contacts[].source_url): {"contacts[0].source_url": value}"""
    out = {}
    for k, v in x.items():
        if isinstance(v, list):
            for i, d in enumerate(v):
                if isinstance(d, dict):
                    for kk in d:
                        if SOURCE_FIELD.search(kk) and d[kk] not in (None, '', [], {}): out['%s[%d].%s' % (k, i, kk)] = d[kk]
    return out

def keys_of(kind, x, undated_hosts):
    if kind == 'tenders': ks = [page_key(x, x.get('detail_url'), undated_hosts)] if x.get('detail_url') else []
    else: ks = [page_key(x, x.get('source_url'), undated_hosts)]
    return [k for k in ks if k]

def seal(items, repo):
    """append the items ({row, source}) to <repo>/data/sources-vault.jsonl, locked; raises when it could not"""
    if not items: return 0
    p = subprocess.run(['node', os.path.join(HERE, 'seal.mjs'), os.path.join(repo, 'data', 'sources-vault.jsonl'), os.path.join(HERE, 'lock.pub')],
                       input=json.dumps(items, ensure_ascii=False), capture_output=True, text=True)
    if p.returncode != 0 or p.stdout.strip() != str(len(items)):
        raise RuntimeError('sources not locked (%s): nothing written' % (p.stderr.strip() or p.stdout.strip())[:300])
    return len(items)

def seal_real(R, repo, undated_hosts, extra=None):
    """lock the source of every tender / award row of REAL (RFQs keep theirs) that still has one in plain text; returns how many rows"""
    items, todo = [], []
    for kind in KINDS:
        for x in R.get(kind) or []:
            if not isinstance(x, dict) or is_rfq(x): continue
            f = source_fields(x)
            if extra: f += [k for k in extra(x) if k not in f]
            vals = {k: x[k] for k in f if x.get(k) not in (None, '', [], {})}
            vals.update(nested_sources(x))
            if not vals and 'source_key' in x: continue
            row = {k: x.get(k) for k in ('ref', 'title_ar', 'title_en', 'title_original', 'entity_ar', 'awarding_entity_ar', 'winner_ar',
                                       'publish_date', 'closing_date', 'date', 'market', 'country_en') if x.get(k)}
            row['list'] = kind
            items.append({'row': row, 'source': vals}); todo.append((kind, x, f))
    seal(items, repo)
    for kind, x, f in todo:
        x['source_key'] = sorted(set((x.get('source_key') or []) + keys_of(kind, x, undated_hosts)))
        for k in f: x.pop(k, None)
        for v in x.values():
            if isinstance(v, list):
                for d in v:
                    if isinstance(d, dict):
                        for kk in [kk for kk in d if SOURCE_FIELD.search(kk)]: d.pop(kk)
    return len(todo)

# «شيلهم» (owner khaled 2026-12-17): a tender's / award's entity or reference never names the portal or the publisher it was read on
# (e.g. «… (بوابة K-Tendering)», «GTC/1313/2026 (Monaqasat 2026/5972)», «… – MEED notice 2026-11-23»). unlabel() takes the label
# out and keeps the original text in `source_labels`, which seal_real() locks with the row's other source fields. RFQs keep theirs.
PORTAL_NAMES = r'K-?Tendering|Monaqasat|Etimad|Esnad|e-?Tendering|Tender Board|MEED|Zawya(?:\s+Projects)?'
LABEL_FIELDS = ('entity_ar', 'entity_en', 'awarding_entity_ar', 'awarding_entity_en', 'ref')
LABELS = [
    (re.compile(r'\s*[(\uff08]\s*(?:بوابة\s+)?(?:%s)(?:\s+(?:portal|بوابة))?\s*[)\uff09]' % PORTAL_NAMES, re.I), ''),
    (re.compile(r'\s*\(\s*(?:%s)\s+[^()]*\)' % PORTAL_NAMES, re.I), ''),
    (re.compile(r'^\s*(?:%s)\s+(?:event|notice|tender)\s+' % PORTAL_NAMES, re.I), ''),
    (re.compile(r'([\u2013-])\s*(?:%s)\s+(?:published\s+)?notice\b' % PORTAL_NAMES, re.I), r'\1 notice'),
]

def unlabel_text(v):
    if not isinstance(v, str): return v
    w = v
    for rx, to in LABELS: w = rx.sub(to, w)
    return v if w == v else re.sub(r'\s+', ' ', w).strip()

def unlabel(x):
    """take the portal / publisher label out of a tender / award row (not an RFQ); the original goes to x['source_labels']"""
    if not isinstance(x, dict) or is_rfq(x): return x
    orig = {}
    for k in LABEL_FIELDS:
        v = x.get(k)
        if isinstance(v, str) and v:
            w = unlabel_text(v)
            if w != v and w: orig[k] = v; x[k] = w
    if orig: x['source_labels'] = dict(x.get('source_labels') or {}, **orig)
    return x

def unlabel_all(items):
    for x in items or []: unlabel(x)
    return items

def unlabel_real(R):
    n = 0
    for kind in KINDS:
        for x in R.get(kind) or []:
            if isinstance(x, dict) and not is_rfq(x) and any(isinstance(x.get(k), str) and unlabel_text(x[k]) != x[k] for k in LABEL_FIELDS):
                unlabel(x); n += 1
    return n

def labelled(R):
    """the tender / award rows (not RFQs) whose entity or reference still names a portal / publisher: [(list, ref or title, field)]"""
    out = []
    for kind in KINDS:
        for x in R.get(kind) or []:
            if not isinstance(x, dict) or is_rfq(x): continue
            for k in LABEL_FIELDS:
                v = x.get(k)
                if isinstance(v, str) and v and unlabel_text(v) != v:
                    out.append((kind, x.get('ref') or (x.get('title_ar') or '')[:40], k + ' (portal label)'))
    return out

def readable(R):
    """the tender / award rows (not RFQs) that still show a source in plain text: [(list, ref or title, field)]"""
    out = []
    for kind in KINDS:
        for x in R.get(kind) or []:
            if not isinstance(x, dict) or is_rfq(x): continue
            for k in source_fields(x):
                if x.get(k) not in (None, '', [], {}): out.append((kind, x.get('ref') or (x.get('title_ar') or '')[:40], k))
            for k in nested_sources(x): out.append((kind, x.get('ref') or (x.get('title_ar') or '')[:40], k))
    out += labelled(R)
    return out

# ---- the projects' sources (data/projects.js column 15): never readable in this public repository, like the tenders'. The link is locked
# into the same vault; its hash goes to data/project-source-keys.jsonl (not published), so merge.py still drops the same news.
PKEYS = os.path.join('data', 'project-source-keys.jsonl')

def project_keys(repo):
    p = os.path.join(repo, PKEYS)
    return set(l.strip() for l in open(p, encoding='utf-8') if l.strip()) if os.path.exists(p) else set()

def seal_projects(P, repo):
    """lock the source of every project row that still shows one; returns how many"""
    todo = [p for p in P if len(p) > 15 and clean(p[15])]
    seal([{'row': {'list': 'projects', 'id': p[0], 'title_ar': p[1]}, 'source': {'url': p[15]}} for p in todo], repo)
    keys = project_keys(repo) | set(hkey(clean(p[15])) for p in todo)
    if todo: open(os.path.join(repo, PKEYS), 'w', encoding='utf-8').write(''.join(k + '\n' for k in sorted(keys)))
    for p in todo: p[15] = ''
    return len(todo)

def _load(path, var):
    s = open(path, encoding='utf-8').read()
    pre = 'window.%s=' % var
    lines = s.split('\n')
    i = next(k for k, l in enumerate(lines) if l.startswith(pre))
    return lines, i, json.loads(lines[i][len(pre):].rstrip().rstrip(';'))

def _dump(path, lines, i, var, obj):
    lines = list(lines); lines[i] = 'window.%s=' % var + json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + ';'
    open(path, 'w', encoding='utf-8').write('\n'.join(lines))

def undated_of(repo):
    src = open(os.path.join(repo, 'tools', 'daily_media', 'merge.py'), encoding='utf-8').read()
    m = re.search(r'^UNDATED_HOSTS = \(([^)]*)\)', src, re.M)
    return tuple(re.findall(r"'([^']+)'", m.group(1))) if m else ()

if __name__ == '__main__':
    repo = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', '..'))
    path = os.path.join(repo, 'data', 'real.js')
    lines, i, R = _load(path, 'REAL')
    unlabel_real(R)
    n = seal_real(R, repo, undated_of(repo))
    if n: _dump(path, lines, i, 'REAL', R)
    print('sealing: %d tender / award row(s) of data/real.js locked into data/sources-vault.jsonl' % n)
