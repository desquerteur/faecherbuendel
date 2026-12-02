"""Opt-in Windows fresh-source/fresh-venv bootstrap check (no component downloads).

Copies only public tracked/unignored source to a new external temporary workspace,
launches its actual setup.ps1 at port 8767 and checks that missing components are
reported in Settings. Does not claim to test Windows without an installed Python.
"""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
import urllib.request


def main():
    if os.name != "nt":
        raise RuntimeError("This smoke check targets Windows only.")
    root = Path(__file__).resolve().parents[1]
    private = Path.home() / ".faecherbuendel"
    target = Path(tempfile.mkdtemp(prefix="fresh-settings-", dir=private))
    data = target.parent / (target.name + "-user-data")
    names = subprocess.check_output(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"], cwd=root).decode().split("\0")
    for name in names:
        if not name:
            continue
        source = root / name
        if source.is_file():
            dest = target / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(source.read_bytes())
    env = {**os.environ, "FB_USER_DATA": str(data)}
    # Real files, not PIPE: a Windows background child's inherited pipe handle can
    # keep communicate() waiting after the launcher itself has already exited.
    with (target / "bootstrap.log").open("w", encoding="utf-8") as log:
        completed = subprocess.run(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(target / "pipeline/setup.ps1"), "-NoBrowser", "-Port", "8767"],
                                   cwd=target, env=env, stdout=log, stderr=subprocess.STDOUT, timeout=180, creationflags=0x08000000)
    if completed.returncode:
        raise RuntimeError("Fresh launcher failed; inspect bootstrap path " + str(target))
    for _ in range(30):
        try:
            with urllib.request.urlopen("http://127.0.0.1:8767/api/setup", timeout=3) as response:
                state = json.load(response)
            break
        except OSError:
            time.sleep(1)
    else:
        raise RuntimeError("Fresh launcher did not start its local API.")
    assert "faster_whisper" in state["components"]["missing"], "Fresh venv unexpectedly installed Whisper before consent"
    assert state["status"] == "Needs setup"
    with urllib.request.urlopen("http://127.0.0.1:8767/", timeout=5) as response:
        html = response.read().decode()
    assert 'id="settings-open"' in html and 'id="settings-dialog"' in html
    evidence = {"source": str(target), "data": str(data), "port": 8767, "status": "Passed",
                "missing": state["components"]["missing"], "limits": "Existing Python; source copy includes uncommitted changes, not a published clone."}
    (private / "fresh-settings-bootstrap.json").write_text(json.dumps(evidence, indent=2), encoding="utf-8")
    print("Fresh-source/fresh-venv launcher passed; opens Settings before components/model download. Existing Python only.")


if __name__ == "__main__":
    main()
