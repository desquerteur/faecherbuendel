"""Opt-in local-only manual smoke test. Uses an isolated server/data directory.

Run: python tests/live_settings.py --port 8766 --model YOUR_LOADED_MODEL
Never uses cloud AI, real credentials or teacher content. Installs/checks components
with consent (~3 GB if uncached), then performs real local inference and note processing.
"""
import argparse
import datetime
import json
from pathlib import Path
import time
import urllib.request


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--model", required=True)
    args = parser.parse_args()
    base = f"http://127.0.0.1:{args.port}"
    with urllib.request.urlopen(base + "/api/state", timeout=10) as r:
        state = json.load(r)
    root = Path(state["data_dir"])
    if root.name != "settings-verification" or state["jobs"]:
        raise RuntimeError("Use an empty settings-verification data folder, never a personal lesson server.")
    token = state["token"]
    def request(route, value=None, raw=None, extra=None):
        data = json.dumps(value).encode() if value is not None else raw
        headers = {"X-FB-Token": token, "Content-Type": "application/json", **(extra or {})}
        with urllib.request.urlopen(urllib.request.Request(base + route, data, headers), timeout=30) as r:
            return json.load(r)
    request("/api/settings", {"provider": "lmstudio", "endpoint": "http://127.0.0.1:1234", "model": args.model, "lmstudio_reasoning": "off", "clear_key": True})
    catalog = request("/api/models", {})
    print("Model catalog: reachable (" + str(len(catalog["models"])) + " models)", flush=True)
    evidence = {"started": datetime.datetime.now().isoformat(), "port": args.port, "tests": []}
    def record(name, value):
        evidence["tests"].append({"name": name, **value})
        (root / "live-settings-evidence.json").write_text(json.dumps(evidence, indent=2), encoding="utf-8")
    for kind in ("install", "connection", "readiness"):
        start = time.monotonic()
        request("/api/setup/start", {"kind": kind, "consent": kind == "install"})
        previous = ""
        while time.monotonic() - start < 1200:
            value = request("/api/setup")
            task = value["task"]
            message = task["status"] + " · " + task["message"]
            if message != previous:
                print(kind + ": " + message, flush=True)
                previous = message
            if task["status"] != "Running":
                record(kind, {"status": task["status"], "seconds": round(time.monotonic() - start, 1), "message": task["message"]})
                if task["status"] != "Done":
                    raise RuntimeError(kind + " failed; inspect private evidence")
                break
            time.sleep(2)
        else:
            request("/api/setup/cancel", {})
            record(kind, {"status": "Timed out"})
            raise RuntimeError(kind + " exceeded 20 minutes")
    upload = request("/api/upload", raw=b"Das Binaersystem hat die Basis zwei. Seine Ziffern sind null und eins. Die Binaerzahl 101 ist dezimal fuenf. Im Dezimalsystem gibt es zehn Ziffern von null bis neun.",
                     extra={"X-File-Name": "synthetic-readiness.md", "X-Subject": "Synthetic settings check", "X-Lesson-Date": "2026-11-28"})
    start = time.monotonic()
    while time.monotonic() - start < 1000:
        jobs = request("/api/state")["jobs"]
        job = next(j for j in jobs if j["id"] == upload["id"])
        if job["status"] in {"Done", "Error"}:
            record("real-local-note-upload", {"status": job["status"], "count": job["count"], "seconds": round(time.monotonic() - start, 1), "error": job.get("error", "")})
            print("Actual local note job: " + job["status"], flush=True)
            return 0 if job["status"] == "Done" else 1
        time.sleep(2)
    record("real-local-note-upload", {"status": "Timed out"})
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
