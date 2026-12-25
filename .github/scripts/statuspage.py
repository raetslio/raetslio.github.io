#!/usr/bin/env python3
"""Überträgt statuspage/vorfaelle.json auf die Atlassian Statuspage. Ablage im Repo: .github/scripts/statuspage.py
Das Archiv statuspage/archiv.json schreibt nur dieses Skript."""
import datetime, hashlib, json, os, re, sys, time, urllib.error, urllib.request

ARCHIV = 'statuspage/archiv.json'
QUELLEN = ['statuspage/vorfaelle.json', 'beta/statuspage/vorfaelle.json']  # Beta gewinnt
FERTIG = ('resolved', 'completed', 'postmortem')
RANG = ['operational', 'under_maintenance', 'degraded_performance', 'partial_outage', 'major_outage']

def api(methode, pfad, daten=None):
    url = 'https://api.statuspage.io/v1/pages/%s%s' % (os.environ['STATUSPAGE_PAGE_ID'], pfad)
    r = urllib.request.Request(url, method=methode, data=json.dumps(daten).encode() if daten else None,
        headers={'Authorization': 'OAuth ' + os.environ['STATUSPAGE_API_KEY'], 'Content-Type': 'application/json'})
    time.sleep(1.1)  # Statuspage erlaubt etwa eine Anfrage pro Sekunde
    try:
        with urllib.request.urlopen(r, timeout=30) as a:
            return json.load(a)
    except urllib.error.HTTPError as e:
        raise RuntimeError('%s %s: %s %s' % (methode, pfad, e.code, e.read().decode('utf-8', 'ignore')[:400]))

def lies(p, sonst):
    return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else sonst

def oeffentliche_version():
    return re.search(r"RS_VERSION\s*=\s*'([^']+)'", open('js/version.js', encoding='utf-8').read()).group(1)

def text(v, x):
    t = v['beschreibung'].strip()
    if v.get('art') == 'wartung' or v.get('test'):
        return t
    nur = ' (nur in BETA, öffentlich nie)' if v.get('nurBeta') else ''
    t += '\n\nDieser Fehler war in Version %s%s vorhanden.' % (v['betroffen'], nur)
    if v.get('behoben'):
        t += ' Behoben.' if v.get('nurBeta') else (' Behoben (evtl. aber noch in BETA. Ob die Korrektur schon öffentlich ist, '
             'erkennst du unter Einstellungen → Version: Ist deine Version neuer als %s, ist sie öffentlich, sonst noch nicht).' % x)
    return t

