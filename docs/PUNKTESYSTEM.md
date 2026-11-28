# Punktesystem im Detail

Alle Werte stehen am Anfang von `app.js` (Abschnitt „Karten, Wertung, Antwortstufen“) und lassen sich
dort anpassen. Ränge und Stufennamen stehen in `daten/einstellungen.js`.

## Spielerwertung

Jede Antwort im Training ist eine Partie **Spieler gegen Karte** nach der Elo-Formel:

```
Erwartung E      = 1 / (1 + 10^((Kartenwertung − Spielerwertung) / 400))
mit Raten  E'    = 1/n + (1 − 1/n) × E          (n = Anzahl Auswahlantworten; freie Antwort: E' = E)
Änderung         = K × (Ergebnis − E') × Faktoren
```

| Baustein | Wert |
|---|---|
| Startwert | 1000 |
| K-Faktor nach Anzahl Antworten im Bereich | 40 (< 20, Wertung vorläufig „?“), 32 (< 60), 24 (< 150), 16 |
| Pause | ab 14 Tagen ohne Antwort im Bereich eine K-Stufe zurück |
| Tempo | richtige Antwort in weniger als der halben Sollzeit: Gewinn × 1,1 |
| Lernschutz | unter 1000: Verlust × 0,5 |
| Rang-Druck (Gewinn / Verlust) | ab 1400: × 0,9 / × 1,1 · ab 1600: × 0,8 / × 1,2 · ab 1800: × 0,7 / × 1,3 |
| Aufschlag der Antwortstufe auf die Kartenwertung | −200, −100, 0, +100, +200, +300 |

Training in einem Fach zählt zusätzlich für „Alle Fächer“.

## Kartenwertung

Jede Karte startet nach ihrer Stufe (1 = 800 … 5 = 1600) und lernt mit K = 24 mit: Wird sie oft richtig
beantwortet, sinkt ihre Wertung, und sie bringt weniger Punkte. So kalibriert sich das Fach mit der Zeit selbst.

## Auswahl der nächsten Frage

Die nächste Frage liegt nahe der eigenen Wertung (Schwierigkeit leichter / normal / schwerer = −300 / 0 / +300).
Drei schnelle richtige Antworten in Folge: +100. Zwei Fehler in Folge: −100. Falsch beantwortete Fragen
kommen fünf Fragen später wieder.

## Warum es so gebaut ist

Eine frühere Fassung (fester K-Faktor, Tempo-Bonus ×1,25, starker Lernschutz bis 1500, ohne
Rate-Korrektur) ergab auf mittlerem Rang etwa **+20 für richtig und −6 für falsch**. Bei vier Antworten
reicht Raten fast aus, um zu steigen – die Wertung war wertlos. Die heutige Fassung orientiert sich am
Puzzletraining von Lichess (Glicko-2, vereinfacht):

- große Sprünge am Anfang, kleine bei viel Erfahrung (statt fester K),
- Raten wird herausgerechnet (bei 4 Antworten und gleich starker Frage braucht man ~62 % Treffer, um zu halten),
- Lernschutz nur ganz unten,
- je höher der Rang, desto mehr Druck.

Ergebnis: Hohe Ränge erreicht nur, wer die Fallen wirklich durchschaut.

## Serie und Sprint

- **Serie:** Antwortstufe steigt nach 5, 10, 18 und 26 richtigen Antworten. Ein Joker. Erster Fehler beendet.
- **Sprint:** 5 in Folge +3 s, 10 in Folge +4 s, ab 20 alle 10 +5 s; Fehler −5 s (3-Minuten-Sprint −10 s).

## Karteikarten (Leitner)

5 Boxen, Wiederholung nach 0, 1, 3, 7 und 16 Tagen. Gewusst → eine Box weiter, teilweise → höchstens Box 3 und morgen wieder, nicht gewusst → Box 1 und heute wieder.
