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
        app.JOBS.clear()
        app.POOL = concurrent.futures.ThreadPoolExecutor(max_workers=1)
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

    def test_latex_escapes_survive_json(self):
        latex = r"$a \times b \neq c$, \text{m} \rightarrow \frac{1}{2} \cdot \sqrt{x}"
        raw = json.dumps(result()).replace('"summary": "', '"summary": "' + latex + r"\nDie Zeile", 1)
        summary = app.validate_result(raw)["summary"]
        self.assertTrue(summary.startswith(latex + "\nDie Zeile"))
        self.assertNotIn("\t", summary)
        unchanged = r'"a\\b \u00e4 \" \/ \nneu \tab"'
        self.assertEqual(app.repair_latex_escapes(unchanged), unchanged)

    def test_whisper_loops_are_collapsed(self):
        seg = lambda start, text: types.SimpleNamespace(start=start, text=text)
        out = app.format_segments([
            seg(0, " Heute beginnt die Stunde."),
            seg(5, "Das ist ein Test. Das ist ein Test. Das ist ein Test."),
            seg(9, "Das ist ein Test."),
            seg(12, "Ende der Wiederholung."),
        ])
        self.assertEqual(out.splitlines(), [
            "[00:00] Heute beginnt die Stunde.",
            "[00:05] Das ist ein Test.",
            "[00:12] Ende der Wiederholung.",
        ])
        self.assertFalse(app.WHISPER_OPTIONS["condition_on_previous_text"])

    def test_upload_to_summary_and_quiz(self):
        app.save_settings({"model": "fake-local"})
        headers = {"X-File-Name": "private-notes.md", "X-Subject": "DIC", "X-Lesson-Date": "2026-11-28"}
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

    def test_folder_source_paths_rejected_before_storage(self):
        app.save_settings({"model": "fake-local"})
        from urllib.parse import quote
        for source in ("../notes.md", "/notes.md", "C:/notes.md", "a\\notes.md", "a//notes.md", "a/./notes.md", ".env.md", "a/.git/notes.md", "a/credentials.txt", "AppData/notes.md", "a/CON.md", "a\x00.md", "a/" * 20 + "notes.md"):
            code, body, _ = self.request("/api/upload", b"test", {"X-Source-Path": quote(source), "X-Subject": "DIC", "X-Lesson-Date": "2026-11-28"})
            self.assertEqual(code, 400, (source, body))

    def test_nested_duplicate_names_are_separate_and_context_preserved(self):
        app.save_settings({"model": "fake-local"})
        ids = []
        batch = "b" * 32
        with patch.object(app, "complete", return_value=json.dumps(result())) as complete:
            for source in ("Course/Week1/notes.md", "Course/Week2/notes.md"):
                code, body, _ = self.request("/api/upload", b"Binary uses zero and one. This is a synthetic source for testing folders.", {"X-Source-Path": source, "X-Import-Id": batch, "X-Subject": "DIC", "X-Lesson-Date": "2026-11-28"})
                self.assertEqual(code, 202, body)
                ids.append(json.loads(body)["id"])
            for _ in range(100):
                if all(app.JOBS[i]["status"] in {"Done", "Error"} for i in ids): break
                time.sleep(.02)
            self.assertEqual(len(set(ids)), 2)
            self.assertTrue(all(app.JOBS[i]["status"] == "Done" for i in ids))
            self.assertEqual(app.JOBS[ids[0]]["source_path"], "Course/Week1/notes.md")
            self.assertEqual(app.JOBS[ids[1]]["import_id"], batch)
            self.assertIn("Course/Week1/notes.md", complete.call_args_list[0].args[1])
            self.assertTrue(all((app.DATA / "uploads" / (i + ".md")).is_file() for i in ids))

    def test_import_budget_and_invalid_import_id(self):
        app.save_settings({"model": "fake-local"})
        base = {"X-Source-Path": "notes.md", "X-Subject": "DIC", "X-Lesson-Date": "2026-11-28"}
        self.assertEqual(self.request("/api/upload", b"test", {**base, "X-Import-Id": "../escape"})[0], 400)
        with patch.object(app, "MAX_IMPORT_FILES", 0):
            self.assertEqual(self.request("/api/upload", b"test", base)[0], 400)
        with patch.object(app, "MAX_IMPORT_BYTES", 2):
            self.assertEqual(self.request("/api/upload", b"test", base)[0], 400)
        with patch.object(app.shutil, "disk_usage", return_value=types.SimpleNamespace(free=0)):
            self.assertEqual(self.request("/api/upload", b"test", base)[0], 400)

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
    def test_lmstudio_native_reasoning_is_explicit_and_tool_free(self):
        class Response:
            def __enter__(self): return self
            def __exit__(self, *args): pass
            def read(self, size): return b'{"output":[{"type":"reasoning","content":"not the answer"},{"type":"message","content":"ok"}]}'
        opener = unittest.mock.Mock()
        opener.open.return_value = Response()
        with patch.object(app.urllib.request, "build_opener", return_value=opener):
            self.assertEqual(app.complete({**app.DEFAULT, "provider": "lmstudio", "model": "test", "lmstudio_reasoning": "off", "_max_tokens": 128}, "test"), "ok")
        request = opener.open.call_args.args[0]
        self.assertTrue(request.full_url.endswith("/api/v1/chat"))
        body = json.loads(request.data)
        self.assertEqual(body["integrations"], [])
        self.assertEqual(body["reasoning"], "off")
        self.assertEqual(body["max_output_tokens"], 128)
        self.assertFalse(body["store"])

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