def main():
    archiv = lies(ARCHIV, {'vorfaelle': {}})
    eintraege = {}
    for q in QUELLEN:
        for v in lies(q, {'vorfaelle': []})['vorfaelle']:
            eintraege[v['id']] = v
    teile = {c['name'].strip().lower(): c for c in api('GET', '/components') if not c.get('group')}
    archiv['bereiche'] = sorted(c['name'] for c in teile.values())
    fehler = []

    def speichern():
        os.makedirs('statuspage', exist_ok=True)
        json.dump(archiv, open(ARCHIV, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)

    # von Hand gelöste oder gelöschte Vorfälle im Archiv nachziehen
    live, seite = {}, 1
    while seite <= 5:
        teil = api('GET', '/incidents?limit=100&page=%d' % seite)
        live.update({i['id']: i['status'] for i in teil})
        if len(teil) < 100:
            break
        seite += 1
    weg = archiv.setdefault('geloescht', [])  # in Statuspage gelöscht: aus dem Archiv nehmen, nie neu anlegen
    for key, o in list(archiv['vorfaelle'].items()):
        if o['atlassianId'] in live:
            o['status'] = live[o['atlassianId']]
        elif seite <= 5:
            del archiv['vorfaelle'][key]
            weg.append(key)
            print('Aus dem Archiv entfernt:', key)

    for key, v in eintraege.items():
        if key in weg:
            continue
        try:
            alt = archiv['vorfaelle'].get(key, {})
            if v.get('loeschen'):
                aid = alt.get('atlassianId') or v.get('atlassianId')
                if aid:
                    # offene erst still auflösen (Bereiche zurücksetzen); gelöste lassen sich nicht mehr ändern
                    if alt.get('status') not in FERTIG:
                        komp = {cid: 'operational' for cid in alt.get('komponenten', {})}
                        api('PATCH', '/incidents/' + aid, {'incident': {'status': 'resolved', 'component_ids': list(komp),
                            'components': komp, 'deliver_notifications': False}})
                    api('DELETE', '/incidents/' + aid)
                    archiv['vorfaelle'].pop(key, None)
                    weg.append(key)
                    speichern()
                    print('Gelöscht:', key)
                continue
            pruef = hashlib.sha256(json.dumps(v, sort_keys=True).encode()).hexdigest()
            if alt.get('pruefsumme') == pruef:
                continue
            wartung = v.get('art') == 'wartung'
            status = v['status']
            if v.get('behoben') and not wartung:
                status = 'resolved'
            aid = alt.get('atlassianId') or v.get('atlassianId')
            if wartung and not aid:
                start = datetime.datetime.fromisoformat(v['start'].replace('Z', '+00:00'))
                if start <= datetime.datetime.now(datetime.timezone.utc):
                    print('Übersprungen (Wartung liegt in der Vergangenheit):', key); continue
            namen = list(v['bereiche']) + (['Beta'] if v.get('nurBeta') else [])
            unbekannt = [n for n in namen if n.strip().lower() not in teile]
            if unbekannt:
                raise RuntimeError('Unbekannte Bereiche %s. Vorhanden: %s' % (unbekannt, ', '.join(archiv['bereiche'])))
            # Version, die öffentlich war, als die Korrektur zuerst gemeldet wurde; bleibt danach fest
            x = alt.get('oeffentlichBeiBehebung') or (oeffentliche_version() if v.get('behoben') else None)
            eigene, komp = {}, {}
            for n in namen:
                cid = teile[n.strip().lower()]['id']
                if status in FERTIG or wartung:
                    s = 'operational'
                elif v.get('nurBeta') and n != 'Beta':
                    s = 'operational'  # öffentlich läuft alles; nur "Beta" wird markiert
                else:
                    s = v.get('bereichStatus', 'degraded_performance')
                eigene[cid] = s
                andere = [o['komponenten'].get(cid, 'operational') for k, o in archiv['vorfaelle'].items()
                          if k != key and o.get('status') not in FERTIG and o.get('komponenten')]
                komp[cid] = max([s] + andere, key=RANG.index)
            inc = {'name': v['titel'], 'status': status, 'body': text(v, x), 'component_ids': list(komp),
                   'components': komp, 'deliver_notifications': not v.get('test')}
            if v.get('auswirkung'):
                inc['impact_override'] = v['auswirkung']
            if wartung:
                inc.pop('components')
                inc.update({'scheduled_for': v['start'], 'scheduled_until': v['ende'], 'scheduled_remind_prior': True,
                            'scheduled_auto_in_progress': True, 'scheduled_auto_completed': True})
            a = api('PATCH', '/incidents/' + aid, {'incident': inc}) if aid else api('POST', '/incidents', {'incident': inc})
            archiv['vorfaelle'][key] = {'atlassianId': a['id'], 'pruefsumme': pruef, 'status': status, 'titel': v['titel'],
                'bereiche': v['bereiche'], 'betroffen': v.get('betroffen'), 'nurBeta': bool(v.get('nurBeta')),
                'oeffentlichBeiBehebung': x, 'komponenten': eigene}
            speichern()  # sofort, damit bei einem späteren Fehler nichts doppelt angelegt wird
            print('Aktualisiert:' if aid else 'Angelegt:', key)
        except Exception as e:
            fehler.append('%s: %s' % (key, e))

    # alle Vorfälle der Seite (auch von Hand angelegte), damit die KI sie kennt
    alle = []
    for seite in range(1, 6):
        teil = api('GET', '/incidents?limit=100&page=%d' % seite)
        alle += [{'atlassianId': i['id'], 'titel': i['name'], 'status': i['status'], 'erstellt': i.get('created_at'),
                  'bereiche': [c['name'] for c in i.get('components') or []]} for i in teil]
        if len(teil) < 100:
            break
    archiv['alle'] = alle
    speichern()
    for f in fehler:
        print('::error::' + f)
    sys.exit(1 if fehler else 0)

if __name__ == '__main__':
    main()
