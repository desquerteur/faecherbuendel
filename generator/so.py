"""Beispielfach „Sonnensystem“ (erfunden für die Vorlage, Präfix so).

So ist jedes Fach-Skript aufgebaut:
1. Grundfragen mit k(thema, frage, antwort, stufe, quelle) anlegen, in fester Reihenfolge.
   Die ID ergibt sich aus der Position (so-001, so-002, …). Neue Fragen daher NUR HINTEN anhängen.
2. Auswahlantworten (K = richtig, X = Fallen) stehen getrennt in inhalt/so-*.txt.
3. schreibe(...) erzeugt daten/sonnensystem.js und meldet Auffälligkeiten.

Aufruf im Ordner generator/:  python3 so.py
"""
from common import schreibe

Q = 'Beispielinhalt der Vorlage, eigene Ausarbeitung'
K = []
def k(thema, frage, antwort, stufe, quelle=Q, **extra):
    K.append(dict(thema=thema, frage=frage, antwort=antwort, stufe=stufe, quelle=quelle, **extra))

T = 'Planeten'
k(T, 'Wie viele Planeten hat unser Sonnensystem?',
  'Unser Sonnensystem hat **acht Planeten**: Merkur, Venus, Erde, Mars, Jupiter, Saturn, Uranus und Neptun.', 1)
k(T, 'Welcher Planet ist der Sonne am nächsten?',
  'Der **Merkur** ist der innerste Planet und damit der Sonne am nächsten.', 1)
k(T, 'Welcher Planet ist der größte in unserem Sonnensystem?',
  'Der **Jupiter** ist der größte Planet. Er ist ein Gasriese und hat mehr Masse als alle anderen Planeten zusammen.', 2)
k(T, 'Warum gilt Pluto seit 2006 nicht mehr als Planet?',
  'Die Internationale Astronomische Union hat 2006 festgelegt, dass ein Planet seine **Umlaufbahn von anderen Himmelskörpern freigeräumt** haben muss. '
  'Pluto teilt seine Bahn mit vielen anderen Körpern im Kuiper-Gürtel und gilt deshalb als **Zwergplanet**.', 4, pruefungsfrage=True)

T = 'Erde und Mond'
k(T, 'Wie lange braucht die Erde für eine Umrundung der Sonne?',
  'Die Erde braucht für eine Umrundung der Sonne **etwa 365 Tage**, also ein Jahr.', 1)
k(T, 'Wodurch entstehen Tag und Nacht?',
  'Tag und Nacht entstehen, weil sich die **Erde um ihre eigene Achse dreht**. Die Seite, die gerade zur Sonne zeigt, hat Tag.', 2)
k(T, 'Warum gibt es auf der Erde Jahreszeiten?',
  'Die **Erdachse ist schräg gestellt** (etwa 23,5 Grad). Deshalb ist im Lauf des Jahres einmal die Nordhalbkugel, einmal die Südhalbkugel stärker der Sonne zugeneigt. '
  'Der Abstand zur Sonne ist **nicht** der Grund.', 4, pruefungsfrage=True)
k(T, 'Wie entsteht eine Sonnenfinsternis?',
  'Bei einer Sonnenfinsternis schiebt sich der **Mond zwischen Sonne und Erde** und wirft seinen Schatten auf die Erde. '
  'Bei einer Mondfinsternis steht dagegen die Erde zwischen Sonne und Mond.', 3)

T = 'Die Sonne'
k(T, 'Was ist die Sonne?',
  'Die Sonne ist ein **Stern**, also eine riesige, heiße und leuchtende Kugel aus Gas.', 1)
k(T, 'Wie lange braucht das Licht von der Sonne bis zur Erde?',
  'Das Sonnenlicht braucht **etwa acht Minuten** bis zur Erde. Wir sehen die Sonne also immer so, wie sie vor acht Minuten war.', 5)

schreibe('sonnensystem.js', dict(
    id='sonnensystem', name='Sonnensystem (Beispiel)',
    untertitel='Erfundenes Beispielfach der Vorlage', farbe='#d08a00',
    pruefung='Beispiel: Test in der 4. Klasse',
    hinweis='Dieses Fach zeigt nur, wie ein Fach aussieht. Ersetze es durch deine eigenen Fächer (siehe README.md).'
), K, 'so')
