/* Fächerbündel – sessions ("Runden"): unit practice, unit check, weak topics, mixed sessions across
   subjects and timed practice tests. One engine runs a queue of steps: an explanation step (topic text)
   or a question step (multiple choice built by the engine's answer levels, or a free answer graded by
   yourself). Practice gives feedback at once; tests grade at the end and give a school mark. Answers
   update the Leitner boxes and topic statistics in app.js; results update the learning path units. */
(function () {
  "use strict";
  var FB = window.FB, K = FB.kern, L = FB.lern, U = FB.ui, esc = K.esc, app = document.getElementById("app");
  function stand() { return K.stand; }
  var runde = null, uhr = null;

  /* ---------- Building steps ---------- */
  function stufeFuer(fachId) {
    var s = K.stufeFuerWertung(K.spieler(fachId || "alle").r);
    return s.optionen ? s : K.ANTWORTSTUFEN[4];
  }
  function frageSchritt(k, form) {
    // Practice offers options only on request. Tests keep their configured format.
    var options = (form === "abruf" || form === "auto" || form === "mc") && k.kurz && K.spielPool(k._fach).length >= 4 ? K.baueOptionen(k, stufeFuer(k._fach)) : null;
    var mc = form !== "abruf" && options;
    return { art: "frage", karte: k, form: mc ? "mc" : "frei", optionen: options, gewaehlt: null, text: "", note: null, bewertet: false, aufgedeckt: false };
  }
  function erklaerSchritt(t, f) { return { art: "erklaerung", thema: t, fach: f, bewertet: false }; }
  // Interleave: topic explanation, then its questions; topics without text just contribute questions.
  function einheitSchritte(e, f, maxFragen, mitErklaerung) {
    var schritte = [], rest = e.karten.slice(), gesehen = {};
    e.themen.forEach(function (t) {
      if (mitErklaerung && t.erklaerung) schritte.push(erklaerSchritt(t, f));
      K.mische(t.karten).slice(0, maxFragen).forEach(function (k) { if (!gesehen[k.id]) { gesehen[k.id] = 1; schritte.push(frageSchritt(k, "abruf")); } });
    });
    K.mische(rest.filter(function (k) { return !gesehen[k.id]; })).slice(0, maxFragen).forEach(function (k) { schritte.push(frageSchritt(k, "abruf")); });
    return schritte;
  }
  function einheitFinden(key) {
    var f = K.fachVon(String(key).split("~")[0]);
    if (!f) return null;
    var e = L.einheiten(f).filter(function (x) { return x.key === key; })[0];
    return e ? { e: e, f: f } : null;
  }

  /* ---------- Starting sessions ---------- */
  function starteRunde(def) {
    if (!def.schritte.length) { K.melde("Keine passenden Fragen."); return; }
    runde = Object.assign({ i: 0, start: Date.now(), ende: 0, vorbei: false, xp: 0, ergebnis: null }, def);
    if (runde.zeit) { runde.ende = Date.now() + runde.zeit * 1000; clearInterval(uhr); uhr = setInterval(tick, 250); }
    location.hash = "#runde";
    zeige();
  }
  FB.aktion("runde-kurz", function () {
    starteRunde({ art: "kurz", titel: K.txt("kurzrunde", "Kurzrunde"), sofort: true, zurueck: "#start",
      schritte: K.kurzrunde(K.alleKarten()).map(function (k) { return frageSchritt(k, "abruf"); }) });
  });
  FB.aktion("runde-neu", function () {
    var fresh = K.alleKarten().filter(function (k) { return K.status(k) === "neu"; });
    starteRunde({ art: "ueben", titel: "Neue Karten", sofort: true, zurueck: "#start",
      schritte: K.mische(fresh).slice(0, 5).map(function (k) { return frageSchritt(k, "abruf"); }) });
  });
  FB.aktion("runde-einheit", function (el) {
    var x = einheitFinden(el.getAttribute("data-einheit"));
    if (!x) return;
    starteRunde({ art: "ueben", titel: x.e.titel + " – Üben", fachId: x.f.id, einheit: x.e.key, schritte: einheitSchritte(x.e, x.f, 4, true), sofort: true, zurueck: K.adresse("einheit", x.e.key) });
  });
  FB.aktion("runde-pruefen", function (el) {
    var x = einheitFinden(el.getAttribute("data-einheit"));
    if (!x) return;
    starteRunde({ art: "pruefen", titel: x.e.titel + " – Prüfen", fachId: x.f.id, einheit: x.e.key, schritte: K.mische(x.e.karten).slice(0, 10).map(function (k) { return frageSchritt(k, "auto"); }), sofort: false, zurueck: K.adresse("einheit", x.e.key) });
  });
  FB.aktion("runde-thema-karten", function (el) {
    var x = einheitFinden(el.getAttribute("data-einheit"));
    var t = x && x.e.themen[+el.getAttribute("data-nr") - 1];
    if (!t) return;
    starteRunde({ art: "ueben", titel: t.titel + " – Üben", fachId: x.f.id, schritte: K.mische(t.karten).map(function (k) { return frageSchritt(k, "abruf"); }), sofort: true, zurueck: K.adresse("thema", t.key) });
  });
  FB.aktion("runde-thema", function (el) {
    var f = K.fachVon(el.getAttribute("data-fach")), thema = el.getAttribute("data-thema");
    if (!f) return;
    var karten = (f.karten || []).filter(function (k) { return (k.thema || "Ohne Thema") === thema; });
    starteRunde({ art: "schwaechen", titel: thema + " – Schwächen üben", fachId: f.id, schritte: schwaechenSchritte(f, karten), sofort: true, zurueck: K.adresse("schwaechen", f.id) });
  });
  // Weak topics: explanation first when one exists for the topic, then the weakest cards
  function schwaechenSchritte(f, karten) {
    var schritte = [], erkl = null;
    L.einheiten(f).forEach(function (e) { e.themen.forEach(function (t) { if (!erkl && t.erklaerung && t.karten.some(function (k) { return karten.indexOf(k) >= 0; })) erkl = t; }); });
    if (erkl) schritte.push(erklaerSchritt(erkl, f));
    var sortiert = karten.slice().sort(function (a, b) {
      var pa = stand().karten[a.id] || {}, pb = stand().karten[b.id] || {};
      var qa = pa.versuche ? (pa.treffer || 0) / pa.versuche : 0.5, qb = pb.versuche ? (pb.treffer || 0) / pb.versuche : 0.5;
      return qa - qb;
    });
    sortiert.slice(0, 8).forEach(function (k) { schritte.push(frageSchritt(k, "abruf")); });
    return schritte;
  }
  FB.aktion("runde-schwaechen", function (el) {
    var fachId = el.getAttribute("data-fach") || null, gruppen = L.schwacheThemen(fachId).slice(0, 4), schritte = [];
    gruppen.forEach(function (g) { schritte = schritte.concat(schwaechenSchritte(g.fach, g.karten).slice(0, 5)); });
    starteRunde({ art: "schwaechen", titel: "Schwächen üben", fachId: fachId, schritte: schritte, sofort: true, zurueck: "#schwaechen" });
  });
  // Mixed session: cycle through subjects; for each one a topic explanation and three questions
  FB.aktion("runde-mix", function () {
    var schritte = [], faecher = K.mische(FB.faecher.filter(function (f) { return (f.karten || []).length; }));
    faecher.forEach(function (f) {
      var einheiten = L.einheiten(f), mitText = [];
      einheiten.forEach(function (e) { e.themen.forEach(function (t) { if (t.erklaerung) mitText.push(t); }); });
      var t = mitText.length ? mitText[Math.floor(Math.random() * mitText.length)] : null;
      if (t) schritte.push(erklaerSchritt(t, f));
      var pool = t && t.karten.length ? t.karten : f.karten;
      K.mische(pool).slice(0, 3).forEach(function (k) { schritte.push(frageSchritt(k, "abruf")); });
    });
    starteRunde({ art: "mix", titel: "Abwechselnd lernen", fachId: null, schritte: schritte, sofort: true, zurueck: "#lernen" });
  });

  /* ---------- Rendering ---------- */
  function fachVon(sch) { return K.fachVon(sch.art === "erklaerung" ? sch.fach.id : sch.karte._fach) || {}; }
  function kopf(r) {
    var n = r.schritte.length, fragen = r.schritte.filter(function (s) { return s.art === "frage"; }).length;
    var h = '<div class="fortschritt"' + U.fachStyle(fachVon(r.schritte[Math.min(r.i, n - 1)])) + "><span>" + esc(r.titel) + '</span><div class="balken"><i style="width:' + (100 * r.i / n).toFixed(1) + '%"></i></div><span>' + Math.min(r.i + 1, n) + " / " + n + "</span></div>";
    if (r.zeit) h += '<div class="test-uhr' + (restSek() < 60 ? " knapp" : "") + '" id="test-uhr"><span>⏱</span><div class="balken"><i id="uhrbalken" style="background:var(--akzent);width:' + (100 * restSek() / r.zeit) + '%"></i></div><b id="uhr">' + zeitText(restSek()) + "</b><span class=\"hinweis klein\">" + fragen + " Fragen</span></div>";
    return h;
  }
  function restSek() { return runde && runde.ende ? Math.max(0, Math.round((runde.ende - Date.now()) / 1000)) : 0; }
  function zeitText(s) { return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function tick() {
    if (!runde || runde.vorbei || !runde.zeit) { clearInterval(uhr); return; }
    if (K.seite() !== "runde") return;
    var el = document.getElementById("uhr"), b = document.getElementById("uhrbalken"), box = document.getElementById("test-uhr");
    if (el) el.textContent = zeitText(restSek());
    if (b) b.style.width = (100 * restSek() / runde.zeit) + "%";
    if (box) box.classList.toggle("knapp", restSek() < 60);
    if (restSek() <= 0) { K.melde("Zeit ist um – der Test wird abgegeben."); abschliessen(); }
  }
  function zeige() {
    var r = runde;
    if (!r) { location.hash = "#lernen"; return; }
    if (r.vorbei) { zeigeErgebnis(); return; }
    if (r.i >= r.schritte.length) { if (r.sofort) abschliessen(); else zeigeAbgabe(); return; }
    var sch = r.schritte[r.i], f = fachVon(sch), h = '<div class="abfrage">' + kopf(r);
    if (sch.art === "erklaerung") {
      h += '<div class="karte"' + U.fachStyle(f) + '><div class="meta"><span class="marker fach">' + esc(f.name) + '</span><span class="marker">Erklärung</span>' + (sch.thema.stunde ? '<span class="marker">' + esc(U.datumText(sch.thema.stunde.datum)) + "</span>" : "") + "</div>" +
        "<h2 style=\"margin-top:0\">" + esc(sch.thema.titel) + "</h2>" + K.md(sch.thema.erklaerung) + (sch.thema.beispiel ? '<div class="antwort"><div class="antwort-titel">Beispiel</div>' + K.md(sch.thema.beispiel) + "</div>" : "") + "</div>" +
        '<div class="knopfreihe"><button class="knopf primaer" data-aktion="runde-weiter">Verstanden, weiter <kbd>Enter</kbd></button><button class="knopf" data-aktion="runde-abbrechen">Beenden</button></div>' +
        (sch.thema.stunde ? '<div class="tastenhinweis"><a href="' + esc(K.adresse("thema", sch.thema.key)) + '">Thema in Ruhe nachlesen</a></div>' : "") + "</div>";
      app.innerHTML = h; return;
    }
    var k = sch.karte, assisted = r.sofort && sch.form === "mc";
    h += '<div class="karte"' + U.fachStyle(f) + ">" + K.kartenKopf(k, sch.form === "frei" ? '<span class="marker">freie Antwort</span>' : assisted ? '<span class="marker">Auswahlhilfe</span>' : "") + '<p class="frage">' + esc(k.frage) + "</p>";
    if (sch.form === "mc") {
      if (assisted && sch.text.trim()) h += '<p class="hinweis">Dein Versuch: ' + esc(sch.text) + '</p>';
      h += K.optionenHtml(sch.optionen, r.sofort && sch.bewertet, sch.gewaehlt);
      if (!r.sofort && sch.gewaehlt != null) h += '<p class="hinweis klein">Antwort ' + (sch.gewaehlt + 1) + " gewählt – im Test gibt es die Auflösung am Ende.</p>";
    } else if (!sch.aufgedeckt || sch.text.trim()) {
      if (r.sofort) h += '<label for="eigene">' + (sch.aufgedeckt ? "Deine Antwort" : esc(K.txt("abrufHinweis", "Schreib deine Antwort auf oder sag sie dir vollständig vor."))) + '</label>';
      h += '<textarea class="eigene" id="eigene" placeholder="' + (r.sofort ? "Deine Antwort aus dem Gedächtnis" : "Deine Antwort – wird am Ende mit der Musterantwort verglichen") + '"></textarea>';
    }
    if (r.sofort && sch.bewertet) {
      var feedback = sch.note === 2 ? "Selbsteinschätzung: Gewusst. +" + K.XP.gewusst + " XP" :
        sch.note === 1 ? (assisted ? "Mit Hilfe richtig: teilweise gewusst. " : "Selbsteinschätzung: Teilweise. ") + "+" + K.XP.teilweise + " XP" :
        (assisted ? "Nicht richtig." : "Nicht gewusst.") + " Vergleiche mit der Musterantwort." + (sch.wiederholung || r.art === "kurz" ? "" : " Die Frage kommt in dieser Runde noch einmal.");
      h += '<div role="status" class="rueckmeldung ' + (sch.note === 2 ? "plus" : sch.note === 1 ? "" : "minus") + '">' + feedback + "</div>";
    }
    if (r.sofort && (sch.aufgedeckt || sch.bewertet)) h += K.musterantwort(k);
    if (r.sofort && sch.form === "frei" && sch.aufgedeckt && !sch.bewertet) {
      h += '<p class="hinweis">Vergleiche selbst: Hast du alle wichtigen Punkte ohne Hilfe genannt?</p>';
      h += '<div class="bewertung"><button class="knopf k-nein" data-aktion="runde-note" data-note="0">Nicht gewusst<kbd>1</kbd></button><button class="knopf k-teils" data-aktion="runde-note" data-note="1">Teilweise<kbd>2</kbd></button><button class="knopf k-ja" data-aktion="runde-note" data-note="2">Gewusst<kbd>3</kbd></button></div>';
    }
    h += "</div>";
    h += '<div class="knopfreihe">';
    if (r.sofort) {
      if (sch.bewertet) h += '<button class="knopf primaer" data-aktion="runde-weiter">Weiter <kbd>Enter</kbd></button>';
      else if (sch.form === "frei" && !sch.aufgedeckt) {
        h += '<button class="knopf primaer" data-aktion="runde-aufdecken"' + (sch.text.trim() ? "" : " disabled") + '>Vergleichen <kbd>Enter</kbd></button>' +
          '<button class="knopf" data-aktion="runde-muendlich">Im Kopf beantwortet</button>' +
          '<button class="knopf" data-aktion="runde-weissnicht">Weiß ich nicht</button>';
        if (sch.optionen && sch.optionen.length > 1) h += '<button class="knopf" data-aktion="runde-hilfe">Auswahlhilfe · richtig zählt als teilweise (+' + K.XP.teilweise + ' XP)</button>';
      }
    } else {
      if (r.i > 0) h += '<button class="knopf" data-aktion="runde-zurueck">← Zurück</button>';
      h += '<button class="knopf primaer" data-aktion="runde-weiter">' + (r.i + 1 >= r.schritte.length ? "Zur Abgabe" : "Weiter") + " <kbd>Enter</kbd></button>";
    }
    h += '<button class="knopf" data-aktion="runde-abbrechen">' + (r.sofort ? "Beenden" : "Test abbrechen") + "</button></div>";
    if (!r.sofort) h += '<div class="test-nav">' + r.schritte.map(function (s, i) { return '<button type="button" data-aktion="runde-spring" data-i="' + i + '"' + (i === r.i ? ' aria-current="true"' : "") + (s.gewaehlt != null || s.text ? ' class="beantwortet"' : "") + ">" + (i + 1) + "</button>"; }).join("") + "</div>";
    if (!r.sofort || (!sch.aufgedeckt && sch.form === "mc")) h += '<div class="tastenhinweis">' + (sch.form === "mc" ? "Tasten <kbd>1</kbd>–<kbd>" + sch.optionen.length + "</kbd> wählen eine Antwort." : "Antwort tippen, dann <kbd>Enter</kbd> außerhalb des Feldes.") + "</div>";
    h += "</div>";
    app.innerHTML = h;
    var ta = document.getElementById("eigene");
    if (ta) {
      ta.value = sch.text;
      ta.readOnly = sch.aufgedeckt;
      var compare = app.querySelector('[data-aktion="runde-aufdecken"]');
      ta.oninput = function () {
        sch.text = ta.value;
        if (compare) compare.disabled = !sch.text.trim();
      };
      if (!r.sofort) ta.focus();
    }
  }

  /* ---------- Answering ---------- */
  // Only the Home review has a dated prior attempt, no explanation and one pass.
  // Persist the counters together with the existing card update, never the draft.
  function recordReview(sch, note) {
    var s = stand(), today = K.heuteIso(), rows = s.kurzrunden || (s.kurzrunden = []);
    var row = rows.find(function (item) { return item.tag === today; });
    if (!row) {
      row = { tag: today, frei: 0, teilweise: 0, hilfe: 0, nicht: 0 };
      rows.unshift(row);
      if (rows.length > 7) rows.pop();
    }
    if (!note) row.nicht++;
    else if (sch.form === "mc") row.hilfe++;
    else if (note === 1) row.teilweise++;
    else row.frei++;
  }
  function werte(sch, note) {
    var r = runde, k = sch.karte;
    if (sch.bewertet || (r.vorbei && r.sofort)) return;
    if (r.art === "kurz" && K.kurzrunde([k]).length) recordReview(sch, note);
    sch.note = note; sch.bewertet = true; sch.aufgedeckt = true;
    // A correct assisted attempt is partial recall, not a scored test choice.
    if (!r.sofort && sch.form === "mc") K.mcBewertung(k, note === 2, stufeFuer(k._fach));
    else { K.registriere(); K.zaehleAntwort(k, note === 2); K.lernbewertung(k, note); K.xpGeben(note === 2 ? K.XP.gewusst : note === 1 ? K.XP.teilweise : 0); }
    r.xp += !r.sofort && sch.form === "mc" ? (note === 2 ? K.XP.mc : 0) : (note === 2 ? K.XP.gewusst : note === 1 ? K.XP.teilweise : 0);
    // Practice: a wrong answer comes back a few steps later, once
    if (r.sofort && r.art !== "kurz" && note === 0 && !sch.wiederholung) {
      var neu = frageSchritt(k, "abruf"); neu.wiederholung = true;
      r.schritte.splice(Math.min(r.schritte.length, r.i + 4), 0, neu);
    }
  }
  function waehle(i) {
    var r = runde, sch = r && r.schritte[r.i];
    if (!sch || sch.art !== "frage" || sch.form !== "mc" || !sch.optionen[i]) return;
    if (r.sofort) { if (sch.bewertet) return; sch.gewaehlt = i; werte(sch, sch.optionen[i].richtig ? 1 : 0); zeige(); }
    else { sch.gewaehlt = i; r.i++; zeige(); }
  }
  function weiter() {
    var r = runde, sch = r && r.schritte[r.i];
    if (!r) return;
    if (r.i >= r.schritte.length) { zeige(); return; }
    if (sch.art === "erklaerung") { sch.bewertet = true; r.i++; zeige(); return; }
    if (r.sofort) {
      if (sch.bewertet) { r.i++; zeige(); }
      else if (sch.form === "frei" && !sch.aufgedeckt && sch.text.trim()) { sch.aufgedeckt = true; zeige(); }
      return;
    }
    r.i++; zeige();
  }
  FB.aktion("runde-weiter", weiter);
  FB.aktion("runde-aufdecken", weiter);
  function recallAction(action) {
    var sch = runde && runde.sofort && !runde.vorbei && runde.schritte[runde.i];
    if (!sch || sch.form !== "frei" || sch.aufgedeckt) return;
    if (action === "help" && sch.optionen && sch.optionen.length > 1) sch.form = "mc";
    else if (action === "oral") sch.aufgedeckt = true;
    else if (action === "unknown") werte(sch, 0);
    zeige();
  }
  FB.aktion("runde-hilfe", function () { recallAction("help"); });
  FB.aktion("runde-muendlich", function () { recallAction("oral"); });
  FB.aktion("runde-weissnicht", function () { recallAction("unknown"); });
  FB.aktion("runde-note", function (el) { var sch = runde && runde.schritte[runde.i]; if (sch && sch.aufgedeckt && !sch.bewertet) { werte(sch, +el.getAttribute("data-note")); zeige(); } });
  FB.aktion("runde-zurueck", function () { if (runde && runde.i > 0) { runde.i--; zeige(); } });
  FB.aktion("runde-spring", function (el) { if (runde && !runde.sofort) { runde.i = +el.getAttribute("data-i"); zeige(); } });
  FB.aktion("runde-abbrechen", function () {
    var r = runde;
    if (!r) return;
    if (r.sofort && r.schritte.some(function (s) { return s.bewertet && s.art === "frage"; })) { abschliessen(); return; }
    clearInterval(uhr); runde = null;
    location.hash = r.zurueck || "#lernen";
  });

  /* ---------- Test hand-in: grade free answers, then result ---------- */
  function zeigeAbgabe() {
    var r = runde, offen = r.schritte.filter(function (s) { return s.art === "frage" && s.form === "frei" && !s.bewertet; });
    var h = '<div class="abfrage">' + kopf(r) + "<h1>Abgabe</h1>";
    if (offen.length) {
      h += '<p class="unter">Vergleiche deine freien Antworten mit der Musterantwort und bewerte ehrlich. Auswahlantworten werden automatisch ausgewertet.</p>';
      offen.slice(0, 1).forEach(function (sch) {
        var f = K.fachVon(sch.karte._fach) || {};
        h += '<div class="karte"' + U.fachStyle(f) + ">" + K.kartenKopf(sch.karte) + '<p class="frage">' + esc(sch.karte.frage) + '</p><div class="antwort"><div class="antwort-titel">Deine Antwort</div><p>' + (sch.text ? esc(sch.text) : "<i>keine Antwort</i>") + "</p></div>" + K.musterantwort(sch.karte) +
          '<div class="bewertung"><button class="knopf k-nein" data-aktion="test-note" data-note="0">Nicht gewusst<kbd>1</kbd></button><button class="knopf k-teils" data-aktion="test-note" data-note="1">Teilweise<kbd>2</kbd></button><button class="knopf k-ja" data-aktion="test-note" data-note="2">Gewusst<kbd>3</kbd></button></div></div>';
      });
      h += '<p class="hinweis klein">' + offen.length + " freie " + (offen.length === 1 ? "Antwort" : "Antworten") + " noch zu bewerten.</p>";
    } else {
      var unbeantwortet = r.schritte.filter(function (s) { return s.art === "frage" && s.form === "mc" && s.gewaehlt == null; }).length;
      h += '<p class="unter">' + (unbeantwortet ? unbeantwortet + " Fragen sind ohne Antwort – sie zählen als falsch. " : "Alle Fragen beantwortet. ") + "Jetzt abgeben?</p>" +
        '<div class="knopfreihe"><button class="knopf primaer" data-aktion="test-abgeben">Abgeben und Note sehen</button><button class="knopf" data-aktion="runde-spring" data-i="0">Noch einmal durchsehen</button></div>';
    }
    app.innerHTML = h + "</div>";
  }
  FB.aktion("test-note", function (el) {
    var sch = runde && runde.schritte.filter(function (s) { return s.art === "frage" && s.form === "frei" && !s.bewertet; })[0];
    if (!sch) return;
    sch.note = +el.getAttribute("data-note"); sch.bewertet = true;
    zeigeAbgabe();
  });
  FB.aktion("test-abgeben", abschliessen);
  function abschliessen() {
    var r = runde;
    if (!r || r.vorbei) return;
    clearInterval(uhr);
    r.vorbei = true;
    var fragen = r.schritte.filter(function (s) { return s.art === "frage"; }), richtig = 0, teils = 0, falsch = 0;
    fragen.forEach(function (s) {
      if (!r.sofort) {
        if (s.form === "mc") { var ok = s.gewaehlt != null && s.optionen[s.gewaehlt].richtig; s.note = ok ? 2 : 0; if (s.gewaehlt != null) werte(s, s.note); else { s.bewertet = true; K.zaehleAntwort(s.karte, false); K.lernbewertung(s.karte, 0); } }
        else { if (!s.bewertet) s.note = 0; s.bewertet = true; K.registriere(); K.zaehleAntwort(s.karte, s.note === 2); K.lernbewertung(s.karte, s.note); r.xp += s.note === 2 ? K.XP.gewusst : s.note === 1 ? K.XP.teilweise : 0; K.xpGeben(s.note === 2 ? K.XP.gewusst : s.note === 1 ? K.XP.teilweise : 0); }
      }
      if (!s.bewertet) return;
      if (s.note === 2) richtig++; else if (s.note === 1) teils++; else falsch++;
    });
    var beantwortet = richtig + teils + falsch, quote = fragen.length ? Math.round(100 * (richtig + 0.5 * teils) / fragen.length) : 0;
    var bonus = 0, s = stand();
    if (r.einheit) {
      var e = s.einheiten[r.einheit] || (s.einheiten[r.einheit] = {});
      if (r.art === "ueben" && beantwortet >= Math.min(3, fragen.length)) { if (quote > (e.geuebt || 0)) e.geuebt = quote; if (quote >= 60 && !e.bonus) { e.bonus = 1; bonus += K.XP.einheit; } }
      if (r.art === "pruefen") { var sterne = quote >= 90 ? 3 : quote >= 70 ? 2 : quote >= 50 ? 1 : 0; if (sterne > (e.geprueft || 0)) { e.geprueft = sterne; bonus += K.XP.einheit; } if (quote > (e.geuebt || 0)) e.geuebt = quote; }
    }
    if (r.art === "probetest") {
      bonus += K.XP.test;
      s.tests.unshift({ datum: new Date().toISOString(), titel: r.titel, fachId: r.fachId, fragen: fragen.length, richtig: richtig, teilweise: teils, quote: quote, note: schulnote(quote), dauer: Math.round((Date.now() - r.start) / 1000) });
      s.tests = s.tests.slice(0, 50);
    }
    if (bonus) { r.xp += bonus; K.xpGeben(bonus); }
    K.protokolliere({ titel: r.titel, modus: r.art, anzahl: beantwortet, gewusst: richtig, teilweise: teils, nicht: falsch });
    r.ergebnis = { richtig: richtig, teils: teils, falsch: falsch, quote: quote, fragen: fragen, bonus: bonus };
    K.speichere();
    zeigeErgebnis();
  }
  function schulnote(q) { return q >= 90 ? 1 : q >= 78 ? 2 : q >= 64 ? 3 : q >= 50 ? 4 : 5; }
  function needsReview(s) { return s.note != null && s.note < 2; }
  function zeigeErgebnis() {
    var r = runde, e = r.ergebnis, f = r.fachId ? K.fachVon(r.fachId) : null, minuten = Math.max(1, Math.round((Date.now() - r.start) / 60000));
    var lob = e.quote >= 90 ? "Hervorragend – das sitzt." : e.quote >= 70 ? "Gut gemacht!" : e.quote >= 50 ? "Solide Basis, die Fehler lohnen einen zweiten Blick." : "Noch wackelig – lies die Erklärungen und übe die Fragen noch einmal.";
    var count = e.fragen.length, summary = count + (count === 1 ? " Frage" : " Fragen");
    if (r.art === "kurz") {
      var rated = e.richtig + e.teils + e.falsch;
      if (rated < count) summary = rated + " von " + summary + " bewertet";
    }
    var h = '<div class="abfrage"><div class="ergebnis-karte box"' + (f ? U.fachStyle(f) : "") + "><h1>" + esc(r.titel) + "</h1><p class=\"unter\">" + summary + " · ca. " + minuten + " min</p>";
    if (r.art === "probetest") h += '<div class="schulnote n' + schulnote(e.quote) + '">' + schulnote(e.quote) + "</div><p class=\"hinweis\">Note nach österreichischem Schlüssel (1 ab 90 %, 2 ab 78 %, 3 ab 64 %, 4 ab 50 %)</p>";
    else if (r.art === "pruefen") h += '<div class="schema-ergebnis" style="justify-content:center">' + K.sterneHtml(e.quote >= 90 ? 3 : e.quote >= 70 ? 2 : e.quote >= 50 ? 1 : 0) + "</div>";
    if (r.art === "kurz") {
      var graded = e.fragen.filter(function (s) { return s.bewertet; });
      var assisted = graded.filter(function (s) { return s.form === "mc" && s.note === 1; }).length;
      h += '<h2>' + e.richtig + " von " + graded.length + " ohne Hilfe gewusst</h2><p>Deine Einschätzung · " +
        (e.teils - assisted) + " teilweise · " + assisted + " mit Auswahlhilfe richtig · " + e.falsch +
        ' nicht gewusst</p><span class="xp-gewinn">+' + r.xp + " XP</span></div>";
    } else {
      h += '<div class="note">' + e.quote + " %</div><p>" + esc(lob) + '</p><span class="xp-gewinn">+' + r.xp + " XP" + (e.bonus ? " (davon " + e.bonus + " Bonus)" : "") + "</span></div>";
      h += '<div class="ergebnis-zahlen"><div><b style="color:var(--gut)">' + e.richtig + "</b>richtig</div><div><b style=\"color:var(--mittel)\">" + e.teils + "</b>teilweise</div><div><b style=\"color:var(--schlecht)\">" + e.falsch + "</b>falsch</div></div>";
    }
    var fehler = e.fragen.filter(needsReview), gesehen = {}, einzig = [];
    fehler.forEach(function (s) { if (!gesehen[s.karte.id]) { gesehen[s.karte.id] = 1; einzig.push(s); } });
    if (einzig.length) {
      h += '<h2>Noch einmal anschauen</h2><div class="liste">' + einzig.map(function (s) {
        var review = "";
        if (s.form === "mc" && s.gewaehlt != null) {
          review = s.note === 1 ? '<p class="hinweis">Mit Auswahlhilfe richtig: ' + esc(s.optionen[s.gewaehlt].text) + "</p>" :
            '<p class="falsch-gewaehlt">Deine Wahl: ' + esc(s.optionen[s.gewaehlt].text) + '</p><p class="richtig-waere">Richtig: ' + esc(K.kurzVon(s.karte)) + "</p>";
        } else if (s.text) review = '<p class="falsch-gewaehlt">Deine Antwort: ' + esc(s.text) + "</p>";
        return '<details><summary><span class="status s-' + K.status(s.karte) + '"></span><span>' + esc(s.karte.frage) + "</span></summary>" + review + K.md(s.karte.antwort) + "</details>";
      }).join("") + "</div>";
    }
    h += '<div class="knopfreihe">' + (einzig.length ? '<button class="knopf primaer" data-aktion="runde-fehler">' + (r.sofort ? "Noch einmal selbst versuchen" : "Fehler gleich wiederholen") + '</button>' : "") +
      (r.einheit ? '<a class="knopf" href="' + esc(K.adresse("einheit", r.einheit)) + '">Zur Einheit</a>' : "") +
      (r.art === "probetest" ? '<a class="knopf" href="#tests">Zu den Tests</a>' : "") +
      (f ? '<a class="knopf" href="' + esc(K.adresse("fach", f.id)) + '">Zum Fach</a>' : "") + '<a class="knopf" href="#start">Home</a></div></div>';
    app.innerHTML = h;
  }
  FB.aktion("runde-fehler", function () {
    var r = runde, karten = [], gesehen = {};
    r.ergebnis.fragen.forEach(function (s) { if (needsReview(s) && !gesehen[s.karte.id]) { gesehen[s.karte.id] = 1; karten.push(s.karte); } });
    starteRunde({ art: "ueben", titel: r.titel + " – Fehler", fachId: r.fachId, schritte: K.mische(karten).map(function (k) { return frageSchritt(k, "abruf"); }), sofort: true, zurueck: r.zurueck });
  });
  FB.seite("runde", zeige);
  FB.option("runde", waehle);
  FB.taste("runde", function (ev, ziffer, weiterTaste) {
    var r = runde, sch = r && !r.vorbei && r.schritte[r.i];
    if (!r) return false;
    if (r.sofort && weiterTaste && ev.target.closest("button, a")) return false;
    if (r.vorbei) { if (ev.key === "Enter" && r.ergebnis && r.ergebnis.fragen.some(needsReview)) { FB.aktionen["runde-fehler"](); return true; } return false; }
    if (!sch) { if (ziffer >= 0 && ziffer <= 2 && !r.sofort) { var b = document.querySelector('[data-aktion="test-note"][data-note="' + ziffer + '"]'); if (b) { b.click(); return true; } } return false; }
    if (sch.art === "frage" && sch.form === "mc" && ziffer >= 0 && !(r.sofort && sch.bewertet)) { waehle(ziffer); return true; }
    if (sch.art === "frage" && sch.form === "frei" && r.sofort && sch.aufgedeckt && !sch.bewertet && ziffer >= 0 && ziffer <= 2) { werte(sch, ziffer); zeige(); return true; }
    if (weiterTaste && !(sch.art === "frage" && sch.form === "mc" && !r.sofort && sch.gewaehlt == null)) { weiter(); return true; }
    return false;
  });

  /* ---------- Weak topics page ---------- */
  FB.seite("schwaechen", function (fachId) {
    var f = fachId ? K.fachVon(fachId) : null, gruppen = L.schwacheThemen(f ? f.id : null);
    var h = (f ? U.breadcrumb([[f.name, K.adresse("fach", f.id)], ["Schwächen"]]) : "") + "<h1>🎯 Schwächen" + (f ? " in " + esc(f.name) : "") + '</h1><p class="unter">Themen mit einer Trefferquote unter 70 % oder Karten in der untersten Box. Jede Antwort in Training, Serie, Sprint, Karteikarten und Runden zählt mit.</p>';
    if (!f) h += '<div class="chips">' + [["", "Alle Fächer"]].concat(FB.faecher.map(function (x) { return [x.id, x.name, x.farbe]; })).map(function (x) { return '<a class="chip' + (x[2] ? " fach" : "") + '" style="--fachfarbe:' + esc(x[2] || "") + '" href="' + (x[0] ? esc(K.adresse("schwaechen", x[0])) : "#schwaechen") + '" aria-pressed="' + (!x[0]) + '">' + (x[2] ? '<span class="punkt"></span>' : "") + esc(x[1]) + "</a>"; }).join("") + "</div>";
    if (!gruppen.length) h += '<p class="hinweis karte-hinweis">Keine Schwächen gefunden' + (K.alleKarten().some(function (k) { return (stand().karten[k.id] || {}).versuche; }) ? " – stark!" : " – beantworte zuerst ein paar Fragen, dann zeigt sich, wo es hakt.") + "</p>";
    else {
      h += '<div class="knopfreihe"><button class="knopf primaer" data-aktion="runde-schwaechen"' + (f ? ' data-fach="' + esc(f.id) + '"' : "") + ">Schwächen üben (bis zu 4 Themen)</button></div>";
      h += '<div class="schwach-liste">' + gruppen.map(function (g) {
        return '<div class="schwach-item"' + U.fachStyle(g.fach) + '><div class="quote">' + (g.quote == null ? "–" : g.quote + " %") + '</div><div class="text"><b>' + esc(g.fach.name) + ": " + esc(g.thema) + "</b><span>" + g.karten.length + " Fragen · " + g.versuche + " Antworten · " + g.schwach + " schwach</span></div><button class=\"knopf klein\" data-aktion=\"runde-thema\" data-fach=\"" + esc(g.fach.id) + '" data-thema="' + esc(g.thema) + '">Üben</button></div>';
      }).join("") + "</div>";
    }
    app.innerHTML = h;
  });

  /* ---------- Practice tests ---------- */
  var testWahl = { fach: "", themen: [], anzahl: 10, minuten: 15, form: "auto" };
  FB.seite("tests", function (fachId) {
    if (fachId && K.fachVon(fachId)) { testWahl.fach = fachId; testWahl.themen = []; }
    var f = testWahl.fach ? K.fachVon(testWahl.fach) : null, pool = f ? (f.karten || []) : K.alleKarten();
    if (f && testWahl.themen.length) pool = pool.filter(function (k) { return testWahl.themen.indexOf(k.thema) >= 0; });
    var h = (FB.vocabLink ? FB.vocabLink(f) : "") + "<h1>📝 Probetests</h1><p class=\"unter\">Wie ein Test in der Schule: Fragen auf Zeit, keine Hilfe, Bewertung und Note am Ende.</p>";
    if (FB.planLink) h += FB.planLink(f);
    h += '<section class="box" id="test-setup"><h3>Neuer Test</h3><p>Fach</p><div class="chips">' + [["", "Alle Fächer"]].concat(FB.faecher.filter(function (x) { return (x.karten || []).length; }).map(function (x) { return [x.id, x.name, x.farbe]; })).map(function (x) {
      return '<button class="chip' + (x[2] ? " fach" : "") + '" style="--fachfarbe:' + esc(x[2] || "") + '" data-aktion="test-fach" data-fach="' + esc(x[0]) + '" aria-pressed="' + (testWahl.fach === x[0]) + '">' + (x[2] ? '<span class="punkt"></span>' : "") + esc(x[1]) + "</button>";
    }).join("") + "</div>";
    if (f) h += "<p>Themen (leer = alle)</p><div class=\"chips\">" + K.themenVon(f).map(function (t) { return '<button class="chip" data-aktion="test-thema" data-thema="' + esc(t) + '" aria-pressed="' + (testWahl.themen.indexOf(t) >= 0) + '">' + esc(t) + "</button>"; }).join("") + "</div>";
    h += "<p>Fragen</p><div class=\"chips\">" + [5, 10, 15, 20, 30].map(function (n) { return '<button class="chip" data-aktion="test-anzahl" data-n="' + n + '" aria-pressed="' + (testWahl.anzahl === n) + '"' + (pool.length < n ? " disabled" : "") + ">" + n + "</button>"; }).join("") + "</div>";
    h += "<p>Zeit</p><div class=\"chips\">" + [5, 10, 15, 20, 30, 45].map(function (n) { return '<button class="chip" data-aktion="test-zeit" data-n="' + n + '" aria-pressed="' + (testWahl.minuten === n) + '">' + n + " min</button>"; }).join("") + "</div>";
    h += "<p>Antwortform</p><div class=\"chips\">" + [["auto", "Auswahl, wo möglich"], ["mc", "nur Auswahl"], ["frei", "nur frei (wie Schularbeit)"]].map(function (x) { return '<button class="chip" data-aktion="test-form" data-form="' + x[0] + '" aria-pressed="' + (testWahl.form === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div>";
    h += '<p class="hinweis klein">' + pool.length + " Fragen im Pool. Freie Antworten bewertest du am Ende selbst anhand der Musterantwort.</p>" +
      '<div class="knopfreihe"><button class="knopf primaer" data-aktion="probetest-start"' + (pool.length < 3 ? " disabled" : "") + ">Test starten</button></div></section>";
    var tests = stand().tests;
    h += "<h2>Bisherige Tests</h2>";
    if (!tests.length) h += '<p class="hinweis">Noch keiner – der erste zeigt dir, wo du stehst.</p>';
    else h += '<table class="verlauf"><tr><th>Datum</th><th>Test</th><th>Fragen</th><th>Ergebnis</th><th>Note</th></tr>' + tests.slice(0, 25).map(function (t) {
      return "<tr><td>" + esc(new Date(t.datum).toLocaleString("de-AT", { dateStyle: "short", timeStyle: "short" })) + "</td><td>" + esc(t.titel) + "</td><td>" + t.fragen + "</td><td>" + t.quote + " %</td><td><b>" + t.note + "</b></td></tr>";
    }).join("") + "</table>";
    app.innerHTML = h;
  });
  FB.aktion("test-fach", function (el) { testWahl.fach = el.getAttribute("data-fach"); testWahl.themen = []; FB.seiten.tests(); });
  FB.aktion("test-thema", function (el) { var t = el.getAttribute("data-thema"), i = testWahl.themen.indexOf(t); if (i >= 0) testWahl.themen.splice(i, 1); else testWahl.themen.push(t); FB.seiten.tests(); });
  FB.aktion("test-anzahl", function (el) { testWahl.anzahl = +el.getAttribute("data-n"); FB.seiten.tests(); });
  FB.aktion("test-zeit", function (el) { testWahl.minuten = +el.getAttribute("data-n"); FB.seiten.tests(); });
  FB.aktion("test-form", function (el) { testWahl.form = el.getAttribute("data-form"); FB.seiten.tests(); });
  FB.aktion("probetest-start", function () {
    var f = testWahl.fach ? K.fachVon(testWahl.fach) : null, pool = f ? (f.karten || []) : K.alleKarten();
    if (f && testWahl.themen.length) pool = pool.filter(function (k) { return testWahl.themen.indexOf(k.thema) >= 0; });
    var karten = K.mische(pool).slice(0, testWahl.anzahl);
    starteRunde({ art: "probetest", titel: "Probetest " + (f ? f.name : "alle Fächer") + (testWahl.themen.length ? " – " + testWahl.themen.join(", ") : ""), fachId: f ? f.id : null,
      schritte: karten.map(function (k) { return frageSchritt(k, testWahl.form); }), sofort: false, zeit: testWahl.minuten * 60, zurueck: "#tests" });
  });
})();
