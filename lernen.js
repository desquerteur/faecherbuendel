/* Fächerbündel – screens: home, subjects, lesson material (Stoff), learning path, learning hub.
   Uses the engine in app.js (FB.kern) and the lesson material served by the local server
   (/api/stoff: subjects → lessons by date → topics with explanation, example and related cards).
   Without the local server (index.html opened as a file) the quiz still works; material,
   learning path units and the Obsidian reader then show a hint. */
(function () {
  "use strict";
  var FB = window.FB, K = FB.kern, esc = K.esc, app = document.getElementById("app");
  function stand() { return K.stand; }

  /* ---------- Local server: token, state, lesson material ---------- */
  var lokal = FB.lokal = { aktiv: /^https?:$/.test(location.protocol), token: "", state: null, stoff: null, fehler: "" };
  lokal.bereit = lokal.aktiv ? fetch("/api/state").then(function (r) { if (!r.ok) throw new Error("state"); return r.json(); }).then(function (st) {
    lokal.state = st; lokal.token = st.token;
    return Promise.all(["/api/stoff", "/api/plans"].map(function (url) {
      return fetch(url, {headers: {"X-FB-Token": st.token}}).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; });
    })).then(function (results) {
      lokal.plans = results[1].plans;
      return results[0].faecher ? results[0] : {faecher: []};
    });
  }).then(function (stoff) {
    lokal.stoff = stoff;
    if (FB.geladen) K.route();
  }).catch(function () { lokal.fehler = "Der lokale Server antwortet nicht."; lokal.stoff = { faecher: [] }; }) : Promise.resolve(null);
  lokal.api = function (pfad, optionen) {
    optionen = optionen || {};
    optionen.headers = Object.assign({ "X-FB-Token": lokal.token }, optionen.headers || {});
    return fetch(pfad, optionen).then(function (r) {
      if (!r.ok) return r.json().then(function (e) { throw new Error(e.error || "Anfrage fehlgeschlagen."); }, function () { throw new Error("Anfrage fehlgeschlagen."); });
      return r;
    });
  };
  lokal.rawUrl = function (pfad) { return "/api/vault/raw?path=" + encodeURIComponent(pfad) + "&t=" + encodeURIComponent(lokal.token); };

  /* ---------- Lesson material and units ---------- */
  function stoffFach(fachId) {
    var s = lokal.stoff;
    if (!s) return null;
    return s.faecher.filter(function (x) { return x.id === fachId; })[0] || null;
  }
  function kartenVon(f, ids) {
    var map = {};
    (f.karten || []).forEach(function (k) { map[k.id] = k; });
    return (ids || []).map(function (id) { return map[id]; }).filter(Boolean);
  }
  // A unit is one lesson (date): its topics (explanations) and its questions.
  function einheiten(f) {
    var sf = stoffFach(f.id), nachDatum = {}, out = [];
    (f.karten || []).forEach(function (k) { var d = k.datum || "ohne"; (nachDatum[d] = nachDatum[d] || []).push(k); });
    var stunden = sf ? sf.stunden.slice() : [];
    var gesehen = {};
    stunden.sort(function (a, b) { return a.datum < b.datum ? -1 : 1; }).forEach(function (st) {
      gesehen[st.datum] = true;
      var karten = nachDatum[st.datum] || [];
      var themen = st.themen.map(function (t) {
        var ks = kartenVon(f, t.karten);
        if (!ks.length) ks = karten.filter(function (k) { return k.thema === t.titel; });
        return { nr: t.nr, titel: t.titel, erklaerung: t.erklaerung, beispiel: t.beispiel, karten: ks, key: f.id + "~" + st.ordner + "~" + t.nr, fachId: f.id, stunde: st };
      });
      out.push({ key: f.id + "~" + st.datum, fachId: f.id, datum: st.datum, titel: st.titel, stunde: st, themen: themen, karten: karten });
    });
    Object.keys(nachDatum).sort().forEach(function (d) {
      if (gesehen[d]) return;
      var karten = nachDatum[d], themenNamen = [];
      karten.forEach(function (k) { if (k.thema && themenNamen.indexOf(k.thema) < 0) themenNamen.push(k.thema); });
      var themen = themenNamen.map(function (name, i) {
        var ks = karten.filter(function (k) { return k.thema === name; });
        return { nr: i + 1, titel: name, erklaerung: "", beispiel: "", karten: ks, key: f.id + "~" + d + "~" + (i + 1), fachId: f.id, stunde: null };
      });
      out.push({ key: f.id + "~" + d, fachId: f.id, datum: d === "ohne" ? "" : d, titel: themenNamen.slice(0, 3).join(", ") || "Fragen", stunde: null, themen: themen, karten: karten });
    });
    return out;
  }
  function einheitStand(key) { return stand().einheiten[key] || {}; }
  // Unit status along the path: fertig (checked), aktuell (next one to do), offen, gesperrt (previous unit not practised yet)
  function einheitStatus(liste, i) {
    var e = einheitStand(liste[i].key);
    if (e.geprueft > 0 || e.geuebt >= 80) return "fertig";
    var vorher = i === 0 ? null : einheitStand(liste[i - 1].key);
    var frei = i === 0 || (vorher && (vorher.geuebt >= 60 || vorher.geprueft > 0));
    if (!frei) return "gesperrt";
    for (var j = 0; j < i; j++) { var ej = einheitStand(liste[j].key); if (!(ej.geprueft > 0 || ej.geuebt >= 80)) return "offen"; }
    return "aktuell";
  }
  function themaGelesen(key) { return !!stand().gelesen[key]; }
  function einheitGelesen(e) { return e.themen.length ? e.themen.every(function (t) { return themaGelesen(t.key); }) : true; }
  function naechsteEinheit(f) {
    var liste = einheiten(f);
    for (var i = 0; i < liste.length; i++) { var s = einheitStatus(liste, i); if (s === "aktuell" || s === "offen") return { einheit: liste[i], status: s, index: i, gesamt: liste.length }; }
    return liste.length ? { einheit: null, fertig: true, gesamt: liste.length } : null;
  }
  function fortschritt(karten) {
    var z = K.zaehle(karten);
    return z.gesamt ? Math.round(100 * (z.sicher + 0.5 * z.lernt) / z.gesamt) : 0;
  }
  // Weak topics: hit rate per topic over all answers (≥ 2 answers), plus cards in Leitner box 1
  function schwacheThemen(fachId) {
    var out = [];
    FB.faecher.forEach(function (f) {
      if (fachId && f.id !== fachId) return;
      var gruppen = {};
      (f.karten || []).forEach(function (k) {
        var t = k.thema || "Ohne Thema", g = gruppen[t] || (gruppen[t] = { fach: f, thema: t, karten: [], versuche: 0, treffer: 0, schwach: 0 });
        g.karten.push(k);
        var p = stand().karten[k.id];
        if (p) { g.versuche += p.versuche || 0; g.treffer += p.treffer || 0; if (K.status(k) === "schwach") g.schwach++; }
      });
      Object.keys(gruppen).forEach(function (t) {
        var g = gruppen[t];
        g.quote = g.versuche ? Math.round(100 * g.treffer / g.versuche) : null;
        if ((g.versuche >= 2 && g.quote < 70) || g.schwach > 0) out.push(g);
      });
    });
    return out.sort(function (a, b) { return (a.quote == null ? 50 : a.quote) - (b.quote == null ? 50 : b.quote) || b.schwach - a.schwach; });
  }
  FB.lern = { stoffFach: stoffFach, einheiten: einheiten, einheitStand: einheitStand, einheitStatus: einheitStatus, naechsteEinheit: naechsteEinheit, fortschritt: fortschritt, schwacheThemen: schwacheThemen, themaGelesen: themaGelesen, einheitGelesen: einheitGelesen };

  /* ---------- Shared pieces ---------- */
  function ring(p, text, klasse, farbe) {
    return '<div class="ring ' + (klasse || "") + '" style="--p:' + Math.max(0, Math.min(100, p || 0)) + (farbe ? ";--ringfarbe:" + esc(farbe) : "") + '" role="img" aria-label="' + Math.round(p || 0) + ' Prozent"><span>' + (text != null ? text : Math.round(p || 0) + " %") + "</span></div>";
  }
  function fachStyle(f) { return ' style="--fachfarbe:' + esc(f.farbe || "var(--akzent)") + '"'; }
  function emoji(f) { return f.emoji || "📘"; }
  function datumText(iso) {
    if (!iso) return "";
    var d = new Date(iso + "T00:00:00");
    return isNaN(d) ? iso : d.toLocaleDateString("de-AT", { weekday: "short", day: "numeric", month: "short" });
  }
  function hinweisServer(was) {
    if (lokal.aktiv && !lokal.stoff) return '<p class="hinweis karte-hinweis">Lade ' + esc(was) + " …</p>";
    if (!lokal.aktiv) return '<p class="hinweis karte-hinweis">' + esc(was) + " gibt es nur mit dem lokalen Server: <b>Start-Faecherbuendel.cmd</b> starten und die App unter http://127.0.0.1:8765 öffnen.</p>";
    if (lokal.fehler) return '<p class="hinweis karte-hinweis">' + esc(lokal.fehler) + "</p>";
    return "";
  }
  function breadcrumb(teile) {
    return '<nav class="breadcrumb" aria-label="Pfad">' + teile.map(function (t, i) {
      return (i ? "<span>›</span>" : "") + (t[1] ? '<a href="' + esc(t[1]) + '">' + esc(t[0]) + "</a>" : "<span>" + esc(t[0]) + "</span>");
    }).join("") + "</nav>";
  }
  FB.ui = { ring: ring, fachStyle: fachStyle, emoji: emoji, datumText: datumText, breadcrumb: breadcrumb, hinweisServer: hinweisServer };

  /* ---------- Header: streak and XP ---------- */
  FB.kopfAktualisieren = function () {
    var el = document.getElementById("kopf-status");
    if (!el) return;
    var tage = K.lerntageInFolge(), xp = K.xpHeute(), ziel = stand().tagesziel;
    el.innerHTML = '<a class="pille' + (tage ? " flamme-an" : "") + '" href="#daten" title="Lerntage in Folge">🔥 ' + tage + "</a>" +
      '<a class="pille xp" href="#daten" title="XP heute von deinem Tagesziel">⚡ ' + xp + " / " + ziel + " XP</a>";
  };

  /* ---------- Home ---------- */
  function reviewHistory() {
    var rows = stand().kurzrunden || [];
    if (!rows.length) return "";
    var today = K.heuteIso();
    function label(row) { return row.tag === today ? "Heute" : row.tag.split("-").reverse().join("."); }
    function total(row) { return row.frei + row.teilweise + row.hilfe + row.nicht; }
    var latest = rows[0];
    return '<details class="erklaerung kurzverlauf"><summary>' + esc(K.txt("kurzrunde", "Kurzrunde")) +
      " · " + label(latest) + ": " + latest.frei + " von " + total(latest) + " ohne Hilfe gewusst</summary>" +
      '<p class="hinweis klein">Nur die erste Bewertung je Karte in der Kurzrunde zählt. Die vorige Bewertung war an einem früheren Kalendertag, nicht unbedingt vor 24 Stunden. Freie Antworten bewertest du selbst.</p>' +
      rows.map(function (row) {
        return '<p><b>' + label(row) + "</b> · " + row.frei + " ohne Hilfe gewusst · " + row.teilweise +
          " teilweise · " + row.hilfe + " mit Auswahlhilfe richtig · " + row.nicht + " nicht gewusst</p>";
      }).join("") + '<small>Letzte 7 Tage mit Kurzrunde · nur Datum und Anzahlen</small></details>';
  }
  function heutePlan() {
    var alle = K.alleKarten(), z = K.zaehle(alle), eintraege = [];
    var count = K.kurzrunde(alle).length;
    if (count) eintraege.push({ icon: "🗂️", titel: K.txt("kurzrunde", "Kurzrunde") + " · " + count + (count === 1 ? " fällige Karte" : " fällige Karten"),
      text: "Zuletzt an einem früheren Tag bewertet. Was weißt du noch ohne Hilfe?", aktion: "runde-kurz", knopf: "Wiederholen" });
    else if (z.faellig) eintraege.push({ icon: "🗂️", titel: "Weitere fällige Karten",
      text: "Heute schon bewertet oder ohne früheres Datum. Du kannst sie bei den Karteikarten üben.", href: "#lernen", knopf: "Zum Lernen" });
    if (!count && z.neu) eintraege.push({ icon: "🌱", titel: "Neue Karten", text: "Bis zu fünf Fragen zum Kennenlernen.", aktion: "runde-neu", knopf: "Starten" });
    var schwach = schwacheThemen(null);
    if (schwach.length) eintraege.push({ icon: "🎯", titel: schwach.length + (schwach.length === 1 ? " schwaches Thema" : " schwache Themen"), text: schwach.slice(0, 3).map(function (g) { return g.fach.name + ": " + g.thema; }).join(" · "), href: "#schwaechen", knopf: "Üben" });
    FB.faecher.forEach(function (f) {
      var n = naechsteEinheit(f);
      if (n && n.einheit) eintraege.push({ icon: emoji(f), farbe: f.farbe, titel: f.name + ": " + n.einheit.titel, text: "Nächste Einheit im Lernpfad" + (n.einheit.datum ? " · Stunde vom " + datumText(n.einheit.datum) : ""), href: K.adresse("einheit", n.einheit.key), knopf: "Weiter" });
    });
    if (alle.length >= 8) eintraege.push({ icon: "🔀", titel: "Abwechselnd lernen", text: "Erklärung und Fragen im Wechsel durch alle Fächer", aktion: "runde-mix", knopf: "Starten" });
    return { eintraege: eintraege.slice(0, 6), z: z };
  }
  var homeDay;
  window.addEventListener("focus", function () {
    if (homeDay && K.seite() === "start" && homeDay !== K.heuteIso()) FB.seiten.start();
  });
  FB.seite("start", function () {
    homeDay = K.heuteIso();
    FB.kopfAktualisieren();
    var s = stand(), tage = K.lerntageInFolge(), xp = K.xpHeute(), ziel = s.tagesziel, plan = heutePlan();
    var stunde = new Date().getHours(), gruss = stunde < 11 ? "Guten Morgen" : stunde < 18 ? "Hallo" : "Guten Abend";
    var h = '<section class="held-karte"><div><h1>' + gruss + "! 👋</h1>" +
      '<p class="unter">' + (xp >= ziel ? "Tagesziel erreicht – alles darüber ist Bonus." : (ziel - xp) + " XP bis zum Tagesziel.") + "</p>" +
      '<div class="held-zahlen"><div class="held-zahl"><b>🔥 ' + tage + "</b><small>" + (tage === 1 ? "Lerntag" : "Lerntage") + ' in Folge</small></div>' +
      '<div class="held-zahl"><b>' + plan.z.neu + "</b><small>neu</small></div>" +
      '<div class="held-zahl"><b>' + plan.z.faellig + "</b><small>heute fällig</small></div></div></div>" +
      ring(100 * xp / ziel, xp + "<small> XP</small>", "gross") + "</section>";
    h += "<h2>Heute für dich</h2>" + reviewHistory();
    if (FB.planLink) h += FB.planLink(null, true);
    if (FB.vocabLink) h += FB.vocabLink();
    if (!plan.eintraege.length) h += '<p class="hinweis">Noch nichts geplant: Lade Stunden hoch oder starte unten ein Spiel.</p>';
    h += '<div class="plan-liste">' + plan.eintraege.map(function (e) {
      return '<article class="plan-item"' + (e.farbe ? ' style="--fachfarbe:' + esc(e.farbe) + '"' : "") + '><div class="plan-icon">' + e.icon + '</div><div class="plan-text"><b>' + esc(e.titel) + "</b><span>" + esc(e.text) + "</span></div>" +
        (e.href ? '<a class="knopf klein primaer" href="' + esc(e.href) + '">' + esc(e.knopf) + "</a>" : '<button class="knopf klein primaer" data-aktion="' + esc(e.aktion) + '">' + esc(e.knopf) + "</button>") + "</article>";
    }).join("") + "</div>";
    h += '<h2>Deine Fächer</h2><div class="fach-reihe">' + FB.faecher.map(function (f) {
      var p = fortschritt(f.karten || []);
      return '<a class="fach-mini" href="' + esc(K.adresse("fach", f.id)) + '"' + fachStyle(f) + ">" + ring(p, emoji(f), "klein") + "<b>" + esc(f.name) + "</b><small>" + (f.karten || []).length + " Fragen · " + p + " %</small></a>";
    }).join("") + "</div>";
    var b = s.bereich, sp = K.spieler(b), nSpiel = K.spielPool(b).length, aus = nSpiel ? "" : " disabled";
    h += "<h2>Spielen</h2>" + K.bereichChips();
    if (!nSpiel) h += '<p class="hinweis">' + esc(K.KEIN_SPIEL) + "</p>";
    h += '<div class="modi">' +
      '<article class="modus"><div class="modus-titel"><span class="modus-icon">♟</span>Training</div><p class="modus-text">Endlos mit Wertung – die Antworten werden mit deiner Wertung feiner.</p><div class="modus-zahl">' + K.wertungText(sp) + '</div><div class="modus-info">' + esc(K.rang(sp.r)) + "</div><div class=\"zeile\"><button class=\"knopf primaer\" data-aktion=\"training\"" + aus + ">Starten</button></div></article>" +
      '<article class="modus"><div class="modus-titel"><span class="modus-icon">🔥</span>Serie</div><p class="modus-text">So viele richtig in Folge wie möglich. Ein Joker, beim ersten Fehler ist Schluss.</p><div class="modus-zahl">' + K.rekord("serie:" + b) + '</div><div class="modus-info">Rekord</div><div class="zeile"><button class="knopf primaer" data-aktion="serie"' + aus + ">Starten</button></div></article>" +
      '<article class="modus"><div class="modus-titel"><span class="modus-icon">⚡</span>Sprint</div><p class="modus-text">Gegen die Uhr. Combos geben Zeit, Fehler kosten Sekunden.</p><div class="modus-zahl">' + K.rekord("sprint60:" + b) + '</div><div class="modus-info">Rekord 1 Minute · 3 Minuten: ' + K.rekord("sprint180:" + b) + '</div><div class="zeile"><button class="knopf primaer" data-aktion="sprint" data-dauer="60"' + aus + '>1 Minute</button><button class="knopf" data-aktion="sprint" data-dauer="180"' + aus + ">3 Minuten</button></div></article></div>";
    app.innerHTML = h;
  });

  /* ---------- Subjects ---------- */
  FB.seite("faecher", function () {
    var h = "<h1>Fächer</h1><p class=\"unter\">Stoff, Lernpfad und Fragen je Fach. Die Farbe ist dieselbe wie in Obsidian.</p>";
    h += hinweisServer("Stoff und Lernpfad");
    h += '<div class="fach-raster">' + FB.faecher.map(function (f) {
      var karten = f.karten || [], z = K.zaehle(karten), p = fortschritt(karten), sf = stoffFach(f.id), n = naechsteEinheit(f);
      var stunden = sf ? sf.stunden.length : 0;
      return '<article class="fach-kachel"' + fachStyle(f) + '><div class="fach-kopf"><div class="fach-emoji">' + emoji(f) + "</div><div><h3>" + esc(f.name) + '</h3><p class="info">' + esc(f.titel || f.untertitel || "") + "</p></div>" + ring(p, null, "klein") + "</div>" +
        '<p class="info">' + stunden + (stunden === 1 ? " Stunde" : " Stunden") + " · " + z.gesamt + " Fragen · " + z.faellig + " fällig" + (K.pruefungText(f) ? " · 📅 " + esc(K.pruefungText(f)) : "") + "</p>" + K.balken(z) +
        (n && n.einheit ? '<p class="info">Nächste Einheit: <b>' + esc(n.einheit.titel) + "</b></p>" : n && n.fertig ? '<p class="info">Lernpfad abgeschlossen ✅</p>' : "") +
        '<div class="zeile"><a class="knopf klein fach" href="' + esc(K.adresse("fach", f.id)) + '">Öffnen</a>' +
        (n && n.einheit ? '<a class="knopf klein" href="' + esc(K.adresse("einheit", n.einheit.key)) + '">Weiter lernen</a>' : "") +
        '<button class="knopf klein" data-aktion="lernen" data-fach="' + esc(f.id) + '"' + (z.gesamt ? "" : " disabled") + ">Karteikarten</button></div></article>";
    }).join("") + "</div>";
    app.innerHTML = h;
  });

  function fachBanner(f, aktiv) {
    var karten = f.karten || [], p = fortschritt(karten);
    var tabs = [["fach", "Übersicht"], ["pfad", "Lernpfad"], ["stoff", "Stoff"], ["ueben", "Üben"], ["liste", "Alle Fragen"]];
    return '<section class="fach-banner"' + fachStyle(f) + '><div class="fach-emoji">' + emoji(f) + "</div><div><h1>" + esc(f.name) + '</h1><p class="unter">' + esc(f.titel || f.untertitel || "") + (K.pruefungText(f) ? " · 📅 " + esc(K.pruefungText(f)) : "") + "</p></div>" + ring(p) + "</section>" +
      '<nav class="tabs"' + fachStyle(f) + ">" + tabs.map(function (t) {
        var href = t[0] === "fach" ? K.adresse("fach", f.id) : t[0] === "pfad" ? K.adresse("pfad", f.id) : t[0] === "stoff" ? K.adresse("fach", f.id) + "~stoff" : t[0] === "ueben" ? K.adresse("fach", f.id) + "~ueben" : K.adresse("liste", f.id);
        return '<a href="' + esc(href) + '"' + (aktiv === t[0] ? ' aria-current="page"' : "") + ">" + t[1] + "</a>";
      }).join("") + "</nav>";
  }
  function stundenListe(f, liste) {
    if (!liste.length) return hinweisServer("Stoff") || '<p class="hinweis">Noch keine Stunden. Lade in den Einstellungen eine Aufnahme oder Unterlagen hoch.</p>';
    return '<div class="stunden-liste">' + liste.slice().reverse().map(function (e) {
      var st = e.stunde;
      return '<article class="stunde-karte"' + fachStyle(f) + '><div class="datum">' + esc(datumText(e.datum) || "ohne Datum") + "</div><h3>" + (st ? '<a href="' + esc(K.adresse("stunde", f.id + "~" + st.ordner)) + '">' + esc(e.titel) + "</a>" : esc(e.titel)) + "</h3>" +
        '<p class="info">' + e.themen.length + " Themen · " + e.karten.length + " Fragen" + (st && st.fragen.length ? " · " + st.fragen.length + " offene Fragen an die Lehrkraft" : "") + "</p>" +
        '<div class="thema-chips">' + e.themen.map(function (t) {
          return st ? '<a href="' + esc(K.adresse("thema", t.key)) + '">' + (themaGelesen(t.key) ? "✓ " : "") + esc(t.titel) + "</a>" : '<span class="marker">' + esc(t.titel) + "</span>";
        }).join("") + "</div>" +
        '<div class="zeile" style="margin-top:10px"><a class="knopf klein fach" href="' + esc(K.adresse("einheit", e.key)) + '">Einheit lernen</a>' + (st ? '<a class="knopf klein" href="' + esc(K.adresse("stunde", f.id + "~" + st.ordner)) + '">Zusammenfassung</a>' : "") + "</div></article>";
    }).join("") + "</div>";
  }
  function uebenBereich(f) {
    var id = f.id, karten = K.gefilterteKarten(f), z = K.zaehle(karten), sp = K.spieler(id), aus = z.gesamt ? "" : " disabled", spielAus = K.spielPool(id).length ? "" : " disabled";
    var h = "<h2>Spielen</h2>";
    if (spielAus) h += '<p class="hinweis">' + esc(K.KEIN_SPIEL) + "</p>";
    h += '<div class="knopfreihe"><button class="knopf primaer" data-aktion="training" data-bereich="' + esc(id) + '"' + spielAus + ">♟ Training (" + sp.r + ")</button>" +
      '<button class="knopf" data-aktion="serie" data-bereich="' + esc(id) + '"' + spielAus + ">🔥 Serie (Rekord " + K.rekord("serie:" + id) + ")</button>" +
      '<button class="knopf" data-aktion="sprint" data-dauer="60" data-bereich="' + esc(id) + '"' + spielAus + ">⚡ Sprint 1 min</button>" +
      '<button class="knopf" data-aktion="sprint" data-dauer="180" data-bereich="' + esc(id) + '"' + spielAus + ">⚡ 3 min</button></div>";
    h += "<h2>Karteikarten und Prüfung</h2>" +
      '<div class="kennzahlen"><div class="kennzahl"><b>' + z.gesamt + '</b><span>Fragen</span></div><div class="kennzahl"><b>' + z.faellig + '</b><span>fällig</span></div><div class="kennzahl"><b>' + z.schwach + '</b><span>schwach</span></div><div class="kennzahl"><b>' + z.sicher + "</b><span>sicher</span></div></div>" + K.balken(z) + '<p style="margin:8px 0 0">' + K.LEGENDE + "</p>" +
      '<div class="knopfreihe"><button class="knopf" data-aktion="lernen" data-fach="' + esc(id) + '"' + aus + ">Karteikarten (fällige)</button>" +
      '<button class="knopf" data-aktion="pruefung" data-fach="' + esc(id) + '" data-anzahl="10"' + aus + ">Prüfung: 10 Fragen (frei)</button>" +
      '<button class="knopf" data-aktion="schwache" data-fach="' + esc(id) + '"' + (z.schwach ? "" : " disabled") + ">Nur schwache (" + z.schwach + ")</button>" +
      '<a class="knopf" href="' + esc(K.adresse("schwaechen", id)) + '">🎯 Schwächen üben</a>' +
      '<a class="knopf" href="' + esc(K.adresse("tests", id)) + '">📝 Probetest</a></div>';
    if ((f.schemata || []).length) h += '<h2>' + esc(K.SCHEMA_NAME) + '</h2><p class="hinweis">Aufbau Schritt für Schritt üben.</p><a class="knopf" href="' + esc(K.adresse("schemata", id)) + '">' + esc(K.SCHEMA_NAME) + " öffnen (" + f.schemata.length + ")</a>";
    return h;
  }
  FB.seite("fach", function (id) {
    var teile = String(id).split("~"), f = K.fachVon(teile[0]), tab = teile[1] || "";
    if (!f) { app.innerHTML = '<p>Fach nicht gefunden. <a href="#faecher">Zu den Fächern</a></p>'; return; }
    var liste = einheiten(f), h = fachBanner(f, tab === "stoff" ? "stoff" : tab === "ueben" ? "ueben" : "fach");
    if (FB.planLink) h += FB.planLink(f);
    if (FB.vocabLink) h += FB.vocabLink(f);
    if (tab === "stoff") { h += "<h2>Stunden und Themen</h2>" + stundenListe(f, liste); app.innerHTML = h; return; }
    if (tab === "ueben") { app.innerHTML = h + uebenBereich(f); return; }
    var n = naechsteEinheit(f), schwach = schwacheThemen(f.id);
    if (n && n.einheit) {
      var e = n.einheit, es = einheitStand(e.key);
      h += '<h2>Weiter lernen</h2><article class="plan-item"' + fachStyle(f) + '><div class="plan-icon">' + (einheitGelesen(e) ? "✏️" : "📖") + '</div><div class="plan-text"><b>' + esc(e.titel) + "</b><span>Einheit " + (n.index + 1) + " von " + n.gesamt + (e.datum ? " · " + datumText(e.datum) : "") + " · " + e.themen.length + " Themen · " + e.karten.length + " Fragen" + (es.geuebt ? " · bisher " + es.geuebt + " %" : "") + '</span></div><a class="knopf primaer klein" href="' + esc(K.adresse("einheit", e.key)) + '">Öffnen</a></article>';
    } else if (n && n.fertig) h += '<p class="hinweis karte-hinweis">Alle ' + n.gesamt + " Einheiten geschafft. Halte sie mit Karteikarten und Probetests frisch.</p>";
    h += '<h2>Lernpfad <a class="knopf klein" style="margin-left:8px" href="' + esc(K.adresse("pfad", f.id)) + '">Ganzer Pfad</a></h2>' + pfadHtml(f, liste, 5);
    if (schwach.length) {
      h += '<h2>Schwache Themen</h2><div class="schwach-liste">' + schwach.slice(0, 4).map(function (g) {
        return '<div class="schwach-item"><div class="quote">' + (g.quote == null ? "–" : g.quote + " %") + '</div><div class="text"><b>' + esc(g.thema) + "</b><span>" + g.karten.length + " Fragen · " + g.schwach + " schwach</span></div><button class=\"knopf klein\" data-aktion=\"runde-thema\" data-fach=\"" + esc(f.id) + '" data-thema="' + esc(g.thema) + '">Üben</button></div>';
      }).join("") + "</div>";
    }
    h += "<h2>Stunden</h2>" + stundenListe(f, liste.slice(-3));
    if (liste.length > 3) h += '<p><a href="' + esc(K.adresse("fach", f.id) + "~stoff") + '">Alle ' + liste.length + " Stunden</a></p>";
    h += uebenBereich(f);
    app.innerHTML = h;
  });

  /* ---------- Learning path ---------- */
  function pfadHtml(f, liste, max) {
    if (!liste.length) return hinweisServer("Der Lernpfad") || '<p class="hinweis">Noch keine Einheiten – sie entstehen aus deinen Stunden.</p>';
    var start = 0;
    if (max && liste.length > max) {
      var akt = 0;
      for (var i = 0; i < liste.length; i++) { var s = einheitStatus(liste, i); if (s === "aktuell" || s === "offen") { akt = i; break; } akt = i; }
      start = Math.max(0, Math.min(liste.length - max, akt - 1));
    }
    var teil = max ? liste.slice(start, start + max) : liste, letzterMonat = "";
    return '<div class="pfad"' + fachStyle(f) + ">" + teil.map(function (e, j) {
      var i = start + j, s = einheitStatus(liste, i), es = einheitStand(e.key), icon = s === "fertig" ? "★" : s === "gesperrt" ? "🔒" : einheitGelesen(e) ? "✏️" : "📖";
      var monat = e.datum ? new Date(e.datum + "T00:00:00").toLocaleDateString("de-AT", { month: "long", year: "numeric" }) : "";
      var abschnitt = monat && monat !== letzterMonat && !max ? '<div class="pfad-abschnitt">' + esc(monat) + "</div>" : "";
      letzterMonat = monat || letzterMonat;
      return abschnitt + '<a class="pfad-knoten ' + s + '" href="' + esc(K.adresse("einheit", e.key)) + '"><div class="pfad-kreis">' + icon + "</div><b>" + esc(e.titel) + "</b><small>" + (e.datum ? datumText(e.datum) + " · " : "") + e.karten.length + " Fragen</small>" + (es.geprueft ? K.sterneHtml(es.geprueft) : es.geuebt ? "<small>" + es.geuebt + " % geübt</small>" : "") + "</a>";
    }).join("") + "</div>";
  }
  FB.seite("pfad", function (id) {
    var f = K.fachVon(id);
    if (!f) { location.hash = "#faecher"; return; }
    var liste = einheiten(f), fertig = liste.filter(function (e, i) { return einheitStatus(liste, i) === "fertig"; }).length;
    app.innerHTML = fachBanner(f, "pfad") + "<h2>Lernpfad</h2><p class=\"unter\">" + fertig + " von " + liste.length + " Einheiten geschafft. Jede Einheit: Erklärung lesen → üben → prüfen. Die nächste öffnet sich, sobald du die vorige geübt hast.</p>" + pfadHtml(f, liste, 0);
  });

  /* ---------- Unit: explain → practise → check ---------- */
  FB.seite("einheit", function (key) {
    var teile = String(key).split("~"), f = K.fachVon(teile[0]);
    if (!f) { location.hash = "#faecher"; return; }
    var liste = einheiten(f), i = -1;
    liste.forEach(function (e, n) { if (e.key === key) i = n; });
    if (i < 0) { app.innerHTML = fachBanner(f, "pfad") + hinweisServer("Die Einheit") + '<p class="hinweis">Einheit nicht gefunden. <a href="' + esc(K.adresse("pfad", f.id)) + '">Zum Lernpfad</a></p>'; return; }
    var e = liste[i], s = einheitStatus(liste, i), es = einheitStand(e.key), gelesen = einheitGelesen(e), nFragen = e.karten.length;
    var h = breadcrumb([[f.name, K.adresse("fach", f.id)], ["Lernpfad", K.adresse("pfad", f.id)], [e.titel]]) +
      '<section class="fach-banner"' + fachStyle(f) + '><div class="fach-emoji">' + (s === "fertig" ? "★" : emoji(f)) + "</div><div><h1>" + esc(e.titel) + '</h1><p class="unter">Einheit ' + (i + 1) + " von " + liste.length + (e.datum ? " · Stunde vom " + datumText(e.datum) : "") + " · " + e.themen.length + " Themen · " + nFragen + " Fragen</p></div>" + ring(es.geuebt || 0) + "</section>";
    if (FB.vocabLink) h += FB.vocabLink(e);
    if (s === "gesperrt") h += '<p class="hinweis karte-hinweis">🔒 Diese Einheit ist noch gesperrt: Übe zuerst die vorige Einheit (mindestens 60 %). Du kannst sie trotzdem öffnen.</p>';
    h += '<div class="schritte">' +
      '<div class="schritt ' + (gelesen ? "fertig" : "aktiv") + '"><div class="schritt-nr">1</div><div class="schritt-text"><b>Erklärung</b><span>' + (e.themen.length ? e.themen.filter(function (t) { return themaGelesen(t.key); }).length + " von " + e.themen.length + " Themen gelesen" : "Keine Themen hinterlegt") + "</span></div>" +
      (e.themen.length && e.stunde ? '<a class="knopf klein' + (gelesen ? "" : " primaer") + '" href="' + esc(K.adresse("thema", e.themen[0].key)) + '">' + (gelesen ? "Noch einmal" : "Lesen") + "</a>" : "") + "</div>" +
      '<div class="schritt ' + (es.geuebt >= 60 ? "fertig" : gelesen ? "aktiv" : "") + '"><div class="schritt-nr">2</div><div class="schritt-text"><b>Üben</b><span>' + (nFragen ? "Erklärung und Fragen im Wechsel" + (es.geuebt ? " · beste Quote " + es.geuebt + " %" : "") : "Noch keine Fragen zu dieser Stunde") + "</span></div>" +
      '<button class="knopf klein' + (gelesen && !(es.geuebt >= 60) ? " primaer" : "") + '" data-aktion="runde-einheit" data-einheit="' + esc(e.key) + '"' + (nFragen ? "" : " disabled") + ">Üben</button></div>" +
      '<div class="schritt ' + (es.geprueft ? "fertig" : es.geuebt >= 60 ? "aktiv" : "") + '"><div class="schritt-nr">3</div><div class="schritt-text"><b>Prüfen</b><span>' + Math.min(10, nFragen) + " Fragen ohne Hilfe, danach Sterne" + (es.geprueft ? " · " : "") + "</span>" + (es.geprueft ? K.sterneHtml(es.geprueft) : "") + "</div>" +
      '<button class="knopf klein' + (es.geuebt >= 60 && !es.geprueft ? " primaer" : "") + '" data-aktion="runde-pruefen" data-einheit="' + esc(e.key) + '"' + (nFragen ? "" : " disabled") + ">Prüfen</button></div></div>";
    if (e.themen.length) {
      h += "<h2>Themen</h2><div class=\"themen-raster\">" + e.themen.map(function (t) {
        var kurz = (t.erklaerung || "").replace(/\$([^$]*)\$/g, function (_, f) { return f.replace(/\\[a-zA-Z]+/g, "").replace(/[{}^_]/g, ""); }).replace(/[*_`#]/g, "").slice(0, 110);
        var inner = '<div class="nr">' + t.nr + "</div><h3>" + esc(t.titel) + "</h3><p>" + esc(kurz) + (kurz.length >= 110 ? " …" : "") + '</p><div class="fuss">' + t.karten.length + " Fragen" + (themaGelesen(t.key) ? " · gelesen ✓" : "") + "</div>";
        return t.stunde ? '<a class="thema-karte' + (themaGelesen(t.key) ? " gelesen" : "") + '" href="' + esc(K.adresse("thema", t.key)) + '"' + fachStyle(f) + ">" + inner + "</a>" : '<div class="thema-karte"' + fachStyle(f) + ">" + inner + "</div>";
      }).join("") + "</div>";
    }
    if (e.stunde) h += '<div class="knopfreihe"><a class="knopf" href="' + esc(K.adresse("stunde", f.id + "~" + e.stunde.ordner)) + '">📄 Zusammenfassung der Stunde</a></div>';
    var naechste = liste[i + 1], vorige = liste[i - 1];
    h += '<div class="knopfreihe">' + (vorige ? '<a class="knopf klein" href="' + esc(K.adresse("einheit", vorige.key)) + '">← ' + esc(vorige.titel) + "</a>" : "") + (naechste ? '<a class="knopf klein" href="' + esc(K.adresse("einheit", naechste.key)) + '">' + esc(naechste.titel) + " →</a>" : "") + "</div>";
    app.innerHTML = h;
  });

  /* ---------- Lesson summary and topic pages ---------- */
  function stundeVon(f, ordner) {
    var sf = stoffFach(f.id);
    return sf ? sf.stunden.filter(function (s) { return s.ordner === ordner; })[0] : null;
  }
  FB.seite("stunde", function (id) {
    var teile = String(id).split("~"), f = K.fachVon(teile[0]);
    if (!f) { location.hash = "#faecher"; return; }
    var st = stundeVon(f, teile[1]);
    if (!st) { app.innerHTML = fachBanner(f, "stoff") + (hinweisServer("Die Zusammenfassung") || '<p class="hinweis">Stunde nicht gefunden.</p>'); return; }
    var e = einheiten(f).filter(function (x) { return x.key === f.id + "~" + st.datum; })[0];
    var h = breadcrumb([[f.name, K.adresse("fach", f.id)], ["Stoff", K.adresse("fach", f.id) + "~stoff"], [st.titel]]) +
      '<section class="fach-banner"' + fachStyle(f) + '><div class="fach-emoji">' + emoji(f) + "</div><div><h1>" + esc(st.titel) + '</h1><p class="unter">' + esc(f.name) + " · " + datumText(st.datum) + " · " + st.themen.length + " Themen</p></div></section>";
    if (e && FB.vocabLink) h += FB.vocabLink(e);
    h += '<div class="knopfreihe">' + (e ? '<a class="knopf primaer fach" href="' + esc(K.adresse("einheit", e.key)) + '"' + fachStyle(f) + ">Einheit lernen</a>" : "") +
      (st.themen.length ? '<a class="knopf" href="' + esc(K.adresse("thema", f.id + "~" + st.ordner + "~1")) + '">Themen durchgehen</a>' : "") +
      (st.transkript ? '<button class="knopf" data-aktion="transkript" data-fach="' + esc(f.name) + '" data-stunde="' + esc(st.ordner) + '">Transkript</button>' : "") + "</div>";
    h += '<article class="box erklaer-box"' + fachStyle(f) + ">" + K.md(st.zusammenfassung) + "</article>";
    if (st.uebungen) h += '<h2>Übungen</h2><article class="box erklaer-box"' + fachStyle(f) + ">" + K.md(st.uebungen) + "</article>";
    if (st.fragen.length) h += '<h2>Offene Fragen an die Lehrkraft</h2><ul class="md">' + st.fragen.map(function (q) { return "<li>" + K.inline(q) + "</li>"; }).join("") + "</ul>";
    h += '<div id="transkript"></div>';
    app.innerHTML = h;
  });
  FB.aktion("transkript", function (el) {
    var ziel = document.getElementById("transkript");
    ziel.innerHTML = '<p class="hinweis">Lade Transkript …</p>';
    lokal.api("/api/stoff/transkript?fach=" + encodeURIComponent(el.getAttribute("data-fach")) + "&stunde=" + encodeURIComponent(el.getAttribute("data-stunde"))).then(function (r) { return r.text(); }).then(function (t) {
      ziel.innerHTML = '<h2>Transkript</h2><details class="erklaerung" open><summary>Automatisch erstellt – kann Fehler enthalten</summary><pre style="white-space:pre-wrap;font:14px/1.5 inherit;max-height:60vh;overflow:auto">' + esc(t) + "</pre></details>";
      ziel.scrollIntoView({ behavior: "smooth" });
    }).catch(function (e) { ziel.innerHTML = '<p class="hinweis local-error">' + esc(e.message) + "</p>"; });
  });
  FB.seite("thema", function (id) {
    var teile = String(id).split("~"), f = K.fachVon(teile[0]);
    if (!f) { location.hash = "#faecher"; return; }
    var e = einheiten(f).filter(function (x) { return x.stunde && x.stunde.ordner === teile[1]; })[0];
    var t = e ? e.themen[+teile[2] - 1] : null;
    if (!t) { app.innerHTML = fachBanner(f, "stoff") + (hinweisServer("Das Thema") || '<p class="hinweis">Thema nicht gefunden.</p>'); return; }
    var s = stand();
    if (!s.gelesen[t.key]) { s.gelesen[t.key] = K.heuteIso(); K.speichere(); }
    var vor = e.themen[t.nr - 2], nach = e.themen[t.nr];
    var h = breadcrumb([[f.name, K.adresse("fach", f.id)], [e.titel, K.adresse("einheit", e.key)], ["Thema " + t.nr]]) +
      '<div class="fortschritt"' + fachStyle(f) + "><span>Thema " + t.nr + " / " + e.themen.length + '</span><div class="balken"><i style="width:' + (100 * t.nr / e.themen.length).toFixed(1) + '%"></i></div><span>' + esc(e.titel) + "</span></div>";
    h += "<h1>" + esc(t.titel) + "</h1>";
    h += '<article class="box erklaer-box"' + fachStyle(f) + '><div class="titel">Erklärung</div>' + K.md(t.erklaerung || "*Zu diesem Thema gibt es nur Fragen, keine Erklärung.*") + "</article>";
    if (t.beispiel) h += '<article class="box erklaer-box beispiel-box"' + fachStyle(f) + '><div class="titel">Beispiel</div>' + K.md(t.beispiel) + "</article>";
    if (t.karten.length) {
      h += "<h2>Dazu passende Fragen</h2><div class=\"liste\">" + t.karten.map(function (k) {
        return '<details><summary><span class="status s-' + K.status(k) + '"></span><span>' + esc(k.frage) + "</span></summary>" + K.md(k.antwort) + "</details>";
      }).join("") + "</div>";
    }
    h += '<div class="knopfreihe">' + (vor ? '<a class="knopf" href="' + esc(K.adresse("thema", vor.key)) + '">← ' + esc(vor.titel) + "</a>" : "") +
      (nach ? '<a class="knopf primaer fach" href="' + esc(K.adresse("thema", nach.key)) + '"' + fachStyle(f) + '>Weiter: ' + esc(nach.titel) + " →</a>" : '<button class="knopf primaer fach" data-aktion="runde-einheit" data-einheit="' + esc(e.key) + '"' + fachStyle(f) + (e.karten.length ? "" : " disabled") + ">Jetzt üben →</button>") +
      (t.karten.length ? '<button class="knopf" data-aktion="runde-thema-karten" data-einheit="' + esc(e.key) + '" data-nr="' + t.nr + '">Nur diese Fragen üben</button>' : "") + "</div>";
    app.innerHTML = h;
  });

  /* ---------- Learning hub ---------- */
  FB.seite("lernen", function () {
    var alle = K.alleKarten(), z = K.zaehle(alle), schwach = schwacheThemen(null);
    var h = (FB.vocabLink ? FB.vocabLink() : "") + "<h1>Lernen</h1><p class=\"unter\">Was heute dran ist – und alle Lernarten auf einen Blick.</p>";
    h += '<div class="modi">' +
      '<article class="modus"><div class="modus-titel"><span class="modus-icon">🗂️</span>Karteikarten</div><p class="modus-text">Erst fällige, dann neue Karten aus allen Fächern. Nicht gewusste kommen in der Runde noch einmal.</p><div class="modus-zahl">' + z.faellig + '</div><div class="modus-info">heute fällig · ' + z.neu + ' neu</div><div class="zeile"><button class="knopf primaer" data-aktion="lernen-alle"' + (alle.length ? "" : " disabled") + ">Wiederholen</button></div></article>" +
      '<article class="modus"><div class="modus-titel"><span class="modus-icon">🎯</span>Schwächen üben</div><p class="modus-text">Themen, bei denen du oft falsch liegst, gezielt mit Erklärung und Fragen.</p><div class="modus-zahl">' + schwach.length + '</div><div class="modus-info">schwache Themen</div><div class="zeile"><a class="knopf primaer" href="#schwaechen">Ansehen</a><button class="knopf" data-aktion="runde-schwaechen"' + (schwach.length ? "" : " disabled") + ">Gleich üben</button></div></article>" +
      '<article class="modus"><div class="modus-titel"><span class="modus-icon">🔀</span>Abwechselnd lernen</div><p class="modus-text">Eine Runde durch alle Fächer: kurze Erklärung, dann Fragen dazu, dann das nächste Fach.</p><div class="modus-zahl">' + FB.faecher.filter(function (f) { return (f.karten || []).length; }).length + '</div><div class="modus-info">Fächer mit Fragen</div><div class="zeile"><button class="knopf primaer" data-aktion="runde-mix"' + (alle.length >= 4 ? "" : " disabled") + ">Starten</button></div></article>" +
      '<article class="modus"><div class="modus-titel"><span class="modus-icon">📝</span>Probetest</div><p class="modus-text">Wie in der Schule: Fragen auf Zeit, Bewertung erst am Ende, mit Note.</p><div class="modus-zahl">' + stand().tests.length + '</div><div class="modus-info">Tests bisher</div><div class="zeile"><a class="knopf primaer" href="#tests">Zu den Tests</a></div></article></div>';
    h += "<h2>Lernpfade</h2><div class=\"plan-liste\">" + FB.faecher.map(function (f) {
      var n = naechsteEinheit(f);
      if (!n) return "";
      return '<article class="plan-item"' + fachStyle(f) + '><div class="plan-icon">' + emoji(f) + '</div><div class="plan-text"><b>' + esc(f.name) + (n.einheit ? ": " + esc(n.einheit.titel) : "") + "</b><span>" + (n.einheit ? "Einheit " + (n.index + 1) + " von " + n.gesamt : "Alle " + n.gesamt + " Einheiten geschafft") + "</span></div>" +
        (n.einheit ? '<a class="knopf klein primaer" href="' + esc(K.adresse("einheit", n.einheit.key)) + '">Weiter</a>' : '<a class="knopf klein" href="' + esc(K.adresse("pfad", f.id)) + '">Pfad</a>') + "</article>";
    }).join("") + "</div>";
    if (!FB.faecher.some(function (f) { return einheiten(f).length; })) h += hinweisServer("Lernpfade") || '<p class="hinweis">Noch keine Einheiten – lade Stunden hoch.</p>';
    h += "<h2>Spielen</h2>" + K.bereichChips() + '<div class="knopfreihe"><button class="knopf primaer" data-aktion="training"' + (K.spielPool(stand().bereich).length ? "" : " disabled") + '>♟ Training</button><button class="knopf" data-aktion="serie"' + (K.spielPool(stand().bereich).length ? "" : " disabled") + '>🔥 Serie</button><button class="knopf" data-aktion="sprint" data-dauer="60"' + (K.spielPool(stand().bereich).length ? "" : " disabled") + ">⚡ Sprint</button></div>";
    h += '<p class="hinweis klein">Karteikarten: ' + z.gesamt + " Fragen · " + z.sicher + " sicher · " + z.lernt + " am Lernen · " + z.schwach + " schwach · " + z.neu + " neu</p>";
    app.innerHTML = h;
  });

  /* ---------- Settings hooks (theme, daily goal) ---------- */
  FB.einstellungenAnzeigen = function () {
    var theme = document.getElementById("einst-theme"), ziel = document.getElementById("einst-tagesziel");
    if (theme) { theme.value = stand().theme; theme.onchange = function () { K.setzeTheme(theme.value); }; }
    if (ziel) { ziel.value = String(stand().tagesziel); ziel.onchange = function () { stand().tagesziel = +ziel.value || 50; K.speichere(); FB.kopfAktualisieren(); }; }
    var vorschlaege = document.getElementById("fach-vorschlaege");
    if (vorschlaege && !vorschlaege.children.length) FB.faecher.forEach(function (f) { var o = document.createElement("option"); o.value = f.name; vorschlaege.appendChild(o); });
    var stoffDir = document.getElementById("local-stoff-dir"), vaultDir = document.getElementById("local-vault-dir");
    if (lokal.state) { if (stoffDir) stoffDir.textContent = lokal.state.stoff_dir + (lokal.state.stoff_available ? "" : " (nicht gefunden)"); if (vaultDir) vaultDir.textContent = lokal.state.vault_dir + (lokal.state.vault_available ? "" : " (nicht gefunden)"); }
  };
})();
