"""Official OSS dynamic-client OAuth. No first-party clients, cookies or token scraping."""
import base64
import hashlib
import json
import secrets
import sys
import threading
import time
import urllib.parse
import urllib.request
import uuid

from credential_store import protect, unprotect

AUTH = "https://auth.openai.com"
RESOURCE = "https://api.openai.com/v1"
SCOPE = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct"
CLOCK_SKEW = 120  # seconds tolerated between this PC's clock and OpenAI's
GUARD = threading.RLock()
PENDING = None
LAST = "Not connected"


def read(app):
    path = app.DATA / "chatgpt.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return {"host_id": "urn:uuid:" + str(uuid.uuid4()), "accounts": {}, "active": ""}


def public(app):
    with GUARD:
        value = read(app)
        message = "Saved ChatGPT connection (test to verify)" if LAST == "Not connected" and value["active"] else LAST
        return {"status": message, "active": value["active"], "accounts": [
            {"id": key, "label": item.get("email", "ChatGPT account") + " · " + key[-8:],
             "connected": bool(item.get("access_token"))}
            for key, item in value["accounts"].items()]}


def http(app, url, data=None, token=None):
    headers = {"Content-Type": "application/x-www-form-urlencoded"} if data else {}
    if token:
        headers["Authorization"] = "Bearer " + token
    request = urllib.request.Request(url, urllib.parse.urlencode(data).encode() if data else None, headers)
    opener = urllib.request.build_opener(app.NoRedirect(), urllib.request.ProxyHandler({}))
    try:
        with opener.open(request, timeout=30) as response:
            raw = response.read(1024 * 1024 + 1)
        if len(raw) > 1024 * 1024:
            raise ValueError("OAuth response too large.")
        return json.loads(raw) if raw else {}
    except Exception:
        raise ValueError("ChatGPT authorization request failed. Retry sign-in or use a local model/API key.") from None


