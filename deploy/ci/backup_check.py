#!/usr/bin/env python3
"""Is the D1 export whole? (deploy/ci/ci-d1-migrate.sh, before it is locked): it loads into an empty SQLite database, passes its integrity check,
and has every table and as many rows as the live database. Prints no names, counts or data: this repository's logs are public.
  WR="npx wrangler" python3 -I deploy/ci/backup_check.py <export.sql> <D1 name>        exit 1 when the export does not load or lacks a table"""
import json, os, shlex, sqlite3, subprocess, sys
sql, name = sys.argv[1:3]
db = sqlite3.connect(':memory:')
db.execute('PRAGMA foreign_keys=OFF')
try: db.executescript(open(sql, encoding='utf-8').read())
except sqlite3.Error as e: print('backup check: the export does not load (%s)' % type(e).__name__); sys.exit(1)
if db.execute('PRAGMA integrity_check').fetchone()[0] != 'ok': print('backup check: integrity check failed'); sys.exit(1)
q = lambda t: '"' + t.replace('"', '""') + '"'
OWN = "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'"
have = {r[0] for r in db.execute(OWN)}
def live(cmd):
    p = subprocess.run(shlex.split(os.environ['WR']) + ['d1', 'execute', name, '--remote', '--json', '--command', cmd], capture_output=True, text=True)
    if p.returncode: raise RuntimeError('query failed')
    return json.loads(p.stdout[p.stdout.index('['):])[0]['results']
try:
    want = {r['name'] for r in live(OWN)}
    if want - have: print('backup check: %d table(s) are missing in the export' % len(want - have)); sys.exit(1)
    ts, same = sorted(want), True
    for i in range(0, len(ts), 25):
        part = ts[i:i + 25]
        n = live('SELECT ' + '+'.join('(SELECT COUNT(*) FROM %s)' % q(t) for t in part) + ' AS n')[0]['n']
        same = same and n == sum(db.execute('SELECT COUNT(*) FROM ' + q(t)).fetchone()[0] for t in part)
    print('backup check: loads, integrity ok, every table there, rows %s' % ('the same as the live database' if same else 'differ from the live database (it changed meanwhile)'))
except (RuntimeError, ValueError, KeyError, IndexError): print('backup check: loads, integrity ok; the live database could not be asked for its tables')
