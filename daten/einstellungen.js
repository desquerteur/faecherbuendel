/* Fächerbündel – Einstellungen für deine Verwendung.
   Hier legst du fest, wie die App spricht: Titel, Ränge und die Namen der Antwortstufen.
   Passe das an deine Schule, dein Studium oder deine Ausbildung an (siehe AGENTS.md, „Erste Fragen“).
   Alles ist optional: Fehlt ein Eintrag, nimmt die App den neutralen Standard. */
window.FB = window.FB || {};
FB.einstellungen = {
  titel: "Fächerbündel",
  untertitel: "Spielerisch zur perfekten Prüfungsantwort.",

  // Wofür die App verwendet wird. Nur zur Dokumentation, die App zeigt es nicht an.
  verwendung: "noch nicht festgelegt (z. B. Gymnasium, 7. Klasse, Fächer Deutsch und Biologie, Schularbeiten und Tests)",

  // Ränge nach Wertung: [ab Wertung, Name]. Start ist 1000. Acht Stufen, aufsteigend.
  // Beispiel Schule: "Neu dabei", "Klassenmitglied", "Streber:in", "Klassenbeste:r", …
  raenge: [
    [0, "Neuling"], [1000, "Einsteiger:in"], [1200, "Fortgeschritten"], [1400, "Sicher"],
    [1600, "Profi"], [1800, "Expert:in"], [2000, "Meister:in"], [2200, "Legende"]
  ],

  // Namen der sechs Antwortstufen (von leicht nach schwer). Die Logik dahinter bleibt gleich,
  // nur Name und Beschreibung ändern sich. Leere Einträge = Standard.
  antwortstufen: [
    { name: "Einstieg", text: "3 Antworten, die falschen sind klar daneben" },
    { name: "Grundlagen", text: "4 Antworten aus demselben Fach, eine davon ist eine Falle" },
    { name: "Vertiefung", text: "2 Fallen, die der richtigen Antwort ähneln" },
    { name: "Nuancen", text: "alle falschen Antworten sind Fallen im Detail" },
    { name: "Feinheiten", text: "5 Antworten, nur noch Nuancen" },
    { name: "Freie Antwort", text: "freie Antwort wie in der echten Prüfung" }
  ],

  // Texte, die je nach Fachgebiet anders heißen sollen.
  texte: {
    schema: "Schema",                          // z. B. "Prüfschema" (Recht), "Lösungsweg" (Mathe), "Aufbau" (Deutsch)
    einordnen: "Teile einordnen",
    wortlaut: "Wortlaut",                      // z. B. "Gesetzeswortlaut", "Merksatz", "Formel"
    fall: "Aufgabe lösen",                     // z. B. "Fall lösen", "Textaufgabe lösen"
    sachverhalt: "Ausgangslage",
    nurPruefungsfragen: "nur angekündigte Prüfungsfragen",
    freieAntwort: "Deine Antwort in ganzen Sätzen – so, wie du sie in der Prüfung schreiben würdest"
  }

  // speicherSchluessel: "faecherbuendel.v1"   // nur ändern, wenn mehrere Fassungen im selben Browser getrennt bleiben sollen
};