def start(app, port, account=""):
    global PENDING, LAST
    try:
        import jwt  # Signature verification is mandatory, never decode-only.
        import cryptography
    except ImportError:
        raise ValueError("Install components in step 2 first, then continue with ChatGPT.") from None
    with GUARD:
        value = read(app)
        if account and account not in value["accounts"]:
            raise ValueError("Unknown ChatGPT account.")
        selected = value["accounts"].get(account, {})
        app.write_json(app.DATA / "chatgpt.json", value)
        verifier = secrets.token_urlsafe(48)
        PENDING = {"state": secrets.token_urlsafe(32), "nonce": secrets.token_urlsafe(32),
                   "verifier": verifier, "redirect_uri": f"http://127.0.0.1:{port}/auth/callback",
                   "client_id": account or "dynamic_agent_client", "expires": time.time() + 600,
                   "subject": selected.get("subject")}
        args = {"client_id": PENDING["client_id"], "ext_agent_host_id": value["host_id"],
                "response_type": "code", "redirect_uri": PENDING["redirect_uri"], "scope": SCOPE,
                "resource": RESOURCE, "state": PENDING["state"], "nonce": PENDING["nonce"],
                "code_challenge_method": "S256", "code_challenge": base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")}
        if not account:
            args["agent_name_hint"] = "Fächerbündel"
        elif selected.get("id_token"):
            args["id_token_hint"] = unprotect(selected["id_token"])
        LAST = "Waiting for browser sign-in (expires in 10 minutes)"
        return AUTH + "/api/accounts/authorize?" + urllib.parse.urlencode(args)


def verify_id(app, token, client_id, nonce):
    import jwt
    # Fetch only the fixed official JWKS with no redirects; no token-provided URLs.
    keys = http(app, AUTH + "/.well-known/jwks.json")
    header = jwt.get_unverified_header(token)
    if header.get("alg") != "RS256":
        raise ValueError("Unexpected ID-token algorithm.")
    candidates = [k for k in keys["keys"] if k.get("kid") == header.get("kid")]
    if len(candidates) != 1:
        raise ValueError("Unknown ID-token signature key.")
    key = jwt.PyJWK.from_dict(candidates[0]).key
    # Leeway absorbs normal clock skew: an unsynchronised Windows clock a few seconds behind
    # OpenAI otherwise rejects every fresh token as "not yet valid (iat)".
    claims = jwt.decode(token, key, algorithms=["RS256"], audience=client_id, issuer=AUTH,
                        leeway=CLOCK_SKEW, options={"require": ["exp", "iat", "iss", "aud", "sub", "nonce"]})
    if not secrets.compare_digest(claims["nonce"], nonce):
        raise ValueError("ID-token nonce mismatch.")
    return claims


def callback(app, query):
    global PENDING, LAST
    with GUARD:
        pending = PENDING
        if not pending or pending["expires"] < time.time() or not secrets.compare_digest(query.get("state", ""), pending["state"]):
            raise ValueError("Invalid or expired sign-in state. Start sign-in again in Settings.")
        PENDING = None  # A valid-state callback is one-use, including denial/errors.
        try:
            if query.get("error"):
                raise ValueError("Sign-in was declined. Choose another connection or try again.")
            client = query.get("client_id", pending["client_id"])
            if (client == "dynamic_agent_client" or not re_client(client) or
                    (pending["client_id"] != "dynamic_agent_client" and client != pending["client_id"])):
                raise ValueError("Registration returned a missing or unexpected client ID.")
            if not query.get("code"):
                raise ValueError("Missing authorization code.")
            tokens = http(app, AUTH + "/api/accounts/oauth/token", {"grant_type": "authorization_code",
                          "client_id": client, "code": query["code"], "code_verifier": pending["verifier"],
                          "redirect_uri": pending["redirect_uri"], "resource": RESOURCE})
            claims = verify_id(app, tokens["id_token"], client, pending["nonce"])
            if pending["subject"] and pending["subject"] != claims["sub"]:
                raise ValueError("Signed-in identity does not match the selected account.")
            if "chatgpt.tokens.use.direct" not in tokens.get("scope", "").split():
                raise ValueError("ChatGPT plan permission was not granted. Use API keys/local AI or authorize plan usage.")
            if tokens.get("token_type", "").lower() != "bearer":
                raise ValueError("Unsupported OAuth token type.")
            value = read(app)
            old = value["accounts"].get(client)
            if old and old["subject"] != claims["sub"]:
                raise ValueError("Account registration identity mismatch.")
            value["accounts"][client] = {"subject": claims["sub"], "email": claims.get("email", "ChatGPT account"),
                "scopes": tokens["scope"].split(), "expires_at": time.time() + int(tokens["expires_in"]),
                **{key: protect(tokens.get(key, "")) for key in ("access_token", "refresh_token", "id_token")}}
            value["active"] = client
            app.write_json(app.DATA / "chatgpt.json", value)
            LAST = "Connected with ChatGPT plan permission"
        except Exception as e:
            if type(e) is ValueError:
                LAST = str(e)
            else:
                # Only the exception class is shown: never token, code or claim values.
                hint = " Check that this PC's clock is synchronised." if "Immature" in type(e).__name__ or "Expired" in type(e).__name__ else ""
                LAST = f"Could not validate ChatGPT identity ({type(e).__name__}).{hint} Start sign-in again."
                print(f"[oauth] callback validation failed: {type(e).__name__}", file=sys.stderr, flush=True)
            raise ValueError(LAST) from None


def re_client(value):
    import re
    return isinstance(value, str) and bool(re.fullmatch(r"[A-Za-z0-9_-]{8,200}", value))


def access_token(app):
    with GUARD:
        value = read(app)
        item = value["accounts"].get(value["active"], {})
        if not item.get("access_token"):
            raise ValueError("Continue with ChatGPT in Settings first.")
        if "chatgpt.tokens.use.direct" not in item.get("scopes", []):
            raise ValueError("ChatGPT plan permission is missing. Sign in again.")
        if item["expires_at"] < time.time() + 60:
            if not item.get("refresh_token"):
                raise ValueError("ChatGPT session expired. Sign in again.")
            result = http(app, AUTH + "/api/accounts/oauth/token", {"grant_type": "refresh_token",
                          "client_id": value["active"], "refresh_token": unprotect(item["refresh_token"]), "resource": RESOURCE})
            scopes = result.get("scope", " ".join(item["scopes"])).split()
            if "chatgpt.tokens.use.direct" not in scopes:
                raise ValueError("ChatGPT plan access was revoked. Sign in again.")
            item.update(access_token=protect(result["access_token"]), expires_at=time.time() + int(result["expires_in"]), scopes=scopes)
            if result.get("refresh_token"):
                item["refresh_token"] = protect(result["refresh_token"])
            app.write_json(app.DATA / "chatgpt.json", value)
        return unprotect(item["access_token"])


def select(app, account):
    with GUARD:
        value = read(app)
        if account not in value["accounts"] or not value["accounts"][account].get("access_token"):
            raise ValueError("Sign in to this account first.")
        value["active"] = account
        app.write_json(app.DATA / "chatgpt.json", value)


def signout(app):
    global PENDING, LAST
    with GUARD:
        PENDING = None
        value = read(app)
        item = value["accounts"].get(value["active"], {})
        confirmed = True
        if item.get("refresh_token"):
            confirmed = False
            for attempt in range(3):
                try:
                    http(app, AUTH + "/api/accounts/oauth/revoke", {"token": unprotect(item["refresh_token"]), "token_type_hint": "refresh_token", "client_id": value["active"]})
                    confirmed = True
                    break
                except ValueError:
                    if attempt < 2:
                        time.sleep(.25 * 2**attempt)
        for key in ("access_token", "refresh_token", "id_token"):
            item.pop(key, None)
        value["active"] = ""
        app.write_json(app.DATA / "chatgpt.json", value)
        LAST = "Signed out" if confirmed else "Signed out locally; remote revocation unconfirmed. Disconnect in ChatGPT Settings."
        return LAST


def complete(app, model, prompt):
    body = {"model": model, "input": [{"role": "user", "content": prompt}], "store": False, "stream": True}
    request = urllib.request.Request(RESOURCE + "/responses", json.dumps(body).encode(),
             {"Content-Type": "application/json", "Authorization": "Bearer " + access_token(app)})
    opener = urllib.request.build_opener(app.NoRedirect(), urllib.request.ProxyHandler({}))
    output, size, completed = [], 0, False
    try:
        with opener.open(request, timeout=900) as response:
            for line in response:
                size += len(line)
                if size > 8 * 1024 * 1024:
                    raise ValueError("ChatGPT response exceeds 8 MB.")
                if not line.startswith(b"data: ") or line.strip() == b"data: [DONE]":
                    continue
                event = json.loads(line[6:])
                kind = event.get("type")
                if kind == "response.output_text.delta":
                    output.append(event["delta"])
                elif kind in {"response.failed", "response.incomplete", "error"}:
                    raise ValueError("ChatGPT request failed or plan limit reached. Check ChatGPT usage, model and consent.")
                elif kind == "response.completed":
                    completed = True
        if not completed:
            raise ValueError("ChatGPT stream was interrupted. No complete response was accepted.")
        return "".join(output)
    except ValueError:
        raise
    except Exception:
        raise ValueError("ChatGPT request failed. Check sign-in, eligible plan, model and usage limits.") from None
