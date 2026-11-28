"""Exam dates and exam scope (school mode vs. university mode).

Reads generator/pruefungen.json (stdlib only, like the rest of the generator):

{
  "modus": "schule",                 # "schule": 3-4 Schularbeiten/Tests per semester, scope = since the last exam
                                     # "uni":    one exam per semester, scope = the whole semester
  "semester_start": "2026-09-07",
  "faecher": {
    "dic": [ {"datum": "2026-12-04", "art": "Test", "stoff": "Zahlensysteme, Zweierkomplement"} ]
  }
}

Used by every subject script:
    from termine import pruefungsangaben, markiere_pruefungsstoff
    markiere_pruefungsstoff(K, 'dic')            # pruefungsfrage=True for cards in the current exam scope
    schreibe(DATEI, dict(..., **pruefungsangaben('dic')), K, 'dic')
"""
import datetime as dt
import json
import os

HIER = os.path.dirname(os.path.abspath(__file__))
PFAD = os.path.join(HIER, 'pruefungen.json')


def _lade():
    if not os.path.exists(PFAD):
        return {'modus': 'schule', 'faecher': {}}
    return json.load(open(PFAD, encoding='utf-8'))


def _heute():
    return os.environ.get('FB_HEUTE') or dt.date.today().isoformat()


def naechste(praefix):
    """Next exam (dict) of a subject from today on, or None."""
    heute = _heute()
    kommend = sorted((p for p in _lade().get('faecher', {}).get(praefix, []) if p['datum'] >= heute),
                     key=lambda p: p['datum'])
    return kommend[0] if kommend else None


def bereich(praefix):
    """(from, to) ISO dates of the material that counts for the next exam, or None without an exam.
    School: everything since the previous exam of this subject. University: the whole semester."""
    cfg = _lade()
    n = naechste(praefix)
    if not n:
        return None
    start = cfg.get('semester_start', '2000-01-01')
    if cfg.get('modus', 'schule') == 'schule':
        frueher = [p['datum'] for p in cfg.get('faecher', {}).get(praefix, []) if p['datum'] < n['datum']]
        if frueher:
            start = max(start, max(frueher))
    return start, n['datum']


def pruefungsangaben(praefix):
    """Fields for the subject header: pruefung (text) and pruefungsdatum (the app shows a countdown)."""
    n = naechste(praefix)
    if not n:
        return {}
    d = dt.date.fromisoformat(n['datum'])
    text = f"{n.get('art', 'Prüfung')} am {d.day:02d}.{d.month:02d}."
    if n.get('stoff'):
        text += f" ({n['stoff']})"
    return {'pruefung': text, 'pruefungsdatum': n['datum']}


def markiere_pruefungsstoff(karten, praefix):
    """Marks cards whose lesson date (field datum) lies in the current exam scope as pruefungsfrage.
    Cards that were marked by hand (pruefungsfrage=True in k(...)) stay marked."""
    b = bereich(praefix)
    if not b:
        return
    von, bis = b
    for k in karten:
        if k.get('datum') and von <= k['datum'] <= bis:
            k['pruefungsfrage'] = True
