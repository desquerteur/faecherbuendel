"""Schemata (Aufbau-Übungen) laden und prüfen.

Ein Schema ist eine JSON-Datei in generator/schemata/<id>.json. Es zeigt einen Aufbau
(z. B. Gliederung einer Erörterung, Lösungsweg einer Textaufgabe, Prüfungsschema im Recht)
und bietet bis zu drei Übungen: einordnen, wortlaut, fall. Format: siehe README.md.

Aufruf:  python3 schemata.py            prüft alle Schemata
         python3 schemata.py bsp-eroerterung   prüft nur dieses
"""
import json, os, re, sys, glob
HIER = os.path.dirname(os.path.abspath(__file__))
ORDNER = os.path.join(HIER, 'schemata')


def lade(id_):
    return json.load(open(os.path.join(ORDNER, id_ + '.json'), encoding='utf-8'))


def pruefe_schema(s):
    """Gibt eine Liste von Fehlern zurück (leer = in Ordnung)."""
    f = []
    for feld in ('id', 'titel', 'gruppe', 'kurz', 'einleitung', 'aufbau'):
        if not s.get(feld):
            f.append('Feld fehlt: ' + feld)
    for e in s.get('aufbau', []):
        if not e.get('ebene') or not e.get('punkte'):
            f.append('aufbau: jede Ebene braucht "ebene" und "punkte"')
    eo = s.get('einordnen')
    if eo:
        n = len(eo.get('ebenen', []))
        if n < 2:
            f.append('einordnen: mindestens zwei Ebenen')
        for m in eo.get('merkmale', []):
            if not isinstance(m.get('e'), int) or not 0 <= m['e'] < n:
                f.append('einordnen: ungültige Ebene bei „%s“' % m.get('t'))
        benutzt = {m.get('e') for m in eo.get('merkmale', [])}
        if n and len(benutzt) < n:
            f.append('einordnen: nicht jede Ebene kommt in den Merkmalen vor')
    wl = s.get('wortlaut')
    if wl:
        for g in wl.get('luecken', []):
            opt = g.get('optionen', [])
            if not 2 <= len(opt) <= 4:
                f.append('wortlaut: 2–4 Optionen je Lücke (%s)' % g.get('loesung'))
            if g.get('loesung') not in opt:
                f.append('wortlaut: Lösung steht nicht in den Optionen (%s)' % g.get('loesung'))
    fall = s.get('fall')
    if fall:
        for feld in ('titel', 'sachverhalt', 'frage_hin', 'schritte', 'loesung'):
            if not fall.get(feld):
                f.append('fall: Feld fehlt: ' + feld)
        for i, sch in enumerate(fall.get('schritte', []), 1):
            opt = sch.get('optionen', [])
            if sum(1 for o in opt if o.get('richtig')) != 1:
                f.append('fall: Schritt %d braucht genau eine richtige Option' % i)
            for o in opt:
                if not o.get('richtig') and not o.get('d'):
                    f.append('fall: Schritt %d: falsche Option ohne Erklärung „d“' % i)
                if not re.search(r'[.!?]$', o.get('t', '')):
                    f.append('fall: Schritt %d: Option ist kein ganzer Satz: %s' % (i, o.get('t', '')[:50]))
    return f


def lade_schemata(ids):
    """Lädt und prüft die Schemata in der angegebenen Reihenfolge. Bricht bei Fehlern ab, ohne zu schreiben."""
    alle, fehler = [], []
    for i in ids:
        s = lade(i)
        fehler += ['%s: %s' % (i, x) for x in pruefe_schema(s)]
        alle.append(s)
    if fehler:
        sys.exit('Abbruch, nichts geschrieben. Schema-Fehler:\n  ' + '\n  '.join(fehler))
    return alle


if __name__ == '__main__':
    ids = sys.argv[1:] or sorted(os.path.basename(p)[:-5] for p in glob.glob(os.path.join(ORDNER, '*.json')))
    n = 0
    for i in ids:
        fe = pruefe_schema(lade(i))
        n += len(fe)
        print(i, 'in Ordnung' if not fe else '\n  ' + '\n  '.join(fe))
    sys.exit(1 if n else 0)
