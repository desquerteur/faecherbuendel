"""Guided setup controller. Only fixed subprocesses; no client commands or paths."""
import importlib.util
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import threading
import time
import urllib.request

import chatgpt_oauth

GUARD = threading.RLock()
TASK = {"status": "Idle", "kind": "", "stage": 0, "message": "Choose AI, prepare components, then run a readiness test."}
PROCESS = None
GENERATION = 0
CONNECTION = {"status": "Not tested", "message": "Save settings and test your connection."}
READINESS_OK = False


def components(app):
    names = ["faster_whisper", "imageio_ffmpeg", "docx", "pptx", "pypdf", "jwt", "cryptography"]
    importlib.invalidate_caches()
    missing = [name for name in names if importlib.util.find_spec(name) is None]
    cache = Path(os.environ.get("HF_HUB_CACHE", Path(os.environ.get("HF_HOME", Path.home() / ".cache/huggingface")) / "hub"))
    model = any((p / "model.bin").exists() and (p / "model.bin").stat().st_size > 2_500_000_000
                and (p / "config.json").exists() and (p / "tokenizer.json").exists()
                for p in (cache / "models--Systran--faster-whisper-large-v3" / "snapshots").glob("*"))
    free = min(shutil.disk_usage(app.DATA).free, shutil.disk_usage(app.ROOT).free)
    # Model may live on another volume; include its existing ancestor in the disk check.
    ancestor = cache
    while not ancestor.exists() and ancestor.parent != ancestor:
        ancestor = ancestor.parent
    free = min(free, shutil.disk_usage(ancestor).free)
    return {"missing": missing, "model_cached": model, "available": not missing and model,
            "free_gb": round(free / 1024**3, 1), "device": "Automatic CUDA when usable, otherwise CPU · 4 CPU threads",
            "language": "German", "credential_storage": "Windows user DPAPI encryption" if os.name == "nt" else "Owner-only local files (not encrypted; protect your OS account)"}


def state(app):
    with GUARD:
        deps = components(app)
        ready = READINESS_OK and deps["available"] and CONNECTION["status"] == "Connected"
        return {"status": "Ready" if ready else "Failed" if TASK["status"] == "Failed" else "Needs setup",
                "components": deps, "task": dict(TASK), "connection": dict(CONNECTION), "oauth": chatgpt_oauth.public(app)}


def invalidate():
    global CONNECTION, READINESS_OK
    with GUARD:
        CONNECTION = {"status": "Not tested", "message": "Settings changed. Test the connection again."}
        READINESS_OK = False
        if TASK["status"] == "Done" and TASK["kind"] == "readiness":
            TASK.update(status="Idle", message="Settings changed. Run readiness again.")


