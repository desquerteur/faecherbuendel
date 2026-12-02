# Unified Settings implementation plan

Written before implementation, 2026-11-28. Existing branch: main. No push authorized.

## Goal and layout

Keep Upload → Process → Learn on the main screen. A persistent, labelled top-right
gear opens one native modal Settings dialog on every quiz view, including offline.
Use the existing typography, theme tokens, 44px targets and visible focus. The
dialog has an ordered three-step checklist, not a second dashboard. Advanced
endpoint/model controls and storage/privacy information are collapsed. Escape
closes the dialog, focus returns to its trigger, and mobile uses one scrollable column.

1. Choose/connect AI. Prefer official ChatGPT sign-in where eligible; offer free
   local Ollama/LM Studio and separately billed Claude/OpenAI API keys. Save once,
   discover installed models where possible, and explicitly test the connection.
2. Prepare transcription. Explain ~3 GB Whisper Large v3 plus dependencies, disk
   and hardware needs before starting. Reuse caches. Show stages, cancel, retry,
   actionable failures. Dependencies install only through the app's fixed installer.
3. Run readiness. Explicit synthetic processing test; no private lesson or paid
   request without consent. Distinguish configured, connected, components cached,
   and actually tested. Never call an imported/mock job a real verification.

Settings also contains study mode, fixed automatic GPU/CPU policy, transcription
language, data-folder location/privacy and existing browser progress controls.
Do not invent theme or performance toggles the app does not implement.

## OAuth findings and decision

Official sources checked 2026-11-28:
- https://developers.openai.com/siwc/token-sharing-open-source/sign-in
- https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions
- https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference
- https://platform.claude.com/docs/en/manage-claude/oauth-apps/overview
- https://platform.claude.com/docs/en/manage-claude/oauth-apps/linked-billing/set-up-your-app

OpenAI's specific OSS/local-client documentation permits dynamic registration
without a copied first-party client or developer secret. Implement that path with
state, nonce, PKCE S256, loopback callback, verified signed ID tokens, granted-scope
checks, per-registration storage and serialized refresh. Eligibility/consent can
still fail; API-key and local paths remain working alternatives. General partner
sign-in pages describe a separate limited commercial path, not this OSS flow.
Claude Platform OAuth requires an operator organization, app registration and
workload identity federation; none is configured here. Explain that gap instead
of offering a fake Claude subscription login. API usage is not a consumer subscription.

## Safety and implementation order

1. Protected local credential storage; bounded/no-redirect provider requests.
2. Setup/status worker API with fixed executable/arguments, loopback origin/token
   protection, download consent, cancellable owned subprocess and no raw secret logs.
3. Modal/UI and launcher (open app before large model downloads).
4. Regression/security tests, isolated browser fixtures and live local processing.
   Keep the existing port-8765 jobs alive; use a separate dev port until they finish.

## Acceptance

Keyboard and 375/768/1440px layouts; settings persistence and masking; provider
success/failure; setup missing/success/failure/cancel/retry/reuse; OAuth state,
nonce/signature/scope/expiry checks; cloud consent and origin protections; real
local processing; no private artifacts in Git; main unchanged, no push. Document
what could not be exercised (e.g. human browser authorization, clean OS installers).
No hosted backend rules: only a loopback local API changes.

## Folder import amendment — before implementation, 2026-11-28

Add separate Choose files / Choose folder pickers and recursive directory drop where
the browser exposes entries. Selection only builds a text-only preview: accepted
relative paths, bytes, skipped reasons and duplicate names. No network upload or
AI call until Process selected is clicked; cloud consent names the saved provider.
Keep each file as a separate lesson, retain relative path/import ID for context and
grouping, store bytes only under UUID names outside Git. Limit imports to 64 files,
1 GiB total, 512 MiB per file and depth 20; reject unsafe/hidden/system/credential
paths on client and server. Bound recursive enumeration and report empty folders.
Never traverse server filesystem paths from user input. Browser file APIs do not
provide reliable OS symlink/reparse metadata: do not claim detection after the
browser has already resolved a selected file. Document that boundary explicitly.
Test nested/mixed/duplicate/empty imports, multi-page directory reading, fallback,
preview-only behavior, limits, traversal and explicit cloud consent. Clarify that
Settings readiness belongs to the saved connection, not an unsaved provider choice.
