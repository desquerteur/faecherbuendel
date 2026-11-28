# Fächerbündel

A local-first lesson companion: upload audio, slides or notes, create a lesson script
and questions, then practice with adaptive Elo quizzes and flashcards.

Built on [Fabian Martin's Fächerbündel template](https://github.com/MasterOfDisaster3/faecherbuendel-vorlage).
The template's MIT copyright notice is preserved in [LICENSE](LICENSE).
App source is shareable; your recordings, transcripts, summaries, questions and API keys are private.

## Windows: start without a terminal

1. Download the repository ZIP, **extract it**, and double-click **Start-Faecherbuendel.cmd**.
2. The launcher installs Python 3.12 if missing (using Windows App Installer/winget),
   creates an isolated environment, installs document readers and bundled ffmpeg,
   and downloads **Whisper Large v3** (~3 GB). Keep the installer window open until it finishes.
   First launch requires internet and several GB of free space. App Installer can
   show its own installation/permission prompts. No manual shell commands are required.
3. The app opens at **http://127.0.0.1:8765**. Under **Add a lesson · AI settings**,
   choose an AI provider, enter its exact model name, and save.
4. Enter a subject and lesson date. Choose or drop a recording, PDF, PPTX, DOCX or notes.
   Review the generated summary and questions, then click **Reload quiz**.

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
The app does not download a chat model, create a subscription or make a paid test
request when settings are saved. A Claude/ChatGPT subscription is not an API key.
Check API pricing/quotas with your provider before enabling cloud processing.

Keys are stored in `~/.faecherbuendel/settings.json`, outside the repo and never in
browser storage. The UI never returns saved keys; an empty field keeps the key,
**Remove the saved key** deletes it, and switching providers clears the old key.
This is a local file, not an encrypted vault: other programs running as your user
can read it. Use a restricted key, protect your account, and avoid shared OS accounts.

### Uploads and results

- Audio: WAV, MP3, M4A, OGG, FLAC, WebM, MP4. Transcription stays local.
- Documents: text PDFs, PPTX, DOCX, UTF-8 TXT/Markdown.
- Legacy PPT: install LibreOffice, or export to PPTX/PDF first.
- Scanned PDFs and image-only slides need OCR first; OCR is not included.
- Max. 512 MB per file, eight active/queued lessons. Files are processed one at a time.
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

Record only with the necessary permission. Do not upload other people's personal
data or copyrighted teaching materials to a cloud provider without permission.

## macOS and Linux

Install Python 3.10–3.13 with venv support, then run **`sh start.sh`** in the extracted
folder. It installs the same Python dependencies, bundled ffmpeg and Large v3 model,
then opens the local app. These launchers are provided but **not yet tested on those OSes**.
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
python -m unittest discover -s tests -p test_local.py -v
node tests/test.js
node tests/local-ui.js
```

Browser tests require Playwright/Chromium (`npm install --no-save playwright`,
then `npx playwright install chromium`). Local UI tests also require the installed
`pipeline/.venv`; `FB_TEST_PYTHON` can override its interpreter. Tests use an isolated
temporary data folder and mock AI, so they never read a real API key or charge a provider.
Backend tests cover protocol adapters with mocked responses, not live provider access.
Fresh-machine installation and a live provider/audio run must be verified separately.

Design tokens and local-panel styles are recorded in [style.md](style.md).
There are no hosted database rules to configure: the backend is a loopback-only local
HTTP service, not Firebase or Supabase. Do not expose its port to the LAN/internet.
