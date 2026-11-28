"""Beispielfach „Deutsch: Wortarten und Erörterung“ (erfunden für die Vorlage, Präfix de).
Zeigt zusätzlich ein Schema (Aufbau-Übung): generator/schemata/bsp-eroerterung.json.

Aufruf im Ordner generator/:  python3 de.py
"""
from common import schreibe

Q = 'Beispielinhalt der Vorlage, eigene Ausarbeitung'
K = []
def k(thema, frage, antwort, stufe, quelle=Q, **extra):
    K.append(dict(thema=thema, frage=frage, antwort=antwort, stufe=stufe, quelle=quelle, **extra))

T = 'Nomen und Fälle'
k(T, 'Woran erkennt man ein Nomen?',
  'Ein Nomen (Namenwort) kann man meistens mit einem **Artikel** wie *der, die, das* verbinden. Im Deutschen schreibt man Nomen **groß**.', 1)
k(T, 'Welche vier Fälle gibt es im Deutschen?',
  'Die vier Fälle sind **Nominativ** (1. Fall), **Genitiv** (2. Fall), **Dativ** (3. Fall) und **Akkusativ** (4. Fall).', 2)
k(T, 'Mit welcher Frage findet man den Dativ?',
  'Den Dativ (3. Fall) findet man mit der Frage **„Wem?“**. Beispiel: *Ich gebe **dem Hund** einen Knochen.* – Wem gebe ich den Knochen?', 3)

T = 'Verben'
k(T, 'Was ist ein Verb?',
  'Ein Verb (Zeitwort) drückt aus, **was jemand tut oder was geschieht**, zum Beispiel *laufen, lesen, regnen*. Verben kann man in Zeitformen setzen.', 1)
k(T, 'Was ist der Infinitiv?',
  'Der Infinitiv ist die **Grundform** des Verbs, so wie es im Wörterbuch steht, zum Beispiel *laufen* oder *sein*.', 2)
k(T, 'In welcher Zeitform steht „ich bin gelaufen“?',
  '„Ich bin gelaufen“ steht im **Perfekt** (vollendete Gegenwart): Hilfsverb *sein* oder *haben* plus Partizip II (*gelaufen*).', 3)

T = 'Adjektive und Pronomen'
k(T, 'Wie steigert man Adjektive?',
  'Adjektive steigert man in drei Stufen: **Positiv** (*schnell*), **Komparativ** (*schneller*) und **Superlativ** (*am schnellsten*). '
  'Manche sind unregelmäßig: *gut, besser, am besten*.', 2, pruefungsfrage=True)
k(T, 'Was ist ein Pronomen?',
  'Ein Pronomen (Fürwort) **steht stellvertretend für ein Nomen**, damit man es nicht ständig wiederholen muss, zum Beispiel *er, sie, es*.', 3)

schreibe('deutsch.js', dict(
    id='deutsch', name='Deutsch (Beispiel)',
    untertitel='Wortarten und Aufbau einer Erörterung – erfundenes Beispielfach', farbe='#3b6fd8',
    pruefung='Beispiel: Schularbeit',
    schemaHinweis='**So gehst du vor:** Jeder Absatz im Hauptteil besteht aus Behauptung, Begründung und Beispiel.'
), K, 'de', schemata=['bsp-eroerterung'])
