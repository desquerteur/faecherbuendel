# Style reference

Fächerbündel looks like a friendly learning app (Knowunity / Duolingo): card-based, rounded, one
accent colour for the app and one fixed colour per subject that is the same everywhere – in the
app, in the Obsidian vault and in the lesson folder. All values below live as custom properties in
`app.css`; nothing is loaded from the network (fonts, icons, images). Icons are emoji.

## Colours

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#f3f5fb` | `#0f1218` | page background |
| `--flaeche` | `#ffffff` | `#171b25` | cards, header, navigation |
| `--flaeche-2` | `#eaeef7` | `#212737` | chips, rails, code, secondary surfaces |
| `--text` / `--text-2` | `#1b2230` / `#5b667a` | `#e9ecf3` / `#98a2b8` | text / muted text |
| `--linie` | `#dfe4ee` | `#2a3142` | borders |
| `--akzent` / `--akzent-dunkel` / `--akzent-flaeche` | `#4f6df5` / `#3b55cc` / `#e6ebff` | `#7c93ff` / `#5a6fd6` / `#232a46` | primary buttons, active nav, XP |
| `--gut` / `--gut-flaeche` | `#2fb36b` / `#e2f6ea` | `#3ec97d` / `#16302a` | correct, done, "sicher" |
| `--mittel` / `--mittel-flaeche` | `#f0a020` / `#fff1d6` | `#f5b545` / `#3a2e14` | partly, learning, streak |
| `--schlecht` / `--schlecht-flaeche` | `#e5484d` / `#fde3e4` | `#ef5d62` / `#3a1e22` | wrong, weak, danger |
| `--gold` | `#ffc233` | `#ffcf4d` | stars, finished path nodes |

Dark mode follows the system (`prefers-color-scheme`) or the setting `data-theme="light|dark"` on `<html>`.

### Subject colours (`--fachfarbe`)

Set on the element (`style="--fachfarbe:#…"`) by the scripts; source of truth is
`lernen/_tools/faecher.json`, defaults in `pipeline/stoff.py`:

Englisch `#E53935` · NW `#43A047` · Deutsch `#FDD835` · Mathe `#1E88E5` · HWE `#FB8C00` ·
DIC `#8E24AA` · FSST `#00ACC1` · GW `#8D6E63` · Ethik `#EC407A` · Werkstätte `#757575`.

Used for: card top borders (6 px), subject banner gradient (colour → 70 % mix with black),
progress rings, path nodes, question card left border (8 px), chips with a colour dot
(`.chip.fach .punkt`), `.knopf.fach`, the subject folder rail in the Obsidian tree. Tints are made
with `color-mix(in srgb, var(--fachfarbe) 16%, var(--flaeche))`, never with extra tokens.

## Type and spacing

- System font stack (`system-ui, "Segoe UI", Roboto, …`), 16 px base, line height 1.5, tabular numerals.
- Headings: h1 28 px / 800, h2 19 px / 750, h3 16.5 px / 700. Big numbers (`.grosszahl`, `.note`) 44 px / 800.
- Formulas: KaTeX (`vendor/katex`), display formulas centred with horizontal scroll if needed; the
  fallback `.tex` renderer uses the math font stack `Cambria Math, STIX Two Math, Latin Modern Math, serif`.
- Code: `ui-monospace, "Cascadia Code", Menlo, monospace`, 13.5–14 px.
- Radii: `--radius` 20 px (cards), `--radius-s` 12 px (inputs, small boxes), pills 999 px.
- Shadows: `--schatten` (soft, 1 px + 24 px blur) and `--schatten-hoch` (hero, banners).
- Content width 1040 px, page padding 22/18 px (mobile) and 28/32 px (desktop); grid gaps 12–16 px.

## Layout

- Header 60 px, sticky: brand left, streak pill (🔥) and XP pill (⚡ today / goal) right.
- Navigation: bottom bar (64 px + safe area) with five entries Home, Fächer, Lernen, Tests,
  Einstellungen under 900 px; left sidebar (236 px) from 900 px with Obsidian and Fortschritt at the bottom.
  Active entry: `aria-current="page"`, accent text on accent surface.
- Pages: `#app` for rendered screens, `#einstellungen-seite` (static markup) for settings; only one is visible.

## Components

- `.knopf` – 2 px border, 4 px bottom border ("pressable"), 14 px radius, 44 px tall; variants
  `.primaer` (accent), `.gut`, `.gefahr`, `.fach` (subject colour), `.klein`.
- `.chip` – pill filter buttons; `aria-pressed="true"` = filled.
- `.ring` – conic-gradient progress ring (`--p` percent, `--ringfarbe`), sizes `.klein` 44, default 64, `.gross` 112 px.
- `.held-karte` – home hero gradient (accent → violet) with white ring and number tiles.
- `.plan-item` – "Heute für dich" rows: icon tile, title + subtitle, one action button.
- `.fach-mini` / `.fach-kachel` – subject tiles (ring, counts, colour bar) / cards (emoji tile, ring, bar, actions).
- `.fach-banner` + `.tabs` – subject header with gradient and pill tabs (Übersicht, Lernpfad, Stoff, Üben, Alle Fragen).
- `.stunde-karte`, `.thema-karte`, `.erklaer-box` (+ `.beispiel-box` tint) – material: lessons, topics, explanation text.
- `.pfad` / `.pfad-knoten` – zig-zag learning path; node states `aktuell` (pulsing), `offen`, `fertig` (gold ★), `gesperrt` (🔒).
- `.schritte` / `.schritt` – the three unit steps with numbered circles (`fertig` green, `aktiv` subject colour).
- `.karte` + `.optionen .option` – question card and answer buttons (`opt-richtig`, `opt-falsch`, `opt-aus`); keyboard labels `kbd`.
- Recall practice: a visible label and full-width `textarea.eigene` (96 px minimum height,
  10 × 12 px padding) above the wrapping `.knopfreihe` (10 px gap). Compare is primary and
  disabled for blank input; mental recall, unknown and optional choice help are secondary.
  Keep drafts read-only after reveal; partial results use neutral `.rueckmeldung` with explicit XP.
