# Fächerbündel

A local-first learning app in the style of Knowunity / Duolingo: upload audio, slides or notes,
get a lesson script with topic explanations and questions, then learn along a per-subject
learning path (explain → practise → check), train weak topics, mix subjects, take timed
practice tests with a school mark, and play adaptive Elo quizzes and flashcards – with streaks,
XP and a daily goal. The lesson material and your Obsidian vault are readable inside the app.

Built on [Fabian Martin's Fächerbündel template](https://github.com/MasterOfDisaster3/faecherbuendel-vorlage).
The template's MIT copyright notice is preserved in [LICENSE](LICENSE).
App source is shareable; your recordings, transcripts, summaries, questions and API keys are private.

## Windows: start without a terminal

1. Download the repository ZIP, **extract it**, and double-click **Start-Faecherbuendel.cmd**.
2. The launcher installs Python 3.12 if missing (using Windows App Installer/winget),
   creates an isolated environment and opens the app **before** large downloads.
   First launch may require internet for Python. App Installer can
   show its own installation/permission prompts. No manual shell commands are required.
3. The app opens at **http://127.0.0.1:8765**. Open the top-right **Settings gear**.
   Follow its checklist: connect AI → prepare transcription → test readiness.
   Components (~several hundred MB) and **Whisper Large v3 (~3 GB)** download only
   after your explicit confirmation. Allow 6 GB free disk and at least 8 GB RAM
   (16 GB recommended). Progress, cancel and retry stay in Settings; caches are reused.
   During downloads progress is indeterminate, not an estimated completion percentage.
   Install components before ChatGPT sign-in if its verification libraries are missing.
   Choose/discover a model, save and test. All relevant configuration stays here.
4. Enter a subject and lesson date. **Choose files** or **Choose folder** (recursive);
   folder drop also works where the browser supports directory entries. Review the
   relative-path preview and skipped files, then click **Process selected**. Selection
   never sends files to AI. Review the generated material, then click **Reload quiz**.

The installer displays actionable errors instead of silently continuing. If winget
is missing, install Microsoft's App Installer from Microsoft Store and run the launcher again.
Windows may show a downloaded-script warning. Review the source before running it;
the launcher does not disable machine-wide execution policies or require admin rights.

Whisper automatically tries a usable CUDA GPU, with CPU fallback. NVIDIA CUDA/cuDNN
runtime libraries must already be available for GPU acceleration. On other GPUs
and Apple Silicon this version uses CPU, not Metal. CPU transcription of a full lesson
can take hours. The app downloads Large v3, not the smaller turbo model.

### Choose your AI

| Provider | What to enter | What leaves your computer |
|---|---|---|
| ChatGPT sign-in | Continue with ChatGPT; grant eligible plan usage, discover/select model | Extracted lesson text after separate upload consent; synthetic tests after test consent |
| Ollama | An installed chat model name; server `http://127.0.0.1:11434` | Nothing through this app |
| LM Studio | A loaded chat model ID; server `http://127.0.0.1:1234` | Nothing through this app |
| Claude API | Your own API key and model ID available to that key | Extracted lesson text and its subject/date, only after confirmation |
| OpenAI API | Your own API key and model ID available to that key | Extracted lesson text and its subject/date, only after confirmation |

Local model software and a chat model need to be installed separately. An embedding
model cannot generate summaries. Start its local API server before uploading.
Load the model with a context window large enough for the lesson **and** the answer
(for example, 32,768 tokens for longer notes, if your model and RAM support it).
A small context window can cause HTTP 400; split the source or reload the model
with a larger window. The app does not silently truncate your lesson.
For a supported LM Studio thinking model, **Advanced local connection → Thinking →
Off** uses the official native API and can substantially reduce CPU generation time.
Leave Model default for maximum compatibility; unsupported thinking choices fail
explicitly rather than silently changing model behavior. No tools/plugins are enabled.
The app does not download a chat model, create a subscription or make a paid test
request when settings are saved. A Claude/ChatGPT subscription is not an API key.
The official [ChatGPT OSS sign-in flow](https://developers.openai.com/siwc/token-sharing-open-source/sign-in)
can use an eligible ChatGPT plan with separate plan permission. This is not API-key
billing and does not grant extra usage. Sign out/reconnect and manage accounts in Settings.
This implementation has automated protocol/security tests; a real user authorization
and live ChatGPT inference still need verification. It never reads Codex/Claude login files.
Claude Platform OAuth requires [developer registration and workload identity](https://platform.claude.com/docs/en/manage-claude/oauth-apps/linked-billing/set-up-your-app);
that operator infrastructure is not configured, so Claude uses API keys only here.
Check API pricing/quotas with your provider before enabling cloud processing.

Keys are stored in `~/.faecherbuendel/settings.json` and ChatGPT credentials in
`~/.faecherbuendel/chatgpt.json`, outside the repo and never in
browser storage. The UI never returns saved keys; an empty field keeps the key,
**Remove the saved key** deletes it, and switching providers clears the old key.
Windows credentials use user-bound DPAPI encryption; legacy plaintext keys migrate
on the next save. Unix credential files use owner-only permissions, not encryption.
Other programs running as your user may still access credentials. Use a restricted key,
protect your account, and avoid shared OS accounts. Do not copy Windows encrypted
credentials to another user/machine; reconnect instead.

### Uploads and results

- Audio: WAV, MP3, M4A, OGG, FLAC, WebM, MP4. Transcription stays local.
- Documents: text PDFs, PPTX, DOCX, UTF-8 TXT/Markdown.
- Legacy PPT: install LibreOffice, or export to PPTX/PDF first.
- Scanned PDFs and image-only slides need OCR first; OCR is not included.
- Max. 512 MiB per file, 64 files and 1 GiB per selection/import or active queue;
  at most 2,048 preview entries and 20 path levels. Files process one at a time.
  Oversized/empty/unsupported files and unsafe, dot-hidden, system or credential
  path names are skipped with reasons. Broad folders such as a home directory are
  not appropriate: select a lesson-only folder and review the preview.
- Folder structure is retained as relative-path metadata with an import ID, not
  reproduced as writable filesystem paths. Duplicate basenames in different folders
  remain separate; duplicate relative paths keep the first. Bytes use random UUID
  storage names. Accepted files are removed from the preview as they are queued;
  an interrupted import keeps only remaining files there for retry.
- Cloud processing sends extracted text, subject/date **and relative source path**
  to the saved provider only after explicit action/consent. Avoid personal names
  in folders. Local providers keep those values on this computer.
- The app never walks server paths supplied by uploads. Browser pickers/drop APIs
  expose files, not reliable OS symlink, Windows hidden-attribute or reparse-point
  metadata. Dot-hidden/name-based filtering is not a secret-content scanner, and
  cross-browser symlink exclusion is **not certified**. Do not select folders with
  links or sensitive content. Empty folders have no lesson content; directory drop
  reports them, while the browser folder picker may simply return no files.
- Recordings longer than two hours must be split. Audio decoding uses the bundled ffmpeg,
  avoiding the incompatible PyAV 19 filename-decoder API.
- Each uploaded file is an independent lesson. Multiple files are **not** silently combined.
- More than 100,000 extracted characters is rejected with a split-document message;
  the input is not silently truncated. A model with a sufficient context window is needed.
- A lesson produces `transcript.md`, `zusammenfassung.md`, `fragen.md` and `quiz.json`.
- AI responses are schema-checked and treated as data, never executable Python or JavaScript.
- Review AI output against the lesson. Plausible answers can still be wrong.
- Interrupted jobs are shown as errors after a restart. Original uploads remain local;
  upload again to retry. Automatic resume/cancellation is not implemented yet.

School/university mode is sent to the generation prompt. The template generator
also supports exam-scope marking through `generator/termine.py`; the new upload UI
does not yet infer or edit exam dates automatically.

## Learning material, learning path and Obsidian

The app reads two local folders (never written, never committed):

- **Lesson material** (`stoff_dir`, default `~/Workforce/lernen`): `<Fach>/<YYYY-MM-DD>/` with
  `zusammenfassung.md` (lesson script), `themen.json` (topics with explanation, example and the ids of
  related quiz cards), `quiz.md`, `fragen.md` (open questions for the teacher) and `transcript.md`.
  `_tools/faecher.json` is the single source for subjects and their colours; defaults live in
  `pipeline/stoff.py`. Subject ids are stable hashes of the subject name, so Elo and flashcard progress
  survive restarts.
- **Obsidian vault** (`vault_dir`, default `~/OneDrive - HTBLuVA Salzburg/HTL/Obsidian`): browsed
  read-only as a tree; notes render with Markdown, callouts, wikilinks, tags, images and KaTeX, and every
  note has an `obsidian://` link. Hidden folders and anything outside the vault are refused.

Both paths can be set in `pipeline/config.local.json` (`{"stoff_dir": "…", "vault_dir": "…"}`, ignored by
Git) or with `FB_STOFF_DIR` / `FB_VAULT_DIR`. The routes `/api/stoff` and `/api/vault/*` need the session
token like results do. Without the local server the quiz still works; material, path units and the
vault show a hint instead.

**Learning path:** every lesson date becomes a unit; a unit is done after practising it (≥ 60 % unlocks
the next one, ≥ 80 % or a check with stars finishes it). Weak topics come from the hit rate of every
answer you give (any mode) plus cards in the lowest Leitner box. Practice tests grade at the end with
the Austrian 1–5 key (1 from 90 %, 2 from 78 %, 3 from 64 %, 4 from 50 %). XP: 10 per correct unassisted quiz choice,
8 per known flashcard, 4 per partly known, bonuses for units, checks, tests and schema stars.

**Recall before choices:** in unit, topic, weak-topic, mixed and error practice, write an answer
or explicitly confirm that you have said it in full. Compare it with the model answer and rate it
yourself; the app does not judge free text. “Weiß ich nicht” shows the answer and schedules one
fresh attempt, as does a wrong answer. Where enough options exist, “Auswahlhilfe” opens choices
for that question only. Correct with help counts as partial recall (half credit, 4 XP, review
tomorrow, not a full hit in topic statistics). Checks, timed tests and Elo training keep their
own answer formats. Override the practice prompt via `texte.abrufHinweis` in the settings data.

**Home review (Kurzrunde):** up to five due cards, oldest scheduled date first, no new
cards, explanations or automatic retries. The existing Leitner schedule still applies.
A card must have a previous rating on an earlier local calendar day (not necessarily
24 hours ago); a rating today in any mode rules it out. Same-day misses and cards
without a dated rating remain accessible in regular flashcards. When no review is
available, Home offers new cards if any remain. Override the name via `texte.kurzrunde`.

Only this shortcut contributes to the expandable Home log. Each of the last seven
local dates with ratings stores counts of self-rated full or partial free recall,
correct assisted choices, and misses (including wrong choices). The log contains no card IDs,
answers, timestamps or inferred historical scores. The regular session history still records
a completion timestamp. These counts are not proof of
mastery. They live in the optional `kurzrunden` array in the existing browser backup.
Other modes retain their own scoring. A manual retry from results is normal practice.

Formulas render with the vendored [KaTeX](vendor/katex) (MIT); nothing is loaded from the network.

## Where your data lives

All new uploads, results, generated questions and local settings live in
**`~/.faecherbuendel/`** (`C:\Users\<you>\.faecherbuendel` on Windows).
Back up this folder privately. The app never commits or pushes anything.
`FB_USER_DATA` can select a different private folder, but a folder inside the source
repository is rejected. Do not upload this folder to GitHub or a public cloud share.
`pipeline/config.local.json` from old developer installations is not read by the public app.

Learning progress stays in this browser's local storage under `faecherbuendel.v1`.
Use **Fortschritt & Daten** to export/import it. File URLs, localhost and 127.0.0.1
have different browser storage origins; export/import when changing addresses.
The app's data directory does not back up browser progress automatically.

### Updating

Because your data lives outside the source folder, updating never touches it:
`git pull --ff-only` in the app folder (or extract a newer download over it).
HTML, CSS and JavaScript changes apply on the next page reload; changes under
`pipeline/` apply after restarting the launcher. Keep private data out of the app
folder so a scheduled pull can update it unattended.

Record only with the necessary permission. Do not upload other people's personal
data or copyrighted teaching materials to a cloud provider without permission.

## macOS and Linux

Install Python 3.10–3.13 with venv support, then run **`sh start.sh`** in the extracted
folder. It opens the local app; the Settings checklist installs the same dependencies,
bundled ffmpeg and Large v3 model after confirmation. These launchers are provided
but **not yet tested on those OSes**.
Windows is the first supported onboarding path.

## Offline quiz and template generator

Double-clicking `index.html` still works without a server, using the two public
example subjects from Fabian's template. Private uploads require the local launcher.
No frontend framework, package install or build step is required to learn.

The original generator remains useful for deliberately public, self-written content:

```sh
python generator/alle.py
python generator/schemata.py
```

Do not put private lessons in `generator/` or `daten/`. Public example generators
write there intentionally; the upload service writes only to your private folder.
Question IDs must remain stable, and new questions are appended rather than inserted.
The generator's `ids.json` prevents accidental question-ID reassignment.
See [question-writing guidance](docs/FRAGEN-ERSTELLEN.md) and [pipeline details](PIPELINE.md).

## Development and checks

```sh
python -m unittest discover -s tests -p 'test_*.py' -v
node tests/markdown.test.js
node tests/test.js
node tests/review.js
node tests/local-ui.js
node tests/lern-ui.js
```

Browser tests require Playwright/Chromium (`npm install --no-save playwright`,
then `npx playwright install chromium`). Local UI tests also require the installed
`pipeline/.venv`; `FB_TEST_PYTHON` can override its interpreter. Tests use an isolated
temporary data folder and mock AI, so they never read a real API key or charge a provider.
Backend tests cover protocol adapters with mocked responses, not live provider access.
Fresh-machine installation and a live provider/audio run must be verified separately.
Optional manual Windows checks (no real lesson data): `tests/bootstrap_check.py`
tests a fresh source copy/venv before downloads; `tests/live_settings.py` explicitly
tests cached/downloaded components, a loaded local model and synthetic note processing.
The latter may download ~3 GB if uncached. Read its docstring before running it.

`tests/lern-ui.js` drives material, learning path, weak topics, mixed sessions, practice tests and the
Obsidian reader against synthetic material and a tiny vault from the fixture. Design tokens, subject
colours and components are recorded in [style.md](style.md).
The design-before-code plan is [docs/SETTINGS-PLAN.md](docs/SETTINGS-PLAN.md).
Readiness uses silent audio for decode/inference, then synthetic facts for AI/schema
validation. It is not a speech-quality or lesson-accuracy test. Its Ready status is
session-local and resets after server restart/settings changes. Settings can change
transcription language (German/English/auto) and study mode. Learning output stays German.
Setup and provider tests serialize with lesson processing to avoid replacing active
dependencies or switching an account under a running lesson. Cancel stops an owned
installer/test process; a request already sent to an AI provider cannot be recalled.
There are no hosted database rules to configure: the backend is a loopback-only local
HTTP service, not Firebase or Supabase. Do not expose its port to the LAN/internet.

## Vocabulary tests
A local lesson card can carry a `vocab` object alongside its normal quiz fields. Supply a deck title (`deck`), two non-empty arrays of accepted translations (`en`, `de`; preferred wording first), and an English example (`example`). Add an English `definition` and short `criteria` to enable the explanation prompt. No cloud requests are needed. The vocabulary screen uses the existing lesson cards, not a second exported deck. Reload after editing quiz.json. Home, Learn, Tests and the subject show a shortcut only when vocabulary is available.

Open `#vokabeln` to practise immediately or choose test mode for a delayed review. Exact and listed alternatives are highlighted; learners judge other variants and their own definitions. The first-pass score is separate from the retry round. Each translation direction and explanation has its own schedule (today for misses, one day for uncertain, then 1/3/7/16/30 days for successful recalls). Scheduling and XP live in this browser profile; raw responses stay in memory only. Use the same profile or export progress before switching. Test with `node tests/vocabulary.js` against a running single-deck lesson with at least ten words and one explanation. This uses a fresh browser context.

## Exam plans and source control
Open Tests → Alle Lernpläne or + Themenplan inside a subject. Pick an exam date and existing topics or enter your own. The scheduler spaces practice, recall and a final rehearsal across the available days. Reschedule a block inside its details; checkboxes track this plan only. The print view is generated from the same plan, including its current dates and completion status. Do not copy plan files into Git.

The local server stores revisioned plans under the private data directory in plans/*.json. Stale writes are rejected. Sources are editable snapshots, not live links: choose a lesson summary, paste text or locally extract a text PDF, TXT, MD, DOCX or PPTX (12 MB, 60,000 characters per source). Save explicitly. A new source defaults to off. The local preview includes only the selected topic names, subject, dates, instructions and applicable excerpts. A check-only source is omitted except for solution checking. Preview is not an AI call. The send action revalidates the prompt and provider and requires explicit consent for cloud use. A model can still make mistakes; verify citations against the original. Run node tests/plans.js for the isolated mock-provider test.
For a paper workbook, set vocab.booklet on one card to the PDF path relative to the configured Obsidian vault. A single-deck lesson and its trainer use the existing local vault reader; the PDF stays outside the repository. Generate the workbook and update its vault copy from the same source when rebuilding a deck.

### Timed practice and the private journal

Open `#lernplan-ampel` in the local app. Timed rounds are independent of XP and the agenda. A weekly round uses one exercise per available topic (up to 60); follow-up rounds rotate variants. Optional AI pairs use up to ten topics and require a practice source. Check AI output against your own notes. Photos are accepted only by local providers. A scan becomes a text source only after review; check the role before sharing text with any provider.

Ratings live in this browser's localStorage; optional work, photos, generated pairs and tutor exchanges live in IndexedDB (`fb.training`). These are not synced across profiles or included in plan exports. The family summary exports labels and status history only, on request. Deleting a journal item does not reset ratings. Clearing browser data removes local history.

Optional Windows fallback: create an empty `enable-offline-tutor` marker in the private data directory only on machines with the matching installed llama.cpp runtime and Gemma GGUF files listed in `pipeline/offline_tutor.py`. If LM Studio on loopback port 1234 is unavailable and that exact model is selected, the preview identifies the offline runtime. It starts only for an approved study request, uses CPU and roughly 8 GB of memory, and stops after the response. No installer or model downloads. Remove the marker to disable it. Run `node tests/plans.js` with Playwright for isolated workflow tests.

### Exercise blocks

Tests → Übungsblöcke opens a plan-specific practice page. Each topic can include an optional `exercises` list of [question, worked solution, source label] triples. Supply verified exercises from the assigned pages, with page references; label reconstructions and additional examples separately. Without a curated list the app uses available checks, variants and matching flashcards. Four tasks from one topic form a block, then the topic changes. The next block is computed from progress in this browser (separate from timed assessments).

PDF import reads up to 40 selected pages per request on the local backend. Check the book-to-PDF offset, the teacher's exclusions and all mathematical notation before saving. For pages without extracted text, a single embedded scan can be previewed and optionally transcribed with the local photo model. Only the approved exercise, solution and source label become part of the plan. AI help opens a separate review with a preview instead of sending the work automatically.

### Optional exam check
For a separate diagnostic in Tests, add an `examCheck` array to **each** topic in the private study plan. Supply exactly three rows in increasing difficulty: basic, intermediate, exam level. Each row is four nonempty plain strings: question, worked answer (newline per step), source including exercise number and subpart if known, and a short practice recommendation for an incorrect answer. Keep page ranges in the topic's `ref`. Label original questions explicitly. The app shows the check only for complete sets. Drafts and marks are browser-local by plan, topic name and prompt, independent of exercise history and XP. Editing a draft clears its mark.
