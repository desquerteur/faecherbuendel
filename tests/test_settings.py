"""Settings/setup/OAuth regression tests. Fake provider traffic; no real credentials."""
import base64
import copy
import concurrent.futures
import json
import os
from pathlib import Path
import subprocess
import sys
import threading
import time
import unittest
from unittest.mock import patch
import urllib.parse

import test_local as base
app, result = base.app, base.result
import chatgpt_oauth as oauth
import setup_api as setup
from credential_store import protect, unprotect


class SettingsTests(unittest.TestCase):
    setUpClass = classmethod(base.LocalTests.setUpClass.__func__)
    tearDownClass = classmethod(base.LocalTests.tearDownClass.__func__)
    request = base.LocalTests.request

    def setUp(self):
        app.JOBS.clear()
        app.write_json(app.DATA / "settings.json", app.DEFAULT)
        setup.TASK.update(status="Idle", kind="", message="Test", stage=0)
        setup.invalidate()
        oauth.PENDING = None
        (app.DATA / "chatgpt.json").unlink(missing_ok=True)

    def post(self, route, value):
        return self.request(route, json.dumps(value).encode())

    def wait(self):
        for _ in range(200):
            if setup.TASK["status"] != "Running":
                return
            time.sleep(.01)
        self.fail("Setup test timed out")

    def test_language_persistence_and_credential_encryption(self):
        self.assertEqual(self.post("/api/settings", {"language": "en", "api_key": "fake-private-key"})[0], 200)
        self.assertEqual(app.settings()["api_key"], "fake-private-key")
        self.assertEqual(app.settings()["language"], "en")
        self.assertNotIn(b"fake-private-key", self.request("/api/state")[1])
        if os.name == "nt":
            self.assertNotIn("fake-private-key", (app.DATA / "settings.json").read_text())
        self.assertEqual(unprotect(protect("fake-secret")), "fake-secret")
        self.assertEqual(self.post("/api/settings", {"language": "arbitrary"})[0], 400)

    def test_status_has_no_credentials(self):
        cfg = {"host_id": "urn:uuid:test", "active": "oaiapp_test1234", "accounts": {"oaiapp_test1234": {"email": "test@example.invalid", "subject": "test", "access_token": protect("fake-access-secret")}}}
        app.write_json(app.DATA / "chatgpt.json", cfg)
        code, body, _ = self.request("/api/setup")
        self.assertEqual(code, 200)
        self.assertNotIn(b"fake-access-secret", body)
        self.assertEqual(json.loads(body)["status"], "Needs setup")
        for route in ("/api/setup/start", "/api/setup/cancel", "/api/oauth/start", "/api/models"):
            self.assertEqual(self.request(route, b"{}", {"X-FB-Token": "bad"})[0], 403)

    def test_install_consent_low_disk_missing_and_retry(self):
        with patch.object(setup, "components", return_value={"available": False, "free_gb": 10}):
            self.assertEqual(self.post("/api/setup/start", {"kind": "install"})[0], 400)
            with patch.object(setup, "child", return_value=False):
                self.assertEqual(self.post("/api/setup/start", {"kind": "install", "consent": True})[0], 202)
                self.wait()
                self.assertEqual(setup.TASK["status"], "Failed")
            with patch.object(setup, "child", return_value=True):
                self.assertEqual(self.post("/api/setup/start", {"kind": "install", "consent": True})[0], 202)
                self.wait()
                self.assertEqual(setup.TASK["status"], "Done")
        with patch.object(setup, "components", return_value={"available": False, "free_gb": 1}):
            self.assertEqual(self.post("/api/setup/start", {"kind": "install", "consent": True})[0], 400)
            app.save_settings({"model": "fake"})
            self.assertEqual(self.post("/api/setup/start", {"kind": "readiness"})[0], 400)

    def test_connection_failure_and_success(self):
        app.save_settings({"model": "mock"})
        with patch.object(app, "complete", side_effect=ValueError("Provider is unreachable")):
            self.assertEqual(self.post("/api/setup/start", {"kind": "connection"})[0], 202)
            self.wait()
            self.assertEqual(setup.CONNECTION["status"], "Failed")
        with patch.object(app, "complete", return_value='{"connection":"ok"}'):
            self.assertEqual(self.post("/api/setup/start", {"kind": "connection"})[0], 202)
            self.wait()
            self.assertEqual(setup.CONNECTION["status"], "Connected")

    def test_readiness_requires_cloud_consent_and_valid_schema(self):
        app.save_settings({"provider": "chatgpt", "model": "mock"})
        with patch.object(setup, "components", return_value={"available": True, "free_gb": 10}):
            self.assertEqual(self.post("/api/setup/start", {"kind": "readiness"})[0], 400)
            with patch.object(setup, "child", return_value=True), patch.object(app, "complete", return_value=json.dumps(result())):
                self.assertEqual(self.post("/api/setup/start", {"kind": "readiness", "consent": True})[0], 202)
                self.wait()
                self.assertEqual(setup.TASK["status"], "Done")
                self.assertEqual(setup.state(app.context())["status"], "Ready")
                self.assertTrue((app.DATA / "readiness-result.json").exists())
            app.save_settings({"model": "other"})
            self.assertNotEqual(setup.state(app.context())["status"], "Ready")

    def test_cancel_does_not_accept_late_success(self):
        app.save_settings({"model": "mock"})
        event = threading.Event()
        def delayed(*args):
            event.wait(1)
            return "ok"
        with patch.object(app, "complete", side_effect=delayed):
            self.assertEqual(self.post("/api/setup/start", {"kind": "connection"})[0], 202)
            self.assertEqual(self.post("/api/settings", {"model": "other"})[0], 400)
            self.assertEqual(self.post("/api/setup/start", {"kind": "connection"})[0], 400)
            self.assertEqual(self.post("/api/setup/cancel", {})[0], 202)
            event.set()
            time.sleep(.05)
            self.assertEqual(setup.TASK["status"], "Cancelled")

    def test_cancel_owned_subprocess_tree(self):
        options = {"creationflags": 0x08000000} if os.name == "nt" else {"start_new_session": True}
        process = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(30)"], **options)
        try:
            setup.PROCESS = process
            setup.TASK["status"] = "Running"
            setup.cancel()
            self.assertIsNotNone(process.wait(timeout=10))
            self.assertEqual(setup.TASK["status"], "Cancelled")
        finally:
            if process.poll() is None:
                process.kill()

    def test_active_lessons_block_installer_and_account_switch(self):
        app.JOBS["fake"] = {"status": "Queued"}
        self.assertEqual(self.post("/api/setup/start", {"kind": "install", "consent": True})[0], 400)
        self.assertEqual(self.post("/api/oauth/select", {"account": "anything"})[0], 400)

    def test_models_use_loopback_only(self):
        cfg = {**app.DEFAULT, "endpoint": "http://external.example"}
        with self.assertRaises(ValueError):
            setup.models(app.context(), cfg)

    def test_chatgpt_upload_requires_cloud_consent(self):
        app.save_settings({"provider": "chatgpt", "model": "fake"})
        code, body, _ = self.request("/api/upload", b"text", {"X-File-Name": "test.md", "X-Subject": "DIC", "X-Lesson-Date": "2026-11-28"})
        self.assertEqual(code, 400)
        self.assertIn(b"consent", body)


