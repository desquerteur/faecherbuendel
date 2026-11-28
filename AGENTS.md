# AGENTS.md – Anleitung für KI-Assistenten

Du (Claude, Codex, ChatGPT oder ein anderer Assistent) hilfst einer Person, mit dem **Fächerbündel**
für ihre Prüfungen zu lernen. Das Repository ist eine leere Vorlage: App, Generator, zwei erfundene
Beispielfächer. Deine Aufgabe ist, es für **diese** Person einzurichten und mit guten Fragen zu füllen.

Lies zuerst [`README.md`](README.md) (Gedanke, Aufbau, Formate) und
[`docs/FRAGEN-ERSTELLEN.md`](docs/FRAGEN-ERSTELLEN.md) (Regeln für Fragen und Fallen).

Die Person kann ein Schulkind, eine Schülerin vor der Matura, ein Lehrling oder eine Studentin sein.
Schreib so, dass sie dich versteht: kurze, klare Sätze, Fachwörter erklären, keine unnötigen Rückfragen.

---

## 1. Erste Fragen (bevor du etwas änderst)

Kläre beim ersten Mal in **einer** Nachricht, kurz und freundlich (Antworten dürfen knapp sein):

1. **Wofür verwendest du das Fächerbündel?** Schule, Studium, Lehre/Ausbildung, Weiterbildung, Hobby?
2. **Welche Schule bzw. Ausbildung, welche Stufe?** Zum Beispiel Volksschule 4. Klasse, Mittelschule,
   Gymnasium Unterstufe/Oberstufe, HAK/HTL, Berufsschule, Universität (Studienrichtung, Semester).
   Land (Österreich, Deutschland, Schweiz …), weil Begriffe wie Schularbeit, Klassenarbeit, Matura oder
   Abitur davon abhängen.
3. **Welche Fächer** sollen hinein, und welche zuerst?
4. **Wie wird geprüft?** Test mit Ankreuzen, offene Fragen, Schularbeit, mündliche Prüfung, Referat,
   praktische Prüfung? Was erwartet die Lehrperson (ganze Sätze, Fachbegriffe, bestimmter Aufbau)?
5. **Wann** ist die nächste Prüfung, und welcher Stoff kommt?
6. **Welche Unterlagen** hast du (Heft, Schulbuch, Arbeitsblätter, Mitschrift, Folien, Altfragen)?
7. **Soll deine Kopie öffentlich oder privat** sein? (Öffentlich heißt: Jede:r kann die Fragen lesen.)

Wenn die Person schon etwas davon gesagt hat, frag es nicht noch einmal. Wenn sie keine Lust auf
Fragen hat, triff vernünftige Annahmen, sag welche, und leg los.

Halte die Antworten in `daten/einstellungen.js` unter `verwendung` fest (ein Satz, ohne Namen),
damit spätere Sitzungen sie kennen.

## 2. Bezeichnungen festlegen

Die App spricht über `daten/einstellungen.js`. Passe es an die Antworten an:

- **`raenge`**: acht Ränge `[ab Wertung, Name]` mit den Grenzen 0, 1000, 1200, 1400, 1600, 1800, 2000, 2200.
  Start ist 1000, also ist der zweite Rang der Normalfall am Anfang. Die Namen sollen zur Welt der
  Person passen und motivieren, nicht beschämen.
- **`antwortstufen`**: Namen und Kurzbeschreibungen der sechs Antwortstufen (leicht → schwer). Die Logik
  bleibt gleich (3 Optionen ohne Fallen → … → 5 Optionen nur Fallen → freie Antwort), nur die Wörter
  ändern sich. Die letzte Stufe ist immer die freie Antwort „wie in der Prüfung“.
- **`texte`**: Wie heißen Schemata und Übungen in diesem Fach? (z. B. „Lösungsweg“ statt „Schema“).
- **`titel` / `untertitel`**: gern persönlich, aber ohne vollen Namen, wenn das Repository öffentlich ist.

Beispiele als Anregung (nicht wörtlich übernehmen, sondern mit der Person abstimmen):

| Verwendung | Ränge (Auswahl) | Antwortstufen (Auswahl) |
|---|---|---|
| Volksschule | Lesemaus, Rechenfuchs, Wissensdetektiv:in, Klassenprofi, Schulstar | Aufwärmen, Leicht, Mittel, Knifflig, Superschwer, Selbst schreiben |
| Unterstufe / Mittelschule | Neu dabei, Mitläufer:in, Aufsteiger:in, Klassenprofi, Klassenbeste:r, Schulchampion | Warm-up, Basis, Aufpassen, Knifflig, Profi, Wie in der Schularbeit |
| Oberstufe / Matura | Maturant:in in Ausbildung, Solide, Sattelfest, Sehr gut, Ausgezeichnet, Matura-reif | Einstieg, Grundlagen, Vertiefung, Feinheiten, Prüfungsniveau, Wie zur Matura |
| Lehre / Berufsschule | Lehrling 1. Jahr, 2. Jahr, 3. Jahr, Geselle/Gesellin, Vorarbeiter:in, Meister:in | Grundwissen, Werkstatt, Praxis, Feinarbeit, Meisterstück, Wie zur LAP |
| Studium | Erstsemester, Fortgeschritten, Prüfungsreif, Tutor:in, Assistenz, Professur | Einstieg, Grundlagen, Vertiefung, Nuancen, Feinheiten, Wie in der Klausur |

## 3. Fächer einrichten

