# General learnings

<!-- Kit-wide traps and conventions. Keep each entry to 1–3 lines. Newest first. -->

<!-- Add new entries below this line (newest first). -->

### 2026-05-30 — SCSS top-level blocks
Before appending styles in a large SCSS file, confirm brace depth is 0 at the insertion point. New feature blocks (e.g. .plug-and-play-setup-page) must be top-level siblings—not nested unless the parent block is still open.
