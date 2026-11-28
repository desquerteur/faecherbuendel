"""VORLAGE für ein neues Fach. So verwendest du sie:

1. Datei kopieren und umbenennen, z. B.  cp neues_fach_vorlage.py bio.py
2. Unten PRAEFIX, DATEI und die Fach-Angaben anpassen. Das Präfix ist kurz und eindeutig (2–4 Buchstaben).
3. Grundfragen mit k(...) eintragen. Neue Fragen später IMMER HINTEN anhängen (IDs = Position).
4. Auswahlantworten in inhalt/<präfix>-1.txt schreiben (Format siehe inhalt/so-1.txt).
5. python3 bio.py  ausführen, Warnungen beheben, die Datei in daten/faecher.js eintragen.
"""
from common import schreibe

PRAEFIX = 'xx'                 # z. B. 'bio'
DATEI = 'mein-fach.js'         # z. B. 'biologie.js'
Q = 'Unterricht vom <Datum>, eigene Ausarbeitung'   # Quelle neutral angeben

K = []
def k(thema, frage, antwort, stufe, quelle=Q, **extra):
    """thema: Gruppierung; frage: Grundfrage (bestimmt die ID, später nicht mehr umformulieren);
    antwort: Musterantwort in Markdown; stufe: 1 (leicht) bis 5 (schwer);
    extra: z. B. pruefungsfrage=True, wenn die Lehrperson die Frage angekündigt hat."""
    K.append(dict(thema=thema, frage=frage, antwort=antwort, stufe=stufe, quelle=quelle, **extra))

T = 'Erstes Thema'
# k(T, 'Frage?', 'Musterantwort in ganzen Sätzen.', 2)

if __name__ == '__main__':
    if not K:
        raise SystemExit('Noch keine Fragen eingetragen.')
    schreibe(DATEI, dict(
        id=DATEI[:-3], name='Mein Fach',
        untertitel='z. B. 3. Klasse, Frau/Herr …', farbe='#2e8b57',
        pruefung='z. B. Test am …',
    ), K, PRAEFIX)          # mit Schema: schreibe(..., PRAEFIX, schemata=['mein-schema'])
