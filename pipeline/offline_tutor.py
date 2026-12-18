"""On-demand local GGUF tutor for the study planner. No downloads or persistent daemon."""
import json
from pathlib import Path
import socket
import subprocess
import time
import urllib.request


def runtime(app, cfg):
    if (cfg["provider"] != "lmstudio" or cfg["endpoint"].rstrip("/") != "http://127.0.0.1:1234"
            or cfg["model"] != "google/gemma-4-12b-qat" or not (app.DATA / "enable-offline-tutor").is_file()):
        return None
    root = Path.home() / ".lmstudio"
    folder = root / "models/lmstudio-community/gemma-4-12B-it-QAT-GGUF"
    paths = [root / "extensions/backends/llama.cpp-win-x86_64-vulkan-avx2-2.84.0/llama-server.exe",
             folder / "gemma-4-12B-it-QAT-Q4_0.gguf", folder / "mmproj-gemma-4-12B-it-QAT-BF16.gguf"]
    if not all(p.is_file() for p in paths):
        return None
    try:
        with socket.create_connection(("127.0.0.1", 1234), timeout=.5):
            return None
    except OSError:
        return paths


def complete(paths, prompt, photo, limit):
    exe, model, projector = paths
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    args = [str(exe), "-m", str(model), "--host", "127.0.0.1", "--port", str(port),
            "--alias", "tutor", "--offline", "--no-ui", "--no-agent", "--reasoning", "off",
            "-ngl", "0", "-np", "1", "-t", "4", "-c", "12288", "--no-warmup", "--log-disable"]
    content = [{"type": "text", "text": prompt}]
    if photo:
        args += ["--mmproj", str(projector), "--no-mmproj-offload"]
        content.append({"type": "image_url", "image_url": {"url": photo}})
    else:
        args += ["--no-mmproj"]
    url = f"http://127.0.0.1:{port}"
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args):
            return None
    client = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    process = subprocess.Popen(args, cwd=exe.parent, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                               creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    try:
        for _ in range(180):
            if process.poll() is not None:
                raise ValueError("Offline tutor stopped.")
            try:
                with client.open(url + "/health", timeout=2) as res:
                    if res.status == 200:
                        break
            except OSError:
                time.sleep(.5)
        else:
            raise TimeoutError()
        body = {"model": "tutor", "messages": [{"role": "user", "content": content}],
                "temperature": .15, "max_tokens": limit, "stream": False}
        req = urllib.request.Request(url + "/v1/chat/completions", json.dumps(body).encode(),
                                     {"Content-Type": "application/json"})
        with client.open(req, timeout=1800) as res:
            return json.load(res)["choices"][0]["message"]["content"]
    finally:
        if process.poll() is None:
            process.kill()
        process.wait()
