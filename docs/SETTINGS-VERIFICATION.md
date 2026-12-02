# Unified Settings verification — 2026-11-28

## Implementation

The design was written first in [SETTINGS-PLAN.md](SETTINGS-PLAN.md).
Changes remain uncommitted/unpushed on the existing `main` branch. The public Git
remote is unchanged; the legacy watcher still targets its separate private data repo.

- Persistent labelled top-right gear; one native modal in every quiz view and offline.
- AI/provider/model discovery, masked local credentials, study mode, transcription
  language, automatic GPU/CPU policy and storage/privacy information in Settings.
- Three-step setup checklist with explicit download/cloud-test consent, truthful
  stage progress, cached reuse, cancel/retry and conservative readiness status.
- Official ChatGPT OSS dynamic registration, PKCE/state/nonce/signed ID-token
  validation, protected per-account credentials, refresh and sign-out. Claude OAuth
  is honestly not enabled without registered operator/WIF infrastructure.
- Local Ollama/LM Studio and separately billed Claude/OpenAI API-key alternatives.
  Explicit supported LM Studio thinking overrides use the native API without tools.
- Windows launcher starts the stdlib UI before dependency/model downloads. No shell
  commands or executable paths can be supplied through the local HTTP API.

## Executed checks

| Check | Result |
|---|---|
| Python backend/security regression suite | 35 tests passed after folder import changes |
| Existing quiz browser suite | 37 checks, 0 errors |
| Settings/upload browser fixture | Passed, mock AI/setup explicitly isolated; native nested-folder picker, mixed/hidden/credential files, duplicate basenames, multi-batch recursive drop, empty directories, fallback and explicit processing |
| Keyboard | Modal Tab/Shift-Tab containment, Escape/focus return, no quiz shortcut behind modal |
| Responsive/offline | 375/768/1440px; light/dark; no horizontal overflow; offline gear/instructions |
| Accessibility | axe: no violations in Settings at all three widths, including expanded advanced sections; not a screen-reader certification |
| Credential privacy | Password field clears after save; key absent from state/DOM/localStorage; Windows DPAPI round-trip and on-disk non-plaintext tests |
| OAuth protocol | Real RSA signature, issuer/audience/expiry/nonce, PKCE/state, denied/replayed callbacks, scope checks, refresh rotation, masked state, failed-stream handling |
| Setup/error paths | Missing dependencies, disk/consent checks, failure/retry, cancel/late completion and owned process termination |
| Dependency security | pip-audit: 37 installed packages, 0 known vulnerabilities; pip check clean |
| Syntax/static checks | Python compileall, JS syntax and git diff whitespace checks passed |
| Fresh Windows bootstrap | Fresh source copy + venv starts Settings before installing components. Existing Python; not a clean Windows/no-Python test |
| Real cached component setup | Passed in 14.9 seconds |
| Real local model connection | Passed in 22.6 seconds, LM Studio Gemma 12B, thinking off |
| Real readiness | Passed in 531.9 seconds: ffmpeg/silent-audio model load/inference plus actual synthetic summary/three-card quiz generation and validation |

The generated readiness summary/cards were read against the three supplied binary-
number facts. The answers matched them. The silence stage does **not** demonstrate
speech recognition accuracy; a consented real lesson remains a separate check.

## Latest live outcomes and remaining verification

- Full synthetic-note processing on port 8766 **failed** after 901.8 seconds with
  provider timeout, despite thinking explicitly off. No summary/quiz success is
  claimed. This is separate from the successful smaller readiness test. Local
  performance/output-budget work remains owned by the live-generation task.
- Browser authorization reached the official OpenAI login/security check. No saved
  account login was available; human sign-in is required. No consent, callback,
  token exchange, discovery or ChatGPT inference was verified. See
  [CHATGPT-LIVE-VERIFICATION.md](CHATGPT-LIVE-VERIFICATION.md). The unsaved-selection
  readiness ambiguity found there is fixed with saved-connection labels and an
  unsaved notice; empty account-switch/sign-out controls are disabled.
- Both earlier default-thinking local-model jobs timed out. Large-v3 transcription
  reached AI generation, but those failed jobs are not end-to-end successes.

## Local instances and artifacts

