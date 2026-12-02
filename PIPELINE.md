# Local ingestion architecture

`Start-Faecherbuendel.cmd` → `pipeline/setup.ps1` → isolated Python environment →
`pipeline/local_app.py` → browser Settings → explicit component-download consent →
`pipeline/setup_worker.py` (dependencies, ffmpeg + Whisper Large v3).
`pipeline/prepare.py` remains an explicit developer preparation command, not a
silent first-launch download. `setup.ps1 -PrepareOnly` retains that developer path.

`index.html` and `app.js` remain an offline, dependency-free quiz application.
`local.js` progressively adds the upload/settings interface when the local API is present.

## Data flow

1. Browser loads same-origin settings metadata and a random per-process request token.
2. User saves a provider/model and uploads a file with its subject and lesson date.
3. A streamed, size-limited upload receives a random UUID filename in the private data folder.
   Recursive folder selection/drop first builds a local preview, never an upload.
   Explicit processing sends validated relative source paths and an import ID as
   metadata only. Server checks reject traversal/hidden/system/credential path names,
   reserve the 64-file/1-GiB pending/import budget under a lock, and check free disk.
   Distinct nested basenames cannot overwrite one another. Relative paths provide
   model context and appear in the private lesson list. Browser-resolved symlinks
   and Windows file attributes are not reliably inspectable; see README limitations.
4. A single worker extracts document text or runs Whisper Large v3 locally.
5. Extracted text is stored as `transcript.md`; only this text is sent to the selected AI.
6. The model returns a JSON object, not tool calls or generated code. Required fields,
   card counts, difficulty, distractor counts and answer uniqueness are validated.
7. The service writes a Markdown summary, open questions and quiz JSON privately.
8. `/daten/local.js` serializes validated card data into the existing `FB.fach` format.
   No provider-generated JavaScript is evaluated. Reloading the quiz loads completed lessons.

All user content lives under `~/.faecherbuendel/`, not the app repository. There is no Git
subprocess in this path, no automatic publishing, no tool-enabled agent and no cloud fallback
when a local model fails. Errors remain visible in the job list. Failed uploads/results are
kept locally for troubleshooting; remove them from the private folder when no longer needed.

## Local API security rules

- Bind only `127.0.0.1`, not `0.0.0.0`.
- Exact Host allowlist for localhost/127.0.0.1 and the active port; reject cross-origin and
  cross-site browser requests, including same-site requests from another port.
- Random session token on every mutation and private result read; no CORS grants.
- Cloud upload requires explicit consent in both UI and backend.
- Serve only explicitly listed app assets. No directory listing, source configuration,
  `.git` or arbitrary user-file reads.
- API keys are redacted from responses and absent from logs; no provider response-body logging.
- Cloud endpoints are fixed to official HTTPS APIs. Local endpoints are restricted to loopback,
  proxy settings are bypassed, and redirects are rejected to prevent credential forwarding.
- Raw text display for summary/transcript; escaped question Markdown; same-origin script CSP,
  `nosniff`, no-cache and frame restrictions. Inline styles remain permitted for template charts.
- File extension allowlist, 512 MB limit, bounded queue and Office expanded-size checks.
- This is a single-user local service, not an authenticated multi-user hosting platform.

## Unified Settings and setup API

`GET /api/setup` exposes only authored status, component/cache presence and redacted
OAuth account metadata. Token-protected POSTs under `/api/setup/` start/cancel fixed
install, connection and readiness actions. `/api/models` lists models from a saved
loopback server or the official ChatGPT API. No client-provided executable, arguments
or destination paths are accepted. Pip uses isolated configuration and the fixed
PyPI HTTPS index/requirements file. Setup runs in an owned process group; cancel
terminates that group, keeps caches and ignores late success. Raw subprocess/provider
output is not logged or displayed. Check missing dependencies/disk space before work.

The stdlib server can start in a clean venv before packages are installed. Setup
installs dependencies without restarting the server. A stage indicator remains
indeterminate during downloads/inference; no made-up byte percentage. Readiness is
session-local and conservative: model cache presence alone is not Ready.

## Official ChatGPT OAuth

The [OSS dynamic-client flow](https://developers.openai.com/siwc/token-sharing-open-source/sign-in)
uses a stable host UUID, per-attempt random state/nonce/PKCE S256, a ten-minute pending
attempt and a loopback callback on the active port. Only this callback accepts a
cross-site navigation; the rest of the API keeps its Host/origin/session protections.
Duplicate/missing/expired callback values are rejected; valid-state callbacks are
one-use. Signed ID tokens are checked with the fixed official JWKS, RS256, issuer,
audience, expiration, nonce and subject. A registered account's identity/client ID
cannot silently change. Plan scope is required before inference.

Issued registrations are separate; active accounts can be selected or reauthorized.
Credentials use Windows DPAPI or Unix owner-only files. Refresh is serialized and
rotating refresh/access tokens are written atomically. Sign-out retries revocation,
clears tokens locally and reports unconfirmed remote revocation honestly. The app
never pools accounts or bypasses limits. It requests no background AI access.

Plan inference uses the [official Responses API](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference)
with `store:false` and `stream:true`; interrupted/failed/incomplete streams are not
accepted as complete results. Only `response.completed` makes a response successful.
Account selection/sign-out is blocked during active lessons/setup. No copied
first-party client ID or cached CLI credential is used. Eligibility and a real human
authorization remain live checks, not claims based on mock OAuth tests.

Claude organization OAuth is a different registered-operator/WIF integration, not
a consumer subscription shortcut; it is documented but not enabled here.

Provider adapters follow the official [Claude Messages API](https://platform.claude.com/docs/en/api/messages),
[OpenAI Chat Completions API](https://developers.openai.com/api/reference/resources/chat),
[Ollama chat API](https://docs.ollama.com/api/chat), and
[LM Studio OpenAI-compatible API](https://lmstudio.ai/docs/developer/openai-compat).
An explicit LM Studio thinking override uses its [native chat API](https://lmstudio.ai/docs/developer/rest/chat)
with `store:false`, no integrations and a bounded output length. Model-default mode
keeps the compatible API. The override is not sent to Claude/OpenAI/Ollama.

## Legacy installations

The older developer watcher used a tool-enabled Claude CLI and generated lesson questions
in the source tree. That design is not suitable for a public repository. Migrate its code,
configuration and questions to a separate private workspace before publishing source.
Keep any original Git history containing lesson data private; `.gitignore` alone does not
remove already committed files or history. The compatibility `pipeline/fb.py` now starts
the public local server instead of the old watcher.

## Verification boundaries

Automated tests exercise the HTTP API, privacy controls and browser upload flow with mock AI.
The template's own browser tests verify the quiz and stable storage behavior. They do not
prove transcription accuracy, live model quality or a clean Windows installation. Test those
separately with consented material. macOS/Linux launchers are not yet OS-validated.