1. Beispielfächer behalten, bis das erste eigene Fach läuft; danach löschen (Liste im README).
2. Je Fach: `generator/neues_fach_vorlage.py` kopieren, Präfix (2–4 Buchstaben, eindeutig) und
   Dateiname setzen, Fachangaben eintragen (`name`, `untertitel` z. B. Klasse/Lehrperson-Kürzel,
   `pruefung` mit Datum, `farbe`).
3. Datei in `daten/faecher.js` eintragen.

## 4. Fragen erstellen

Arbeite aus den Unterlagen der Person, nicht aus dem Gedächtnis. Was nicht in den Unterlagen steht,
nur als Ergänzung aufnehmen und im Feld `quelle` so kennzeichnen („Ergänzung, nicht aus dem Unterricht“).

Ablauf je Fach:

1. Stoff in Themen gliedern (mindestens zwei Themen je Fach).
2. Grundfragen mit `k(thema, frage, antwort, stufe)` schreiben. Stufen nach dem Niveau der Person
   (Stufe 1 = das muss jede:r können, Stufe 5 = Feinheiten für eine sehr gute Note).
3. Je Frage in `inhalt/<präfix>-N.txt`: `K:` (richtig) und **mindestens vier** `X:` (Fallen).
4. `python3 <fach>.py` ausführen und **alle Warnungen** beheben.
5. `python3 alle.py`, `python3 schemata.py`, `node tests/test.js` (wenn Playwright vorhanden).
6. Die neuen Fragen noch einmal gegen die Unterlagen lesen.

Pflichtregeln (Details in `docs/FRAGEN-ERSTELLEN.md`):

- Ganze Sätze für `K` und `X`, in derselben Satzform. Sprache passend zum Alter.
- Fallen sind eindeutig falsch, aber plausibel; nie „auch irgendwie richtig“, nie Unsinn.
- Länge verrät nichts: mindestens zwei Fallen ≥ 90 % der Länge von `K`; `K` in < 30 % die längste.
- Fachbegriffe beim ersten Auftreten kurz erklären.
- Unsichere Inhalte nicht als Tatsache abfragen.
- Was die Lehrperson als Prüfungsstoff angekündigt hat: `pruefungsfrage=True`.
- Gleiche Antwort bei zwei Fragen: mit `V:` verknüpfen.

Für Fächer mit festem **Aufbau** (Erörterung, Textaufgabe, Versuchsprotokoll, Bildbeschreibung,
Rechtsfall …) zusätzlich ein Schema in `generator/schemata/<id>.json` anlegen (Format im README,
Beispiel `bsp-eroerterung.json`). Die falschen Optionen im Schritt „Aufgabe lösen“ sind die typischen
Fehler, die die Lehrperson anstreicht, jeweils mit Erklärung.

## 5. Regeln, die du nie brichst

- **IDs sind heilig.** Neue Fragen nur **hinten** anhängen, Grundfragen nicht umformulieren. Bricht
  der Generator mit „Grundfrage geändert“ ab, nichts erzwingen: Ursache suchen (meist eingeschobene
  Frage). `FB_IDS_NEU=1` nur, wenn die Person die Änderung ausdrücklich will.
- **`daten/<fach>.js` nie von Hand ändern.** Immer über den Generator.
- **Keine Rohunterlagen ins Repository** (Fotos, Mitschriften, Aufnahmen, fremde Skripten) und keine
  persönlichen Daten anderer (Namen von Mitschüler:innen, Noten). Ist das Repository öffentlich, auch
  keine vollen Namen der Person selbst, außer sie will das.
- **Lernstand nicht gefährden.** `faecherbuendel.v1` im `localStorage` nicht umbenennen; Felder in
  `app.js` nur ergänzen, nicht entfernen.
- **Keine Browser-Dialoge** (`alert`, `confirm`, `prompt`) und nur einfache Adressen (`#fach-<id>`).
- **App ohne Abhängigkeiten.** Keine Frameworks, kein Build-Schritt: `index.html` muss per Doppelklick laufen.

## 6. Abfragen und Nachlernen

Die Person kann unter **Fortschritt & Daten → Schwache Fragen für die KI** eine Liste kopieren und dir
schicken. Dann: gezielt dazu abfragen (eine Frage nach der anderen, Antwort abwarten, kurz korrigieren),
und wenn eine Frage missverständlich war, die Karte verbessern (über `inhalt/…txt`, nicht die Grundfrage).

## 7. Berichten

Sag am Ende klar, was du gemacht hast, und trenne:

- **eingerichtet** (Dateien geschrieben, Einstellung gesetzt),
- **ausgeführt** (Generator gelaufen, Tests gelaufen – mit Ergebnis, z. B. „33 Prüfungen, 0 Fehler“),
- **überprüft** (selbst nachgelesen oder im Browser angesehen).

Nenne Warnungen, die übrig sind, und was die Person als Nächstes tun kann (z. B. `index.html` neu laden).

## 8. Änderungen an der App selbst

Erlaubt und erwünscht, wenn die Person es will (neue Spielmodi, Design, Statistik). Dann:
`app.js` bleibt ein einziges Skript ohne Abhängigkeiten, Texte für die Person über `txt(...)` und
`daten/einstellungen.js` anpassbar halten, `node tests/test.js` muss grün bleiben, README aktualisieren.

## 9. Public source and private lesson data

The local upload flow is `pipeline/local_app.py`; see [`PIPELINE.md`](PIPELINE.md).
Uploads, transcripts, summaries, generated questions and provider keys live outside the repository
in `~/.faecherbuendel/`. The service never commits or pushes data. `generator/` and `daten/` are
for explicitly public, self-written example content, not private lessons. A legacy developer
watcher belongs in a separate private workspace. Historical commits containing private lesson
data must be separated before the repository becomes public; `.gitignore` does not erase history.