- Main user app: **http://127.0.0.1:8765** (running). Eight new user jobs arrived
  during folder validation (one generating/seven queued), so the old Python service
  was deliberately NOT restarted. Source files are current; its in-memory API still
  has the old eight-job limit. Updated UI detects that version and disables new
  imports with an update-pending message rather than silently losing folder metadata.
  Existing jobs/learning are preserved. Restart only after all jobs finish.
  Automatic safe-activation review is scheduled for 15:05 Europe/Berlin; if work
  is still active it must reschedule instead of terminating jobs. Both live ports
  were browser-checked at 375px: gear opens Settings and each shows the correct
  update-pending versus updated-provider disclosure. Screenshots remain private.
- Updated isolated app: **http://127.0.0.1:8766**, running the current folder API
  against the separate `settings-verification` data folder, not the user's queue.
  Its earlier full note job is terminal/failed. Do not confuse these private data sets.
- Temporary fresh-bootstrap port 8767 was stopped after checking it.
- Screenshots, audit output, synthetic outputs and timing evidence stay privately
  under `~/.faecherbuendel/`, outside this repository.

## Changed files

### Follow-up inspection (2026-11-28, approximately 15:00 CET)

- Rechecked both running APIs without submitting another job or changing settings.
  Port 8765 still runs the older API: the eight-file batch now has one failed job,
  one generating job and six queued jobs. It is not safe to restart yet.
- The eight uploads are DOCX/PDF documents, total 6,039,627 bytes, with seven
  distinct SHA-256 hashes. This is not the synthetic Markdown readiness fixture.
  Their synchronized submission time establishes a batch, not who submitted it;
  the old API has no authenticated uploader/audit identity. Treat them as user
  material and preserve all eight, including the byte-identical pair.
- Port 8766 is confirmed isolated in `settings-verification`, advertises the new
  64-file API, and has only its terminal failed test job. No inference retry was
  started: its queue is separate, but its LM Studio inference server is shared
  with the live user queue, so another benchmark would compete for resources.
- The timeout diagnosis is not yet conclusive. Code inspection confirms a
  900-second non-streaming request and a 12,000-token production output ceiling,
  versus the smaller readiness request. Current saved reasoning is off on both
  instances, but settings do not prove the captured configuration of an older
  queued job. Output throughput, queue contention and actual completion length
  need measurement after the live queue drains; do not blindly extend timeouts
  or claim reasoning mode alone caused the failures.
- Regression suite rerun: 35 tests passed in 7.568 seconds. No code, design,
  backend rules, branch, commit or push changed during this inspection. Main
  repository and skill library fetched/pulled successfully, both up to date.
- Legacy checkout remote rechecked: `origin` targets the private
  `desquerteur/faecherbuendel-data`, not the new public repository.

UI: `index.html`, `app.css`, `app.js`, `local.js`, `style.md`.
Backend/setup: `pipeline/local_app.py`, `pipeline/chatgpt_oauth.py`,
`pipeline/credential_store.py`, `pipeline/setup_api.py`, `pipeline/setup_worker.py`,
`pipeline/requirements.txt`, `pipeline/setup.ps1`, `start.sh`.
Tests: `tests/test_local.py`, `tests/test_settings.py`, `tests/local_fixture.py`,
`tests/local-ui.js`, `tests/bootstrap_check.py`, `tests/live_settings.py`.
Docs: `README.md`, `PIPELINE.md`, and the two Settings documents.

## Security review and remaining limits

No hosted backend/database rules changed or are required. The local API gained
explicit setup/OAuth routes, retaining loopback binding, exact Host/origin checks,
session tokens, no CORS, fixed providers, no redirects, no arbitrary command/path
execution and no raw provider/subprocess logs. The OAuth callback alone accepts
cross-site navigation and authenticates it with state/PKCE/nonce/signature checks.
No new credentials or lesson content entered Git; no commit, branch or push was made.

### Folder import follow-up review

Counts of newly identified unresolved security findings: Critical 0 / High 0 /
Medium 1 / Low 0. The medium-confidence privacy boundary is browser-resolved
symlinks/reparse points and Windows hidden attributes: the browser does not expose
reliable metadata, so the app cannot certify their exclusion. It does not traverse
server input paths. Name filtering and preview reduce accidental exposure but do
not prove a file is safe. This is disclosed in UI/README; strict cross-platform
no-link certification remains open, not a completed security guarantee.

