/* Fächerbündel – settings page: uploads, AI connection, transcription setup, storage.
   Talks to the local server (pipeline/local_app.py). The quiz, material and Obsidian reader live in
   the other scripts; this file only drives the static settings section in index.html. All text is
   German for the learner; the server reports its states in English (Ready, Running, …), mapped below. */
(function () {
  "use strict";
  var state, busy = false, selecting = false, selection = [], skipped = [], selectionVersion = 0, setup;
  var $ = function (id) { return document.getElementById(id); };
  var STATUS = { Ready: "Bereit", "Needs setup": "Einrichtung nötig", Failed: "Fehlgeschlagen", Running: "Läuft", Done: "Fertig", Cancelled: "Abgebrochen", Idle: "Bereit", Queued: "Wartet", Error: "Fehler", Connected: "Verbunden", "Not tested": "Nicht getestet", Transcribing: "Transkribiert", Generating: "Erstellt Material", Extracting: "Liest Text", Processing: "Verarbeitet" };
  function de(s) { return STATUS[s] || s; }
  if (!/^https?:$/.test(location.protocol)) {
    $("local-offline").hidden = false;
    $("settings-offline").hidden = false;
    return;
  }
  function status(text, error) { var el = $("local-status"); el.textContent = text; el.classList.toggle("local-error", !!error); }
  function settingStatus(text, error) { var el = $("settings-status"); el.textContent = text; el.classList.toggle("local-error", !!error); }
  async function request(path, options) {
    var response = await fetch(path, options);
    if (!response.ok) {
      var err = {};
      try { err = await response.json(); } catch (e) { /* no body */ }
      throw new Error(err.error || "Anfrage fehlgeschlagen.");
    }
    return response;
  }
  function headers(extra) { return Object.assign({ "X-FB-Token": state.token }, extra || {}); }
  async function post(path, value) {
    return (await request(path, { method: "POST", headers: headers({ "Content-Type": "application/json" }), body: JSON.stringify(value || {}) })).json();
  }
  var FELDER = ["provider", "model", "endpoint", "mode", "language", "lmstudio_reasoning"];
  function providerUI() {
    var provider = $("ai-provider").value;
    $("chatgpt-connect").hidden = provider !== "chatgpt";
    $("api-key-fields").hidden = !["openai", "claude", "lmstudio"].includes(provider);
    $("discover-models").hidden = ["openai", "claude"].includes(provider);
    $("provider-help").textContent = {
      chatgpt: "Offizielle Anmeldung für diese quelloffene lokale App. Braucht einen passenden ChatGPT-Plan mit Erlaubnis, keinen API-Schlüssel. Fehlen die Anmelde-Komponenten, zuerst unten installieren.",
      ollama: "Gratis und privat: Ollama und ein Chat-Modell installieren, lokalen Server starten, dann unten Modelle laden. Das Modell lädt Ollama, nicht diese App.",
      lmstudio: "LM Studio installieren, ein Chat-Modell laden und den lokalen API-Server starten. Großes Kontextfenster wählen (z. B. 32.768 Tokens).",
      claude: "Claude-API-Schlüssel laufen über die API-Abrechnung, nicht über ein Abo. Es können Kosten entstehen.",
      openai: "Ein OpenAI-API-Schlüssel läuft über die API-Abrechnung. Für den ChatGPT-Plan die ChatGPT-Anmeldung wählen."
    }[provider];
  }
  function config() {
    var value = {};
    FELDER.forEach(function (key) { value[key] = $("ai-" + key).value; });
    value.api_key = $("ai-key").value;
    value.clear_key = $("ai-clear-key").checked;
    return value;
  }
  function unsavedUI() {
    if (!state) return;
    var current = config(), changed = FELDER.some(function (key) { return current[key] !== state.settings[key]; }) || !!current.api_key || current.clear_key;
    $("settings-unsaved").hidden = !changed;
  }
  async function saveConfig() {
    await post("/api/settings", config());
    $("ai-key").value = "";
    $("ai-clear-key").checked = false;
    await refresh(true);
  }
  function renderSetup(value) {
    setup = value;
    var bereit = value.status === "Ready";
    $("settings-readiness").textContent = de(value.status);
    $("setup-badge").textContent = de(value.status);
    $("setup-badge").className = "badge " + (bereit ? "gut" : value.status === "Failed" ? "schlecht" : "");
    $("upload-setup-hint").textContent = bereit ? "Bereit – wähle unten dein Material." : "Stand: " + de(value.status) + ". Notizen gehen, sobald eine KI verbunden ist; Audio braucht zusätzlich die Transkription unten.";
    $("connection-status").textContent = de(value.connection.status) + " · " + value.connection.message;
    var c = value.components;
    $("component-status").textContent = c.free_gb + " GB frei · " + (c.available ? "Komponenten und Modell vorhanden (Bereitschaftstest möglich)." : "Fehlt: " + c.missing.join(", ") + (c.model_cached ? "" : " · Whisper-Modell Large v3"));
    $("device-status").textContent = c.device;
    $("credential-storage").textContent = c.credential_storage;
    var task = value.task, running = task.status === "Running";
    $("setup-status").textContent = de(task.status) + " · " + task.message;
    $("setup-status").classList.toggle("local-error", task.status === "Failed");
    var progress = $("setup-progress");
    if (running) progress.removeAttribute("value"); else progress.value = task.status === "Done" ? 4 : 0;
    $("setup-cancel").hidden = !running;
    $("setup-retry").hidden = !["Failed", "Cancelled"].includes(task.status);
    ["setup-install", "setup-test", "test-connection", "oauth-connect", "oauth-select", "oauth-signout", "discover-models"].forEach(function (id) { $(id).disabled = running; });
    document.querySelector('#ai-settings button[type="submit"]').disabled = running;
    var picker = $("chatgpt-account"), selected = picker.value, signature = JSON.stringify(value.oauth.accounts);
    if (picker.dataset.accounts !== signature) {
      picker.replaceChildren(new Option("ChatGPT-Konto hinzufügen", ""));
      value.oauth.accounts.forEach(function (account) { picker.add(new Option(account.label + (account.connected ? "" : " (abgemeldet)"), account.id)); });
      picker.value = selected || value.oauth.active;
      picker.dataset.accounts = signature;
    }
    $("oauth-status").textContent = value.oauth.status + (value.oauth.active ? " · Aktive Registrierung: …" + value.oauth.active.slice(-8) : "");
    $("oauth-select").disabled = running || !picker.value;
    $("oauth-signout").disabled = running || !value.oauth.active;
    unsavedUI();
  }
  function fachFarbe(name) {
    var f = (window.FB && FB.faecher || []).filter(function (x) { return x.name.toLowerCase() === String(name).toLowerCase() || (x.kuerzel || "").toLowerCase() === String(name).toLowerCase(); })[0];
    return f ? f.farbe : "";
  }
  function renderJobs(jobs) {
    var list = $("local-jobs");
    list.replaceChildren();
    if (!jobs.length) { var leer = document.createElement("li"); leer.className = "hinweis"; leer.textContent = "Noch keine Stunden hochgeladen."; list.append(leer); return; }
    jobs.slice().reverse().forEach(function (job) {
      var item = document.createElement("li"), label = document.createElement("p"), farbe = fachFarbe(job.subject);
      if (farbe) item.style.borderLeft = "5px solid " + farbe;
      label.className = "job-titel"; label.textContent = job.subject + " · " + job.date;
      var st = document.createElement("p"); st.className = "job-status"; st.textContent = de(job.status) + (job.count ? " · " + job.count + " Fragen" : "");
      item.append(label, st);
      if (job.source_path) { var source = document.createElement("p"); source.className = "job-status"; source.textContent = job.source_path + (job.import_id ? " · Import " + String(job.import_id).slice(-8) : ""); item.append(source); }
      if (job.error) { var error = document.createElement("p"); error.className = "local-error"; error.textContent = job.error; item.append(error); }
      if (job.status === "Done") {
        if (job.imported) { var imported = document.createElement("p"); imported.className = "job-status"; imported.textContent = "Bestehendes Quiz übernommen; die Originaldateien liegen in der privaten Sicherung."; item.append(imported); }
        (job.imported ? [] : [["Zusammenfassung", "zusammenfassung.md"], ["Transkript", "transcript.md"], ["Offene Fragen", "fragen.md"]]).forEach(function (pair) {
          var button = document.createElement("button");
          button.type = "button"; button.className = "knopf klein"; button.textContent = pair[0];
          button.addEventListener("click", async function () {
            try {
              var response = await request("/api/result/" + job.id + "/" + pair[1], { headers: headers() });
              $("local-result").textContent = await response.text();
              $("local-result-details").open = true;
              $("local-result-details").scrollIntoView({ behavior: "smooth" });
            } catch (e) { status(e.message, true); }
          });
          item.append(button);
        });
        var learn = document.createElement("a"); learn.className = "knopf klein primaer"; learn.href = "#faecher"; learn.textContent = "Fragen neu laden";
        learn.addEventListener("click", function (ev) { ev.preventDefault(); location.hash = "faecher"; location.reload(); });
        item.append(learn);
      }
      list.append(item);
    });
  }
  async function refresh(first) {
    var response = await request("/api/state");
    state = await response.json();
    if (first) {
      FELDER.forEach(function (key) { $("ai-" + key).value = state.settings[key] || (key === "language" ? "de" : key === "lmstudio_reasoning" ? "default" : ""); });
      $("local-data-dir").textContent = state.data_dir;
      $("local-stoff-dir").textContent = state.stoff_dir + (state.stoff_available ? "" : " (nicht gefunden)");
      $("local-vault-dir").textContent = state.vault_dir + (state.vault_available ? "" : " (nicht gefunden)");
      $("ai-key").placeholder = state.has_key ? "Lokal gespeichert (leer lassen, um ihn zu behalten)" : "API-Schlüssel (nur Cloud-Anbieter)";
      providerUI();
    }
    renderJobs(state.jobs);
    renderSelection();
    renderSetup(await (await request("/api/setup")).json());
  }
  $("ai-settings").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    try { await saveConfig(); settingStatus("Einstellungen lokal gespeichert. Keine Testanfrage, keine Kosten."); }
    catch (e) { settingStatus(e.message, true); }
  });
  $("ai-provider").addEventListener("change", function (ev) {
    if (ev.target.value === "ollama") $("ai-endpoint").value = "http://127.0.0.1:11434";
    if (ev.target.value === "lmstudio") $("ai-endpoint").value = "http://127.0.0.1:1234";
    $("ai-key").value = ""; $("ai-model").value = ""; $("ai-models").replaceChildren();
    providerUI(); unsavedUI();
  });
  $("ai-settings").addEventListener("input", unsavedUI);
  $("ai-settings").addEventListener("change", unsavedUI);
  $("chatgpt-account").addEventListener("change", function () { if (setup) renderSetup(setup); });
  async function action(kind) {
    try {
      var consent = $(kind === "install" ? "download-consent" : "test-cloud-consent").checked;
      await post("/api/setup/start", { kind: kind, consent: consent });
      settingStatus("Gestartet – der Fortschritt steht unter „Transkription vorbereiten“."); await refresh(false);
    } catch (e) { settingStatus(e.message, true); }
  }
  $("setup-install").addEventListener("click", function () { action("install"); });
  $("setup-test").addEventListener("click", function () { action("readiness"); });
  $("test-connection").addEventListener("click", function () { action("connection"); });
  $("setup-retry").addEventListener("click", function () { if (setup) action(setup.task.kind); });
  $("setup-cancel").addEventListener("click", async function () {
    try { await post("/api/setup/cancel"); await refresh(false); } catch (e) { settingStatus(e.message, true); }
  });
  $("discover-models").addEventListener("click", async function () {
    try {
      await saveConfig();
      var value = await post("/api/models"), list = $("ai-models");
      list.replaceChildren();
      value.models.forEach(function (model) { list.append(new Option(model.name, model.id)); });
      if (!$("ai-model").value && value.models.length) $("ai-model").value = value.models[0].id;
      settingStatus(value.models.length ? "Modelle gefunden. Eines wählen und speichern." : "Keine Modelle gefunden. Chat-Modell installieren bzw. laden und noch einmal versuchen.", !value.models.length);
    } catch (e) { settingStatus(e.message, true); }
  });
  $("oauth-connect").addEventListener("click", async function () {
    var tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    try {
      var result = await post("/api/oauth/start", { account: $("chatgpt-account").value });
      if (tab) tab.location = result.url; else location.assign(result.url);
      settingStatus("Anmeldung im Browser abschließen, dann hier Modelle laden.");
    } catch (e) { if (tab) tab.close(); settingStatus(e.message, true); }
  });
  $("oauth-select").addEventListener("click", async function () {
    try { await post("/api/oauth/select", { account: $("chatgpt-account").value }); await refresh(false); settingStatus("Aktives Konto gewechselt. Modelle laden und eines speichern."); } catch (e) { settingStatus(e.message, true); }
  });
  $("oauth-signout").addEventListener("click", async function () {
    try { var result = await post("/api/oauth/signout"); await refresh(false); settingStatus(result.message); } catch (e) { settingStatus(e.message, true); }
  });

  /* ---------- File and folder selection (preview first, upload only on click) ---------- */
  var supported = /\.(wav|mp3|m4a|ogg|flac|webm|mp4|pdf|pptx?|docx|txt|md)$/i;
  function pathError(path) {
    if (!path || path.length > 1024 || /[\\\x00-\x1f\x7f]/.test(path)) return "Ungültiger relativer Pfad";
    var parts = path.split("/");
    if (parts.length > 20) return "Mehr als 20 Ordnerebenen";
    if (parts.some(function (part) {
      return !part || part[0] === "." || part !== part.trim() || part.endsWith(".") || /[:<>"|?*]/.test(part) ||
        /^(node_modules|__pycache__|\$recycle.bin|system volume information|windows|appdata|program files|programdata)$/i.test(part) ||
        /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part) ||
        /(^|[._ -])(credentials?|secrets?|tokens?|passwords?|id_rsa|id_ed25519)([._ -]|$)/i.test(part);
    })) return "Versteckter, System- oder Zugangsdaten-Pfad";
    return "";
  }
  function renderSelection() {
    var list = $("import-files"), ignored = $("import-skipped");
    list.replaceChildren(); ignored.replaceChildren();
    var names = {}, bytes = 0;
    selection.forEach(function (entry) { names[entry.file.name.toLowerCase()] = (names[entry.file.name.toLowerCase()] || 0) + 1; });
    selection.forEach(function (entry) {
      bytes += entry.file.size;
      var li = document.createElement("li"); li.textContent = entry.path + " · " + entry.file.size.toLocaleString("de-AT") + " Bytes" + (names[entry.file.name.toLowerCase()] > 1 ? " · gleicher Dateiname, wird getrennt gespeichert" : ""); list.append(li);
    });
    skipped.forEach(function (entry) { var li = document.createElement("li"); li.textContent = entry; ignored.append(li); });
    $("import-summary").textContent = selecting ? "Lese Ordner lokal ein …" : selection.length + " gewählt · " + (bytes / 1048576).toFixed(2) + " MiB · " + skipped.length + " übersprungen. Nichts wird gesendet, bis du auf „Auswahl verarbeiten“ klickst.";
    var currentBackend = state && Number.isInteger(state.max_import_files);
    $("upload-button").disabled = busy || selecting || !selection.length || !currentBackend;
    ["lesson-files", "lesson-folder", "import-clear"].forEach(function (id) { $(id).disabled = busy || (id === "lesson-folder" && !("webkitdirectory" in $(id))); });
    if (state) {
      var cloud = ["openai", "claude", "chatgpt"].includes(state.settings.provider);
      $("import-provider").textContent = !currentBackend ? "Server-Update ausständig: Laufende Stunden werden fertig, neue Importe gehen erst nach einem Neustart des Servers." :
        "Verarbeitung mit (gespeicherte Einstellung): " + state.settings.provider + " / " + (state.settings.model || "kein Modell") + (cloud ? ". Ausgelesener Text und relative Pfade gehen nach deiner Zustimmung an diesen Cloud-Anbieter." : ". Dateien und Text bleiben auf diesem Computer.");
    }
  }
  function clearSelection() {
    selectionVersion++; selection = []; skipped = []; selecting = false;
    $("lesson-files").value = ""; $("lesson-folder").value = "";
    renderSelection();
  }
  function addFile(file, path) {
    var reason = pathError(path);
    if (!reason && !supported.test(path)) reason = "Dateityp nicht unterstützt";
    if (!reason && !file.size) reason = "Leere Datei";
    if (!reason && file.size > state.max_upload) reason = "Größer als 512 MiB";
    if (!reason && selection.some(function (entry) { return entry.path.toLowerCase() === path.toLowerCase(); })) reason = "Gleicher relativer Pfad (erste Datei bleibt)";
    if (!reason && selection.length >= state.max_import_files) reason = "Höchstens 64 Dateien je Auswahl";
    if (!reason && selection.reduce(function (sum, entry) { return sum + entry.file.size; }, 0) + file.size > state.max_import_bytes) reason = "Höchstens 1 GiB je Auswahl";
    if (reason) skipped.push(path + " · " + reason); else selection.push({ file: file, path: path });
  }
  function selectFiles(files) {
    if (busy) return;
    files = Array.from(files);
    clearSelection();
    files.slice(0, 2048).forEach(function (file) { addFile(file, file.webkitRelativePath || file.name); });
    if (files.length > 2048) skipped.push("Nach 2.048 Einträgen abgebrochen. Wähle einen kleineren Ordner nur mit Unterricht.");
    if (!files.length) skipped.push("Keine Dateien gefunden (leerer Ordner oder Auswahl abgebrochen).");
    renderSelection();
  }
  async function selectDrop(transfer) {
    if (busy) return;
    var entries = Array.from(transfer.items || []).filter(function (item) { return item.kind === "file"; }).map(function (item) { return item.webkitGetAsEntry ? item.webkitGetAsEntry() : null; });
    var fallback = Array.from(transfer.files || []);
    if (!entries.length || entries.some(function (entry) { return !entry; })) {
      selectFiles(fallback); skipped.push("Ordner-Ablegen geht in diesem Browser nicht. Für Unterordner „Ordner wählen“ nutzen; einzelne Dateien stehen oben."); renderSelection(); return;
    }
    clearSelection(); selecting = true; renderSelection();
    var version = selectionVersion, visited = 0;
    async function walk(entry, prefix) {
      if (version !== selectionVersion) return;
      if (++visited > 2048) throw new Error("Nach 2.048 Einträgen abgebrochen.");
      var path = prefix + entry.name, error = pathError(path);
      if (error) { skipped.push(path + " · " + error); return; }
      if (entry.isFile) {
        try {
          var file = await new Promise(function (resolve, reject) { entry.file(resolve, reject); });
          if (version === selectionVersion) addFile(file, path);
        } catch (e) { if (version === selectionVersion) skipped.push(path + " · Datei nicht lesbar"); }
      } else if (entry.isDirectory) {
        var reader = entry.createReader(), count = 0, children;
        do {
          children = await new Promise(function (resolve, reject) { reader.readEntries(resolve, reject); });
          if (version !== selectionVersion) return;
          count += children.length;
          for (var child of children) await walk(child, path + "/");
        } while (children.length);
        if (!count) skipped.push(path + "/ · Leerer Ordner");
      } else skipped.push(path + " · Nicht unterstützter Eintrag");
    }
    try { for (var entry of entries) await walk(entry, ""); }
    catch (e) { if (version === selectionVersion) skipped.push("Ordner konnte nicht ganz gelesen werden. " + (visited > 2048 ? "Zu viele Einträge – kleineren Ordner wählen." : "Zugriff prüfen oder „Ordner wählen“ nutzen.")); }
    if (version === selectionVersion) { selecting = false; renderSelection(); }
  }
  async function upload() {
    if (busy) return;
    if (!Number.isInteger(state.max_import_files)) { status("Server nach den laufenden Stunden neu starten, dann geht der Ordner-Import.", true); return; }
    if (selecting || !selection.length) { status("Zuerst Dateien oder einen Ordner wählen und die Vorschau prüfen.", true); return; }
    var subject = $("lesson-subject").value.trim(), date = $("lesson-date").value;
    if (!subject || !date) { status("Fach und Datum der Stunde eintragen.", true); return; }
    if (!state.settings.model) { status("Zuerst unter „KI verbinden“ ein Modell speichern.", true); return; }
    if (["openai", "claude", "chatgpt"].includes(state.settings.provider) && !$("cloud-consent").checked) {
      status("Bitte bestätigen, dass der Text an den Cloud-Anbieter gehen darf – oder ein lokales Modell wählen.", true); return;
    }
    busy = true;
    renderSelection();
    var importId = crypto.randomUUID().replace(/-/g, ""), sent = 0, consent = $("cloud-consent").checked;
    try {
      while (selection.length) {
        var entry = selection[0], file = entry.file;
        status("Lade " + entry.path + " hoch …");
        await request("/api/upload", { method: "POST", headers: headers({ "X-File-Name": encodeURIComponent(file.name), "X-Source-Path": encodeURIComponent(entry.path), "X-Import-Id": importId, "X-Subject": encodeURIComponent(subject), "X-Lesson-Date": date, "X-Cloud-Consent": consent ? "true" : "false", "Content-Type": "application/octet-stream" }), body: file });
        selection.shift(); sent++; renderSelection();
      }
      status(sent + (sent === 1 ? " Datei" : " Dateien") + " in der Warteschlange. Du kannst weiterlernen, während sie verarbeitet werden.");
      await refresh(false);
    } catch (e) { status(sent + " Dateien in der Warteschlange; der Rest bleibt in der Vorschau. " + e.message, true); }
    finally { busy = false; renderSelection(); }
  }
  $("lesson-upload").addEventListener("submit", function (ev) { ev.preventDefault(); upload(); });
  $("lesson-files").addEventListener("change", function (ev) { selectFiles(ev.target.files); });
  $("lesson-folder").addEventListener("change", function (ev) { selectFiles(ev.target.files); });
  $("import-clear").addEventListener("click", function () { if (!busy) clearSelection(); });
  if (!("webkitdirectory" in $("lesson-folder"))) {
    $("lesson-folder").disabled = true;
    $("folder-support").textContent = "Dieser Browser kann keine Ordner wählen. „Dateien wählen“ nutzen oder einen aktuellen Browser.";
  }
  var drop = $("lesson-drop");
  ["dragenter", "dragover"].forEach(function (event) { drop.addEventListener(event, function (ev) { ev.preventDefault(); drop.classList.add("local-drag"); }); });
  ["dragleave", "drop"].forEach(function (event) { drop.addEventListener(event, function (ev) { ev.preventDefault(); drop.classList.remove("local-drag"); }); });
  drop.addEventListener("drop", function (ev) { selectDrop(ev.dataTransfer); });
  var now = new Date();
  $("lesson-date").value = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  refresh(true).then(function () {
    $("settings-online").hidden = false;
    setInterval(function () { refresh(false).catch(function () { status("Verbindung zum lokalen Server verloren. Mit Start-Faecherbuendel.cmd neu starten.", true); }); }, 4000);
  }).catch(function (e) { console.error("Einstellungen: lokaler Server nicht erreichbar oder Antwort unerwartet –", e); $("local-offline").hidden = false; $("settings-offline").hidden = false; });
})();
