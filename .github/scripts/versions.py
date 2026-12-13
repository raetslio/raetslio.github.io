#!/usr/bin/env python3
"""Versionsverwaltung. Alle Versionen liegen als versions/<Nummer>.zip im Repo, versions/index.json ist die Liste.
Aufruf: versions.py add | deploy VERSION | delete VERSION | preview VERSION"""
import json, os, re, shutil, subprocess, sys, zipfile

IDX = 'versions/index.json'
OLD_FILES = ['index.html', 'sw.js', 'manifest.webmanifest', 'README.md', 'logo.svg', 'logo-icon.svg']
OLD_DIRS = ['css', 'js', 'icons']

def fail(m):
    print('::error::' + m); sys.exit(1)

def key(v):
    return tuple(int(x) for x in v.split('.'))

def load():
    if os.path.exists(IDX):
        return json.load(open(IDX, encoding='utf-8'))
    live = None
    if os.path.exists('js/version.js'):
        m = re.search(r"RS_VERSION\s*=\s*'([^']+)'", open('js/version.js', encoding='utf-8').read())
        live = m.group(1) if m else None
    return {'live': live, 'beta': None, 'versions': []}

def save(ix):
    os.makedirs('versions', exist_ok=True)
    ix['versions'].sort(key=lambda e: key(e['v']), reverse=True)
    json.dump(ix, open(IDX, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

def zpath(v):
    if not re.fullmatch(r'\d+\.\d+\.\d+', v or ''): fail('Ungültige Versionsnummer: %r' % v)
    return 'versions/%s.zip' % v

def read_zip_info(p):
    with zipfile.ZipFile(p) as z:
        if z.testzip(): fail('ZIP ist beschädigt.')
        names = z.namelist()
        if 'index.html' not in names: fail('index.html fehlt auf oberster Ebene im ZIP.')
        if 'js/version.js' not in names: fail('js/version.js fehlt im ZIP.')
        m = re.search(r"RS_VERSION\s*=\s*'(\d+\.\d+\.\d+)'", z.read('js/version.js').decode('utf-8', 'ignore'))
        if not m: fail('Versionsnummer in js/version.js nicht gefunden.')
        note = ''
        if 'Aenderungen/Archiv.md' in names:
            for ln in z.read('Aenderungen/Archiv.md').decode('utf-8', 'ignore').splitlines():
                c = [x.strip() for x in ln.strip().strip('|').split('|')]
                if len(c) >= 3 and re.match(r'\d{4}-\d\d-\d\d', c[0]):
                    note = c[1]; break
    return m.group(1), note

def add_zip(src, ix):
    v, note = read_zip_info(src)
    os.makedirs('versions', exist_ok=True)
    shutil.move(src, zpath(v))
    ix['versions'] = [e for e in ix['versions'] if e['v'] != v]
    ix['versions'].append({'v': v, 'note': note, 'added': subprocess.check_output(['date', '-u', '+%Y-%m-%dT%H:%M:%SZ']).decode().strip()})
    print('Version %s gespeichert.' % v)

def build_beta(v):
    subprocess.check_call([sys.executable, '.github/scripts/beta-build.py', zpath(v)])

def newest(ix):
    return max((e['v'] for e in ix['versions']), key=key) if ix['versions'] else None

cmd = sys.argv[1] if len(sys.argv) > 1 else ''
ver = sys.argv[2] if len(sys.argv) > 2 else ''
ix = load()

if cmd == 'add':
    if os.path.exists('staging.zip'):  # alter Stand aus dem früheren Ablauf übernehmen
        try: add_zip('staging.zip', ix)
        except SystemExit: os.remove('staging.zip')
    if os.path.exists('raetslio.zip'): add_zip('raetslio.zip', ix)
    n = newest(ix)
    if n:
        build_beta(n); ix['beta'] = n
    save(ix)
elif cmd == 'deploy':
    p = zpath(ver)
    if not os.path.exists(p): fail('Version %s ist nicht gespeichert.' % ver)
    read_zip_info(p)
    for d in OLD_DIRS: shutil.rmtree(d, ignore_errors=True)
    for f in OLD_FILES:
        if os.path.exists(f): os.remove(f)
    with zipfile.ZipFile(p) as z: z.extractall('.')
    ix['live'] = ver; save(ix)
    print('Version %s ist veröffentlicht.' % ver)
elif cmd == 'delete':
    p = zpath(ver)
    if ix.get('live') == ver: fail('Die aktuell veröffentlichte Version kann nicht gelöscht werden.')
    if os.path.exists(p): os.remove(p)
    ix['versions'] = [e for e in ix['versions'] if e['v'] != ver]
    if ix.get('beta') == ver:
        n = newest(ix)
        if n: build_beta(n); ix['beta'] = n
        else: shutil.rmtree('beta', ignore_errors=True); ix['beta'] = None
    save(ix)
elif cmd == 'preview':
    if not os.path.exists(zpath(ver)): fail('Version %s ist nicht gespeichert.' % ver)
    build_beta(ver); ix['beta'] = ver; save(ix)
else:
    fail('Unbekannter Befehl: %r' % cmd)