- `.rueckmeldung.plus|minus`, `.bewertung` (three self-grading buttons) – feedback.
- `.ergebnis-karte`, `.ergebnis-zahlen`, `.xp-gewinn`, `.schulnote.n1–n5` – session results; `.schulnote` colours 1 green → 5 red.
- `.test-uhr` (sticky timer with bar, `.knapp` red under one minute) and `.test-nav` (question numbers) – practice tests.
- `.schwach-liste` / `.schwach-item` – weak topics with hit rate.
- `.md` – rendered Markdown: tables, task lists, `.callout.c-<type>` (Obsidian callouts, foldable as `<details>`), `.tag`, `a.wikilink` (`.fehlt` = unresolved), `.tex-block`.
- `.obsidian` – two columns (280 px tree + note) from 760 px, stacked below with a "Notizen" toggle; `.vault-baum` tree, `.note` reader, `.frontmatter` chips.
- `.einstellungen-raster` / `.einst-karte` – settings cards (two columns from 900 px; upload and AI cards span both).
- Home: three wrapping hero tiles for streak, new and due. The first plan action reuses the primary button; the review log uses a native `.erklaerung.kurzverlauf` disclosure above the plan, with 4 px vertical summary padding, wrapping 14 px rows at 10 px vertical margins and a secondary-text retention note. No colour-only result categories. At ≤560 px the hero uses a 1.3:1:1 grid (6 px gaps, 8 px padding in tiles); the duplicate XP ring is hidden, the header still shows XP. Plan rows wrap with a 10 px gap, a 65% text basis and 44 px minimum action height.
- `.xp-wochen` – 14-day XP bars; goal days in full accent.
- `.toast`, `.rueckfrage` – messages and inline confirmations (no browser dialogs).

## Motion and accessibility

- Transitions ≤ 250 ms; `pulsieren` on the current path node and the card flashes are disabled under `prefers-reduced-motion`.
- Focus: 3 px accent outline with 2 px offset on every interactive element; disabled controls at 45 % opacity.
- Status text uses `role="status"`; errors use `.local-error` text plus wording, never colour alone.
- Minimum 44 px touch targets for buttons and inputs; no horizontal scrolling at 375 px.

## Vocabulary practice
Use the existing system typeface, surface, subject navigation and theme tokens. Center a single 720px column with a 26–38px prompt, 13px uppercase direction, 18px typed answer, 8px control gaps, 44px minimum targets and 16–30px card padding. Use native progress, labeled fields and keyboard focus. Selected controls mix accent with text for contrast. Amber means compare, green means matched; always include words. No remote images or fonts. The local Windows shortcut uses a built-in Windows icon; the app header keeps the existing brand diamond.

## Exam and topic plans
Use a single 820px-wide agenda, existing system font, subject-tinted surface (9%) and 6px subject rule. Header 23–32px, compact 14px date labels, 16px form text, 44px action targets. Active blocks use accent borders, completed blocks a green surface and a checked control. Below 600px stack date and task. Use native accessible details for solutions and editable text excerpts. AI previews are plain text inside scrollable secondary surfaces; no external assets.
Print: A4 portrait, 10pt Segoe UI body, 21pt headings, #182641 body and #265ca0 headers. Keep each block together. Separate agenda, questions and answer key. Neither source text nor AI prompts appear on paper.
The optional vocabulary workbook uses the small secondary button below the single-deck shortcut or deck title. No extra card, illustration or font.

### Timed practice and mastery
Untimed exercise blocks use the plan column, existing theme and system font, tabular numbers, 1.75 line spacing and pre-wrapped working. Ratings use labeled buttons with a 5px status rule and a 2px selected outline. Group indicators wrap with 6px gaps. Sticky navigation has a 90px scroll allowance.
Journal entries reuse the plan card and body type with 1.55 line height. Photo previews fit the column, max 58vh high with 12px corners and vertical margins. Keep private answers, photos and prompts out of all family exports.
Use the existing plan column, surface, text, action and theme tokens. Four labeled status buttons use a 4px rule in text-2, schlecht, mittel and gut; labels always accompany color. Counts and clock use 24px type. Dashboard spacing is 8–16px, cards have 16px corners, and counts collapse to two columns below 431px. Reuse the plan print sheet for an answer-free overview.

### Exercise references and fractions
Use a 15px semibold secondary reference line beneath each exercise heading, 12px below. Center plain-text fractions on the text midline, with a 1.45px current-color rule, 1.26 line height and 94% nested size. Preserve typed source text and raw problem identifiers. The preview below free-text calculations uses the same rendering as the worked solution.

## Exam check
Use the existing study-plan hero, controls, type and stacked fractions. The overview keeps three centred marks (36 px, 24 px through 600 px) between the topic and practice advice. Ticks and crosses supplement the good/bad background tokens. Worked solutions use a 4 px good-colour rule, 12 px padding and the secondary surface. No new fonts or images.
