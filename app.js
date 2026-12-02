/* Fächerbündel – Lernspiel für Schule, Studium und Ausbildung, ohne Server. MIT-Lizenz.
   Bezeichnungen (Ränge, Antwortstufen, Texte) kommen aus daten/einstellungen.js (FB.einstellungen).
   Fächer liegen als JS-Dateien in daten/ und melden sich mit FB.fach({...}) an.
   Spielmodi: Training (Wertung), Serie (bis zum ersten Fehler), Sprint (gegen die Uhr),
   alle mit Multiple Choice, das mit steigender Wertung feiner wird. Dazu Karteikarten
   (Leitner) und Prüfungssimulation mit freier Antwort. Fortschritt: localStorage. */
(function () {
  "use strict";

  var FB = window.FB = window.FB || {};
  FB.faecher = FB.faecher || [];
  FB.fach = function (def) { FB.faecher.push(def); };

  var E = FB.einstellungen || {};
  function txt(schluessel, standard) { return E.texte && E.texte[schluessel] != null ? E.texte[schluessel] : standard; }
  var SPEICHER_SCHLUESSEL = E.speicherSchluessel || "faecherbuendel.v1";
  var STAND_VERSION = 2;
  var INTERVALLE = [0, 0, 1, 3, 7, 16]; // Tage bis zur Wiederholung je Leitner-Box 1–5
  var app = document.getElementById("app");

  /* ---------- Speicher ---------- */
  function vervollstaendige(s) {
    s.karten = s.karten || {};               // Leitner-Stand je Karte
    s.verlauf = s.verlauf || [];
    s.wertung = s.wertung || {};             // Spielerwertung je Bereich ("alle" oder Fach-ID)
    s.kartenWertung = s.kartenWertung || {}; // angepasste Schwierigkeit je Karte
    s.rekorde = s.rekorde || {};             // Bestwerte von Serie und Sprint
    s.tage = s.tage || {};                   // beantwortete Fragen je Tag (für die Lerntage in Folge)
    s.schemata = s.schemata || {};           // Sterne je Prüfschema-Übung
    if ((s.version || 1) < 2) { s.wertung = {}; s.kartenWertung = {}; } // seit Multiple Choice neu gezählt
    s.version = STAND_VERSION;
    s.bereich = s.bereich || "alle";
    return s;
  }
  function ladeStand() {
    try {
      var roh = localStorage.getItem(SPEICHER_SCHLUESSEL);
      if (roh) return vervollstaendige(JSON.parse(roh));
    } catch (e) { /* privat oder blockiert */ }
    return vervollstaendige({});
  }
  var stand = ladeStand();
  function speichere() {
    try { localStorage.setItem(SPEICHER_SCHLUESSEL, JSON.stringify(stand)); } catch (e) { /* ignorieren */ }
  }

  /* ---------- Hilfen ---------- */
  function heute() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function isoDatum(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function datumPlus(tage) { var d = heute(); d.setDate(d.getDate() + tage); return isoDatum(d); }
  function heuteIso() { return datumPlus(0); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function mische(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function alleKarten() {
    var r = [];
    FB.faecher.forEach(function (f) { (f.karten || []).forEach(function (k) { r.push(k); }); });
    return r;
  }
  function fachVon(id) { return FB.faecher.filter(function (f) { return f.id === id; })[0]; }
  // Countdown to the next exam of a subject (field pruefungsdatum, ISO date, written by the generator)
  function pruefungText(f) {
    if (!f.pruefung && !f.pruefungsdatum) return "";
    var t = f.pruefung || "";
    if (f.pruefungsdatum) {
      var tage = Math.round((new Date(f.pruefungsdatum + "T00:00:00") - heute()) / 86400000);
      if (tage >= 0) t += (t ? " · " : "") + (tage === 0 ? "heute" : tage === 1 ? "morgen" : "in " + tage + " Tagen");
    }
    return t;
  }
  function vorzeichen(n) { return (n > 0 ? "+" : n < 0 ? "−" : "±") + Math.abs(n); }

  function status(k) {
    var p = stand.karten[k.id];
    if (!p) return "neu";
    if (p.box <= 1) return "schwach";
    if (p.box >= 4) return "sicher";
    return "lernt";
  }
  function istFaellig(k) {
    var p = stand.karten[k.id];
    return !p || !p.faellig || p.faellig <= heuteIso();
  }
  function zaehle(karten) {
    var z = { gesamt: karten.length, neu: 0, schwach: 0, lernt: 0, sicher: 0, faellig: 0 };
    karten.forEach(function (k) { z[status(k)]++; if (istFaellig(k)) z.faellig++; });
    return z;
  }
  function balken(z) {
    if (!z.gesamt) return '<div class="balken"></div>';
    function w(n) { return (100 * n / z.gesamt).toFixed(1) + "%"; }
    return '<div class="balken" title="sicher ' + z.sicher + ' · am Lernen ' + z.lernt + ' · schwach ' + z.schwach + ' · neu ' + z.neu + '">' +
      '<i class="b-sicher" style="width:' + w(z.sicher) + '"></i><i class="b-lernt" style="width:' + w(z.lernt) + '"></i>' +
      '<i class="b-schwach" style="width:' + w(z.schwach) + '"></i></div>';
  }
  var LEGENDE = '<div class="legende"><span><i style="background:var(--gut)"></i>sicher</span><span><i style="background:var(--mittel)"></i>am Lernen</span>' +
    '<span><i style="background:var(--schlecht)"></i>schwach</span><span><i style="background:var(--linie)"></i>neu</span></div>';

  /* ---------- Mini-Markdown für Antworten ---------- */
  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>");
  }
  function md(text) {
    var zeilen = String(text || "").replace(/\r/g, "").split("\n");
    var out = [], i = 0;
    while (i < zeilen.length) {
      var z = zeilen[i];
      if (/^\s*$/.test(z)) { i++; continue; }
      if (/^\s*\|/.test(z)) {
        var tab = [];
        while (i < zeilen.length && /^\s*\|/.test(zeilen[i])) { tab.push(zeilen[i]); i++; }
        var reihen = tab.filter(function (r) { return !/^\s*\|[\s:|-]+\|\s*$/.test(r); }).map(function (r) {
          return r.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(function (c) { return c.trim(); });
        });
        var h = "<table>";
        reihen.forEach(function (r, n) {
          var tag = n === 0 && tab.length > 1 && /^\s*\|[\s:|-]+\|\s*$/.test(tab[1]) ? "th" : "td";
          h += "<tr>" + r.map(function (c) { return "<" + tag + ">" + inline(c) + "</" + tag + ">"; }).join("") + "</tr>";
        });
        out.push(h + "</table>");
        continue;
      }
      if (/^\s*[-•]\s+/.test(z)) {
        var li = [];
        while (i < zeilen.length && /^\s*[-•]\s+/.test(zeilen[i])) { li.push("<li>" + inline(zeilen[i].replace(/^\s*[-•]\s+/, "")) + "</li>"); i++; }
        out.push("<ul>" + li.join("") + "</ul>");
        continue;
      }
      if (/^\s*\d+[.)]\s+/.test(z)) {
        var ol = [];
        while (i < zeilen.length && /^\s*\d+[.)]\s+/.test(zeilen[i])) { ol.push("<li>" + inline(zeilen[i].replace(/^\s*\d+[.)]\s+/, "")) + "</li>"); i++; }
        out.push("<ol>" + ol.join("") + "</ol>");
        continue;
      }
      var p = [];
      while (i < zeilen.length && !/^\s*$/.test(zeilen[i]) && !/^\s*(\||[-•]\s|\d+[.)]\s)/.test(zeilen[i])) { p.push(inline(zeilen[i])); i++; }
      out.push("<p>" + p.join("<br>") + "</p>");
    }
    return '<div class="md">' + out.join("") + "</div>";
  }

  /* ---------- Karten, Wertung, Antwortstufen ----------
     Wertung nach dem Vorbild des Lichess-Puzzletrainings: Jede Antwort ist eine "Partie"
     Spieler gegen Karte (Elo). Die Antwortform hängt von der Wertung ab: unten Auswahl mit
     klar falschen Antworten, darüber Antworten aus demselben Fach, dann "Fallen", die sich
     nur im Detail von der richtigen Antwort unterscheiden, ganz oben freie Antwort. */
  var STARTWERTUNG = 1000;
  var STUFEN_WERTUNG = { 1: 800, 2: 1000, 3: 1200, 4: 1400, 5: 1600 };
  // Ränge: [ab Wertung, Name]. Eigene Namen in daten/einstellungen.js unter "raenge".
  var RAENGE = E.raenge || [[0, "Neuling"], [1000, "Einsteiger:in"], [1200, "Fortgeschritten"], [1400, "Sicher"],
    [1600, "Profi"], [1800, "Expert:in"], [2000, "Meister:in"], [2200, "Legende"]];
  var ANTWORTSTUFEN = [
    { name: "Einstieg", ab: 0, optionen: 3, fallen: 0, rest: "andere", aufschlag: -200, text: "3 Antworten, die falschen sind klar daneben" },
    { name: "Grundlagen", ab: 1100, optionen: 4, fallen: 1, rest: "fach", aufschlag: -100, text: "4 Antworten aus demselben Fach, eine davon ist eine Falle" },
    { name: "Vertiefung", ab: 1300, optionen: 4, fallen: 2, rest: "fach", aufschlag: 0, text: "2 Fallen, die der richtigen Antwort ähneln" },
    { name: "Nuancen", ab: 1500, optionen: 4, fallen: 3, rest: "fach", aufschlag: 100, text: "alle falschen Antworten sind Fallen im Detail" },
    { name: "Feinheiten", ab: 1700, optionen: 5, fallen: 4, rest: "fach", aufschlag: 200, text: "5 Antworten, nur noch Nuancen" },
    { name: "Freie Antwort", ab: 1850, optionen: 0, fallen: 0, rest: "", aufschlag: 300, text: "freie Antwort wie in der echten Prüfung" }
  ];
  // Eigene Namen und Beschreibungen der sechs Antwortstufen: E.antwortstufen = [{ name, text }, …] (Reihenfolge wie oben).
  (E.antwortstufen || []).forEach(function (x, i) { if (ANTWORTSTUFEN[i] && x) { if (x.name) ANTWORTSTUFEN[i].name = x.name; if (x.text) ANTWORTSTUFEN[i].text = x.text; } });
  ANTWORTSTUFEN.forEach(function (s, i) { s.index = i; });

  function rang(r) { var n = RAENGE[0][1]; RAENGE.forEach(function (x) { if (r >= x[0]) n = x[1]; }); return n; }
  function stufeFuerWertung(r) { var s = ANTWORTSTUFEN[0]; ANTWORTSTUFEN.forEach(function (x) { if (r >= x.ab) s = x; }); return s; }
  function stufeNachAnzahl(grenzen, n) { var i = 0; grenzen.forEach(function (g, j) { if (n >= g) i = j; }); return ANTWORTSTUFEN[i]; }
  function stufeVon(k) { return Math.min(5, Math.max(1, +k.stufe || 2)); }
  function kartenWertung(k) { var w = stand.kartenWertung[k.id]; return w != null ? w : STUFEN_WERTUNG[stufeVon(k)]; }
  function spieler(bereich) { return stand.wertung[bereich] || (stand.wertung[bereich] = { r: STARTWERTUNG, n: 0, best: STARTWERTUNG }); }
  function erwartung(rs, rk) { return 1 / (1 + Math.pow(10, (rk - rs) / 400)); }
  // Sicherheit wie die Rating-Abweichung bei Lichess: Am Anfang große Sprünge, mit jeder Antwort kleinere.
  // Nach 14 Tagen Pause im Bereich eine Stufe zurück, damit sich die Wertung schneller wieder einpendelt.
  var K_STUFEN = [[0, 40], [20, 32], [60, 24], [150, 16]];
  var VORLAEUFIG_BIS = 20, PAUSE_TAGE = 14;
  function kFaktor(sp) {
    var i = 0; K_STUFEN.forEach(function (x, j) { if ((sp.n || 0) >= x[0]) i = j; });
    if (sp.zuletzt && Date.now() - sp.zuletzt >= PAUSE_TAGE * 864e5) i = Math.max(0, i - 1);
    return K_STUFEN[i][1];
  }
  function vorlaeufig(sp) { return (sp.n || 0) < VORLAEUFIG_BIS; }
  function wertungText(sp) { return sp.r + (vorlaeufig(sp) ? "?" : ""); }
  // Lernschutz: Nur ganz unten (erster Rang) kosten Fehler die Hälfte.
  function verlustFaktor(r) { return r < 1000 ? 0.5 : 1; }
  // Rang-Druck: Je höher der Rang, desto weniger bringt ein Treffer und desto mehr kostet ein Fehler.
  var RANG_DRUCK = [[0, 1, 1], [1400, 0.9, 1.1], [1600, 0.8, 1.2], [1800, 0.7, 1.3]];
  function rangDruck(r) { var d = RANG_DRUCK[0]; RANG_DRUCK.forEach(function (x) { if (r >= x[0]) d = x; }); return d; }
  // Bei n Auswahlantworten trifft man jede n-te Frage durch Raten; das rechnet die Erwartung heraus.
  function erwartungMitRaten(rs, rk, optionen) {
    var g = optionen > 1 ? 1 / optionen : 0;
    return g + (1 - g) * erwartung(rs, rk);
  }
  function punkteFuer(sp, rk, ergebnis, schnell, optionen) {
    var k = kFaktor(sp) * (schnell ? 1.1 : 1), d = ergebnis - erwartungMitRaten(sp.r, rk, optionen), druck = rangDruck(sp.r);
    var p = Math.round(k * d * (d < 0 ? verlustFaktor(sp.r) * druck[2] : druck[1]));
    if (ergebnis === 1 && p < 1) p = 1;
    if (ergebnis === 0 && p > -1) p = -1;
    return p;
  }

  // Kurzantwort für die Auswahl: Feld "kurz", sonst erster Satz der Musterantwort ohne Formatierung
  function kurzVon(k) {
    if (k.kurz) return k.kurz;
    var t = String(k.antwort || "").replace(/\*\*|`/g, "").replace(/^\|.*$/gm, "").replace(/\n\s*([-•]|\d+[.)])\s*/g, "; ").replace(/\s+/g, " ").trim();
    var m = t.match(/^(.{40,200}?[.;])\s/);
    return m ? m[1] : t.slice(0, 200);
  }
  function normal(t) { return String(t).toLowerCase().replace(/\s+/g, " ").trim(); }
  function baueOptionen(k, stufe) {
    var richtig = kurzVon(k), benutzt = {}, falsch = [], ziel = stufe.optionen - 1;
    benutzt[normal(richtig)] = true;
    function nimm(text) {
      var n = normal(text || "");
      if (n && !benutzt[n] && falsch.length < ziel) { benutzt[n] = true; falsch.push(text); }
    }
    mische(k.fallen || []).slice(0, stufe.fallen).forEach(nimm);
    // Verwandte Karten beantworten oft dieselbe Frage mit anderen Worten: nie als falsche Antwort zeigen
    var andere = alleKarten().filter(function (x) { return x.id !== k.id && x.kurz && !verwandt(k, x); });
    var thema = andere.filter(function (x) { return x._fach === k._fach && x.thema === k.thema; });
    var fach = andere.filter(function (x) { return x._fach === k._fach && x.thema !== k.thema; });
    var fremd = andere.filter(function (x) { return x._fach !== k._fach; });
    var toepfe = stufe.rest === "andere" ? [fremd, fach] : [fach, fremd];
    if (stufe.fallen && falsch.length < stufe.fallen) toepfe = [thema].concat(toepfe); // Ersatz, solange Fallen fehlen
    toepfe.forEach(function (topf) { aehnlichLang(topf, richtig.length).forEach(function (x) { nimm(kurzVon(x)); }); });
    return mische([{ text: richtig, richtig: true }].concat(falsch.map(function (t) { return { text: t, richtig: false }; })));
  }
  function verwandt(a, b) {
    return (a.verwandt || []).indexOf(b.id) >= 0 || (b.verwandt || []).indexOf(a.id) >= 0;
  }
  // Die richtige Antwort soll nicht an ihrer Länge auffallen: ähnlich lange Antworten zuerst, mit etwas Zufall
  function aehnlichLang(topf, laenge) {
    return topf.map(function (x) {
      return { x: x, s: Math.abs(kurzVon(x).length - laenge) / laenge + Math.random() * 0.3 };
    }).sort(function (a, b) { return a.s - b.s; }).map(function (o) { return o.x; });
  }
  function optionenHtml(optionen, bewertet, gewaehlt) {
    return '<div class="optionen">' + optionen.map(function (o, i) {
      var kl = "option";
      if (bewertet) kl += o.richtig ? " opt-richtig" : i === gewaehlt ? " opt-falsch" : " opt-aus";
      return '<button class="' + kl + '" data-option="' + i + '"' + (bewertet ? " disabled" : "") + "><kbd>" + (i + 1) + "</kbd><span>" + esc(o.text) + "</span></button>";
    }).join("") + "</div>";
  }
  function kartenKopf(k, extra) {
    var f = fachVon(k._fach) || {};
    return '<div class="meta"><span class="marker">' + esc(f.name || "") + "</span>" +
      (k.thema ? '<span class="marker">' + esc(k.thema) + "</span>" : "") +
      (k.pruefungsfrage ? '<span class="marker pf">Prüfungsfrage</span>' : "") + (extra || "") + "</div>";
  }
  function musterantwort(k) {
    return '<div class="antwort"><div class="antwort-titel">Musterantwort</div>' + md(k.antwort) +
      (k.quelle ? '<div class="quelle">Quelle: ' + esc(k.quelle) + "</div>" : "") + "</div>";
  }
  // nächste Karte nahe einer Zielwertung, ohne Wiederholung, solange der Vorrat reicht
  function naheKarte(zustand, ziel) {
    var frei = zustand.pool.filter(function (k) { return !zustand.gesehen[k.id]; });
    if (!frei.length) { zustand.gesehen = {}; frei = zustand.pool.slice(); }
    frei = mische(frei).sort(function (a, b) { return Math.abs(kartenWertung(a) - ziel) - Math.abs(kartenWertung(b) - ziel); });
    var auswahl = frei.slice(0, Math.min(4, frei.length)), k = auswahl[Math.floor(Math.random() * auswahl.length)];
    zustand.gesehen[k.id] = true;
    return k;
  }

  /* ---------- Lernstand, Lerntage, Rekorde ---------- */
  function lernbewertung(k, note) {
    var p = stand.karten[k.id] || { box: 0, richtig: 0, teils: 0, falsch: 0 };
    if (note === 0) { p.box = 1; p.faellig = heuteIso(); p.falsch = (p.falsch || 0) + 1; }
    else if (note === 1) { p.box = Math.max(1, Math.min(p.box || 1, 3)); p.faellig = datumPlus(1); p.teils = (p.teils || 0) + 1; }
    else { p.box = Math.min(5, (p.box || 1) + 1); p.faellig = datumPlus(INTERVALLE[p.box]); p.richtig = (p.richtig || 0) + 1; }
    p.zuletzt = heuteIso();
    stand.karten[k.id] = p;
    speichere();
  }
  function registriere() { var d = heuteIso(); stand.tage[d] = (stand.tage[d] || 0) + 1; }
  // Multiple Choice: Fehler machen die Karte fällig; Richtiges zählt erst ab der Stufe "Nuancen" als gelernt
  function mcBewertung(k, richtig, stufe) {
    registriere();
    if (!richtig) lernbewertung(k, 0);
    else if (stufe.index >= 3) lernbewertung(k, 2);
    else speichere();
  }
  function lerntageInFolge() {
    var d = heute(), n = 0;
    if (!stand.tage[isoDatum(d)]) d.setDate(d.getDate() - 1);
    while (stand.tage[isoDatum(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function rekord(schluessel) { return stand.rekorde[schluessel] || 0; }
  function neuerRekord(schluessel, wert) {
    if (wert > rekord(schluessel)) { stand.rekorde[schluessel] = wert; speichere(); return true; }
    return false;
  }
  function protokolliere(eintrag) {
    eintrag.datum = new Date().toISOString();
    stand.verlauf.unshift(eintrag);
    stand.verlauf = stand.verlauf.slice(0, 200);
    speichere();
  }

  /* ---------- Bereiche (alle Fächer oder ein Fach) ---------- */
  var filter = {}; // je Fach: { themen: [], nurPruefung: bool }
  function fachFilter(id) { return filter[id] || (filter[id] = { themen: [], nurPruefung: false }); }
  function gefilterteKarten(f) {
    var fl = fachFilter(f.id);
    return (f.karten || []).filter(function (k) {
      if (fl.nurPruefung && !k.pruefungsfrage) return false;
      if (fl.themen.length && fl.themen.indexOf(k.thema) < 0) return false;
      return true;
    });
  }
  function themenVon(f) {
    var t = [];
    (f.karten || []).forEach(function (k) { if (k.thema && t.indexOf(k.thema) < 0) t.push(k.thema); });
    return t;
  }
  function bereichTitel(b) { return b === "alle" ? "Alle Fächer" : (fachVon(b) || {}).name || b; }
  function poolFuer(b) { if (b === "alle") return alleKarten(); var f = fachVon(b); return f ? gefilterteKarten(f) : []; }
  // Gespielt werden nur Karten mit ausgearbeiteter Auswahlantwort ("kurz"), damit alle Antworten ganze Sätze sind
  function spielPool(b) { var p = poolFuer(b).filter(function (k) { return k.kurz; }); return p.length >= 4 ? p : []; }
  var KEIN_SPIEL = "Für diesen Bereich gibt es noch keine Multiple-Choice-Fragen.";
  function bereichChips() {
    var b = stand.bereich;
    return '<div class="chips bereichswahl">' + [["alle", "Alle Fächer"]].concat(FB.faecher.map(function (f) { return [f.id, f.name]; })).map(function (x) {
      return '<button class="chip" data-bereich-wahl="' + esc(x[0]) + '" aria-pressed="' + (b === x[0]) + '">' + esc(x[1]) + "</button>";
    }).join("") + "</div>";
  }

  /* ---------- Startseite ---------- */
  function modusKarte(icon, titel, text, zahl, knoepfe) {
    return '<article class="modus"><div class="modus-titel"><span class="modus-icon">' + icon + "</span>" + esc(titel) + "</div>" +
      '<p class="modus-text">' + esc(text) + "</p>" + zahl + '<div class="zeile">' + knoepfe + "</div></article>";
  }
  function stufenTabelle(r) {
    return '<table class="stufen-tabelle"><tr><th>Stufe</th><th>ab Wertung</th><th>So sehen die Antworten aus</th></tr>' +
      ANTWORTSTUFEN.map(function (s) {
        return "<tr" + (r != null && stufeFuerWertung(r) === s ? ' class="aktiv"' : "") + "><td>" + esc(s.name) + "</td><td>" + s.ab + "</td><td>" + esc(s.text) + "</td></tr>";
      }).join("") + "</table>" +
      '<p class="hinweis klein">Richtig bringt Punkte, falsch kostet welche. Bei Auswahlantworten ist Raten eingerechnet: Gegen eine gleich starke Karte musst du bei 4 Antworten etwa 62 % treffen, um zu halten. ' +
      "Die ersten 20 Antworten sind vorläufig (Wertung mit „?“) und zählen stärker, danach werden die Sprünge Schritt für Schritt kleiner; nach 14 Tagen Pause wieder etwas größer. " +
      "Unter 1000 kosten Fehler nur die Hälfte (Lernschutz). Ab 1400 bringt ein Treffer 10 % weniger und ein Fehler kostet 10 % mehr, ab 1600 je 20 %, ab 1800 je 30 % (Rang-Druck). " +
      "Drei schnelle richtige Antworten in Folge machen das Training schwerer, zwei Fehler in Folge etwas leichter.</p>";
  }
  function zeigeStart() {
    var b = stand.bereich, sp = spieler(b), st = stufeFuerWertung(sp.r), tage = lerntageInFolge();
    var alle = alleKarten(), z = zaehle(alle);
    var h = '<div class="held"><div><h1>' + esc(E.titel || "Fächerbündel") + '</h1><p class="unter">' + esc(E.untertitel || "Spielerisch zur perfekten Prüfungsantwort.") + '</p></div>' +
      '<div class="flamme' + (tage ? "" : " aus") + '" title="Tage in Folge, an denen du mindestens eine Frage beantwortet hast"><b>🔥 ' + tage + "</b><small>" +
      (tage === 1 ? "Lerntag" : "Lerntage") + " in Folge</small></div></div>";
    var nSpiel = spielPool(b).length, aus = nSpiel ? "" : " disabled";
    h += "<h2>Spielen</h2>" + bereichChips();
    if (!nSpiel) h += '<p class="hinweis">' + esc(KEIN_SPIEL) + " Die Auswahlantworten werden gerade ausgearbeitet; Karteikarten und Prüfung gehen schon.</p>";
    h += '<div class="modi">' +
      modusKarte("♟", "Training", "Endlos, bis du aufhörst. Deine Wertung steigt, und die Antworten werden immer feiner.",
        '<div class="modus-zahl">' + wertungText(sp) + '</div><div class="modus-info">' + esc(rang(sp.r)) + " · Stufe „" + esc(st.name) + "“</div>",
        '<button class="knopf primaer" data-aktion="training"' + aus + ">Training starten</button>") +
      modusKarte("🔥", "Serie", "Wie viele schaffst du in Folge? Jede Frage etwas schwerer, ein Joker, beim ersten Fehler ist Schluss.",
        '<div class="modus-zahl">' + rekord("serie:" + b) + '</div><div class="modus-info">Rekord</div>',
        '<button class="knopf primaer" data-aktion="serie"' + aus + ">Serie starten</button>") +
      modusKarte("⚡", "Sprint", "So viele richtige Antworten wie möglich gegen die Uhr. Combos geben Zeit, Fehler kosten Sekunden.",
        '<div class="modus-zahl">' + rekord("sprint60:" + b) + '</div><div class="modus-info">Rekord 1 Minute · 3 Minuten: ' + rekord("sprint180:" + b) + "</div>",
        '<button class="knopf primaer" data-aktion="sprint" data-dauer="60"' + aus + '>1 Minute</button><button class="knopf" data-aktion="sprint" data-dauer="180"' + aus + ">3 Minuten</button>") +
      "</div>";
    h += '<details class="erklaerung"><summary>So werden die Antworten mit deiner Wertung schwerer</summary>' + stufenTabelle(sp.r) + "</details>";
    h += "<h2>Lernen</h2>";
    h += '<div class="kennzahlen">' +
      '<div class="kennzahl"><b>' + z.gesamt + '</b><span>Fragen insgesamt</span></div>' +
      '<div class="kennzahl"><b>' + z.faellig + '</b><span>heute fällig</span></div>' +
      '<div class="kennzahl"><b>' + z.sicher + '</b><span>sicher</span></div>' +
      '<div class="kennzahl"><b>' + z.schwach + '</b><span>schwach</span></div></div>';
    h += '<div class="knopfreihe"><button class="knopf" data-aktion="lernen-alle">Karteikarten: alle fälligen</button>' +
      '<button class="knopf" data-aktion="pruefung-alle">Prüfungssimulation (20 Fragen, frei)</button></div>';
    h += '<div class="kacheln">';
    FB.faecher.forEach(function (f) {
      var zf = zaehle(f.karten || []);
      h += '<article class="kachel" style="--fachfarbe:' + esc(f.farbe || "") + '">' +
        "<h3>" + esc(f.name) + "</h3>" +
        (f.untertitel ? '<p class="info">' + esc(f.untertitel) + "</p>" : "") +
        (pruefungText(f) ? '<p class="info">📅 ' + esc(pruefungText(f)) + "</p>" : "") +
        '<p class="info">' + zf.gesamt + " Fragen · " + zf.faellig + " fällig · " + zf.sicher + " sicher</p>" +
        balken(zf) +
        '<p class="info">♟ ' + spieler(f.id).r + " · " + esc(rang(spieler(f.id).r)) + " · 🔥 " + rekord("serie:" + f.id) + " · ⚡ " + rekord("sprint60:" + f.id) + "</p>" +
        '<div class="zeile"><a class="knopf primaer klein" href="' + esc(adresse("fach", f.id)) + '">Öffnen</a>' +
        '<button class="knopf klein" data-aktion="lernen" data-fach="' + esc(f.id) + '"' + (zf.gesamt ? "" : " disabled") + ">Karteikarten</button>" +
        '<button class="knopf klein" data-aktion="pruefung" data-fach="' + esc(f.id) + '"' + (zf.gesamt ? "" : " disabled") + ">Prüfung</button>" +
        ((f.schemata || []).length ? '<a class="knopf klein" href="' + esc(adresse("schemata", f.id)) + '">' + esc(SCHEMA_NAME) + '</a>' : "") + "</div>" +
        "</article>";
    });
    h += "</div>" + '<p style="margin-top:14px">' + LEGENDE + "</p>";
    app.innerHTML = h;
  }

  /* ---------- Fachseite ---------- */
  function zeigeFach(id) {
    var f = fachVon(id);
    if (!f) { app.innerHTML = '<p>Fach nicht gefunden. <a href="#start">Zur Übersicht</a></p>'; return; }
    var fl = fachFilter(id), karten = gefilterteKarten(f), z = zaehle(karten), sp = spieler(id);
    var hatPf = (f.karten || []).some(function (k) { return k.pruefungsfrage; });
    var aus = z.gesamt ? "" : " disabled", spielAus = spielPool(id).length ? "" : " disabled";
    var h = '<p><a href="#start">← Alle Fächer</a></p><h1>' + esc(f.name) + "</h1>";
    h += '<p class="unter">' + esc(f.untertitel || "") + (pruefungText(f) ? " · Prüfung: " + esc(pruefungText(f)) : "") + "</p>";
    if (f.hinweis) h += '<div class="box">' + md(f.hinweis) + "</div>";
    if ((f.schemata || []).length) {
      h += '<h2>' + esc(SCHEMA_NAME) + '</h2><div class="box schema-hinweis"><p>' + esc(txt("schemaKurz", "Aufbau Schritt für Schritt üben: Teile der richtigen Ebene zuordnen, den genauen Wortlaut treffen und Aufgaben Schritt für Schritt lösen.")) + '</p>' +
        '<a class="knopf primaer" href="' + esc(adresse("schemata", id)) + '">' + esc(SCHEMA_NAME) + ' öffnen (' + f.schemata.length + ')</a></div>';
    }
    h += "<h2>Themen</h2><div class=\"chips\">";
    themenVon(f).forEach(function (t) {
      var n = (f.karten || []).filter(function (k) { return k.thema === t; }).length;
      h += '<button class="chip" data-thema="' + esc(t) + '" aria-pressed="' + (fl.themen.indexOf(t) >= 0) + '">' + esc(t) + "<small>" + n + "</small></button>";
    });
    h += "</div>";
    if (hatPf) h += '<label class="schalter"><input type="checkbox" id="nurPf"' + (fl.nurPruefung ? " checked" : "") + "> " + esc(txt("nurPruefungsfragen", "nur angekündigte Prüfungsfragen")) + "</label>";
    if (fl.themen.length) h += '<button class="knopf klein" data-aktion="filter-weg">Themenfilter aufheben</button>';
    h += "<h2>Spielen</h2>";
    if (spielAus) h += '<p class="hinweis">' + esc(KEIN_SPIEL) + "</p>";
    h += '<div class="knopfreihe">' +
      '<button class="knopf primaer" data-aktion="training" data-bereich="' + esc(id) + '"' + spielAus + ">♟ Training (" + sp.r + ")</button>" +
      '<button class="knopf" data-aktion="serie" data-bereich="' + esc(id) + '"' + spielAus + ">🔥 Serie (Rekord " + rekord("serie:" + id) + ")</button>" +
      '<button class="knopf" data-aktion="sprint" data-dauer="60" data-bereich="' + esc(id) + '"' + spielAus + ">⚡ Sprint 1 Minute (Rekord " + rekord("sprint60:" + id) + ")</button>" +
      '<button class="knopf" data-aktion="sprint" data-dauer="180" data-bereich="' + esc(id) + '"' + spielAus + ">⚡ 3 Minuten</button></div>";
    h += "<h2>Lernen</h2>";
    h += '<div class="kennzahlen"><div class="kennzahl"><b>' + z.gesamt + '</b><span>Fragen in Auswahl</span></div>' +
      '<div class="kennzahl"><b>' + z.faellig + '</b><span>fällig</span></div>' +
      '<div class="kennzahl"><b>' + z.neu + '</b><span>neu</span></div>' +
      '<div class="kennzahl"><b>' + z.sicher + '</b><span>sicher</span></div></div>' + balken(z) + '<p style="margin:8px 0 0">' + LEGENDE + "</p>";
    h += '<div class="knopfreihe">' +
      '<button class="knopf" data-aktion="lernen" data-fach="' + esc(id) + '"' + aus + ">Karteikarten (fällige)</button>" +
      '<button class="knopf" data-aktion="pruefung" data-fach="' + esc(id) + '" data-anzahl="10"' + aus + ">Prüfung: 10 Fragen</button>" +
      '<button class="knopf" data-aktion="pruefung" data-fach="' + esc(id) + '" data-anzahl="0"' + aus + ">Prüfung: alle " + z.gesamt + "</button>" +
      '<button class="knopf" data-aktion="schwache" data-fach="' + esc(id) + '"' + (z.schwach ? "" : " disabled") + ">Nur schwache (" + z.schwach + ")</button>" +
      '<a class="knopf" href="' + esc(adresse("liste", id)) + '">Alle durchsehen</a></div>';
    app.innerHTML = h;
    app.querySelectorAll("[data-thema]").forEach(function (c) {
      c.onclick = function () {
        var t = c.getAttribute("data-thema"), pos = fl.themen.indexOf(t);
        if (pos >= 0) fl.themen.splice(pos, 1); else fl.themen.push(t);
        zeigeFach(id);
      };
    });
    var nurPf = document.getElementById("nurPf");
    if (nurPf) nurPf.onchange = function () { fl.nurPruefung = nurPf.checked; zeigeFach(id); };
  }

  /* ---------- Liste ---------- */
  function zeigeListe(id) {
    var f = fachVon(id);
    if (!f) { location.hash = "#start"; return; }
    var h = '<p><a href="' + esc(adresse("fach", id)) + '">← ' + esc(f.name) + "</a></p><h1>Alle Fragen</h1>" +
      '<input class="suche" id="suche" type="search" placeholder="Suchen in Frage und Antwort …"><div class="liste" id="liste"></div>';
    app.innerHTML = h;
    var listeEl = document.getElementById("liste"), suche = document.getElementById("suche");
    // Nach Thema gruppiert, in der Reihenfolge des ersten Auftretens: Neue Karten werden hinten angehängt
    // (stabile IDs), gehören aber oft zu einem Thema, das es schon gibt.
    function fuelle() {
      var q = suche.value.trim().toLowerCase(), themen = [], gruppen = Object.create(null);
      (f.karten || []).forEach(function (k) {
        if (q && (k.frage + " " + k.antwort + " " + (k.thema || "")).toLowerCase().indexOf(q) < 0) return;
        var t = k.thema || "Ohne Thema";
        if (!gruppen[t]) { gruppen[t] = ""; themen.push(t); }
        gruppen[t] += '<details><summary><span class="status s-' + status(k) + '"></span><span>' + esc(k.frage) +
          (k.pruefungsfrage ? ' <span class="marker pf">Prüfungsfrage</span>' : "") + "</span></summary>" + md(k.antwort) +
          (k.quelle ? '<div class="quelle">Quelle: ' + esc(k.quelle) + "</div>" : "") + "</details>";
      });
      var out = themen.map(function (t) { return "<h2>" + esc(t) + "</h2>" + gruppen[t]; }).join("");
      listeEl.innerHTML = out || '<p class="hinweis">Keine Treffer.</p>';
    }
    suche.oninput = fuelle;
    fuelle();
  }

  /* ---------- Karteikarten und Prüfungssimulation (freie Antwort, Selbstbewertung) ---------- */
  var sitzung = null;
  function starte(modus, karten, titel, fachId) {
    if (!karten.length) { melde("Keine passenden Karten."); return; }
    sitzung = {
      modus: modus, titel: titel, fachId: fachId, warteschlange: karten, pos: 0,
      ergebnisse: [], wiederholt: {}, aufgedeckt: false, start: Date.now()
    };
    location.hash = "#abfrage";
    zeigeAbfrage();
  }
  function lernSatz(karten) {
    var faellig = karten.filter(istFaellig);
    // zuerst schwache, dann am Lernen, dann sichere, dann neue – jeweils gemischt
    var rangfolge = { schwach: 0, lernt: 1, sicher: 2, neu: 3 };
    faellig = mische(faellig).sort(function (a, b) { return rangfolge[status(a)] - rangfolge[status(b)]; });
    return faellig.slice(0, 20);
  }
  function zeigeAbfrage() {
    if (!sitzung) { location.hash = "#start"; return; }
    if (sitzung.pos >= sitzung.warteschlange.length) { zeigeErgebnis(); return; }
    var k = sitzung.warteschlange[sitzung.pos], f = fachVon(k._fach) || {};
    var gesamt = sitzung.warteschlange.length, nr = sitzung.pos + 1;
    var h = '<div class="abfrage"><div class="fortschritt"><span>' + esc(sitzung.titel) + "</span>" +
      '<div class="balken"><i style="width:' + (100 * sitzung.pos / gesamt).toFixed(1) + '%"></i></div><span>' + nr + " / " + gesamt + "</span></div>";
    h += '<div class="karte" style="--fachfarbe:' + esc(f.farbe || "") + '">' +
      kartenKopf(k, '<span class="marker">' + ({ neu: "neu", schwach: "schwach", lernt: "am Lernen", sicher: "sicher" })[status(k)] + "</span>");
    h += '<p class="frage">' + esc(k.frage) + "</p>";
    h += '<textarea class="eigene" id="eigene" placeholder="Deine Antwort (optional) – erst selbst in ganzen Sätzen formulieren, dann aufdecken"></textarea>';
    if (!sitzung.aufgedeckt) {
      h += '<div class="knopfreihe"><button class="knopf primaer" data-aktion="aufdecken">Antwort zeigen</button>' +
        '<button class="knopf" data-aktion="ueberspringen">Überspringen</button>' +
        '<button class="knopf" data-aktion="beenden">Beenden</button></div>' +
        '<div class="tastenhinweis">Tastatur: <kbd>Leertaste</kbd> aufdecken (außerhalb des Textfelds)</div>';
    } else {
      h += musterantwort(k) +
        '<div class="bewertung"><button class="knopf k-nein" data-note="0">Nicht gewusst<kbd>1</kbd></button>' +
        '<button class="knopf k-teils" data-note="1">Teilweise<kbd>2</kbd></button>' +
        '<button class="knopf k-ja" data-note="2">Gewusst<kbd>3</kbd></button></div>' +
        '<div class="tastenhinweis">Ehrlich bewerten: nur „Gewusst“, wenn du es in der Prüfung so hinschreiben könntest.</div>';
    }
    h += "</div></div>";
    var vorher = document.getElementById("eigene"), text = vorher ? vorher.value : (sitzung.entwurf || "");
    app.innerHTML = h;
    var ta = document.getElementById("eigene");
    ta.value = text;
    ta.oninput = function () { sitzung.entwurf = ta.value; };
    app.querySelectorAll("[data-note]").forEach(function (b) { b.onclick = function () { bewerte(+b.getAttribute("data-note")); }; });
  }
  function bewerte(note) {
    var k = sitzung.warteschlange[sitzung.pos];
    registriere();
    lernbewertung(k, note);
    sitzung.ergebnisse.push({ karte: k, note: note });
    // Im Lernmodus kommen nicht gewusste Karten in dieser Sitzung einmal wieder
    if (sitzung.modus === "lernen" && note === 0 && !sitzung.wiederholt[k.id]) {
      sitzung.wiederholt[k.id] = true;
      var ziel = Math.min(sitzung.warteschlange.length, sitzung.pos + 4);
      sitzung.warteschlange.splice(ziel, 0, k);
    }
    sitzung.pos++;
    sitzung.aufgedeckt = false;
    sitzung.entwurf = "";
    zeigeAbfrage();
  }
  function zeigeErgebnis() {
    var e = sitzung.ergebnisse, z = [0, 0, 0];
    e.forEach(function (r) { z[r.note]++; });
    var punkte = e.length ? (z[2] + 0.5 * z[1]) / e.length : 0;
    var minuten = Math.max(1, Math.round((Date.now() - sitzung.start) / 60000));
    if (!sitzung.gespeichert && e.length) {
      protokolliere({ titel: sitzung.titel, modus: sitzung.modus, anzahl: e.length, gewusst: z[2], teilweise: z[1], nicht: z[0] });
      sitzung.gespeichert = true;
    }
    var h = '<div class="abfrage"><h1>' + (sitzung.modus === "pruefung" ? "Prüfung beendet" : "Lernrunde beendet") + "</h1>" +
      '<p class="unter">' + esc(sitzung.titel) + " · " + e.length + " Antworten · ca. " + minuten + " min</p>" +
      '<div class="note">' + Math.round(punkte * 100) + " %</div>" +
      '<div class="ergebnis-zahlen"><div><b style="color:var(--gut)">' + z[2] + "</b>gewusst</div>" +
      '<div><b style="color:var(--mittel)">' + z[1] + "</b>teilweise</div>" +
      '<div><b style="color:var(--schlecht)">' + z[0] + "</b>nicht gewusst</div></div>";
    var offen = [], gesehen = {};
    e.forEach(function (r) { if (r.note < 2 && !gesehen[r.karte.id]) { gesehen[r.karte.id] = 1; offen.push(r.karte); } });
    if (offen.length) {
      h += "<h2>Noch einmal anschauen</h2><div class=\"liste\">";
      offen.forEach(function (k) {
        h += "<details><summary><span class=\"status s-" + status(k) + "\"></span><span>" + esc(k.frage) + "</span></summary>" + md(k.antwort) + "</details>";
      });
      h += "</div>";
    }
    h += '<div class="knopfreihe">' + (offen.length ? '<button class="knopf primaer" data-aktion="nochmal-offen">Diese ' + offen.length + " gleich wiederholen</button>" : "") +
      (sitzung.fachId ? '<a class="knopf" href="' + esc(adresse("fach", sitzung.fachId)) + '">Zum Fach</a>' : "") +
      '<a class="knopf" href="#start">Zur Übersicht</a></div></div>';
    sitzung.offen = offen;
    app.innerHTML = h;
  }

  /* ---------- ♟ Training: endlos, mit Wertung ---------- */
  var SCHWIERIGKEIT = { leichter: -300, normal: 0, schwerer: 300 };
  var training = null;
  function starteTraining(b) {
    var pool = spielPool(b);
    if (!pool.length) { melde(KEIN_SPIEL); return; }
    training = {
      bereich: b, titel: bereichTitel(b), pool: pool, gesehen: {}, wiederholen: [],
      schwierigkeit: training && training.schwierigkeit || "normal", form: training && training.form || stand.antwortform || "auto", anpassung: 0,
      serie: 0, fehlerSerie: 0, punkte: 0, anzahl: 0, richtig: 0, letzte: null, start: spieler(b).r
    };
    naechsteTrainingskarte();
    location.hash = "#training";
    zeigeTraining();
  }
  function trainingsStufe() {
    var t = training, sp = spieler(t.bereich);
    if (t.form === "frei") return ANTWORTSTUFEN[ANTWORTSTUFEN.length - 1];
    var s = stufeFuerWertung(sp.r + t.anpassung + SCHWIERIGKEIT[t.schwierigkeit] / 2);
    // Freie Antwort erst mit echter Wertung ab 1850 (oder auf Wunsch), nicht durch Tempo oder „schwerer“
    if (!s.optionen && (t.form === "auswahl" || sp.r < s.ab)) s = ANTWORTSTUFEN[ANTWORTSTUFEN.length - 2];
    return s;
  }
  function naechsteTrainingskarte() {
    var t = training, sp = spieler(t.bereich);
    // falsch beantwortete Karten kommen nach ein paar Fragen noch einmal
    var faellig = t.wiederholen.filter(function (w) { return w.nach <= t.anzahl; })[0];
    if (faellig) { t.wiederholen.splice(t.wiederholen.indexOf(faellig), 1); t.karte = faellig.karte; t.istWiederholung = true; }
    else { t.karte = naheKarte(t, sp.r + SCHWIERIGKEIT[t.schwierigkeit] + t.anpassung); t.istWiederholung = false; }
    t.stufe = trainingsStufe();
    t.optionen = t.stufe.optionen ? baueOptionen(t.karte, t.stufe) : null;
    t.gewaehlt = null; t.aufgedeckt = false; t.bewertet = false; t.entwurf = "";
    t.gezeigtUm = Date.now();
  }
  function sollZeit(k, stufe) {
    return stufe.optionen ? 5000 + kurzVon(k).length * 45 * stufe.optionen : 10000 + Math.min(60000, String(k.antwort || "").length * 45);
  }
  // note: 0 falsch, 1 teilweise (nur bei freier Antwort), 2 richtig
  function werteTrainingAus(note) {
    var t = training, k = t.karte, sp = spieler(t.bereich), gesamt = t.bereich === "alle" ? null : spieler("alle");
    var dauer = Date.now() - t.gezeigtUm, schnell = note === 2 && dauer < 0.5 * sollZeit(k, t.stufe);
    var opt = t.optionen ? t.optionen.length : 0;
    var ergebnis = [0, 0.5, 1][note], rk = kartenWertung(k) + t.stufe.aufschlag, e = erwartungMitRaten(sp.r, rk, opt);
    var diff = punkteFuer(sp, rk, ergebnis, schnell, opt), jetzt = Date.now();
    sp.r = Math.max(400, sp.r + diff); sp.n++; sp.best = Math.max(sp.best || 0, sp.r); sp.zuletzt = jetzt;
    if (gesamt) { gesamt.r = Math.max(400, gesamt.r + punkteFuer(gesamt, rk, ergebnis, false, opt)); gesamt.n++; gesamt.best = Math.max(gesamt.best || 0, gesamt.r); gesamt.zuletzt = jetzt; }
    // Die Karte wird mitbewertet (wie das Puzzle bei Lichess): oft getroffene Karten steigen und bringen danach weniger.
    stand.kartenWertung[k.id] = Math.round(kartenWertung(k) - 24 * (ergebnis - e));
    if (note === 2) { t.serie++; t.fehlerSerie = 0; } else if (note === 0) { t.fehlerSerie++; t.serie = 0; } else { t.serie = 0; t.fehlerSerie = 0; }
    var meldung = "";
    if (schnell && t.serie >= 3) {
      t.serie = 0; // Tempo hebt die Schwierigkeit um höchstens 300, so geht es Stufe für Stufe nach oben
      if (t.anpassung < 300) { t.anpassung += 100; meldung = "Das war zu leicht für dich – ab jetzt wird es schwerer."; }
    }
    else if (t.fehlerSerie >= 2) { t.anpassung = Math.max(-300, t.anpassung - 100); t.fehlerSerie = 0; meldung = "Die nächsten Fragen werden etwas leichter."; }
    else if (note === 0) meldung = "Nicht schlimm: Lies die Musterantwort, die Frage kommt gleich noch einmal.";
    if (note === 0 && !t.istWiederholung) t.wiederholen.push({ karte: k, nach: t.anzahl + 5 });
    t.punkte += diff; t.anzahl++; if (note === 2) t.richtig++;
    t.letzte = { diff: diff, schnell: schnell, meldung: meldung, sek: Math.round(dauer / 1000), note: note };
    t.bewertet = true; t.aufgedeckt = true;
    if (t.optionen) mcBewertung(k, note === 2, t.stufe); else { registriere(); lernbewertung(k, note); }
    zeigeTraining();
  }
  function waehleTraining(i) {
    var t = training;
    if (!t || t.bewertet || !t.optionen || !t.optionen[i]) return;
    t.gewaehlt = i;
    werteTrainingAus(t.optionen[i].richtig ? 2 : 0);
  }
  function weiterTraining() { naechsteTrainingskarte(); zeigeTraining(); }
  function zeigeTraining() {
    var t = training;
    if (!t) { location.hash = "#start"; return; }
    var sp = spieler(t.bereich), k = t.karte, f = fachVon(k._fach) || {}, st = t.stufe;
    var naechste = ANTWORTSTUFEN.filter(function (x) { return x.ab > sp.r; })[0];
    var h = '<div class="abfrage"><div class="spiel-kopf"><div><div class="grosszahl">' + wertungText(sp) + "</div>" +
      '<div class="rang">♟ ' + esc(rang(sp.r)) + " · " + esc(t.titel) + "</div></div>" +
      '<div class="sitzung-punkte ' + (t.punkte >= 0 ? "plus" : "minus") + '">' + vorzeichen(t.punkte) + "<small>diese Runde · " + t.richtig + "/" + t.anzahl + " richtig</small></div></div>";
    h += '<div class="stufenleiste">' + ANTWORTSTUFEN.map(function (x) {
      return '<span class="' + (x === st ? "aktiv" : sp.r >= x.ab ? "erreicht" : "") + '" title="ab ' + x.ab + ": " + esc(x.text) + '">' + esc(x.name) + "</span>";
    }).join("") + "</div>";
    h += '<div class="stufeninfo">Stufe <b>' + esc(st.name) + "</b>: " + esc(st.text) +
      (naechste && t.form === "auto" ? " · nächste Stufe ab " + naechste.ab : "") +
      (verlustFaktor(sp.r) < 1 ? " · Lernschutz aktiv" : "") + (rangDruck(sp.r)[1] < 1 ? " · Rang-Druck " + Math.round(100 * (1 - rangDruck(sp.r)[1])) + " %" : "") +
      (vorlaeufig(sp) ? " · Wertung noch vorläufig" : "") + "</div>";
    h += '<div class="stufenwahl">Schwierigkeit: ' + ["leichter", "normal", "schwerer"].map(function (s) {
      return '<button class="chip" data-schwierigkeit="' + s + '" aria-pressed="' + (t.schwierigkeit === s) + '">' + s + "</button>";
    }).join(" ") + '<span class="trenner"></span>Antworten: ' + [["auto", "automatisch"], ["auswahl", "immer Auswahl"], ["frei", "immer frei"]].map(function (x) {
      return '<button class="chip" data-form="' + x[0] + '" aria-pressed="' + (t.form === x[0]) + '">' + x[1] + "</button>";
    }).join(" ") + "</div>";
    var rk = kartenWertung(k) + st.aufschlag;
    h += '<div class="karte" style="--fachfarbe:' + esc(f.farbe || "") + '">' +
      kartenKopf(k, (t.istWiederholung ? '<span class="marker">noch einmal</span>' : "") +
        '<span class="marker">möglich: ' + vorzeichen(punkteFuer(sp, rk, 1, false, t.optionen ? t.optionen.length : 0)) + " / " + vorzeichen(punkteFuer(sp, rk, 0, false, t.optionen ? t.optionen.length : 0)) + "</span>");
    h += '<p class="frage">' + esc(k.frage) + "</p>";
    if (t.optionen) h += optionenHtml(t.optionen, t.bewertet, t.gewaehlt);
    else h += '<textarea class="eigene" id="eigene" placeholder="' + esc(txt("freieAntwort", "Deine Antwort in ganzen Sätzen – so, wie du sie in der Prüfung schreiben würdest")) + '"></textarea>';
    if (t.bewertet && t.letzte) {
      var l = t.letzte;
      h += '<div class="rueckmeldung ' + (l.diff >= 0 ? "plus" : "minus") + '">' + (l.note === 2 ? "Richtig! " : l.note === 1 ? "Teilweise. " : "Leider falsch. ") +
        vorzeichen(l.diff) + " Punkte" + (l.schnell ? " · schnell (" + l.sek + " s) ⚡" : "") +
        (l.meldung ? "<br><b>" + esc(l.meldung) + "</b>" : "") + "</div>";
    }
    if (t.aufgedeckt) h += musterantwort(k);
    if (!t.optionen && t.aufgedeckt && !t.bewertet) {
      h += '<div class="bewertung"><button class="knopf k-nein" data-tnote="0">Nicht gewusst<kbd>1</kbd></button>' +
        '<button class="knopf k-teils" data-tnote="1">Teilweise<kbd>2</kbd></button>' +
        '<button class="knopf k-ja" data-tnote="2">Gewusst<kbd>3</kbd></button></div>';
    }
    h += '<div class="knopfreihe">';
    if (t.bewertet) h += '<button class="knopf primaer" data-aktion="t-weiter">Weiter <kbd>Enter</kbd></button>';
    else if (!t.optionen && !t.aufgedeckt) h += '<button class="knopf primaer" data-aktion="t-aufdecken">Antwort zeigen</button>';
    h += '<button class="knopf" data-aktion="t-beenden">Training beenden</button></div>';
    if (!t.bewertet) {
      h += '<div class="tastenhinweis">' + (t.optionen ? "Tasten <kbd>1</kbd>–<kbd>" + t.optionen.length + "</kbd> wählen eine Antwort." :
        "Erst selbst formulieren, dann aufdecken und ehrlich bewerten.") + " <kbd>M</kbd> wechselt zwischen Auswahl und Karteikarte. Schnell und richtig bringt mehr Punkte.</div>";
    }
    h += "</div></div>";
    app.innerHTML = h;
    var ta = document.getElementById("eigene");
    if (ta) { ta.value = t.entwurf || ""; ta.oninput = function () { t.entwurf = ta.value; }; }
    app.querySelectorAll("[data-tnote]").forEach(function (b) { b.onclick = function () { werteTrainingAus(+b.getAttribute("data-tnote")); }; });
    app.querySelectorAll("[data-schwierigkeit]").forEach(function (b) {
      b.onclick = function () { t.schwierigkeit = b.getAttribute("data-schwierigkeit"); t.anpassung = 0; t.letzte = null; naechsteTrainingskarte(); zeigeTraining(); };
    });
    app.querySelectorAll("[data-form]").forEach(function (b) {
      b.onclick = function () { wechsleForm(b.getAttribute("data-form")); };
    });
  }
  // Switch multiple choice <-> free answer (flashcard) instantly: same question, choice is remembered.
  function wechsleForm(form) {
    var t = training;
    if (!t) return;
    t.form = form; stand.antwortform = form; speichere();
    if (t.bewertet) { naechsteTrainingskarte(); zeigeTraining(); return; }
    t.stufe = trainingsStufe();
    t.optionen = t.stufe.optionen ? baueOptionen(t.karte, t.stufe) : null;
    t.gewaehlt = null; t.aufgedeckt = false;
    zeigeTraining();
  }
  function beendeTraining() {
    var t = training;
    if (t && t.anzahl) {
      protokolliere({ titel: t.titel + " – Training (" + vorzeichen(t.punkte) + ", Wertung " + spieler(t.bereich).r + ")",
        modus: "training", anzahl: t.anzahl, gewusst: t.richtig, teilweise: 0, nicht: t.anzahl - t.richtig });
    }
    training = null;
    location.hash = t && t.bereich !== "alle" ? adresse("fach", t.bereich) : "#start";
  }

  /* ---------- 🔥 Serie: so viele wie möglich in Folge, jede Frage schwerer, ein Joker ---------- */
  var SERIE_STUFEN = [0, 5, 10, 18, 26]; // ab der wievielten richtigen Antwort welche Antwortstufe gilt
  var serie = null;
  function starteSerie(b) {
    var pool = spielPool(b);
    if (!pool.length) { melde(KEIN_SPIEL); return; }
    serie = { bereich: b, titel: bereichTitel(b), pool: pool, gesehen: {}, n: 0, joker: 1, vorbei: false, rekordVorher: rekord("serie:" + b) };
    naechsteSerienkarte();
    location.hash = "#serie";
    zeigeSerie();
  }
  function naechsteSerienkarte() {
    var s = serie;
    s.karte = naheKarte(s, 750 + 35 * s.n);
    s.stufe = stufeNachAnzahl(SERIE_STUFEN, s.n);
    s.optionen = baueOptionen(s.karte, s.stufe);
    s.gewaehlt = null; s.bewertet = false;
  }
  function waehleSerie(i) {
    var s = serie;
    if (!s || s.bewertet || s.vorbei || !s.optionen[i]) return;
    s.gewaehlt = i; s.bewertet = true;
    var richtig = s.optionen[i].richtig;
    mcBewertung(s.karte, richtig, s.stufe);
    if (richtig) {
      s.n++;
      zeigeSerie();
      setTimeout(function () { if (serie === s && !s.vorbei) { naechsteSerienkarte(); zeigeSerie(); } }, 650);
    } else {
      s.vorbei = true;
      s.neuerRekord = neuerRekord("serie:" + s.bereich, s.n);
      protokolliere({ titel: s.titel + " – Serie: " + s.n + " in Folge", modus: "serie", anzahl: s.n + 1, gewusst: s.n, teilweise: 0, nicht: 1 });
      zeigeSerie();
    }
  }
  function serienJoker() {
    var s = serie;
    if (!s || s.vorbei || s.bewertet || s.joker < 1) return;
    s.joker--;
    naechsteSerienkarte();
    zeigeSerie();
  }
  function zeigeSerie() {
    var s = serie;
    if (!s) { location.hash = "#start"; return; }
    var k = s.karte, f = fachVon(k._fach) || {};
    var h = '<div class="abfrage"><div class="spiel-kopf"><div><div class="grosszahl">' + s.n + "</div>" +
      '<div class="rang">🔥 richtig in Folge · ' + esc(s.titel) + "</div></div>" +
      '<div class="sitzung-punkte">Rekord ' + Math.max(s.rekordVorher, s.n) + "<small>Stufe „" + esc(s.stufe.name) + "“ · Joker " + (s.joker ? "1 übrig" : "verbraucht") + "</small></div></div>";
    h += '<div class="serienpunkte">' + Array.apply(null, Array(Math.min(s.n, 40))).map(function () { return "<i></i>"; }).join("") + "</div>";
    h += '<div class="karte' + (s.bewertet && !s.vorbei ? " blitz-gut" : "") + '" style="--fachfarbe:' + esc(f.farbe || "") + '">' + kartenKopf(k);
    h += '<p class="frage">' + esc(k.frage) + "</p>" + optionenHtml(s.optionen, s.bewertet, s.gewaehlt);
    if (s.vorbei) {
      var lob = s.neuerRekord ? "Neuer Rekord! 🎉" : s.n >= 10 ? "Starke Serie!" : s.n >= 5 ? "Gut gemacht!" : "Jede Serie macht dich sicherer.";
      h += '<div class="rueckmeldung minus">Serie beendet bei <b>' + s.n + "</b>. " + esc(lob) +
        (s.neuerRekord ? "" : " Dein Rekord: " + s.rekordVorher + ".") + "</div>" + musterantwort(k);
      h += '<div class="knopfreihe"><button class="knopf primaer" data-aktion="serie" data-bereich="' + esc(s.bereich) + '">Neue Serie <kbd>Enter</kbd></button>' +
        '<a class="knopf" href="#start">Zur Übersicht</a></div>';
    } else {
      h += '<div class="knopfreihe"><button class="knopf" data-aktion="s-joker"' + (s.joker && !s.bewertet ? "" : " disabled") + ">Joker: Frage überspringen</button>" +
        '<button class="knopf" data-aktion="s-aufgeben">Beenden</button></div>' +
        '<div class="tastenhinweis">Tasten <kbd>1</kbd>–<kbd>' + s.optionen.length + "</kbd> wählen. Beim ersten Fehler endet die Serie.</div>";
    }
    h += "</div></div>";
    app.innerHTML = h;
  }

  /* ---------- ⚡ Sprint: gegen die Uhr, Combos geben Zeit, Fehler kosten Zeit ---------- */
  var SPRINT_STUFEN = [0, 5, 12, 20];
  var sprint = null, sprintUhr = null;
  function starteSprint(b, dauer) {
    var pool = spielPool(b);
    if (!pool.length) { melde(KEIN_SPIEL); return; }
    sprint = {
      bereich: b, titel: bereichTitel(b), pool: pool, gesehen: {}, dauer: dauer, ende: Date.now() + dauer * 1000,
      richtig: 0, falsch: 0, combo: 0, besteCombo: 0, fehler: [], sperre: false, vorbei: false, hinweis: "",
      rekordVorher: rekord("sprint" + dauer + ":" + b)
    };
    naechsteSprintkarte();
    location.hash = "#sprint";
    zeigeSprint();
    clearInterval(sprintUhr);
    sprintUhr = setInterval(tickSprint, 100);
  }
  function naechsteSprintkarte() {
    var s = sprint;
    s.karte = naheKarte(s, 750 + 30 * s.richtig);
    s.stufe = stufeNachAnzahl(SPRINT_STUFEN, s.richtig);
    s.optionen = baueOptionen(s.karte, s.stufe);
    s.gewaehlt = null; s.bewertet = false; s.sperre = false;
  }
  function sprintBonus(combo) { return combo === 5 ? 3 : combo === 10 ? 4 : combo >= 20 && combo % 10 === 0 ? 5 : 0; }
  function restMs() { return Math.max(0, sprint.ende - Date.now()); }
  function tickSprint() {
    var s = sprint;
    if (!s || s.vorbei) { clearInterval(sprintUhr); return; }
    if (seite() !== "sprint") { clearInterval(sprintUhr); s.vorbei = true; return; } // Seite verlassen = abgebrochen
    var r = restMs(), uhr = document.getElementById("uhr"), bal = document.getElementById("uhrbalken");
    if (uhr) uhr.textContent = (r / 1000).toFixed(1).replace(".", ",") + " s";
    if (bal) { bal.style.width = Math.min(100, 100 * r / (s.dauer * 1000)) + "%"; bal.classList.toggle("knapp", r < 10000); }
    if (r <= 0) beendeSprint();
  }
  function waehleSprint(i) {
    var s = sprint;
    if (!s || s.sperre || s.vorbei || !s.optionen[i]) return;
    var o = s.optionen[i];
    s.gewaehlt = i; s.bewertet = true; s.sperre = true;
    mcBewertung(s.karte, o.richtig, s.stufe);
    if (o.richtig) {
      s.richtig++; s.combo++; s.besteCombo = Math.max(s.besteCombo, s.combo);
      var bonus = sprintBonus(s.combo);
      if (bonus) { s.ende += bonus * 1000; s.hinweis = "+" + bonus + " s Combo-Bonus"; } else s.hinweis = "";
    } else {
      var strafe = s.dauer >= 180 ? 10 : 5;
      s.falsch++; s.combo = 0; s.ende -= strafe * 1000; s.hinweis = "−" + strafe + " s";
      s.fehler.push({ karte: s.karte, gewaehlt: o.text });
    }
    zeigeSprint();
    setTimeout(function () {
      if (sprint !== s || s.vorbei) return;
      if (restMs() <= 0) { beendeSprint(); return; }
      naechsteSprintkarte(); zeigeSprint();
    }, o.richtig ? 250 : 1100);
  }
  function beendeSprint() {
    var s = sprint;
    if (!s || s.vorbei) return;
    s.vorbei = true;
    clearInterval(sprintUhr);
    s.neuerRekord = neuerRekord("sprint" + s.dauer + ":" + s.bereich, s.richtig);
    protokolliere({ titel: s.titel + " – Sprint " + (s.dauer / 60) + " min: " + s.richtig + " richtig", modus: "sprint",
      anzahl: s.richtig + s.falsch, gewusst: s.richtig, teilweise: 0, nicht: s.falsch });
    zeigeSprint();
  }
  function zeigeSprint() {
    var s = sprint;
    if (!s) { location.hash = "#start"; return; }
    var h;
    if (s.vorbei) {
      var gesamt = s.richtig + s.falsch, quote = gesamt ? Math.round(100 * s.richtig / gesamt) : 0;
      h = '<div class="abfrage"><h1>Sprint vorbei</h1><p class="unter">' + esc(s.titel) + " · " + (s.dauer / 60) + " Minute" + (s.dauer > 60 ? "n" : "") + "</p>" +
        '<div class="note">' + s.richtig + " richtig</div>" +
        (s.neuerRekord ? '<div class="rueckmeldung plus"><b>Neuer Rekord! 🎉</b></div>' : '<p class="hinweis">Dein Rekord: ' + s.rekordVorher + "</p>") +
        '<div class="ergebnis-zahlen"><div><b style="color:var(--gut)">' + s.richtig + "</b>richtig</div>" +
        '<div><b style="color:var(--schlecht)">' + s.falsch + "</b>falsch</div>" +
        "<div><b>" + quote + " %</b>Trefferquote</div><div><b>" + s.besteCombo + "</b>beste Combo</div></div>";
      if (s.fehler.length) {
        h += '<h2>Daraus lernen</h2><div class="liste">';
        s.fehler.forEach(function (x) {
          h += "<details><summary><span class=\"status s-schwach\"></span><span>" + esc(x.karte.frage) + "</span></summary>" +
            '<p class="falsch-gewaehlt">Deine Wahl: ' + esc(x.gewaehlt) + '</p><p class="richtig-waere">Richtig: ' + esc(kurzVon(x.karte)) + "</p>" + md(x.karte.antwort) + "</details>";
        });
        h += "</div>";
      }
      h += '<div class="knopfreihe"><button class="knopf primaer" data-aktion="sprint" data-dauer="' + s.dauer + '" data-bereich="' + esc(s.bereich) + '">Nochmal <kbd>Enter</kbd></button>' +
        (s.fehler.length ? '<button class="knopf" data-aktion="sprint-fehler-lernen">Fehler als Karteikarten lernen</button>' : "") +
        '<a class="knopf" href="#start">Zur Übersicht</a></div></div>';
      app.innerHTML = h;
      return;
    }
    var k = s.karte, f = fachVon(k._fach) || {}, r = restMs();
    h = '<div class="abfrage"><div class="spiel-kopf"><div><div class="grosszahl" id="uhr">' + (r / 1000).toFixed(1).replace(".", ",") + " s</div>" +
      '<div class="rang">⚡ Sprint · ' + esc(s.titel) + "</div></div>" +
      '<div class="sitzung-punkte plus">' + s.richtig + "<small>richtig · Combo " + s.combo + (s.combo >= 3 ? " 🔥" : "") + "</small></div></div>" +
      '<div class="balken uhr"><i id="uhrbalken" style="width:' + Math.min(100, 100 * r / (s.dauer * 1000)) + '%"></i></div>' +
      '<div class="sprint-hinweis ' + (s.hinweis.charAt(0) === "+" ? "plus" : "minus") + '">' + esc(s.hinweis) + "&nbsp;</div>";
    h += '<div class="karte' + (s.bewertet ? (s.optionen[s.gewaehlt].richtig ? " blitz-gut" : " blitz-schlecht") : "") + '" style="--fachfarbe:' + esc(f.farbe || "") + '">' +
      kartenKopf(k, '<span class="marker">Stufe „' + esc(s.stufe.name) + "“</span>") +
      '<p class="frage">' + esc(k.frage) + "</p>" + optionenHtml(s.optionen, s.bewertet, s.gewaehlt) + "</div>" +
      '<div class="tastenhinweis">Tasten <kbd>1</kbd>–<kbd>' + s.optionen.length + "</kbd>. Combo 5 = +3 s, 10 = +4 s, ab 20 alle 10 = +5 s. Fehler: −" + (s.dauer >= 180 ? 10 : 5) + " s.</div></div>";
    app.innerHTML = h;
  }

  /* ---------- Fortschritt & Daten ---------- */
  function schwachText() {
    var zeilen = [];
    FB.faecher.forEach(function (f) {
      var s = (f.karten || []).filter(function (k) { var st = status(k); return st === "schwach" || (st === "lernt" && (stand.karten[k.id].falsch || 0) > 0); });
      if (!s.length) return;
      zeilen.push("## " + f.name);
      s.forEach(function (k) { zeilen.push("- " + k.frage + " (" + (k.thema || "") + ")"); });
      zeilen.push("");
    });
    if (!zeilen.length) return "";
    return "Fächerbündel – meine schwachen Fragen (Stand " + heuteIso() + "). Bitte frag mich diese ab:\n\n" + zeilen.join("\n");
  }
  function uebernimmStand(text) {
    var neu;
    try { neu = JSON.parse(text); if (!neu || typeof neu !== "object" || !neu.karten) throw new Error("kein Lernstand"); }
    catch (e) { melde("Das ist kein gültiger Lernstand. Bitte den ganzen kopierten Text einfügen."); return; }
    rueckfrage(document.querySelector("#sicherung .knopfreihe"), "Aktuellen Lernstand durch den neuen ersetzen?", "Ersetzen", function () {
      stand = vervollstaendige(neu); speichere(); zeigeDaten(); melde("Lernstand übernommen.");
    });
  }
  function zeigeDaten() {
    var h = "<h1>Fortschritt &amp; Daten</h1><p class=\"unter\">Alles bleibt lokal in diesem Browser. 🔥 " + lerntageInFolge() + " Lerntage in Folge.</p>";
    h += '<h2>Wertungen und Rekorde</h2><table class="verlauf"><tr><th>Bereich</th><th>♟ Wertung</th><th>Rang</th><th>🔥 Serie</th><th>⚡ 1 min</th><th>⚡ 3 min</th></tr>';
    ["alle"].concat(FB.faecher.map(function (f) { return f.id; })).forEach(function (b) {
      var sp = spieler(b);
      h += "<tr><td>" + esc(bereichTitel(b)) + "</td><td>" + sp.r + " <small>(Bestwert " + (sp.best || sp.r) + ")</small></td><td>" + esc(rang(sp.r)) +
        "</td><td>" + rekord("serie:" + b) + "</td><td>" + rekord("sprint60:" + b) + "</td><td>" + rekord("sprint180:" + b) + "</td></tr>";
    });
    h += "</table>";
    h += "<h2>Karteikasten je Fach</h2>";
    FB.faecher.forEach(function (f) {
      var z = zaehle(f.karten || []);
      h += '<div class="box" style="border-left:5px solid ' + esc(f.farbe || "var(--akzent)") + '"><h3>' + esc(f.name) + "</h3>" +
        "<p>" + z.gesamt + " Fragen · " + z.sicher + " sicher · " + z.lernt + " am Lernen · " + z.schwach + " schwach · " + z.neu + " neu</p>" + balken(z) + "</div>";
    });
    h += "<h2>Letzte Runden</h2>";
    if (stand.verlauf.length) {
      h += '<table class="verlauf"><tr><th>Datum</th><th>Runde</th><th>Fragen</th><th>Ergebnis</th></tr>';
      stand.verlauf.slice(0, 25).forEach(function (v) {
        var pr = v.anzahl ? Math.round(100 * (v.gewusst + 0.5 * v.teilweise) / v.anzahl) : 0;
        h += "<tr><td>" + esc(new Date(v.datum).toLocaleString("de-AT", { dateStyle: "short", timeStyle: "short" })) + "</td><td>" + esc(v.titel) +
          "</td><td>" + v.anzahl + "</td><td>" + pr + " %</td></tr>";
      });
      h += "</table>";
    } else h += '<p class="hinweis">Noch keine Runden.</p>';
    h += '<div class="box"><h3>Schwache Fragen für die KI</h3><p>Kopiert eine Liste deiner schwachen Fragen. In den Chat mit einer KI einfügen, dann fragt sie dich gezielt ab.</p>' +
      '<button class="knopf" data-aktion="schwach-kopieren">Liste kopieren</button><span class="meldung" id="kopiert"></span>' +
      '<textarea class="eigene" id="schwachtext" style="margin-top:10px" readonly hidden></textarea></div>';
    h += '<div class="box" id="sicherung"><h3>Sicherung</h3><p>Den Lernstand sichern oder auf ein anderes Gerät oder in einen anderen Browser übernehmen: ' +
      "hier kopieren, dort unter „Lernstand einfügen“ einsetzen. Oder als Datei sichern und anderswo einspielen.</p>" +
      '<div class="knopfreihe"><button class="knopf" data-aktion="stand-kopieren">Lernstand kopieren</button>' +
      '<button class="knopf" data-aktion="stand-einfuegen">Lernstand einfügen</button>' +
      (EINGEBETTET ? "" : '<button class="knopf" data-aktion="export">Als Datei sichern</button>') +
      '<label class="knopf">Datei einspielen<input type="file" id="importdatei" accept="application/json,.json" hidden></label>' +
      '<button class="knopf" data-aktion="zuruecksetzen">Alles zurücksetzen</button></div>' +
      '<span class="meldung" id="stand-meldung"></span><textarea id="standtext" readonly hidden></textarea>' +
      '<div class="einfuegen" id="einfuegen" hidden><textarea id="standeingabe" placeholder="Kopierten Lernstand hier einfügen"></textarea>' +
      '<div class="knopfreihe"><button class="knopf primaer" data-aktion="stand-uebernehmen">Übernehmen</button></div></div></div>';
    app.innerHTML = h;
    document.getElementById("importdatei").onchange = function (ev) {
      var datei = ev.target.files[0];
      if (!datei) return;
      var r = new FileReader();
      r.onload = function () { uebernimmStand(r.result); };
      r.readAsText(datei);
    };
  }

  /* ---------- Meldungen, Rückfragen, Kopieren ----------
     Eingebettete Fassungen (Link im Browser) zeigen keine Browser-Dialoge und keine Downloads,
     darum läuft alles auf der Seite selbst. */
  var EINGEBETTET = (function () { try { return window.self !== window.top; } catch (e) { return true; } })();
  function melde(text) {
    var el = document.getElementById("toast");
    if (!el) { el = document.createElement("div"); el.id = "toast"; el.className = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.textContent = text; el.hidden = false;
    clearTimeout(melde.uhr);
    melde.uhr = setTimeout(function () { el.hidden = true; }, 4500);
  }
  function rueckfrage(anker, text, jaText, ja) {
    var alt = document.querySelector(".rueckfrage");
    if (alt) alt.remove();
    var box = document.createElement("div");
    box.className = "rueckfrage"; box.setAttribute("role", "alertdialog");
    box.innerHTML = "<p>" + esc(text) + '</p><div class="knopfreihe"><button class="knopf gefahr" type="button">' + esc(jaText) +
      '</button><button class="knopf" type="button">Abbrechen</button></div>';
    anker.insertAdjacentElement("afterend", box);
    var k = box.querySelectorAll("button");
    k[0].onclick = function () { box.remove(); ja(); };
    k[1].onclick = function () { box.remove(); };
    k[1].focus();
  }
  // Kopieren mit sichtbarem, markiertem Textfeld als Rückfall, falls die Zwischenablage gesperrt ist
  function kopiere(text, feld, meldung, erfolg) {
    feld.hidden = false; feld.value = text; feld.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    function zeige(gut) { meldung.textContent = gut ? erfolg : "Bitte den markierten Text kopieren (Cmd+C)."; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { zeige(true); }, function () { zeige(ok); });
    else zeige(ok);
  }

  /* ---------- Schema: Teile einordnen, Wortlaut, Aufgabe lösen ----------
     Schemata liegen je Fach unter f.schemata. Drei Übungen (einordnen, wortlaut, fall) laufen nach
     demselben Muster wie das Multiple Choice; dazu eine Leseansicht ("ansehen"). Fortschritt als Sterne
     in stand.schemata[<id>][<übung>]. Keine neuen Startseiten-Kacheln, damit die Zählung gleich bleibt.
     Alle Bezeichnungen lassen sich in daten/einstellungen.js unter "texte" anpassen. */
  var SCHEMA_NAME = txt("schema", "Schema");
  var UEBUNGEN = { einordnen: txt("einordnen", "Teile einordnen"), wortlaut: txt("wortlaut", "Wortlaut"), fall: txt("fall", "Aufgabe lösen") };
  function schemaVon(id) {
    var r = null;
    FB.faecher.forEach(function (f) { (f.schemata || []).forEach(function (s) { if (s.id === id) r = { s: s, f: f }; }); });
    return r;
  }
  function schemaStand(id) { return stand.schemata[id] || (stand.schemata[id] = {}); }
  function uebungBest(id, art) { var u = schemaStand(id)[art]; return u ? (u.sterne || 0) : 0; }
  function sterneFuer(fehler, gesamt) {
    if (!gesamt) return 0;
    if (fehler === 0) return 3;
    if (fehler <= Math.max(1, Math.round(0.2 * gesamt))) return 2;
    return 1;
  }
  function sterneHtml(n, aus) {
    var h = "";
    for (var i = 1; i <= 3; i++) h += '<span class="stern' + (i <= n ? " voll" : "") + '">' + (i <= n ? "★" : "☆") + "</span>";
    return '<span class="sterne" title="' + (aus ? "noch nicht gespielt" : n + " von 3 Sternen") + '">' + h + "</span>";
  }

  var schema = null; // laufende Übung
  function baueEinordnen(def) {
    var ebenen = def.einordnen.ebenen, aufgabe = def.einordnen.aufgabe;
    return mische(def.einordnen.merkmale).map(function (m) {
      return {
        frage: m.t, hinweis: aufgabe,
        optionen: ebenen.map(function (name, i) { return { text: name, richtig: i === m.e }; }),
        erkl: m.d || ("Das gehört zur Ebene „" + ebenen[m.e] + "“.")
      };
    });
  }
  function baueWortlaut(def) {
    return def.wortlaut.luecken.map(function (g) {
      return {
        frage: esc(g.vor) + ' <span class="luecke">?</span> ' + esc(g.nach), roh: true, norm: def.wortlaut.norm,
        optionen: mische(g.optionen).map(function (o) { return { text: o, richtig: o === g.loesung }; }),
        erkl: g.erklaerung
      };
    });
  }
  function baueFall(def) {
    return def.fall.schritte.map(function (sch) {
      return { frage: sch.frage, optionen: mische(sch.optionen).map(function (o) { return { text: o.t, richtig: !!o.richtig, erkl: o.d }; }) };
    });
  }
  function starteSchema(art, id) {
    var sv = schemaVon(id);
    if (!sv || (art === "fall" && !sv.s.fall) || (art === "wortlaut" && !sv.s.wortlaut) || (art === "einordnen" && !sv.s.einordnen)) { schema = null; return; }
    var fragen = art === "einordnen" ? baueEinordnen(sv.s) : art === "wortlaut" ? baueWortlaut(sv.s) : baueFall(sv.s);
    schema = { art: art, id: id, fachId: sv.f.id, def: sv.s, fragen: fragen, i: 0, fehler: 0, bewertet: false, gewaehlt: null, vorbei: false };
  }
  function zeigeUebung(art, id) {
    if (!schema || schema.art !== art || schema.id !== id || schema.vorbei) starteSchema(art, id);
    if (!schema) { location.hash = "#start"; return; }
    renderUebung();
  }
  function renderUebung() {
    var sp = schema, def = sp.def, fr = sp.fragen[sp.i], f = fachVon(sp.fachId) || {};
    var gesamt = sp.fragen.length, nr = sp.i + 1;
    var h = '<div class="abfrage"><p><a href="' + esc(adresse("schema", sp.id)) + '">← ' + esc(def.titel) + "</a></p>";
    h += '<div class="fortschritt"><span>' + esc(UEBUNGEN[sp.art]) + '</span><div class="balken"><i style="width:' +
      (100 * sp.i / gesamt).toFixed(1) + '%"></i></div><span>' + nr + " / " + gesamt + "</span></div>";
    if (sp.art === "fall") h += '<div class="box fall-sv"><div class="sv-titel">' + esc(txt("sachverhalt", "Ausgangslage")) + '</div>' + md(def.fall.sachverhalt) +
      '<p class="sv-frage">' + esc(def.fall.frage_hin) + "</p></div>";
    h += '<div class="karte" style="--fachfarbe:' + esc(f.farbe || "") + '">';
    if (fr.hinweis) h += '<p class="uebung-hinweis">' + esc(fr.hinweis) + "</p>";
    if (fr.norm) h += '<div class="norm-titel">' + esc(fr.norm) + "</div>";
    h += '<p class="frage' + (fr.roh ? " luecken-satz" : "") + '">' + (fr.roh ? fr.frage : esc(fr.frage)) + "</p>";
    h += optionenHtml(fr.optionen, sp.bewertet, sp.gewaehlt);
    if (sp.bewertet) {
      var o = fr.optionen[sp.gewaehlt], korrekt = fr.optionen.filter(function (x) { return x.richtig; })[0];
      var erkl = (!o.richtig && o.erkl) ? o.erkl : fr.erkl;
      h += '<div class="rueckmeldung ' + (o.richtig ? "plus" : "minus") + '">' + (o.richtig ? "Richtig. " : "Leider nicht. ") +
        (o.richtig ? "" : "Richtig wäre: <b>" + esc(korrekt.text) + "</b>. ") + (erkl ? esc(erkl) : "") + "</div>";
    }
    h += '<div class="knopfreihe">';
    if (sp.bewertet) h += '<button class="knopf primaer" data-aktion="schema-weiter">' + (nr >= gesamt ? "Abschließen" : "Weiter") + ' <kbd>Enter</kbd></button>';
    h += '<a class="knopf" href="' + esc(adresse("schema", sp.id)) + '">Beenden</a></div>';
    if (!sp.bewertet) h += '<div class="tastenhinweis">Tasten <kbd>1</kbd>–<kbd>' + fr.optionen.length + "</kbd> wählen.</div>";
    app.innerHTML = h + "</div></div>";
  }
  function waehleSchemaOption(i) {
    var sp = schema;
    if (!sp || sp.bewertet || sp.vorbei || !sp.fragen[sp.i].optionen[i]) return;
    sp.gewaehlt = i; sp.bewertet = true;
    if (!sp.fragen[sp.i].optionen[i].richtig) sp.fehler++;
    renderUebung();
  }
  function weiterSchema() {
    var sp = schema;
    if (!sp || !sp.bewertet) return;
    sp.i++; sp.bewertet = false; sp.gewaehlt = null;
    if (sp.i >= sp.fragen.length) schemaFertig(); else renderUebung();
  }
  function schemaFertig() {
    var sp = schema; sp.vorbei = true;
    var gesamt = sp.fragen.length, st = sterneFuer(sp.fehler, gesamt);
    var u = schemaStand(sp.id)[sp.art] || (schemaStand(sp.id)[sp.art] = { sterne: 0, versuche: 0 });
    u.versuche = (u.versuche || 0) + 1; u.sterne = Math.max(u.sterne || 0, st); u.letzteFehler = sp.fehler;
    registriere();
    protokolliere({ titel: sp.def.titel + " – " + UEBUNGEN[sp.art] + " (" + st + "★)", modus: "schema",
      anzahl: gesamt, gewusst: gesamt - sp.fehler, teilweise: 0, nicht: sp.fehler });
    speichere();
    zeigeSchemaErgebnis();
  }
  function zeigeSchemaErgebnis() {
    var sp = schema, gesamt = sp.fragen.length, richtig = gesamt - sp.fehler, st = sterneFuer(sp.fehler, gesamt);
    var lob = st === 3 ? "Fehlerfrei – das sitzt." : st === 2 ? "Fast perfekt." : "Schau dir die Musterlösung an und probiere es noch einmal.";
    var h = '<div class="abfrage"><h1>' + esc(UEBUNGEN[sp.art]) + " – fertig</h1><p class=\"unter\">" + esc(sp.def.titel) + "</p>" +
      '<div class="schema-ergebnis">' + sterneHtml(st) + '<div class="note">' + richtig + " / " + gesamt + '</div></div><p class="hinweis">' + esc(lob) + "</p>";
    if (sp.art === "fall" && sp.def.fall.loesung) h += '<details class="erklaerung" open><summary>Musterlösung</summary>' +
      md(sp.def.fall.loesung) + (sp.def.quelle ? '<div class="quelle">Quelle: ' + esc(sp.def.quelle) + "</div>" : "") + "</details>";
    h += '<div class="knopfreihe"><button class="knopf primaer" data-aktion="schema-nochmal">Nochmal</button>' +
      '<a class="knopf" href="' + esc(adresse("ansehen", sp.id)) + '">Schema ansehen</a>' +
      '<a class="knopf" href="' + esc(adresse("schema", sp.id)) + '">Zurück</a></div>';
    app.innerHTML = h + "</div>";
  }
  function zeigeSchemaliste(fachId) {
    var f = fachVon(fachId);
    if (!f || !(f.schemata || []).length) { location.hash = "#start"; return; }
    var h = '<p><a href="' + esc(adresse("fach", fachId)) + '">← ' + esc(f.name) + '</a></p><h1>' + esc(SCHEMA_NAME) + '</h1>' +
      '<p class="unter">' + esc(txt("schemaKurz", "Aufbau Schritt für Schritt üben: Teile der richtigen Ebene zuordnen, den genauen Wortlaut treffen und Aufgaben Schritt für Schritt lösen.")) + '</p>' +
      (f.schemaHinweis || E.texte && E.texte.schemaHinweis ? '<div class="box schema-hinweis">' + md(f.schemaHinweis || E.texte.schemaHinweis) + '</div>' : "");
    var gruppen = [];
    f.schemata.forEach(function (s) { if (gruppen.indexOf(s.gruppe) < 0) gruppen.push(s.gruppe); });
    gruppen.forEach(function (g) {
      h += "<h2>" + esc(g) + '</h2><div class="schema-liste">';
      f.schemata.filter(function (s) { return s.gruppe === g; }).forEach(function (s) {
        var arts = uebungenVon(s);
        var sum = 0, gespielt = false;
        arts.forEach(function (a) { var b = uebungBest(s.id, a); if (b) gespielt = true; sum += b; });
        h += '<a class="schema-karte" href="' + esc(adresse("schema", s.id)) + '"><div class="schema-kopf"><b>' + esc(s.titel) + "</b>" +
          '<span class="schema-fortschritt">' + (gespielt ? sum + " / " + arts.length * 3 + " ★" : "neu") + "</span></div><p>" + esc(s.kurz) + "</p></a>";
      });
      h += "</div>";
    });
    app.innerHTML = h;
  }
  function uebungenVon(s) {
    return ["einordnen", "wortlaut", "fall"].filter(function (a) { return !!s[a]; });
  }
  function uebungKachel(s, art, titel, text) {
    var best = uebungBest(s.id, art);
    return '<a class="uebung-kachel" href="' + esc(adresse(art, s.id)) + '"><div class="uebung-titel">' + esc(titel) + "</div><p>" + esc(text) +
      '</p><div class="uebung-fuss">' + sterneHtml(best, !best) + "</div></a>";
  }
  function zeigeSchema(id) {
    var sv = schemaVon(id);
    if (!sv) { location.hash = "#start"; return; }
    var s = sv.s, f = sv.f;
    var h = '<p><a href="' + esc(adresse("schemata", f.id)) + '">← ' + esc(SCHEMA_NAME) + ' ' + esc(f.name) + '</a></p><h1>' + esc(s.titel) +
      '</h1><p class="unter">' + esc(s.gruppe) + "</p>";
    h += '<div class="box">' + md(s.einleitung) + "</div>";
    h += '<div class="uebung-kacheln">' +
      (s.einordnen ? uebungKachel(s, "einordnen", "① " + UEBUNGEN.einordnen, s.einordnen.hinweis || txt("einordnenText", "Ordne jeden Teil der richtigen Ebene zu.")) : "") +
      (s.wortlaut ? uebungKachel(s, "wortlaut", "② " + UEBUNGEN.wortlaut, s.wortlaut.hinweis || txt("wortlautText", "Fülle die Lücken im Text mit dem genauen Wortlaut.")) : "") +
      (s.fall ? uebungKachel(s, "fall", "③ " + UEBUNGEN.fall, s.fall.hinweis || txt("fallText", "Löse eine Aufgabe Schritt für Schritt und wähle jeweils die beste Formulierung.")) : "") +
      '<a class="uebung-kachel ansehen" href="' + esc(adresse("ansehen", id)) + '"><div class="uebung-titel">📖 ' + esc(SCHEMA_NAME) + ' ansehen</div>' +
      '<p>' + esc(txt("ansehenText", "Aufbau, Wortlaut, Begriffe, Formulierungshilfen und Musterlösung zum Nachlesen.")) + '</p></a></div>';
    app.innerHTML = h;
  }
  function zeigeAnsehen(id) {
    var sv = schemaVon(id);
    if (!sv) { location.hash = "#start"; return; }
    var s = sv.s;
    var h = '<p><a href="' + esc(adresse("schema", id)) + '">← ' + esc(s.titel) + '</a></p><h1>' + esc(s.titel) + "</h1>";
    h += '<div class="box">' + md(s.einleitung) + "</div><h2>" + esc(txt("aufbau", "Aufbau")) + "</h2><div class=\"aufbau\">";
    s.aufbau.forEach(function (e) {
      h += '<div class="aufbau-ebene"><div class="aufbau-titel">' + esc(e.ebene) + "</div><ul>";
      e.punkte.forEach(function (p) { h += "<li>" + esc(p.t) + (p.d ? '<span class="aufbau-def">' + esc(p.d) + "</span>" : "") + "</li>"; });
      h += "</ul></div>";
    });
    h += "</div>";
    if ((s.gesetz || []).length) h += "<h2>" + esc(txt("wortlautTitel", "Wortlaut")) + "</h2>";
    (s.gesetz || []).forEach(function (g) {
      h += '<div class="gesetz"><div class="gesetz-norm">' + esc(g.norm) + (g.woertlich === false ? ' <span class="sinngemaess">sinngemäß</span>' : "") +
        '</div><div class="gesetz-text">' + esc(g.text) + "</div></div>";
    });
    if ((s.definitionen || []).length) {
      h += '<h2>' + esc(txt("definitionen", "Begriffe")) + '</h2><div class="liste">';
      s.definitionen.forEach(function (d) { h += "<details><summary><span>" + esc(d.begriff) + '</span></summary><div class="md"><p>' + esc(d.text) + "</p></div></details>"; });
      h += "</div>";
    }
    if ((s.formulierung || []).length) {
      h += '<h2>So formulierst du</h2><ul class="formulierung">';
      s.formulierung.forEach(function (x) { h += "<li>" + esc(x) + "</li>"; });
      h += "</ul>";
    }
    if (s.fall && s.fall.loesung) h += '<h2>' + esc(txt("musterfall", "Musterlösung")) + '</h2><details class="erklaerung"><summary>' + esc(s.fall.titel) + "</summary>" +
      '<div class="fall-sv">' + md(s.fall.sachverhalt) + "</div>" + md(s.fall.loesung) + "</details>";
    if (s.quelle) h += '<div class="quelle">Quelle: ' + esc(s.quelle) + "</div>";
    h += '<div class="knopfreihe"><a class="knopf primaer" href="' + esc(adresse("schema", id)) + '">Übungen zum Schema</a></div>';
    app.innerHTML = h;
  }

  /* ---------- Klicks und Tasten ---------- */
  /* Adressen sind einfache Namen wie #training oder #fach-deutsch, weil manche Einbettungen nur solche
     weitergibt. Ältere Lesezeichen der Form #/fach/deutsch funktionieren weiter. */
  function adresse(seite, id) { return "#" + seite + (id ? "-" + id : ""); }
  function ziel() {
    var h = location.hash.replace(/^#\/?/, "");
    try { h = decodeURIComponent(h); } catch (e) { /* ungültige Kodierung: so lassen */ }
    var t = h.split("/");
    if (t.length > 1) h = t[0] + (t[1] ? "-" + t[1] : "");
    var m = h.match(/^(fach|liste|schemata|schema|ansehen|einordnen|wortlaut|fall)-(.+)$/);
    return m ? { seite: m[1], id: m[2] } : { seite: h || "start", id: null };
  }
  function seite() { return ziel().seite; }
  function waehleOption(i) {
    var s = seite();
    if (s === "training") waehleTraining(i);
    else if (s === "serie") waehleSerie(i);
    else if (s === "sprint") waehleSprint(i);
    else if (s === "einordnen" || s === "wortlaut" || s === "fall") waehleSchemaOption(i);
  }
  document.addEventListener("click", function (ev) {
    var opt = ev.target.closest("[data-option]");
    if (opt) { waehleOption(+opt.getAttribute("data-option")); return; }
    var wahl = ev.target.closest("[data-bereich-wahl]");
    if (wahl) { stand.bereich = wahl.getAttribute("data-bereich-wahl"); speichere(); zeigeStart(); return; }
    var el = ev.target.closest("[data-aktion]");
    if (!el) return;
    var a = el.getAttribute("data-aktion"), fid = el.getAttribute("data-fach"), f = fid && fachVon(fid);
    var b = el.getAttribute("data-bereich") || stand.bereich;
    if (a === "training") starteTraining(b);
    else if (a === "serie") starteSerie(b);
    else if (a === "sprint") starteSprint(b, +(el.getAttribute("data-dauer") || 60));
    else if (a === "lernen") starte("lernen", lernSatz(gefilterteKarten(f)), f.name + " – Karteikarten", fid);
    else if (a === "pruefung") {
      var n = +(el.getAttribute("data-anzahl") || 10), menge = mische(gefilterteKarten(f));
      starte("pruefung", n ? menge.slice(0, n) : menge, f.name + " – Prüfung", fid);
    }
    else if (a === "schwache") starte("lernen", mische(gefilterteKarten(f).filter(function (k) { return status(k) === "schwach"; })), f.name + " – Schwache Karten", fid);
    else if (a === "lernen-alle") starte("lernen", lernSatz(alleKarten()), "Alle Fächer – Karteikarten", null);
    else if (a === "pruefung-alle") starte("pruefung", mische(alleKarten()).slice(0, 20), "Gemischte Prüfung", null);
    else if (a === "t-aufdecken") { training.aufgedeckt = true; zeigeTraining(); }
    else if (a === "t-weiter") weiterTraining();
    else if (a === "t-beenden") beendeTraining();
    else if (a === "schema-weiter") weiterSchema();
    else if (a === "schema-nochmal") { if (schema) { starteSchema(schema.art, schema.id); renderUebung(); } }
    else if (a === "s-joker") serienJoker();
    else if (a === "s-aufgeben") { if (serie && !serie.vorbei) { serie.vorbei = true; serie.neuerRekord = neuerRekord("serie:" + serie.bereich, serie.n); } location.hash = "#start"; }
    else if (a === "sprint-fehler-lernen") {
      var karten = [], doppelt = {};
      sprint.fehler.forEach(function (x) { if (!doppelt[x.karte.id]) { doppelt[x.karte.id] = 1; karten.push(x.karte); } });
      starte("lernen", karten, sprint.titel + " – Fehler aus dem Sprint", null);
    }
    else if (a === "filter-weg") { fachFilter(ziel().id).themen = []; route(); }
    else if (a === "aufdecken") { sitzung.aufgedeckt = true; zeigeAbfrage(); }
    else if (a === "ueberspringen") { var k = sitzung.warteschlange.splice(sitzung.pos, 1)[0]; sitzung.warteschlange.push(k); sitzung.entwurf = ""; zeigeAbfrage(); }
    else if (a === "beenden") zeigeErgebnis();
    else if (a === "nochmal-offen") starte("lernen", mische(sitzung.offen), sitzung.titel + " – Wiederholung", sitzung.fachId);
    else if (a === "schwach-kopieren") {
      var t = schwachText(), m = document.getElementById("kopiert");
      if (!t) { m.textContent = "Noch keine schwachen Fragen."; return; }
      kopiere(t, document.getElementById("schwachtext"), m, "Kopiert.");
    }
    else if (a === "stand-kopieren") kopiere(JSON.stringify(stand), document.getElementById("standtext"), document.getElementById("stand-meldung"),
      "Kopiert. In der anderen Fassung unter „Lernstand einfügen“ einsetzen.");
    else if (a === "stand-einfuegen") { document.getElementById("einfuegen").hidden = false; document.getElementById("standeingabe").focus(); }
    else if (a === "stand-uebernehmen") uebernimmStand(document.getElementById("standeingabe").value);
    else if (a === "export") {
      var blob = new Blob([JSON.stringify(stand, null, 1)], { type: "application/json" });
      var link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "faecherbuendel-lernstand-" + heuteIso() + ".json";
      document.body.appendChild(link); link.click(); link.remove();
    }
    else if (a === "zuruecksetzen") {
      rueckfrage(el.closest(".knopfreihe"), "Wirklich den gesamten Lernstand löschen? Das lässt sich nicht rückgängig machen.", "Ja, alles löschen", function () {
        stand = vervollstaendige({}); speichere(); zeigeDaten(); melde("Lernstand gelöscht.");
      });
    }
  });

  document.addEventListener("keydown", function (ev) {
    if (document.querySelector("dialog[open]")) return;
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var imFeld = ev.target && (ev.target.tagName === "TEXTAREA" || ev.target.tagName === "INPUT");
    if (imFeld) {
      if (seite() === "abfrage" && sitzung && !sitzung.aufgedeckt && ev.key === "Enter" && !ev.shiftKey && ev.target.value === "") { ev.preventDefault(); sitzung.aufgedeckt = true; zeigeAbfrage(); }
      return;
    }
    var s = seite(), ziffer = /^[1-5]$/.test(ev.key) ? +ev.key - 1 : -1, weiterTaste = ev.key === "Enter" || ev.key === " ";
    if (s === "training" && training) {
      if (ev.key === "m" || ev.key === "M") { ev.preventDefault(); wechsleForm(training.optionen ? "frei" : "auswahl"); }
      else if (training.bewertet && weiterTaste) { ev.preventDefault(); weiterTraining(); }
      else if (!training.bewertet && training.optionen && ziffer >= 0) { ev.preventDefault(); waehleTraining(ziffer); }
      else if (!training.optionen && !training.aufgedeckt && ev.key === " ") { ev.preventDefault(); training.aufgedeckt = true; zeigeTraining(); }
      else if (!training.optionen && training.aufgedeckt && !training.bewertet && ziffer >= 0 && ziffer <= 2) { ev.preventDefault(); werteTrainingAus(ziffer); }
    } else if (s === "serie" && serie) {
      if (serie.vorbei && ev.key === "Enter") { ev.preventDefault(); starteSerie(serie.bereich); }
      else if (ziffer >= 0) { ev.preventDefault(); waehleSerie(ziffer); }
    } else if (s === "sprint" && sprint) {
      if (sprint.vorbei && ev.key === "Enter") { ev.preventDefault(); starteSprint(sprint.bereich, sprint.dauer); }
      else if (ziffer >= 0) { ev.preventDefault(); waehleSprint(ziffer); }
    } else if (s === "abfrage" && sitzung) {
      if (!sitzung.aufgedeckt && weiterTaste) { ev.preventDefault(); sitzung.aufgedeckt = true; zeigeAbfrage(); }
      else if (sitzung.aufgedeckt && ziffer >= 0 && ziffer <= 2) { ev.preventDefault(); bewerte(ziffer); }
    } else if ((s === "einordnen" || s === "wortlaut" || s === "fall") && schema && !schema.vorbei) {
      if (schema.bewertet && weiterTaste) { ev.preventDefault(); weiterSchema(); }
      else if (!schema.bewertet && ziffer >= 0) { ev.preventDefault(); waehleSchemaOption(ziffer); }
    }
  });

  /* ---------- Routing ---------- */
  function route() {
    var z = ziel();
    window.scrollTo(0, 0);
    if (z.seite === "fach") zeigeFach(z.id);
    else if (z.seite === "liste") zeigeListe(z.id);
    else if (z.seite === "schemata") zeigeSchemaliste(z.id);
    else if (z.seite === "schema") zeigeSchema(z.id);
    else if (z.seite === "ansehen") zeigeAnsehen(z.id);
    else if (z.seite === "einordnen" || z.seite === "wortlaut" || z.seite === "fall") zeigeUebung(z.seite, z.id);
    else if (z.seite === "abfrage") zeigeAbfrage();
    else if (z.seite === "daten") zeigeDaten();
    else if (z.seite === "training") zeigeTraining();
    else if (z.seite === "serie") zeigeSerie();
    else if (z.seite === "sprint") zeigeSprint();
    else zeigeStart();
  }
  window.addEventListener("hashchange", route);

  /* ---------- Fächer laden ---------- */
  function ladeDateien(liste, fertig) {
    var i = 0, fehler = [];
    (function naechste() {
      if (i >= liste.length) { fertig(fehler); return; }
      var s = document.createElement("script"), datei = liste[i++];
      s.src = "daten/" + datei;
      s.onload = naechste;
      s.onerror = function () { fehler.push(datei); naechste(); };
      document.head.appendChild(s);
    })();
  }
  ladeDateien(FB.dateien || [], function (fehler) {
    var ids = {};
    FB.faecher.forEach(function (f) {
      (f.karten || []).forEach(function (k, n) {
        k._fach = f.id;
        if (!k.id) k.id = f.id + "-" + (n + 1);
        if (ids[k.id]) console.warn("Doppelte Karten-ID:", k.id);
        ids[k.id] = true;
      });
    });
    if (fehler.length) console.warn("Nicht geladen:", fehler);
    if (stand.bereich !== "alle" && !fachVon(stand.bereich)) stand.bereich = "alle";
    route();
  });
})();
