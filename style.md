# Style reference

The existing template design remains the source of truth in `app.css`.

- Light palette: background `#f6f4ef`, surface `#ffffff`, secondary surface `#efece5`, text `#1f1d1a`, muted text `#5e5a53`, border `#dcd7cc`, accent `#2f5d8a`.
- Dark palette: background `#161514`, surface `#211f1d`, text `#ece8e1`, muted text `#a7a198`, accent `#7fb0e0`; use existing theme tokens throughout.
- Semantic colors: success `--gut`, warning `--mittel`, error `--schlecht`. No new decorative palette.
- Fonts: inherit the template system font stack; result text uses the browser monospace stack. No external font, image, tracking or icon requests.
- Corners: `--radius` (14px). Borders: 1px `--linie`. Existing shadows stay unchanged.
- Local processing panel: maximum 1100px, centered, 1rem horizontal margin/padding, 1.5rem grid gap, two equal columns from 760px; one column below 760px.
- Form fields: full available width, minimum 44px height, visible labels and existing focus behavior. Checkboxes retain intrinsic width.
- Local buttons: inherited font, 44px minimum height, 8px corners, .55rem/.8rem padding; submit buttons use the accent background and `--auf-akzent` text; visible 2px focus outline with 3px offset.
- Upload zone: dashed border, 1rem padding; accent background while dragging. A keyboard-accessible file picker provides the same action.
- Results: text-only, wrapping preformatted text; no raw AI HTML or Markdown injection.
- Status messages use `role=status`; errors use the existing semantic error token, not color alone.

## Unified Settings (2026-11-28)
- Keep the existing sticky header. Put a labelled 44px gear button at its right;
  below 560px its text label is visually hidden but its accessible name remains.
- Use a native modal dialog (focus containment, Escape, inert background). Width
  min(760px, viewport minus 24px), max-height viewport minus 24px, scroll vertically.
  Padding 24px desktop / 16px mobile, existing radius, border, shadow and surfaces.
- A simple ordered checklist has three sections, 24px apart, with subtle separator
  borders. No decorative cards, gradients, external icons, images or new fonts.
- Dialog heading and close button share a flex row. Buttons wrap; fields are full
  width. The heading stays sticky inside the scrolling dialog so Close is always reachable.
  Fields have visible labels. Advanced settings use native details/summary.
- Progress uses a labelled native progress element. Indeterminate during model
  downloads/inference; stage text reports actual work instead of fabricated percent.
- Status text uses Ready / Needs setup / Failed with explanations, not color alone.
- Folder import uses the existing upload zone, two visible labelled native pickers,
  wrapping relative paths and a scrollable preview (max-height 18rem). Accepted and
  skipped lists use plain text and explicit reasons, not color alone. Counts/provider
  disclosure remain visible before the accent Process selected button. Clear selection
  is a secondary 44px button. No new colors, images, fonts or decorative surfaces.
- All inputs/buttons/links retain visible accent focus; disabled controls have .6
  opacity. Dialog code/path text wraps at any character. No horizontal mobile scroll.