class AiTimeoutTests(unittest.TestCase):
    def test_local_models_get_long_timeout(self):
        with patch.dict(app.os.environ, {}, clear=False):
            app.os.environ.pop("FB_LOCAL_AI_TIMEOUT", None)
            self.assertEqual(app.ai_timeout("openai"), 900)
            self.assertEqual(app.ai_timeout("claude"), 900)
            self.assertEqual(app.ai_timeout("lmstudio"), 3 * 60 * 60)
            self.assertEqual(app.ai_timeout("ollama"), 3 * 60 * 60)
        with patch.dict(app.os.environ, {"FB_LOCAL_AI_TIMEOUT": "60"}):
            self.assertEqual(app.ai_timeout("lmstudio"), 900)
        with patch.dict(app.os.environ, {"FB_LOCAL_AI_TIMEOUT": "999999"}):
            self.assertEqual(app.ai_timeout("lmstudio"), 24 * 60 * 60)
        with patch.dict(app.os.environ, {"FB_LOCAL_AI_TIMEOUT": "abc"}):
            self.assertEqual(app.ai_timeout("lmstudio"), 3 * 60 * 60)


class RecoveryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.old_data = app.DATA
        app.DATA = Path(self.temp.name)
        app.initialize()
        app.JOBS.clear()

    def tearDown(self):
        app.JOBS.clear()
        app.DATA = self.old_data
        self.temp.cleanup()

    def job(self, status, resumes=0, upload=True, ext=".m4a"):
        job_id = __import__("uuid").uuid4().hex
        (app.DATA / "lessons" / job_id).mkdir(parents=True)
        app.write_json(app.DATA / "lessons" / job_id / "job.json", {"id": job_id, "subject": "Test", "date": "2026-11-30",
                       "status": status, "count": 0, "source_path": "rec" + ext, "resumes": resumes})
        if upload:
            (app.DATA / "uploads" / (job_id + ext)).write_bytes(b"x")
        return job_id

    def stored(self, job_id):
        return json.loads((app.DATA / "lessons" / job_id / "job.json").read_text(encoding="utf-8"))

    def test_interrupted_local_job_resumes_and_persists(self):
        running, done = self.job("Transcribing / extracting text"), self.job("Done")
        resume = app.recover_jobs({"provider": "lmstudio", "model": "m"})
        self.assertEqual([r[0] for r in resume], [running])
        self.assertEqual(self.stored(running)["status"], "Queued")
        self.assertEqual(self.stored(running)["resumes"], 1)
        self.assertEqual(app.JOBS[done]["status"], "Done")

    def test_no_resume_for_cloud_missing_upload_or_cap(self):
        cloud = self.job("Queued")
        self.assertEqual(app.recover_jobs({"provider": "chatgpt", "model": "m"}), [])
        self.assertEqual(self.stored(cloud)["status"], "Error")
        app.JOBS.clear()
        missing, capped = self.job("Queued", upload=False), self.job("Queued", resumes=app.MAX_RESUMES)
        self.assertEqual(app.recover_jobs({"provider": "lmstudio", "model": "m"}), [])
        self.assertEqual(self.stored(missing)["status"], "Error")
        self.assertEqual(self.stored(capped)["status"], "Error")

    def test_invalid_ai_json_gets_actionable_message(self):
        job_id = self.job("Queued", ext=".txt")
        path = app.DATA / "uploads" / (job_id + ".txt")
        path.write_text("Binary numbers use base two. " * 3, encoding="utf-8")
        app.JOBS[job_id] = self.stored(job_id)
        with patch.object(app, "complete", return_value='{"summary": "cut'):
            app.process_job(job_id, path, {"provider": "lmstudio", "model": "m", "mode": "schule", "language": "de"})
        self.assertIn("not valid JSON", self.stored(job_id)["error"])


class StructuredOutputTests(unittest.TestCase):
    def capture(self, cfg, reply):
        class Response:
            def __enter__(self): return self
            def __exit__(self, *args): pass
            def read(self, size): return json.dumps(reply).encode()
        class Opener:
            def open(self, request, timeout):
                self.request = request
                return Response()
        opener = Opener()
        with patch.object(app.urllib.request, "build_opener", return_value=opener):
            out = app.complete(cfg, "lesson")
        return opener.request, json.loads(opener.request.data), out

    def test_lmstudio_schema_survives_reasoning_off(self):
        cfg = {**app.DEFAULT, "provider": "lmstudio", "model": "m", "endpoint": "http://127.0.0.1:1234",
               "lmstudio_reasoning": "off", "_schema": app.LESSON_SCHEMA}
        req, body, out = self.capture(cfg, {"choices": [{"message": {"content": "{}"}}]})
        self.assertTrue(req.full_url.endswith("/v1/chat/completions"))
        self.assertEqual(body["response_format"]["json_schema"]["schema"], app.LESSON_SCHEMA)
        self.assertEqual(body["reasoning_effort"], "none")
        self.assertEqual(out, "{}")

    def test_lmstudio_without_schema_keeps_native_reasoning_control(self):
        cfg = {**app.DEFAULT, "provider": "lmstudio", "model": "m", "endpoint": "http://127.0.0.1:1234", "lmstudio_reasoning": "off"}
        req, body, out = self.capture(cfg, {"output": [{"type": "message", "content": "ok"}]})
        self.assertTrue(req.full_url.endswith("/api/v1/chat"))
        self.assertEqual(out, "ok")

    def test_ollama_gets_schema_as_format(self):
        cfg = {**app.DEFAULT, "provider": "ollama", "model": "m", "_schema": app.LESSON_SCHEMA}
        _, body, _ = self.capture(cfg, {"message": {"content": "{}"}})
        self.assertEqual(body["format"], app.LESSON_SCHEMA)


if __name__ == "__main__":
    unittest.main(verbosity=2)
