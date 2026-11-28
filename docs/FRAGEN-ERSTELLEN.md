# Fragen erstellen – ausführlich

Diese Anleitung ist für Menschen und KI-Assistenten gleichermaßen. Sie erklärt, wie aus Unterlagen
gute Fragen für das Fächerbündel werden.

## 1. Von den Unterlagen zur Grundfrage

1. **Stoff abgrenzen.** Was kommt zur Prüfung? Was hat die Lehrperson betont oder angekündigt?
   Angekündigte Prüfungsfragen bekommen `pruefungsfrage=True`.
2. **Themen bilden.** 3–8 Themen je Fach, jedes mit mehreren Fragen. Die App holt auf den mittleren
   Stufen falsche Antworten aus *anderen* Themen desselben Fachs, deshalb braucht ein Fach mindestens
   zwei Themen. Mit mehreren Fächern funktioniert die Einstiegsstufe am besten.
3. **Eine Frage, ein Gedanke.** Lieber zwei kurze Fragen als eine, die drei Dinge gleichzeitig will.
   Ausnahme: Aufzählungsfragen („Nenne die vier Fälle …“), wenn genau das in der Prüfung kommt.
4. **Musterantwort (`antwort`)** so schreiben, wie eine sehr gute Prüfungsantwort aussähe: ganze Sätze,
   Wichtiges **fett**, bei Bedarf Liste oder Tabelle. Beginnt mit einem Hauptsatz.
5. **Stufe (1–5)** realistisch setzen (siehe README). Im Zweifel 2 oder 3; die App passt sie an.

## 2. Die richtige Auswahlantwort (`K:`)

- Ein ganzer Satz, der die Frage beantwortet, kürzer als die Musterantwort.
- Nimmt den Kern der Frage auf: Frage „Wodurch entstehen Tag und Nacht?“ → „Tag und Nacht entstehen,
  weil …“. So haben alle Optionen dieselbe Form, und keine fällt auf.
- Keine Wörter wie „immer“, „nie“, „nur“, wenn sie nicht stimmen müssen – solche Wörter machen
  eher die Fallen verdächtig.

## 3. Fallen (`X:`) – das Herzstück

Eine gute Falle ist **plausibel, gleich gebaut und eindeutig falsch**. Bewährte Arten:

| Art | Beispiel (richtig: „Der Satz steht im Perfekt.“) |
|---|---|
| Nachbarbegriff | „Der Satz steht im Präteritum.“ |
| Vertauschung | „Bei einer Sonnenfinsternis schiebt sich die Erde zwischen Sonne und Mond.“ |
| Falsche Zahl | „Die Erde braucht etwa 180 Tage für eine Umrundung der Sonne.“ |
| Typischer Denkfehler | „Es gibt Jahreszeiten, weil die Erde im Sommer der Sonne viel näher ist.“ |
| Falsche Begründung | „Pluto ist zu weit von der Sonne entfernt, um noch als Planet zu zählen.“ |
| Übertreibung | „… und das gilt ausnahmslos für alle …“ (nur, wenn es wirklich falsch ist) |

Schlechte Fallen:

- **Unsinn** („Die Sonne ist ein Käse.“) – das erkennt jede:r, die Frage wird wertlos.
- **Auch richtig** – eine Falle, die man mit gutem Grund verteidigen kann, ärgert und lehrt Falsches.
- **Anders gebaut** – ein Stichwort neben drei ganzen Sätzen verrät sich sofort.
- **Viel kürzer oder viel länger** – siehe Längenregel.

Die App wählt je nach Antwortstufe 1 bis 4 Fallen aus. Deshalb **mindestens vier**, gern fünf.

## 4. Längenregel

Schüler:innen (und Studierende) lernen schnell: „Die längste Antwort ist die richtige.“ Deshalb:

- Mindestens zwei Fallen sind mindestens 90 % so lang wie `K`.
- Über ein ganzes Fach ist `K` in weniger als 30 % der Fragen die längste Antwort (Ziel um 20 %).
- Der Generator meldet `kurz verrät sich durch Länge` und `Länge auffällig`.

## 5. Verwandte Karten (`V:`)

Wenn zwei Fragen dieselbe richtige Antwort haben (z. B. „Was ist ein Verb?“ und „Was ist ein
Zeitwort?“), könnte die eine als falsche Antwort bei der anderen auftauchen. `V: de-004` bei einer der
beiden Karten verhindert das.

## 6. Prüfen und einbauen

```bash
cd generator
python3 <fach>.py        # Warnungen lesen und beheben
python3 alle.py          # alle Fächer neu
python3 schemata.py      # falls Schemata geändert
cd .. && node tests/test.js
```

Dann die neuen Karten **einmal selbst lesen**: Ist jede Falle wirklich falsch? Passt die Stufe?

## 7. Häufige Fehler

- Frage in der Mitte eingefügt → Generator bricht ab (ID-Schutz). Lösung: hinten anhängen.
- Grundfrage umformuliert → ebenfalls Abbruch. Tippfehler mit `F:` in `inhalt/…txt` korrigieren
  oder bewusst mit `FB_IDS_NEU=1` bestätigen (der Lernstand dieser Frage startet dann neu).
- `daten/<fach>.js` von Hand geändert → beim nächsten Generatorlauf überschrieben.
