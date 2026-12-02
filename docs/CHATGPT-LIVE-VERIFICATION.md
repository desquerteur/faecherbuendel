# Live Settings / ChatGPT verification — 2026-11-28

## Observed, not inferred

- Existing `main` fetched from all remotes and fast-forward pull confirmed up to date. No new branch, commit or push. Antigravity skill library fetched/pulled and up to date.
- On port 8765 the persistent gear opens the Settings modal. All five provider choices and the three guided setup stages are present.
- An already-running main-instance readiness check initially disabled connection changes. It completed successfully during this check; it was not interrupted. Port 8766 was not accessed.
- Selecting ChatGPT reveals the account picker and `Continue with ChatGPT`. Clicking it opened the official OpenAI authorization site. The own-browser and shared-browser profiles both reached the real OpenAI login form, not a connected account or an OAuth provider rejection.
- No ChatGPT/OpenAI login was found in the secret catalog. No account was invented or created. A later fresh own-browser authorization attempt displayed Cloudflare's automatic security check; human sign-in remains necessary.
- No consent, code exchange, token validation, model discovery or ChatGPT inference succeeded in this live check. Eligibility and plan permission remain **unverified**. This is a human login/security-check barrier, not evidence of unsupported OAuth.

## Smallest human action

**Update, 14:53 Europe/Berlin:** The user reports that the embedded browser was already marked as a bot and cannot complete this request. The previous embedded-browser sign-in to-do was withdrawn. A separate computer-mode check owns inspecting the existing normal desktop-browser ChatGPT session, or opening official login there. No security-check bypass, browser-identity spoofing or cookie/token export is involved. Its outcome is not yet known. Main-instance private jobs are active/queued, so the service is not restarted and OAuth/provider switching waits for those jobs.

**Desktop-browser result, 14:57 Europe/Berlin:** The existing normal Chrome profile successfully opened the public ChatGPT homepage. Its profile menu is enabled, a model selector is available, and the profile menu contains `Abmelden` (sign out): an existing signed-in ChatGPT session is confirmed. No login prompt or security challenge was visible there. The menu was dismissed; no chat was opened or message sent. No account identifier or private content is recorded. This supersedes the embedded-browser-only login barrier, but does not establish Fächerbündel authorization.

Once the private jobs permit connection changes, start a **fresh** official OAuth attempt from localhost Settings in that existing desktop Chrome profile. Review Fächerbündel's authorization and grant eligible plan permission without purchasing anything or enabling paid overages, then verify the callback and model discovery. The old embedded-browser authorization is not a usable handoff. No new OAuth flow was started during the desktop-browser check, and neither localhost service nor its saved provider/jobs was changed.

## Configuration and privacy

The saved provider/model remained LM Studio / the existing Gemma model. Provider selection in the form was not saved. OAuth start created/reused the local host registration record and transient pending state; no account tokens were obtained. No lesson was uploaded, cloud inference invoked, paid-overage setting changed or backend rule changed. No authorization URLs, state, codes, emails or tokens are reproduced here.

## UI issue found

When an unsaved provider selection is changed from the tested LM Studio provider to ChatGPT, the general `Ready` / `Connected` labels still describe the saved LM Studio configuration while the ChatGPT section correctly says not connected/waiting. This is potentially misleading. The owner should label these as saved-connection readiness or show an unsaved-selection notice; it is not proof of a working ChatGPT connection. Empty-account switch/sign-out controls also remain enabled; errors should be explicit or the controls disabled.

## Next checks

1. Complete human login, then verify the callback, plan scope and model discovery without private uploads.
2. Clarify saved-versus-unsaved readiness in Settings and regression-test provider switching.
3. Finish the separately owned local note/audio and clean-machine setup checks before release.

Official protocol reference: [OpenAI registration and sign-in](https://developers.openai.com/siwc/token-sharing-open-source/sign-in).

## Desktop-browser OAuth run — 2026-11-29 ~16:50 Europe/Berlin

- Job gate checked first: no active/queued jobs on 8765, setup idle, OAuth "Not connected". Port 8766 was not accessed. The saved provider is unchanged (ChatGPT was only selected in the form, not saved).
- Settings → ChatGPT → `Continue with ChatGPT` opened the official OpenAI authorize page in the existing signed-in desktop Chrome profile. No Cloudflare/bot check appeared. The account chooser, agent-name step (default "Fächerbündel") and consent screen were shown. Consent requested identity plus use of the ChatGPT plan quota only, with no purchase or overage option. It was granted.
- OpenAI redirected to `127.0.0.1:8765/auth/callback` with code, state and issued client ID. **Registration and consent therefore work.** The local callback then answered `Could not validate ChatGPT identity`. That is the generic branch for non-`ValueError` exceptions.
- Root cause (diagnosed, not yet live-confirmed): this PC's clock is 2–3 s behind OpenAI (`w32tm`: source "Local CMOS Clock", not synchronised). PyJWT 2.15 rejects an ID token whose `iat` is in the future (`ImmatureSignatureError`) when leeway is 0. Issuer and JWKS were verified against the live OIDC discovery document, and all published keys parse in the app's venv.
- Fix in the working tree: `verify_id` decodes with `leeway=CLOCK_SKEW` (120 s). Non-`ValueError` failures now show the exception class (no token or claim values) plus a clock hint. A regression test covers `iat` 5 s ahead, and `iat` 1 h ahead must still fail. `tests/test_settings.py`: 17/17 pass.
- Not yet verified: token exchange success, scope check, model discovery. The running 8765 process predates the fix. It needs either a service restart (no jobs running) or an elevated Windows time resync before a fresh OAuth retry. Both are handed to the user, because this task forbids restarting the service and the resync needs UAC.

## Retry after clock-skew fix — 2026-11-29 ~17:40 Europe/Berlin — PASSED

- The live server (8765) had restarted at 17:08, after the fix was written (16:49), so the clock-skew leeway was already loaded; no further restart needed. No jobs were active.
- Fresh official OAuth in the existing desktop Chrome profile: account selector → consent (identity + ChatGPT plan quota, no purchase or overage offered) → loopback callback.
- Result: `/api/setup` reports `oauth.status = "Connected with ChatGPT plan permission"`, one connected account, granted scope includes `chatgpt.tokens.use.direct`. Tokens stored DPAPI-protected; nothing recorded here.
- Model discovery: `setup_api.models()` with `provider=chatgpt` (read-only `GET https://api.openai.com/v1/models` with the new access token, filtered `visibility == "list"` as documented) returned 10 models: gpt-6.2-sol, gpt-6.2-astra, gpt-6.1-terra, gpt-6.1-sol, gpt-6-astra, gpt-6-sol, gpt-6-luna, gpt-5.6-sol, gpt-5.6-terra, gpt-5.6-luna.
- Response format matches the official docs (`models[]`, `slug`, `display_name`, `visibility`).
- Saved provider deliberately left unchanged (`lmstudio`, `google/gemma-4-12b-qat`). Switching to ChatGPT is a user choice: Settings → ChatGPT → "Discover models" (saves first) → pick model → Save. No inference request was made, so no plan quota was used.
- Callback tab was closed afterwards (its URL carries the already-exchanged, single-use code).