class OAuthTests(unittest.TestCase):
    setUpClass = classmethod(base.LocalTests.setUpClass.__func__)
    tearDownClass = classmethod(base.LocalTests.tearDownClass.__func__)
    request = base.LocalTests.request

    def setUp(self):
        app.JOBS.clear()
        setup.TASK["status"] = "Idle"
        oauth.PENDING = None
        (app.DATA / "chatgpt.json").unlink(missing_ok=True)

    def start(self):
        url = oauth.start(app.context(), self.server.server_port)
        return urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)

    def test_official_dynamic_registration_pkce_host_reuse_and_state(self):
        query = self.start()
        self.assertEqual(query["client_id"], ["dynamic_agent_client"])
        self.assertEqual(query["agent_name_hint"], ["Fächerbündel"])
        self.assertEqual(query["code_challenge_method"], ["S256"])
        self.assertEqual(len(query["code_challenge"][0]), 43)
        host = query["ext_agent_host_id"]
        with self.assertRaises(ValueError):
            oauth.callback(app.context(), {"state": "wrong", "code": "fake"})
        self.assertIsNotNone(oauth.PENDING)
        with self.assertRaises(ValueError):
            oauth.callback(app.context(), {"state": query["state"][0], "error": "access_denied"})
        self.assertIsNone(oauth.PENDING)
        self.assertEqual(self.start()["ext_agent_host_id"], host)

    def test_expired_replayed_or_duplicate_callback_rejected(self):
        query = self.start()
        oauth.PENDING["expires"] = 0
        code, _, _ = self.request("/auth/callback?state=" + query["state"][0], headers={"Sec-Fetch-Site": "cross-site"})
        self.assertEqual(code, 400)
        self.assertEqual(self.request("/auth/callback?state=a&state=b")[0], 400)
        self.assertEqual(self.request("/auth/callback?state=a", headers={"Host": "evil.example"})[0], 403)

    def tokens(self, scope="chatgpt.tokens.use.direct"):
        return {"id_token": "fake-id", "access_token": "fake-access", "refresh_token": "fake-refresh", "expires_in": 3600, "scope": scope, "token_type": "Bearer"}

    def test_validated_account_saved_and_secrets_masked(self):
        query = self.start()
        with patch.object(oauth, "http", return_value=self.tokens()), patch.object(oauth, "verify_id", return_value={"sub": "test-sub", "email": "test@example.invalid"}):
            oauth.callback(app.context(), {"state": query["state"][0], "code": "fake", "client_id": "oaiapp_test1234"})
        self.assertEqual(oauth.access_token(app.context()), "fake-access")
        self.assertNotIn("fake-access", json.dumps(oauth.public(app.context())))
        if os.name == "nt":
            self.assertNotIn("fake-access", (app.DATA / "chatgpt.json").read_text())
        returning = urllib.parse.parse_qs(urllib.parse.urlsplit(oauth.start(app.context(), self.server.server_port, "oaiapp_test1234")).query)
        self.assertEqual(returning["client_id"], ["oaiapp_test1234"])
        self.assertNotIn("agent_name_hint", returning)

    def test_scope_and_client_mismatch_rejected(self):
        for scope in ("openid profile", ""):
            query = self.start()
            with patch.object(oauth, "http", return_value=self.tokens(scope)), patch.object(oauth, "verify_id", return_value={"sub": "test"}):
                with self.assertRaises(ValueError):
                    oauth.callback(app.context(), {"state": query["state"][0], "code": "fake", "client_id": "oaiapp_test1234"})
            self.assertFalse(oauth.public(app.context())["active"])

    def test_real_jwt_signature_audience_nonce_expiry(self):
        import jwt
        from cryptography.hazmat.primitives.asymmetric import rsa
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        jwk = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(key.public_key()))
        jwk.update(kid="test-key", alg="RS256")
        claims = {"iss": oauth.AUTH, "aud": "oaiapp_test1234", "sub": "test-sub", "iat": int(time.time()), "exp": int(time.time()) + 60, "nonce": "test-nonce"}
        def token(c): return jwt.encode(c, key, algorithm="RS256", headers={"kid": "test-key"})
        with patch.object(oauth, "http", return_value={"keys": [jwk]}):
            self.assertEqual(oauth.verify_id(app.context(), token(claims), "oaiapp_test1234", "test-nonce")["sub"], "test-sub")
            # Regression: a local clock a few seconds behind OpenAI must not reject a fresh token.
            ahead = {**claims, "iat": int(time.time()) + 5}
            self.assertEqual(oauth.verify_id(app.context(), token(ahead), "oaiapp_test1234", "test-nonce")["sub"], "test-sub")
            for change in ({"aud": "wrong"}, {"exp": 1}, {"iat": int(time.time()) + 3600},{"nonce": "wrong"}, {"iss": "https://evil.example"}):
                with self.assertRaises(Exception):
                    oauth.verify_id(app.context(), token({**claims, **change}), "oaiapp_test1234", "test-nonce")
            wrong = rsa.generate_private_key(public_exponent=65537, key_size=2048)
            with self.assertRaises(Exception):
                oauth.verify_id(app.context(), jwt.encode(claims, wrong, algorithm="RS256", headers={"kid": "test-key"}), "oaiapp_test1234", "test-nonce")

    def test_refresh_rotation_and_signout_retains_mapping(self):
        value = {"host_id": "urn:uuid:test", "active": "oaiapp_test1234", "accounts": {"oaiapp_test1234": {"subject": "sub", "scopes": ["chatgpt.tokens.use.direct"], "expires_at": 0, "access_token": protect("old-access"), "refresh_token": protect("old-refresh")}}}
        app.write_json(app.DATA / "chatgpt.json", value)
        with patch.object(oauth, "http", return_value=self.tokens()):
            self.assertEqual(oauth.access_token(app.context()), "fake-access")
        self.assertEqual(unprotect(oauth.read(app.context())["accounts"]["oaiapp_test1234"]["refresh_token"]), "fake-refresh")
        with patch.object(oauth, "http", side_effect=ValueError("offline")):
            self.assertIn("unconfirmed", oauth.signout(app.context()))
        saved = oauth.read(app.context())
        self.assertIn("oaiapp_test1234", saved["accounts"])
        self.assertNotIn("access_token", saved["accounts"]["oaiapp_test1234"])

    def test_stream_requires_completed_and_no_store(self):
        class Response:
            def __enter__(self): return self
            def __exit__(self, *args): pass
            def __iter__(self): return iter(self.lines)
        response = Response()
        opener = unittest.mock.Mock()
        opener.open.return_value = response
        with patch.object(oauth, "access_token", return_value="fake-access"), patch.object(oauth.urllib.request, "build_opener", return_value=opener):
            response.lines = [b'data: {"type":"response.output_text.delta","delta":"ok"}\n', b'data: {"type":"response.completed"}\n']
            self.assertEqual(oauth.complete(app.context(), "mock", "test"), "ok")
            body = json.loads(opener.open.call_args.args[0].data)
            self.assertIs(body["store"], False)
            self.assertIs(body["stream"], True)
            response.lines = response.lines[:1]
            with self.assertRaises(ValueError):
                oauth.complete(app.context(), "mock", "test")
            response.lines = [b'data: {"type":"response.failed"}\n']
            with self.assertRaises(ValueError):
                oauth.complete(app.context(), "mock", "test")


if __name__ == "__main__":
    unittest.main(verbosity=2)
