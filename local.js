/* Optional local ingestion UI. The original offline quiz continues to work without a server. */
(function () {
  "use strict";
  var panel = document.getElementById("local-panel"), state, busy = false, selecting = false, selection = [], skipped = [], selectionVersion = 0;
  var dialog = document.getElementById("settings-dialog"), trigger = document.getElementById("settings-open"), setup;
  trigger.addEventListener("click", function () { dialog.showModal(); });
  document.getElementById("settings-close").addEventListener("click", function () { dialog.close(); });
  document.getElementById("settings-progress-link").addEventListener("click", function () { dialog.close(); });
  dialog.addEventListener("close", function () { trigger.focus(); });
  dialog.addEventListener("keydown", function (ev) {
    if (ev.key !== "Tab") return;
    var items = Array.from(dialog.querySelectorAll('button, input, select, summary, a[href], [tabindex="0"]')).filter(function (el) {
      if (el.disabled || el.getClientRects().length === 0) return false;
      for (var parent = el.parentElement; parent && parent !== dialog; parent = parent.parentElement) {
        if (parent.tagName === "DETAILS" && !parent.open && !(el.tagName === "SUMMARY" && el.parentElement === parent)) return false;
      }
      return true;
    });
    if (!items.length) return;
    var index = items.indexOf(document.activeElement);
    ev.preventDefault();
    items[(index + (ev.shiftKey ? -1 : 1) + items.length) % items.length].focus();
  });
  if (!/^https?:$/.test(location.protocol)) {
    document.getElementById("local-offline").hidden = false;
    document.getElementById("settings-offline").hidden = false;
    return;
  }
  function status(text, error) {
    var el = document.getElementById("local-status");
    el.textContent = text;
    el.classList.toggle("local-error", !!error);
  }
  async function request(path, options) {
    var response = await fetch(path, options);
    if (!response.ok) {
      var err = await response.json();
      throw new Error(err.error || "Request failed.");
    }
    return response;
  }
  function headers(extra) { return Object.assign({"X-FB-Token": state.token}, extra || {}); }
  function settingStatus(text, error) {
    var el = document.getElementById("settings-status");
    el.textContent = text; el.classList.toggle("local-error", !!error);
  }
  async function post(path, value) {
    return (await request(path, {method: "POST", headers: headers({"Content-Type": "application/json"}), body: JSON.stringify(value || {})})).json();
  }
  function providerUI() {
    var provider = document.getElementById("ai-provider").value;
    document.getElementById("chatgpt-connect").hidden = provider !== "chatgpt";
    document.getElementById("api-key-fields").hidden = !["openai", "claude", "lmstudio"].includes(provider);
    document.getElementById("discover-models").hidden = ["openai", "claude"].includes(provider);
    document.getElementById("provider-help").textContent = {
      chatgpt: "Official sign-in for this open-source local app. Eligible ChatGPT plan and explicit plan permission required; no API key. Install step 2 first if the secure sign-in components are missing.",
      ollama: "Free/private default: install Ollama and a chat model, then start its local server. Discover installed models below. Chat-model downloads are separate and are not automatic.",
      lmstudio: "Install LM Studio, load a chat model and start its local API server. Use a large enough context window (e.g. 32,768 tokens) for lessons and generated answers.",
      claude: "Claude API keys use separate API billing, not a consumer subscription. Claude organization OAuth needs developer registration and is not configured in this app.",
      openai: "An OpenAI API key uses separate API billing. For eligible ChatGPT plan usage choose ChatGPT sign-in instead."
    }[provider];
  }
  function unsavedUI() {
    if (!state) return;
    var current = config(), changed = ["provider", "model", "endpoint", "mode", "language", "lmstudio_reasoning"].some(function (key) { return current[key] !== state.settings[key]; }) || !!current.api_key || current.clear_key;
    document.getElementById("settings-unsaved").hidden = !changed;
  }
  function config() {
    var value = {};
    ["provider", "model", "endpoint", "mode", "language", "lmstudio_reasoning"].forEach(function (key) { value[key] = document.getElementById("ai-" + key).value; });
    value.api_key = document.getElementById("ai-key").value;
    value.clear_key = document.getElementById("ai-clear-key").checked;
    return value;
  }
  async function saveConfig() {
    await post("/api/settings", config());
    document.getElementById("ai-key").value = "";
    document.getElementById("ai-clear-key").checked = false;
    await refresh(true);
  }
  function renderSetup(value) {
    setup = value;
    document.getElementById("settings-readiness").textContent = value.status;
    document.getElementById("setup-badge").textContent = value.status;
    document.getElementById("upload-setup-hint").textContent = value.status === "Ready" ? "Ready. Choose your material below." : "Settings: " + value.status + ". You can process notes once AI is configured; audio also needs step 2.";
    document.getElementById("connection-status").textContent = value.connection.status + " · Saved connection: " + value.connection.message;
    var c = value.components;
    document.getElementById("component-status").textContent = c.free_gb + " GB free · " + (c.available ? "Components and model cached (run readiness to test)." : "Missing: " + c.missing.join(", ") + (c.model_cached ? "" : " · Whisper Large v3 model"));
    document.getElementById("device-status").textContent = c.device;
    document.getElementById("credential-storage").textContent = c.credential_storage;
    var task = value.task, running = task.status === "Running";
    document.getElementById("setup-status").textContent = task.status + " · " + task.message;
    document.getElementById("setup-status").classList.toggle("local-error", task.status === "Failed");
    var progress = document.getElementById("setup-progress");
    if (running) progress.removeAttribute("value"); else progress.value = task.status === "Done" ? 4 : 0;
    document.getElementById("setup-cancel").hidden = !running;
    document.getElementById("setup-retry").hidden = !["Failed", "Cancelled"].includes(task.status);
    ["setup-install", "setup-test", "test-connection", "oauth-connect", "oauth-select", "oauth-signout", "discover-models"].forEach(function (id) { document.getElementById(id).disabled = running; });
    document.querySelector('#ai-settings button[type="submit"]').disabled = running;
    var picker = document.getElementById("chatgpt-account"), selected = picker.value;
    var signature = JSON.stringify(value.oauth.accounts);
    if (picker.dataset.accounts !== signature) {
      picker.replaceChildren(new Option("Add a ChatGPT account", ""));
      value.oauth.accounts.forEach(function (account) { picker.add(new Option(account.label + (account.connected ? "" : " (signed out)"), account.id)); });
      picker.value = selected || value.oauth.active;
      picker.dataset.accounts = signature;
    }
    document.getElementById("oauth-status").textContent = value.oauth.status + (value.oauth.active ? " · Active registration: …" + value.oauth.active.slice(-8) : "");
    document.getElementById("oauth-select").disabled = running || !picker.value;
    document.getElementById("oauth-signout").disabled = running || !value.oauth.active;
    unsavedUI();
  }
  function renderJobs(jobs) {
    var list = document.getElementById("local-jobs");
    list.replaceChildren();
    jobs.slice().reverse().forEach(function (job) {
      var item = document.createElement("li"), label = document.createElement("p");
      label.textContent = job.subject + " · " + job.date + " · " + job.status + (job.count ? " · " + job.count + " questions" : "");
      item.append(label);
      if (job.source_path) {
        var source = document.createElement("p"); source.textContent = job.source_path + " · Import " + job.import_id.slice(-8); source.style.overflowWrap = "anywhere"; item.append(source);
      }
      if (job.error) {
        var error = document.createElement("p");
        error.className = "local-error"; error.textContent = job.error; item.append(error);
      }
      if (job.status === "Done") {
        if (job.imported) {
          var imported = document.createElement("p");
          imported.textContent = "Imported existing private quiz; original lesson files remain in the private backup.";
          item.append(imported);
        }
        (job.imported ? [] : [["Summary", "zusammenfassung.md"], ["Transcript", "transcript.md"], ["Open questions", "fragen.md"]]).forEach(function (pair) {
          var button = document.createElement("button");
          button.type = "button"; button.textContent = pair[0];
          button.addEventListener("click", async function () {
            try {
              var response = await request("/api/result/" + job.id + "/" + pair[1], {headers: headers()});
              var text = await response.text();
              document.getElementById("local-result").textContent = text;
              document.getElementById("local-result-details").open = true;
            } catch (e) { status(e.message, true); }
          });
          item.append(button);
        });
        var learn = document.createElement("a"); learn.href = "#start"; learn.textContent = "Reload quiz";
        learn.addEventListener("click", function (ev) { ev.preventDefault(); location.hash = "start"; location.reload(); });
        item.append(learn);
      }
      list.append(item);
    });
  }
  async function refresh(first) {
    var response = await request("/api/state");
    state = await response.json();
    if (first) {
      ["provider", "model", "endpoint", "mode", "language", "lmstudio_reasoning"].forEach(function (key) { document.getElementById("ai-" + key).value = state.settings[key] || (key === "language" ? "de" : key === "lmstudio_reasoning" ? "default" : ""); });
      document.getElementById("local-data-dir").textContent = state.data_dir;
      document.getElementById("ai-key").placeholder = state.has_key ? "Saved locally (leave blank to keep)" : "API key (cloud providers only)";
      providerUI();
    }
    renderJobs(state.jobs);
    renderSelection();
    renderSetup(await (await request("/api/setup")).json());
  }
  document.getElementById("ai-settings").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    try {
      await saveConfig(); settingStatus("Settings saved locally. No test request or charge was made.");
    } catch (e) { settingStatus(e.message, true); }
  });
  document.getElementById("ai-provider").addEventListener("change", function (ev) {
    if (ev.target.value === "ollama") document.getElementById("ai-endpoint").value = "http://127.0.0.1:11434";
    if (ev.target.value === "lmstudio") document.getElementById("ai-endpoint").value = "http://127.0.0.1:1234";
    document.getElementById("ai-key").value = "";
    document.getElementById("ai-model").value = "";
    document.getElementById("ai-models").replaceChildren();
    providerUI();
    unsavedUI();
  });
  document.getElementById("ai-settings").addEventListener("input", unsavedUI);
  document.getElementById("ai-settings").addEventListener("change", unsavedUI);
  document.getElementById("chatgpt-account").addEventListener("change", function () { if (setup) renderSetup(setup); });
  async function action(kind) {
    try {
      var consent = document.getElementById(kind === "install" ? "download-consent" : "test-cloud-consent").checked;
      await post("/api/setup/start", {kind: kind, consent: consent});
      settingStatus("Started. Progress is shown below the checklist."); await refresh(false);
    } catch (e) { settingStatus(e.message, true); }
  }
  document.getElementById("setup-install").addEventListener("click", function () { action("install"); });
  document.getElementById("setup-test").addEventListener("click", function () { action("readiness"); });
  document.getElementById("test-connection").addEventListener("click", function () { action("connection"); });
  document.getElementById("setup-retry").addEventListener("click", function () { if (setup) action(setup.task.kind); });
  document.getElementById("setup-cancel").addEventListener("click", async function () {
    try { await post("/api/setup/cancel"); await refresh(false); } catch (e) { settingStatus(e.message, true); }
  });
  document.getElementById("discover-models").addEventListener("click", async function () {
    try {
      await saveConfig();
      var value = await post("/api/models");
      var list = document.getElementById("ai-models"); list.replaceChildren();
      value.models.forEach(function (model) { list.append(new Option(model.name, model.id)); });
      if (!document.getElementById("ai-model").value && value.models.length) document.getElementById("ai-model").value = value.models[0].id;
      settingStatus(value.models.length ? "Models discovered. Select one and save settings." : "No models found. Install/load a chat model, then retry.", !value.models.length);
    } catch (e) { settingStatus(e.message, true); }
  });
  document.getElementById("oauth-connect").addEventListener("click", async function () {
    // A user-activated window avoids async popup blocking. Its opener is severed.
    var tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    try {
      var result = await post("/api/oauth/start", {account: document.getElementById("chatgpt-account").value});
      if (tab) tab.location = result.url; else location.assign(result.url);
      settingStatus("Finish sign-in in the browser, then return here and discover models.");
    } catch (e) { if (tab) tab.close(); settingStatus(e.message, true); }
  });
  document.getElementById("oauth-select").addEventListener("click", async function () {
    try { await post("/api/oauth/select", {account: document.getElementById("chatgpt-account").value}); await refresh(false); settingStatus("Active account changed. Discover models and save one."); } catch (e) { settingStatus(e.message, true); }
  });
  document.getElementById("oauth-signout").addEventListener("click", async function () {
    try { var result = await post("/api/oauth/signout"); await refresh(false); settingStatus(result.message); } catch (e) { settingStatus(e.message, true); }
  });
  var supported = /\.(wav|mp3|m4a|ogg|flac|webm|mp4|pdf|pptx?|docx|txt|md)$/i;
  function pathError(path) {
    if (!path || path.length > 1024 || /[\\\x00-\x1f\x7f]/.test(path)) return "Invalid relative path";
    var parts = path.split("/");
    if (parts.length > 20) return "Folder depth exceeds 20 levels";
    if (parts.some(function (part) {
      return !part || part[0] === "." || part !== part.trim() || part.endsWith(".") || /[:<>"|?*]/.test(part) ||
        /^(node_modules|__pycache__|\$recycle.bin|system volume information|windows|appdata|program files|programdata)$/i.test(part) ||
        /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part) ||
        /(^|[._ -])(credentials?|secrets?|tokens?|passwords?|id_rsa|id_ed25519)([._ -]|$)/i.test(part);
    })) return "Unsafe, hidden, system or credential path";
    return "";
  }
  function renderSelection() {
    var list = document.getElementById("import-files"), ignored = document.getElementById("import-skipped");
    list.replaceChildren(); ignored.replaceChildren();
    var names = {}, bytes = 0;
    selection.forEach(function (entry) { names[entry.file.name.toLowerCase()] = (names[entry.file.name.toLowerCase()] || 0) + 1; });
    selection.forEach(function (entry) {
      bytes += entry.file.size;
      var li = document.createElement("li"); li.textContent = entry.path + " · " + entry.file.size.toLocaleString() + " bytes" + (names[entry.file.name.toLowerCase()] > 1 ? " · duplicate filename, stored separately" : ""); list.append(li);
    });
    skipped.forEach(function (entry) { var li = document.createElement("li"); li.textContent = entry; ignored.append(li); });
    document.getElementById("import-summary").textContent = selecting ? "Reading folder entries locally …" : selection.length + " selected · " + (bytes / 1048576).toFixed(2) + " MiB · " + skipped.length + " skipped. Nothing sent until Process selected.";
    var currentBackend = state && Number.isInteger(state.max_import_files);
    document.getElementById("upload-button").disabled = busy || selecting || !selection.length || !currentBackend;
    ["lesson-files", "lesson-folder", "import-clear"].forEach(function (id) { document.getElementById(id).disabled = busy || (id === "lesson-folder" && !("webkitdirectory" in document.getElementById(id))); });
    if (state) {
      var cloud = ["openai", "claude", "chatgpt"].includes(state.settings.provider);
      document.getElementById("import-provider").textContent = !currentBackend ? "Server update pending: existing jobs continue. New imports are disabled until the launcher/server is restarted after those jobs finish. You can keep learning." : "Processing destination (saved Settings): " + state.settings.provider + " / " + (state.settings.model || "no model") + (cloud ? ". Selected extracted text AND relative paths will be sent to this cloud provider after explicit consent." : ". Selected files and text stay on this computer; relative paths provide context.");
    }
  }
  function clearSelection() {
    selectionVersion++; selection = []; skipped = []; selecting = false;
    document.getElementById("lesson-files").value = ""; document.getElementById("lesson-folder").value = "";
    renderSelection();
  }
  function addFile(file, path) {
    var reason = pathError(path);
    if (!reason && !supported.test(path)) reason = "Unsupported file type";
    if (!reason && !file.size) reason = "Empty file";
    if (!reason && file.size > state.max_upload) reason = "File exceeds 512 MiB";
    if (!reason && selection.some(function (entry) { return entry.path.toLowerCase() === path.toLowerCase(); })) reason = "Duplicate relative path (first kept)";
    if (!reason && selection.length >= state.max_import_files) reason = "64-file selection limit";
    if (!reason && selection.reduce(function (sum, entry) { return sum + entry.file.size; }, 0) + file.size > state.max_import_bytes) reason = "1 GiB selection limit";
    if (reason) skipped.push(path + " · " + reason); else selection.push({file: file, path: path});
  }
  function selectFiles(files) {
    if (busy) return;
    files = Array.from(files);
    clearSelection();
    Array.from(files).slice(0, 2048).forEach(function (file) { addFile(file, file.webkitRelativePath || file.name); });
    if (files.length > 2048) skipped.push("Enumeration stopped at 2,048 entries. Select a smaller lesson-only folder.");
    if (!files.length) skipped.push("No files found (empty folder or selection cancelled).");
    renderSelection();
  }
  async function selectDrop(transfer) {
    if (busy) return;
    // Capture entries synchronously: DataTransfer is protected after the drop event.
    var entries = Array.from(transfer.items || []).filter(function (item) { return item.kind === "file"; }).map(function (item) { return item.webkitGetAsEntry ? item.webkitGetAsEntry() : null; });
    var fallback = Array.from(transfer.files || []);
    if (!entries.length || entries.some(function (entry) { return !entry; })) {
      selectFiles(fallback); skipped.push("Folder drop unavailable. Use Choose folder for nested contents; ordinary files are previewed above."); renderSelection(); return;
    }
    clearSelection(); selecting = true; renderSelection();
    var version = selectionVersion, visited = 0;
    async function walk(entry, prefix) {
      if (version !== selectionVersion) return;
      if (++visited > 2048) throw new Error("Enumeration stopped at 2,048 entries. Select a smaller folder.");
      var path = prefix + entry.name, error = pathError(path);
      if (error) { skipped.push(path + " · " + error); return; }
      if (entry.isFile) {
        try {
          var file = await new Promise(function (resolve, reject) { entry.file(resolve, reject); });
          if (version === selectionVersion) addFile(file, path);
        } catch (e) { if (version === selectionVersion) skipped.push(path + " · Could not read file"); }
      } else if (entry.isDirectory) {
        var reader = entry.createReader(), count = 0, children;
        do {
          children = await new Promise(function (resolve, reject) { reader.readEntries(resolve, reject); });
          if (version !== selectionVersion) return;
          count += children.length;
          for (var child of children) await walk(child, path + "/");
        } while (children.length);
        if (!count) skipped.push(path + "/ · Empty folder");
      } else skipped.push(path + " · Unsupported entry (not a regular browser file/folder)");
    }
    try { for (var entry of entries) await walk(entry, ""); }
    catch (e) { if (version === selectionVersion) skipped.push("Folder could not be fully read. " + (visited > 2048 ? "Enumeration limit reached; select a smaller folder." : "Check access or use Choose folder.")); }
    if (version === selectionVersion) { selecting = false; renderSelection(); }
  }
  async function upload() {
    if (busy) return;
    if (!Number.isInteger(state.max_import_files)) { status("Restart the local server after existing jobs finish to enable folder import.", true); return; }
    if (selecting || !selection.length) { status("Choose files or a folder and review the preview first.", true); return; }
    var subject = document.getElementById("lesson-subject").value.trim(), date = document.getElementById("lesson-date").value;
    if (!subject || !date) { status("Enter the subject and lesson date first.", true); return; }
    if (!state.settings.model) { status("Save an AI provider and model first.", true); return; }
    if (["openai", "claude", "chatgpt"].includes(state.settings.provider) && !document.getElementById("cloud-consent").checked) {
      status("Confirm sending the extracted lesson text to the cloud provider, or select a local model.", true); return;
    }
    busy = true;
    renderSelection();
    var importId = crypto.randomUUID().replace(/-/g, ""), sent = 0;
    var consent = document.getElementById("cloud-consent").checked;
    try {
      while (selection.length) {
        var entry = selection[0], file = entry.file;
        status("Uploading " + entry.path + " …");
        await request("/api/upload", {method: "POST", headers: headers({"X-File-Name": encodeURIComponent(file.name), "X-Source-Path": encodeURIComponent(entry.path), "X-Import-Id": importId, "X-Subject": encodeURIComponent(subject), "X-Lesson-Date": date, "X-Cloud-Consent": consent ? "true" : "false", "Content-Type": "application/octet-stream"}), body: file});
        selection.shift(); sent++; renderSelection();
      }
      status(sent + " files queued. You can keep learning while they are processed.");
      await refresh(false);
    } catch (e) { status(sent + " files queued; remaining files kept in preview. " + e.message, true); }
    finally { busy = false; renderSelection(); }
  }
  document.getElementById("lesson-upload").addEventListener("submit", function (ev) { ev.preventDefault(); upload(); });
  document.getElementById("lesson-files").addEventListener("change", function (ev) { selectFiles(ev.target.files); });
  document.getElementById("lesson-folder").addEventListener("change", function (ev) { selectFiles(ev.target.files); });
  document.getElementById("import-clear").addEventListener("click", function () { if (!busy) clearSelection(); });
  if (!("webkitdirectory" in document.getElementById("lesson-folder"))) {
    document.getElementById("lesson-folder").disabled = true;
    document.getElementById("folder-support").textContent = "This browser cannot choose folders. Use Choose files, or a current browser with folder selection support.";
  }
  var drop = document.getElementById("lesson-drop");
  ["dragenter", "dragover"].forEach(function (event) { drop.addEventListener(event, function (ev) { ev.preventDefault(); drop.classList.add("local-drag"); }); });
  ["dragleave", "drop"].forEach(function (event) { drop.addEventListener(event, function (ev) { ev.preventDefault(); drop.classList.remove("local-drag"); }); });
  drop.addEventListener("drop", function (ev) { selectDrop(ev.dataTransfer); });
  var now = new Date();
  document.getElementById("lesson-date").value = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  refresh(true).then(function () {
    panel.hidden = false;
    document.getElementById("settings-online").hidden = false;
    if (!state.settings.model) panel.open = true;
    setInterval(function () { refresh(false).catch(function () { status("Local server disconnected. Restart with Start-Faecherbuendel.cmd.", true); }); }, 4000);
  }).catch(function () { document.getElementById("local-offline").hidden = false; document.getElementById("settings-offline").hidden = false; });
})();