Reviewed input → path validator → UUID storage → extraction → provider prompt and
text-only UI. Relative paths are metadata only; client and server reject traversal,
control characters, hidden/system/credential names and excessive depth. Upload
count/byte/disk budgets are reserved under the queue lock. Cloud sends relative
paths as well as extracted text; the preview explicitly discloses this. No file
content is read into AI or uploaded merely by selection/drop. Accepted files leave
the preview so retries do not duplicate already queued files. Existing credentials
remain masked/protected. Fresh dependency audit again found no known advisories;
pip check clean. Folder UI/Settings axe checks passed at mobile/desktop sizes.

Windows stores credentials with user-bound DPAPI. Unix uses owner-only files, not
encrypted storage. Other programs under the same user remain a risk. macOS/Linux
launchers and a fresh Windows machine without Python are not OS-validated. Ready is
session-local and resets after restart/configuration changes. Cancel cannot recall
an AI request already sent. Model quality, adequate context/RAM and provider plan
eligibility remain user/environment-dependent. No known-vulnerability scan proves
the absence of every vulnerability.

## Three practical next steps

1. Finish real ChatGPT sign-in and the queued local note/audio checks, then review
   a permissioned real DIC lesson against its source.
2. Test one-click setup on clean Windows without Python, and then on macOS/Linux.
3. Package a reviewed release only after those checks; push these changes only when
   explicitly requested.

## Live backend activation (2026-11-28 17:3x)

- The PC rebooted at 17:20, which stopped the old 8765 process. The persisted batch was
  then 1 generating + 5 queued (plus 5 earlier errors, 2 done). No process was left to
  interrupt, so the updated backend was started hidden from `pipeline/.venv` with the
  default user DATA (`~/.faecherbuendel`, no `FB_USER_DATA` override) and `--no-browser`.
- Before start, all 13 `job.json` files were backed up to
  `~/.faecherbuendel/test-artifacts/job-backup-20261128-reboot/`. On-disk job files are
  unchanged; the startup recovery marks the six interrupted jobs as Error in memory only
  ("Interrupted by restart. Upload again; original file was kept locally").
- Live `/api/state`: `max_import_files` 64, `max_import_bytes` 1 GiB, all 13 jobs listed.
- After restart: 35 Python tests OK; `tests/local-ui.js` folder/upload suite passed (mock AI).
- `/api/setup` shows "Needs setup" only because the connection test is in-memory state;
  components and the Large-v3 model cache are present. LM Studio (port 1234) is not running
  after the reboot, so local generation cannot run until it starts again.
- Still unverified: a complete real-lesson generation, and the authorized OAuth login.

## Local generation timeout fix (2026-11-29 17:xx)

- Measured on this PC (i7-1185G7, Iris Xe, no CUDA): `google/gemma-4-12b-qat` generates
  about 2.7 tokens/s. One lesson (~8k prompt tokens, several thousand output tokens) therefore
  needs 20-40 minutes. The non-streaming request sends no byte until the answer is complete,
  so the old 900 s socket timeout killed every real local job ("unreachable or timed out").
- Fix: `ai_timeout()` gives loopback providers (LM Studio, Ollama) 3 h by default
  (`FB_LOCAL_AI_TIMEOUT`, clamped to 900 s..24 h); cloud providers keep 900 s. Test added.
- The earlier HTTP 400 fits a context window that was too small for prompt + 12k output tokens.
  LM Studio now loads the model with a 24,576-token context.
- 8765 restarted hidden with both the OAuth clock-skew fix and this fix (no jobs were active).
  A fresh real DIC job (lesson 2026-11-03, docx) was queued to validate end to end.

## Reboot recovery + Mathe resume (2026-12-01 09:4x Europe/Berlin)

- The PC rebooted at 09:28 and again stopped 8765 and LM Studio. A real Mathe recording uploaded
  30 Nov 12:49 (65 MB m4a) had been cut off during transcription. Its upload was still on disk.
- New: `recover_jobs()` on startup re-queues interrupted jobs whose upload is still on disk, but
  only for local providers (LM Studio/Ollama). Cloud jobs need fresh per-upload consent, so they
  are not resumed. A job resumes at most 3 times. The status is now persisted to `job.json`, where
  before it was only changed in memory.
