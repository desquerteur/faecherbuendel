/* Fächerbündel – Obsidian reader and progress page.
   The local server serves the vault read-only (/api/vault/tree, /api/vault/note, /api/vault/raw).
   Notes are rendered by markdown.js; [[wikilinks]] resolve through the tree index the server builds
   (same rule as Obsidian: shortest matching path), images and PDFs load through the token-protected
   raw route, and every note offers an obsidian:// link that opens it in the Obsidian app. */
(function () {
  "use strict";
  var FB = window.FB, K = FB.kern, U = FB.ui, lokal = FB.lokal, esc = K.esc, app = document.getElementById("app");
  var vault = null, ladeVault = null;

  function baum() {
    if (vault) return Promise.resolve(vault);
    if (!ladeVault) ladeVault = lokal.bereit.then(function () { return lokal.api("/api/vault/tree"); }).then(function (r) { return r.json(); }).then(function (v) { vault = v; return v; });
    return ladeVault;
  }
  function fachFarbe(name) {
    var f = FB.faecher.filter(function (x) { return x.name === name; })[0];
    return f ? f.farbe : "";
  }
  function baumHtml(knoten, aktiv, tiefe) {
    return "<ul>" + knoten.map(function (n) {
      if (n.ordner) {
        var offen = tiefe < 1 || (aktiv && aktiv.indexOf(n.path + "/") === 0), farbe = fachFarbe(n.name);
        return "<li><details" + (offen ? " open" : "") + (farbe ? ' class="fach-ordner" style="--fachfarbe:' + esc(farbe) + '"' : "") + "><summary>" + esc(n.name) + "</summary>" + baumHtml(n.kinder, aktiv, tiefe + 1) + "</details></li>";
      }
      var ist = /\.md$/i.test(n.name);
      return '<li><a href="' + (ist ? esc(K.adresse("notiz", encodeURIComponent(n.path))) : esc(lokal.rawUrl(n.path))) + '"' + (ist ? "" : ' target="_blank" rel="noopener"') + (n.path === aktiv ? ' aria-current="page"' : "") + ">" + (ist ? "📄 " : "🖼 ") + esc(n.name.replace(/\.md$/i, "")) + "</a></li>";
    }).join("") + "</ul>";
  }
  function resolver(v) {
    return function (name, abschnitt) {
      if (!name) return abschnitt ? "#" + FBMarkdown.anker(abschnitt) : "";
      var key = name.toLowerCase().replace(/\.md$/, ""), pfad = v.index[key] || v.index[key + ".md"];
      if (!pfad) {
        // Links may carry a folder: "Fächer/Mathe/Mathe"
        var kurz = key.split("/").pop(); pfad = v.index[kurz];
        if (pfad && pfad.toLowerCase().indexOf(key) < 0) pfad = v.index[kurz];
      }
      if (!pfad) return "";
      return K.adresse("notiz", encodeURIComponent(pfad)) + (abschnitt ? "~" + encodeURIComponent(abschnitt) : "");
    };
  }
  function rahmen(inhalt, aktiv, v) {
    return '<div class="obsidian"><aside class="vault-baum' + (aktiv ? " zu" : "") + '" id="vault-baum" aria-label="Notizen">' + baumHtml(v.tree, aktiv, 0) + "</aside><div>" + inhalt + "</div></div>";
  }
  function ohneVault(text) {
    return "<h1>🗂️ Obsidian</h1>" + (U.hinweisServer("Der Obsidian-Vault") || '<p class="hinweis karte-hinweis">' + esc(text || "Der Vault-Ordner wurde nicht gefunden.") + ' Pfad in den <a href="#einstellungen">Einstellungen</a> (Speicher &amp; Datenschutz) prüfen: <code>pipeline/config.local.json</code> → <code>vault_dir</code>.</p>');
  }
  FB.seite("obsidian", function () {
    app.innerHTML = '<h1>🗂️ Obsidian</h1><p class="hinweis">Lade Vault …</p>';
    if (!lokal.aktiv) { app.innerHTML = ohneVault(); return; }
    baum().then(function (v) {
      if (K.seite() !== "obsidian") return;
      if (!v.available) { app.innerHTML = ohneVault("Der Vault-Ordner " + v.root + " wurde nicht gefunden."); return; }
      var start = v.index["00 start"] || Object.keys(v.index).map(function (k) { return v.index[k]; }).filter(function (p) { return /\.md$/i.test(p) && p.indexOf("/") < 0; })[0];
      var faecher = FB.faecher.map(function (f) { var p = v.index[f.name.toLowerCase()]; return p ? '<a class="fach-mini" href="' + esc(K.adresse("notiz", encodeURIComponent(p))) + '"' + U.fachStyle(f) + '><span style="font-size:26px">' + U.emoji(f) + "</span><b>" + esc(f.name) + "</b></a>" : ""; }).join("");
      var inhalt = '<section class="note"><div class="note-kopf"><div><h1 style="margin:0">Dein Vault</h1><p class="unter" style="margin:4px 0 0">' + esc(v.root) + '</p></div><a class="knopf klein" href="obsidian://open?vault=' + encodeURIComponent(v.root.split(/[\\/]/).pop()) + '">In Obsidian öffnen</a></div>' +
        (start ? '<p><a class="knopf primaer" href="' + esc(K.adresse("notiz", encodeURIComponent(start))) + '">📄 ' + esc(start.replace(/\.md$/i, "")) + " öffnen</a></p>" : "") +
        (faecher ? "<h2>Fächer</h2><div class=\"fach-reihe\">" + faecher + "</div>" : "") +
        '<p class="hinweis klein">Nur lesen: Änderungen machst du in Obsidian, hier erscheinen sie beim nächsten Öffnen.</p></section>';
      app.innerHTML = rahmen(inhalt, null, v);
    }).catch(function (e) { app.innerHTML = ohneVault(e.message); });
  });
  FB.seite("notiz", function (id) {
    var teile = String(id).split("~"), pfad = teile[0], anker = teile[1] || "";
    app.innerHTML = '<p class="hinweis">Lade Notiz …</p>';
    if (!lokal.aktiv) { app.innerHTML = ohneVault(); return; }
    baum().then(function (v) {
      return lokal.api("/api/vault/note?path=" + encodeURIComponent(pfad)).then(function (r) { return r.json(); }).then(function (note) {
        if (K.seite() !== "notiz") return;
        var fm = note.frontmatter || {}, farbe = typeof fm.farbe === "string" && /^#[0-9a-fA-F]{6}$/.test(fm.farbe) ? fm.farbe : fachFarbe(String(fm.fach || ""));
        var chips = Object.keys(fm).filter(function (k) { return k !== "cssclasses"; }).map(function (k) {
          var wert = fm[k]; if (Array.isArray(wert)) wert = wert.join(", ");
          return wert === "" || wert == null ? "" : "<span><b>" + esc(k) + ":</b> " + esc(String(wert)) + "</span>";
        }).join("");
        var html = FBMarkdown.render(note.markdown, { resolveLink: resolver(v), rawUrl: function (p) { var rel = p; if (p.indexOf("/") < 0 && note.ordner) { var kandidat = v.index[p.toLowerCase()]; rel = kandidat || (note.ordner + "/" + p); } return lokal.rawUrl(rel); } });
        var inhalt = '<section class="note"' + (farbe ? ' style="--fachfarbe:' + esc(farbe) + ';border-top:6px solid ' + esc(farbe) + '"' : "") + '><div class="note-kopf"><div>' + U.breadcrumb([["Obsidian", "#obsidian"]].concat(note.ordner ? note.ordner.split("/").map(function (o) { return [o, null]; }) : [])) + '<h1 style="margin:0">' + esc(note.name) + '</h1></div><div class="knopfreihe" style="margin:0"><button class="knopf klein vault-umschalter" data-aktion="vault-baum">Notizen</button><a class="knopf klein" href="' + esc(note.obsidian) + '">In Obsidian öffnen</a></div></div>' +
          (chips ? '<div class="frontmatter">' + chips + "</div>" : "") + html +
          '<p class="hinweis klein" style="margin-top:18px">Geändert ' + esc(new Date(note.geaendert * 1000).toLocaleString("de-AT", { dateStyle: "medium", timeStyle: "short" })) + " · " + esc(note.path) + "</p></section>";
        app.innerHTML = rahmen(inhalt, pfad, v);
        if (anker) { var ziel = document.getElementById(FBMarkdown.anker(decodeURIComponent(anker))); if (ziel) ziel.scrollIntoView(); }
        var aktiv = document.querySelector('.vault-baum a[aria-current="page"]');
        if (aktiv) aktiv.scrollIntoView({ block: "center" });
      });
    }).catch(function (e) { app.innerHTML = '<h1>🗂️ Obsidian</h1><p class="hinweis karte-hinweis">' + esc(e.message) + ' <a href="#obsidian">Zur Übersicht</a></p>'; });
  });
  FB.aktion("vault-baum", function () { var b = document.getElementById("vault-baum"); if (b) b.classList.toggle("zu"); });

  /* ---------- Progress & data ---------- */
  function wochenBalken() {
    var s = K.stand, tage = [], max = 1;
    for (var i = 13; i >= 0; i--) { var d = K.datumPlus(-i), xp = s.xp[d] || 0; tage.push({ d: d, xp: xp }); max = Math.max(max, xp); }
    return '<div class="xp-wochen" role="img" aria-label="XP der letzten 14 Tage">' + tage.map(function (t) {
      var wt = new Date(t.d + "T00:00:00").toLocaleDateString("de-AT", { weekday: "narrow" });
      return '<div class="xp-tag' + (t.xp >= s.tagesziel ? " ziel" : "") + '" title="' + esc(t.d) + ": " + t.xp + ' XP"><i style="height:' + Math.max(4, Math.round(100 * t.xp / max)) + '%"></i><small>' + esc(wt) + "</small></div>";
    }).join("") + "</div>";
  }
  FB.seite("daten", function () {
    var s = K.stand, tage = K.lerntageInFolge(), gesamtXp = Object.keys(s.xp).reduce(function (a, d) { return a + s.xp[d]; }, 0);
    var h = "<h1>📈 Fortschritt &amp; Daten</h1><p class=\"unter\">Alles bleibt lokal in diesem Browser.</p>";
    h += '<div class="kennzahlen"><div class="kennzahl"><b>🔥 ' + tage + '</b><span>Lerntage in Folge</span></div><div class="kennzahl"><b>' + K.xpHeute() + " / " + s.tagesziel + '</b><span>XP heute</span></div><div class="kennzahl"><b>' + gesamtXp + '</b><span>XP insgesamt</span></div><div class="kennzahl"><b>' + Object.keys(s.tage).length + "</b><span>Lerntage gesamt</span></div></div>";
    h += "<h2>Letzte 14 Tage</h2>" + wochenBalken();
    h += '<h2>Wertungen und Rekorde</h2><table class="verlauf"><tr><th>Bereich</th><th>♟ Wertung</th><th>Rang</th><th>🔥 Serie</th><th>⚡ 1 min</th><th>⚡ 3 min</th></tr>';
    ["alle"].concat(FB.faecher.map(function (f) { return f.id; })).forEach(function (b) {
      var sp = K.spieler(b);
      h += "<tr><td>" + esc(K.bereichTitel(b)) + "</td><td>" + sp.r + " <small>(Bestwert " + (sp.best || sp.r) + ")</small></td><td>" + esc(K.rang(sp.r)) + "</td><td>" + K.rekord("serie:" + b) + "</td><td>" + K.rekord("sprint60:" + b) + "</td><td>" + K.rekord("sprint180:" + b) + "</td></tr>";
    });
    h += "</table><h2>Karteikasten je Fach</h2>";
    FB.faecher.forEach(function (f) {
      var z = K.zaehle(f.karten || []);
      h += '<div class="box" style="border-left:6px solid ' + esc(f.farbe || "var(--akzent)") + '"><h3>' + U.emoji(f) + " " + esc(f.name) + "</h3><p>" + z.gesamt + " Fragen · " + z.sicher + " sicher · " + z.lernt + " am Lernen · " + z.schwach + " schwach · " + z.neu + " neu</p>" + K.balken(z) + "</div>";
    });
    h += "<h2>Letzte Runden</h2>";
    if (s.verlauf.length) {
      h += '<table class="verlauf"><tr><th>Datum</th><th>Runde</th><th>Fragen</th><th>Ergebnis</th></tr>' + s.verlauf.slice(0, 25).map(function (v) {
        var pr = v.anzahl ? Math.round(100 * (v.gewusst + 0.5 * v.teilweise) / v.anzahl) : 0;
        return "<tr><td>" + esc(new Date(v.datum).toLocaleString("de-AT", { dateStyle: "short", timeStyle: "short" })) + "</td><td>" + esc(v.titel) + "</td><td>" + v.anzahl + "</td><td>" + pr + " %</td></tr>";
      }).join("") + "</table>";
    } else h += '<p class="hinweis">Noch keine Runden.</p>';
    h += '<div class="box"><h3>Schwache Fragen für die KI</h3><p>Kopiert eine Liste deiner schwachen Fragen. In den Chat mit einer KI einfügen, dann fragt sie dich gezielt ab.</p>' +
      '<button class="knopf" data-aktion="schwach-kopieren">Liste kopieren</button><span class="meldung" id="kopiert"></span><textarea class="eigene" id="schwachtext" style="margin-top:10px" readonly hidden></textarea></div>';
    h += '<div class="box" id="sicherung"><h3>Sicherung</h3><p>Lernstand sichern oder auf ein anderes Gerät übernehmen: hier kopieren, dort unter „Lernstand einfügen“ einsetzen. Oder als Datei sichern und anderswo einspielen.</p>' +
      '<div class="knopfreihe"><button class="knopf" data-aktion="stand-kopieren">Lernstand kopieren</button><button class="knopf" data-aktion="stand-einfuegen">Lernstand einfügen</button>' +
      (K.EINGEBETTET ? "" : '<button class="knopf" data-aktion="export">Als Datei sichern</button>') +
      '<label class="knopf">Datei einspielen<input type="file" id="importdatei" accept="application/json,.json" hidden></label><button class="knopf" data-aktion="zuruecksetzen">Alles zurücksetzen</button></div>' +
      '<span class="meldung" id="stand-meldung"></span><textarea id="standtext" readonly hidden></textarea>' +
      '<div class="einfuegen" id="einfuegen" hidden><textarea id="standeingabe" placeholder="Kopierten Lernstand hier einfügen"></textarea><div class="knopfreihe"><button class="knopf primaer" data-aktion="stand-uebernehmen">Übernehmen</button></div></div></div>';
    app.innerHTML = h;
    document.getElementById("importdatei").onchange = function (ev) {
      var datei = ev.target.files[0];
      if (!datei) return;
      var r = new FileReader();
      r.onload = function () { K.uebernimmStand(r.result, document.querySelector("#sicherung .knopfreihe")); };
      r.readAsText(datei);
    };
  });
  function schwachText() {
    var zeilen = [];
    FB.faecher.forEach(function (f) {
      var sw = (f.karten || []).filter(function (k) { var st = K.status(k); return st === "schwach" || (st === "lernt" && (K.stand.karten[k.id].falsch || 0) > 0); });
      if (!sw.length) return;
      zeilen.push("## " + f.name);
      sw.forEach(function (k) { zeilen.push("- " + k.frage + " (" + (k.thema || "") + ")"); });
      zeilen.push("");
    });
    return zeilen.length ? "Fächerbündel – meine schwachen Fragen (Stand " + K.heuteIso() + "). Bitte frag mich diese ab:\n\n" + zeilen.join("\n") : "";
  }
  FB.aktion("schwach-kopieren", function () {
    var t = schwachText(), m = document.getElementById("kopiert");
    if (!t) { m.textContent = "Noch keine schwachen Fragen."; return; }
    K.kopiere(t, document.getElementById("schwachtext"), m, "Kopiert.");
  });
  FB.aktion("stand-kopieren", function () { K.kopiere(JSON.stringify(K.stand), document.getElementById("standtext"), document.getElementById("stand-meldung"), "Kopiert. In der anderen Fassung unter „Lernstand einfügen“ einsetzen."); });
  FB.aktion("stand-einfuegen", function () { document.getElementById("einfuegen").hidden = false; document.getElementById("standeingabe").focus(); });
  FB.aktion("stand-uebernehmen", function () { K.uebernimmStand(document.getElementById("standeingabe").value, document.querySelector("#sicherung .knopfreihe")); });
  FB.aktion("export", function () {
    var blob = new Blob([JSON.stringify(K.stand, null, 1)], { type: "application/json" }), link = document.createElement("a");
    link.href = URL.createObjectURL(blob); link.download = "faecherbuendel-lernstand-" + K.heuteIso() + ".json";
    document.body.appendChild(link); link.click(); link.remove();
  });
  FB.aktion("zuruecksetzen", function (el) {
    K.rueckfrage(el.closest(".knopfreihe"), "Wirklich den gesamten Lernstand löschen? Das lässt sich nicht rückgängig machen.", "Ja, alles löschen", function () {
      K.setStand({}); FB.kopfAktualisieren(); K.route(); K.melde("Lernstand gelöscht.");
    });
  });
})();
