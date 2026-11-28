/* Optional local ingestion UI. The original offline quiz continues to work without a server. */
(function () {
  "use strict";
  var panel = document.getElementById("local-panel"), state, busy = false;
  if (!/^https?:$/.test(location.protocol)) {
    document.getElementById("local-offline").hidden = false;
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
  function renderJobs(jobs) {
    var list = document.getElementById("local-jobs");
    list.replaceChildren();
    jobs.slice().reverse().forEach(function (job) {
      var item = document.createElement("li"), label = document.createElement("p");
      label.textContent = job.subject + " · " + job.date + " · " + job.status + (job.count ? " · " + job.count + " questions" : "");
      item.append(label);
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
      ["provider", "model", "endpoint", "mode"].forEach(function (key) { document.getElementById("ai-" + key).value = state.settings[key]; });
      document.getElementById("local-data-dir").textContent = state.data_dir;
      document.getElementById("ai-key").placeholder = state.has_key ? "Saved locally (leave blank to keep)" : "API key (cloud providers only)";
    }
    renderJobs(state.jobs);
  }
  document.getElementById("ai-settings").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var value = {};
    ["provider", "model", "endpoint", "mode"].forEach(function (key) { value[key] = document.getElementById("ai-" + key).value; });
    value.api_key = document.getElementById("ai-key").value;
    value.clear_key = document.getElementById("ai-clear-key").checked;
    try {
      await request("/api/settings", {method: "POST", headers: headers({"Content-Type": "application/json"}), body: JSON.stringify(value)});
      document.getElementById("ai-key").value = "";
      document.getElementById("ai-clear-key").checked = false;
      await refresh(true); status("AI settings saved locally. No test request or charge was made.");
    } catch (e) { status(e.message, true); }
  });
  document.getElementById("ai-provider").addEventListener("change", function (ev) {
    if (ev.target.value === "ollama") document.getElementById("ai-endpoint").value = "http://127.0.0.1:11434";
    if (ev.target.value === "lmstudio") document.getElementById("ai-endpoint").value = "http://127.0.0.1:1234";
  });
  async function upload(files) {
    if (busy) return;
    var subject = document.getElementById("lesson-subject").value.trim(), date = document.getElementById("lesson-date").value;
    if (!subject || !date) { status("Enter the subject and lesson date first.", true); return; }
    if (!state.settings.model) { status("Save an AI provider and model first.", true); return; }
    if ((state.settings.provider === "openai" || state.settings.provider === "claude") && !document.getElementById("cloud-consent").checked) {
      status("Confirm sending the extracted lesson text to the cloud provider, or select a local model.", true); return;
    }
    busy = true;
    document.getElementById("upload-button").disabled = true;
    try {
      for (var file of files) {
        if (file.size > state.max_upload) throw new Error("Maximum file size is 512 MB.");
        status("Uploading " + file.name + " …");
        await request("/api/upload", {method: "POST", headers: headers({"X-File-Name": encodeURIComponent(file.name), "X-Subject": encodeURIComponent(subject), "X-Lesson-Date": date, "X-Cloud-Consent": document.getElementById("cloud-consent").checked ? "true" : "false", "Content-Type": "application/octet-stream"}), body: file});
      }
      status("Queued locally. You can keep learning while the files are processed.");
      await refresh(false);
    } catch (e) { status(e.message, true); }
    finally { busy = false; document.getElementById("upload-button").disabled = false; }
  }
  document.getElementById("lesson-upload").addEventListener("submit", function (ev) { ev.preventDefault(); upload(document.getElementById("lesson-files").files); });
  var drop = document.getElementById("lesson-drop");
  ["dragenter", "dragover"].forEach(function (event) { drop.addEventListener(event, function (ev) { ev.preventDefault(); drop.classList.add("local-drag"); }); });
  ["dragleave", "drop"].forEach(function (event) { drop.addEventListener(event, function (ev) { ev.preventDefault(); drop.classList.remove("local-drag"); }); });
  drop.addEventListener("drop", function (ev) { upload(ev.dataTransfer.files); });
  var now = new Date();
  document.getElementById("lesson-date").value = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  refresh(true).then(function () {
    panel.hidden = false;
    if (!state.settings.model) panel.open = true;
    setInterval(function () { refresh(false).catch(function () { status("Local server disconnected. Restart with Start-Faecherbuendel.cmd.", true); }); }, 4000);
  }).catch(function () { document.getElementById("local-offline").hidden = false; });
})();
