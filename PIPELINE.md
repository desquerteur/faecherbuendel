# Local ingestion architecture

`Start-Faecherbuendel.cmd` → `pipeline/setup.ps1` → isolated Python environment →
`pipeline/prepare.py` (ffmpeg + Whisper Large v3) → `pipeline/local_app.py` → browser.

`index.html` and `app.js` remain an offline, dependency-free quiz application.
`local.js` progressively adds the upload/settings interface when the local API is present.

## Data flow

1. Browser loads same-origin settings metadata and a random per-process request token.
2. User saves a provider/model and uploads a file with its subject and lesson date.
3. A streamed, size-limited upload receives a random UUID filename in the private data folder.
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

Provider adapters follow the official [Claude Messages API](https://platform.claude.com/docs/en/api/messages),
[OpenAI Chat Completions API](https://developers.openai.com/api/reference/resources/chat),
[Ollama chat API](https://docs.ollama.com/api/chat), and
[LM Studio OpenAI-compatible API](https://lmstudio.ai/docs/developer/openai-compat).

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
