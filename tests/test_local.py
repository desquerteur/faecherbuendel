"""Local integration/security tests. No paid AI calls and no real user data."""
import concurrent.futures
import importlib.util
import json
from pathlib import Path
import tempfile
import threading
import time
import types
import unittest
from unittest.mock import patch
import urllib.error
import urllib.request

SPEC = importlib.util.spec_from_file_location("local_app", Path(__file__).resolve().parents[1] / "pipeline/local_app.py")
app = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(app)


def result():
    return {"summary": "# Test lesson\nSource page 1. Binary numbers use two digits.", "open_questions": "No open questions.",
            "cards": [{"thema": "Numbers", "frage": f"What is binary? {i}", "antwort": "A base-two number system.", "kurz": "Binary uses two digits.", "fallen": ["Binary uses three digits.", "Binary uses four digits.", "Binary uses five digits.", "Binary uses six digits."], "stufe": 2} for i in range(3)]}


class LocalTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        app.DATA = Path(cls.temp.name)
        app.initialize()
        cls.server = app.Server(("127.0.0.1", 0), app.Handler)
        cls.base = f"http://127.0.0.1:{cls.server.server_port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        app.POOL.shutdown(wait=True)
        cls.server.shutdown()
        cls.server.server_close()
        cls.temp.cleanup()

    def setUp(self):
        app.write_json(app.DATA / "settings.json", app.DEFAULT)

    def request(self, route, data=None, headers=None):
        h = {"X-FB-Token": app.TOKEN}
        h.update(headers or {})
        req = urllib.request.Request(self.base + route, data=data, headers=h)
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return r.status, r.read(), r.headers
        except urllib.error.HTTPError as e:
            return e.code, e.read(), e.headers

    def test_state_redacts_key(self):
        app.save_settings({"api_key": "test-secret", "provider": "openai", "model": "test-model"})
        code, body, _ = self.request("/api/state")
        self.assertEqual(code, 200)
        self.assertNotIn(b"test-secret", body)
        self.assertTrue(json.loads(body)["has_key"])

    def test_no_config_or_traversal_served(self):
        for route in ("/pipeline/config.local.json", "/.git/config", "/../README.md", "/%2e%2e/pipeline/fb.py", "/settings.json"):
            self.assertEqual(self.request(route)[0], 404)

    def test_dns_rebinding_and_cross_site(self):
        for headers in ({"Host": "evil.example"}, {"Origin": "https://evil.example"}, {"Sec-Fetch-Site": "cross-site"}, {"Sec-Fetch-Site": "same-site"}):
            self.assertEqual(self.request("/api/state", headers=headers)[0], 403)

    def test_post_requires_token(self):
        self.assertEqual(self.request("/api/settings", b"{}", {"X-FB-Token": "wrong"})[0], 403)

    def test_settings_validation(self):
        for data in (b"[]", b"null", b'{"provider":"arbitrary"}', b'{"mode":"invalid"}', b'{"endpoint":"https://evil.example"}'):
            self.assertEqual(self.request("/api/settings", data)[0], 400)

    def test_local_endpoints(self):
        self.assertEqual(app.local_endpoint("http://localhost:1234/v1"), "http://127.0.0.1:1234")
        for url in ("http://evil.example", "file:///etc/passwd", "http://localhost.evil.example", "http://127.0.0.1:3/other", "http://user:pass@localhost"):
            with self.assertRaises(ValueError):
                app.local_endpoint(url)

    def test_provider_switch_drops_old_key(self):
        app.save_settings({"provider": "openai", "api_key": "test-secret"})
        app.save_settings({"provider": "lmstudio", "endpoint": "http://localhost:1234"})
        self.assertEqual(app.settings()["api_key"], "")

    def test_schema(self):
        self.assertEqual(len(app.validate_result(json.dumps(result()))["cards"]), 3)
        for mutate in (lambda r: r.pop("summary"), lambda r: r.update(cards=[]), lambda r: r["cards"][0].update(fallen=["x"]), lambda r: r["cards"][0].update(stufe=True)):
            r = result()
            mutate(r)
            with self.assertRaises(ValueError):
                app.validate_result(json.dumps(r))

    def test_upload_to_summary_and_quiz(self):
        app.save_settings({"model": "fake-local"})
        headers = {"X-File-Name": "..%2F..%2Fprivate-notes.md", "X-Subject": "DIC", "X-Lesson-Date": "2026-11-28"}
        with patch.object(app, "complete", return_value=json.dumps(result())):
            code, body, _ = self.request("/api/upload", b"A binary number system uses two digits, zero and one. This is a mock test.", headers)
            self.assertEqual(code, 202, body)
            job_id = json.loads(body)["id"]
            for _ in range(100):
                if app.JOBS[job_id]["status"] in {"Done", "Error"}:
                    break
                time.sleep(0.02)
        self.assertEqual(app.JOBS[job_id]["status"], "Done")
        lesson = app.DATA / "lessons" / job_id
        for name in ("transcript.md", "zusammenfassung.md", "fragen.md", "quiz.json"):
            self.assertTrue((lesson / name).is_file())
        self.assertEqual(self.request(f"/api/result/{job_id}/zusammenfassung.md")[0], 200)
        self.assertEqual(self.request(f"/api/result/{job_id}/zusammenfassung.md", headers={"X-FB-Token": ""})[0], 403)
        self.assertEqual(self.request("/daten/local.js")[0], 200)
        self.assertEqual(self.request("/daten/local.js")[1], self.request("/daten/local.js")[1])
        self.assertFalse((app.DATA / "private-notes.md").exists())

    def test_cloud_upload_requires_consent(self):
        app.save_settings({"provider": "openai", "model": "fake", "api_key": "fake"})
        code, body, _ = self.request("/api/upload", b"text", {"X-File-Name": "test.md", "X-Subject": "DIC", "X-Lesson-Date": "2026-11-28"})
        self.assertEqual(code, 400)
        self.assertIn(b"consent", body)

    def test_upload_limits_and_types(self):
        app.save_settings({"model": "fake-local"})
        for headers in ({"Content-Length": str(app.MAX_UPLOAD + 1)}, {"X-File-Name": "run.exe"}, {"X-File-Name": "notes.md", "X-Subject": "x", "X-Lesson-Date": "2026-02-30"}):
            self.assertEqual(self.request("/api/upload", b"test", headers)[0], 400)

    def test_csp_and_no_cache(self):
        code, body, headers = self.request("/")
        self.assertEqual(code, 200)
        self.assertIn("frame-ancestors 'none'", headers["Content-Security-Policy"])
        self.assertEqual(headers["Cache-Control"], "no-store")

    @unittest.skipUnless(importlib.util.find_spec("numpy") and importlib.util.find_spec("imageio_ffmpeg"), "Requires installed pipeline dependencies")
    def test_audio_decode_bypasses_incompatible_pyav_filename_api(self):
        import numpy as np
        import wave
        output = app.DATA / "audio-test"
        output.mkdir(exist_ok=True)
        source = output / "source.wav"
        with wave.open(str(source), "wb") as f:
            f.setnchannels(1)
            f.setsampwidth(2)
            f.setframerate(16000)
            f.writeframes(b"\x00\x00" * 1600)
        test = self
        class FakeModel:
            def __init__(self, *args, **kwargs): pass
            def transcribe(self, samples, **kwargs):
                test.assertIsInstance(samples, np.ndarray)
                return iter([types.SimpleNamespace(start=0, text="Decoded audio")]), None
        with patch.dict("sys.modules", {"faster_whisper": types.SimpleNamespace(WhisperModel=FakeModel), "ctranslate2": types.SimpleNamespace(get_cuda_device_count=lambda: 0)}):
            self.assertEqual(app.extract(source, output), "[00:00] Decoded audio")
        self.assertFalse((output / "_audio16k.wav").exists())


class ProviderTests(unittest.TestCase):
    def test_adapters_and_no_tool_access(self):
        class Response:
            def __enter__(self): return self
            def __exit__(self, *args): pass
            def read(self, size): return self.body
        class Opener:
            def open(self, request, timeout):
                self.request = request
                response = Response()
                response.body = json.dumps(self.response).encode()
                return response
        for provider in ("claude", "openai", "lmstudio", "ollama"):
            opener = Opener()
            opener.response = {"claude": {"content": [{"type": "text", "text": "ok"}]}, "ollama": {"message": {"content": "ok"}}}.get(provider, {"choices": [{"message": {"content": "ok"}}]})
            with patch.object(app.urllib.request, "build_opener", return_value=opener):
                self.assertEqual(app.complete({**app.DEFAULT, "provider": provider, "model": "test", "api_key": "fake"}, "untrusted lesson"), "ok")
            body = json.loads(opener.request.data)
            self.assertNotIn("tools", body)
            self.assertFalse(body["stream"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
