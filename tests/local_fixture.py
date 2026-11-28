"""Isolated UI fixture: deterministic mock AI, never reads real settings or makes network calls."""
import json
from pathlib import Path
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline"))
import local_app as app

temp = tempfile.TemporaryDirectory(prefix="fb-ui-")
app.DATA = Path(temp.name)
app.initialize()

def fake_complete(cfg, prompt):
    return json.dumps({"summary": "# Mock lesson\nThis is a synthetic UI test, not a real lesson. <img src=x onerror=alert(1)>", "open_questions": "No teacher questions in this mock test.",
                       "cards": [{"thema": "Test topic", "frage": f"Which number is binary? {i}", "antwort": "Binary numbers use two digits, zero and one.", "kurz": "Binary numbers use two digits.",
                                  "fallen": ["Binary numbers use three digits.", "Binary numbers use four digits.", "Binary numbers use five digits.", "Binary numbers use six digits.", "Binary numbers use seven digits."], "stufe": 2} for i in range(6)]})

app.complete = fake_complete
with app.Server(("127.0.0.1", 0), app.Handler) as server:
    print(f"http://127.0.0.1:{server.server_port}", flush=True)
    server.serve_forever()