def cancel():
    global GENERATION, PROCESS
    with GUARD:
        if TASK["status"] != "Running":
            return
        GENERATION += 1
        process = PROCESS
        PROCESS = None
        TASK.update(status="Cancelled", message="Cancelled locally. Cached files are kept; retry when ready. A sent AI request cannot be recalled.")
        if process and process.poll() is None:
            if os.name == "nt":
                subprocess.run([str(Path(os.environ.get("SystemRoot", "C:/Windows")) / "System32/taskkill.exe"),
                                "/PID", str(process.pid), "/T", "/F"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                               creationflags=0x08000000, timeout=15)
            else:
                os.killpg(process.pid, signal.SIGTERM)


def child(app, action, generation):
    global PROCESS
    options = {"creationflags": 0x08000000} if os.name == "nt" else {"start_new_session": True}
    with GUARD:
        if generation != GENERATION:
            return False
        process = subprocess.Popen([sys.executable, str(app.ROOT / "pipeline/setup_worker.py"), action],
                                   cwd=app.DATA, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                   text=True, encoding="utf-8", **options)
        PROCESS = process
    try:
        for line in process.stdout:
            with GUARD:
                if generation != GENERATION:
                    return False
                try:
                    value = json.loads(line)
                    if isinstance(value.get("stage"), int) and isinstance(value.get("message"), str):
                        TASK.update(stage=value["stage"], message=value["message"][:400])
                except (ValueError, AttributeError):
                    pass
        return process.wait() == 0
    finally:
        process.stdout.close()
        with GUARD:
            if PROCESS is process:
                PROCESS = None


def models(app, cfg):
    provider = cfg["provider"]
    token = None
    if provider == "chatgpt":
        token = chatgpt_oauth.access_token(app)
        url = "https://api.openai.com/v1/models"
    elif provider in {"lmstudio", "ollama"}:
        url = app.local_endpoint(cfg["endpoint"]) + ("/api/tags" if provider == "ollama" else "/v1/models")
        token = cfg["api_key"] if provider == "lmstudio" else None
    else:
        raise ValueError("Model discovery is available for local AI and ChatGPT. Enter the model ID from your API provider for API keys.")
    headers = {"Authorization": "Bearer " + token} if token else {}
    opener = urllib.request.build_opener(app.NoRedirect(), urllib.request.ProxyHandler({}))
    try:
        with opener.open(urllib.request.Request(url, headers=headers), timeout=15) as response:
            raw = response.read(1024 * 1024 + 1)
        if len(raw) > 1024 * 1024:
            raise ValueError("Model catalog too large.")
        obj = json.loads(raw)
        if provider == "chatgpt":
            values = [{"id": m["slug"], "name": m.get("display_name", m["slug"])} for m in obj["models"] if m.get("visibility") == "list"]
        elif provider == "ollama":
            values = [{"id": m["name"], "name": m["name"]} for m in obj["models"]]
        else:
            values = [{"id": m["id"], "name": m["id"]} for m in obj["data"]]
        return values[:200]
    except Exception:
        raise ValueError("Could not list models. Start your local server/load a chat model, or check ChatGPT sign-in.") from None


def run(app, kind, cfg, generation):
    global CONNECTION, READINESS_OK
    try:
        if kind == "install":
            if not child(app, "install", generation):
                raise ValueError("Component setup failed. Check internet, disk space, Python version and retry. Cached files are kept.")
            message = "Components installed/cached. Run readiness next."
        elif kind == "connection":
            reply = app.complete({**cfg, "_max_tokens": 128}, "Return ONLY JSON: {\"connection\":\"ok\"}. This is a connection test, not a lesson.")
            if not reply.strip():
                raise ValueError("The provider returned an empty answer. Select a chat model and retry.")
            message = "AI answered the synthetic connection test. This does not verify lesson quality."
        else:
            if not child(app, "audio-test", generation):
                raise ValueError("Audio/model test failed. Prepare components, close memory-heavy apps and retry.")
            with GUARD:
                if generation != GENERATION:
                    return
                TASK.update(stage=3, message="Generating a synthetic lesson summary and quiz; this may take minutes on local hardware.")
            prompt = ('Return ONLY JSON with summary (German Markdown script), open_questions (German text), cards (3 questions). '
                      'Each card has thema, frage, antwort, kurz (correct sentence), fallen (4 distinct clearly false sentences), stufe (integer 1–5). '
                      'Use only these synthetic facts: Das Binärsystem hat die Basis zwei. Seine Ziffern sind null und eins. '
                      'Die Binärzahl 101 entspricht der Dezimalzahl fünf. Do not call tools or include HTML.')
            result = app.validate_result(app.complete({**cfg, "_max_tokens": 3500}, prompt))
            with GUARD:
                if generation != GENERATION:
                    return
                app.write_json(app.DATA / "readiness-result.json", result)
            message = "Readiness passed: audio decoding/model inference + synthetic summary/quiz validation. Review a real lesson for speech accuracy."
        with GUARD:
            if generation == GENERATION:
                TASK.update(status="Done", stage=4, message=message)
                if kind in {"readiness", "connection"}:
                    CONNECTION = {"status": "Connected", "message": message}
                if kind == "readiness":
                    READINESS_OK = True
    except Exception as e:
        with GUARD:
            if generation == GENERATION:
                message = str(e) if type(e) is ValueError else "Setup/test failed. Check components, model, free RAM and connection, then retry."
                TASK.update(status="Failed", message=message[:400])
                if kind in {"connection", "readiness"}:
                    CONNECTION = {"status": "Failed", "message": message[:400]}
                    READINESS_OK = False


def start(app, kind, consent=False):
    global GENERATION, READINESS_OK
    with GUARD:
        if kind not in {"install", "connection", "readiness"}:
            raise ValueError("Unknown setup action.")
        if TASK["status"] == "Running":
            raise ValueError("A setup/test is already running. Wait or cancel it first.")
        if any(j["status"] not in {"Done", "Error"} for j in app.all_jobs()):
            raise ValueError("Wait for active lessons to finish before setup/testing (shared memory and dependencies).")
        cfg = app.settings()
        deps = components(app)
        if kind == "install":
            if not consent:
                raise ValueError("Confirm the ~3 GB model plus component download before installing.")
            if deps["free_gb"] < (1 if deps["available"] else 6):
                raise ValueError("Free at least 6 GB on application, model-cache and data drives, then retry.")
        else:
            if not cfg["model"]:
                raise ValueError("Save a model name in step 1 first.")
            if cfg["provider"] in {"openai", "claude", "chatgpt"} and not consent:
                raise ValueError("Confirm a synthetic cloud request (API charges or ChatGPT plan usage may apply).")
            if kind == "readiness" and not deps["available"]:
                raise ValueError("Prepare components in step 2 before running readiness.")
        GENERATION += 1
        if kind in {"install", "readiness"}:
            READINESS_OK = False
        TASK.update(status="Running", kind=kind, stage=0, message="Starting…")
        threading.Thread(target=run, args=(app, kind, cfg, GENERATION), daemon=True).start()
