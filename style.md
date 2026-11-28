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