- The DIC docx job (29 Nov) failed with the generic message. That message comes from a
  non-`ValueError` exception. The most likely one is a `JSONDecodeError` on the model reply (it
  ended after ~24 min, so it did not hit the 12k token cap). Invalid JSON and an unexpected
  response shape now show their own actionable message. Raw replies are still not logged.
- The six interrupted 28 Nov test jobs were persisted as Error, so they are not resumed. LM Studio
  was started with Gemma 4 12B at 24,576 context. 8765 was restarted hidden, and the Mathe job is
  transcribing. Tests: 39/39 pass (test_local + test_settings).
- ChatGPT OAuth was verified on 29 Nov (see CHATGPT-LIVE-VERIFICATION.md). The saved provider is
  still local.

## First complete real generations + review (2026-12-01 / 12-02 Europe/Berlin)

- With Gemma 4 12B reloaded at `--parallel 1 -c 24576` (one slot gets the whole context), both
  real jobs finished with local AI: DIC 2026-11-03 docx (Done 1 Dec 16:06, 8 cards) and the
  Mathe recording 2026-11-30 (43 min m4a, Done 1 Dec 15:36, reusing the cached transcript).
  This closes "complete real-lesson generation"; the cause of the earlier invalid-JSON failures
  was the 4-slot split (32768 / 4 = 8192, 24576 / 4 = 6144 tokens per request).
- Review found a parser bug: models write LaTeX such as `\times`, `\text`, `\rightarrow`, `\neq`
  inside JSON, which decodes silently to TAB/CR/LF + rest. `repair_latex_escapes()` now doubles
  backslashes for known LaTeX words starting with b/f/n/r/t and for invalid escapes (`\cdot`,
  `\sqrt`, which previously raised JSONDecodeError). Valid escapes before normal text are kept.
- Whisper loops (one sentence repeated ~40 times): transcription now uses
  `condition_on_previous_text=False`, `compression_ratio_threshold=2.4`, temperature fallback,
  and `format_segments()` collapses repeated sentences and identical consecutive lines.
- Content quality: DIC (from the teacher's docx) 7/8 cards correct, one card corrected. Mathe
  was limited by the recording: one card had a decimal error against the transcript, three
  cards rested on misheard fragments and were removed; summary and open questions corrected.
  Originals are kept locally in `~/.faecherbuendel/test-artifacts/` (not in Git).
- Tests: 44/44 (test_local + test_settings). PC rebooted 2 Dec 12:33; 8765 and LM Studio were
  restarted hidden with the new code. Nothing pushed.

## Logon autostart (2026-12-02 Europe/Berlin)

- Approved by the personal manager to stop reboots from cutting off jobs (four times so far).
  A user-level scheduled task "Faecherbuendel Autostart" (at logon, 20 s delay, Interactive,
  limited rights, hidden PowerShell) runs a machine-specific script in
  `~/.faecherbuendel/autostart/` (outside Git). The script starts the LM Studio server on 1234,
  keeps or reloads `google/gemma-4-12b-qat` with `--parallel 1 -c 24576`, then starts
  `local_app.py --no-browser` hidden if 8765 does not answer. Every step is idempotent and
  logged to `autostart.log`.
- Verified with a real reboot (unplanned, 2 Dec 14:23): the task ran at 14:24, the LM Studio API
  answered at 14:26, Gemma was loaded with context 24576 / parallel 1 at 14:28, and 8765 answered
  at 14:28. Both servers listen on 127.0.0.1 only; `/api/state` lists all 16 jobs and the 64-file
  import limit. A second run at 14:31 with everything up changed nothing (one app instance).

### Live browser check of the real DIC lesson quiz (2 Dec 2026, 14:4x)

- Target: live app on 127.0.0.1:8765 (autostarted backend), real DIC docx lesson job
  (Done 1 Dec 16:06, local Gemma 4 12B). Headless Chromium, own profile, read-only.
- All 8 cards of the lesson are served in the DIC subject (8/8). Training mode was played
  until every one of the 8 cards had appeared; the stored correct answer was offered among the
  options each time and the app judged all 8 answers correct.
- No page errors or console errors; no broken formula escapes or control characters in the
  question text.
- Script lives outside the repository (user data `test-tools/live/`) because it reads private
  lesson data.
