#!/usr/bin/env python3
"""Baut aus einer ZIP (Argument, sonst staging.zip) die Beta-Seite in beta/ (Pfade -> /beta/..., Guard einfügen, eigener Service-Worker-Cache)."""
import os, re, shutil, sys, zipfile

shutil.rmtree('beta', ignore_errors=True)
with zipfile.ZipFile(sys.argv[1] if len(sys.argv) > 1 else 'staging.zip') as z:
    z.extractall('beta')
for n in ('supabase', 'Aenderungen', 'Neuigkeiten', 'Anweisungen.md', '.github'):
    p = os.path.join('beta', n)
    shutil.rmtree(p, ignore_errors=True) if os.path.isdir(p) else (os.remove(p) if os.path.exists(p) else None)

entries = sorted(os.listdir('beta'), key=len, reverse=True)
names = '|'.join(re.escape(e) for e in entries)
pat = re.compile(r'''(["'`(])/(%s)(?=[/"'`)?#.\s])''' % names)
root_pats = [
    re.compile(r'''(href\s*=\s*["'])/(["'])'''),
    re.compile(r'''(location\.(?:replace|assign)\(\s*["'])/(["'])'''),
    re.compile(r'''(location\.href\s*=\s*["'])/(["'])'''),
    re.compile(r'''("(?:start_url|scope|id)"\s*:\s*")/(")'''),
]
HEAD = ('<meta name="robots" content="noindex, nofollow">'
        '<style id="beta-hide">html{visibility:hidden!important}</style>'
        '<script src="/beta/beta-guard.js?v=' + str(int(__import__('time').time())) + '"></script>')

for d, _, files in os.walk('beta'):
    for f in files:
        if not f.endswith(('.html', '.js', '.css', '.webmanifest', '.json')):
            continue
        p = os.path.join(d, f)
        try:
            s = open(p, encoding='utf-8').read()
        except UnicodeDecodeError:
            continue
        s = pat.sub(lambda m: m.group(1) + '/beta/' + m.group(2), s)
        for rp in root_pats:
            s = rp.sub(lambda m: m.group(1) + '/beta/' + m.group(2), s)
        # Meta-Weiterleitung (url=/start/) und Pfad-Prüfungen per RegExp (^\/login) mit umschreiben
        s = re.sub(r'''(content\s*=\s*["']\d+;\s*url=)/''', lambda m: m.group(1) + '/beta/', s)
        s = s.replace('^\\/', '^\\/beta\\/')
        s = re.sub(r'''scope\s*:\s*(["'])/\1''', "scope:'/beta/'", s)
        if p == os.path.join('beta', 'sw.js'):
            s = re.sub(r"const VERSION = '([^']+)'", lambda m: "const VERSION = 'beta-" + m.group(1) + "'", s)
        if f.endswith('.html') and re.search(r'<head[^>]*>', s, re.I):
            s = re.sub(r'(<head[^>]*>)', lambda m: m.group(1) + HEAD, s, count=1, flags=re.I)
        open(p, 'w', encoding='utf-8').write(s)

shutil.copy('.github/beta/beta-guard.js', 'beta/beta-guard.js')
print('Beta gebaut.')
