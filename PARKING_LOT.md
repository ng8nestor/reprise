# Parking Lot

Ideas go here, not into code.

- Capture handwritten margin notes, not just codes. v0.2 priority #1
- Custom codes per book, because the same letter means different things in different books (e.g. H = human study in Protocols). v0.2 priority #2, after handwritten margin notes
- Support readers who annotate differently (pen only, one highlighter, their own codes)
- Bookshelf library view: spines matching real covers, "Currently reading" stack (port from portfolio)
- Delete highlights, pages, and books in the app (needed to restart a book from page 1). Do not delete eval pages before eval results are merged.
- Add a book by photographing its front cover (title and author filled in); manual entry stays as a fallback
- Extract the page number from the photo instead of typing it (DECISIONS revisit trigger met: typing is friction in daily use)
- Batch capture: take or pick many page photos at once, extract them in the background, and review each when ready instead of one at a time
- Prompt v4: pass the typed page number so the model ignores the facing page (eval: 3 of 4 false positives were facing-page bleed). Measure on the same stored photos.
- Capture pen underlines as a third mark type (pen-only underlines are ignored in v0.1 by design)

From the v0.2 review pass (Nov 29), too big or too opinionated for a bug fix:

- Leaked password protection is off in Supabase Auth (security advisor warning). A dashboard setting, not code; check whether the plan includes it.
- Rate limit /api/extract per user. Auth already stops strangers; this would cap what a stolen session could spend.
- Bundle is 587 KB (172 KB gzip), over Vite's 500 KB warning. Measure what is in it before splitting anything (Sentry and supabase-js are the likely bulk).
- Daily review ignores a tap that lands within the double-tap window (`event.detail > 1`), so grading two cards very fast drops the second tap silently. Decide between keeping the guard, a short lockout after each card, or showing that the tap was ignored.
- `auth_unavailable` (502 from /api/extract) shows "Couldn't read this page", which blames the photo. Give it its own message.
- Component or end-to-end tests: the stale-photo and stale "Load more" fixes have no automated test because there is no component test setup (would need a new dev dependency).
- Secondary buttons and book options use --color-border-strong (1.5:1). Not a WCAG failure, since the label identifies the button, but the edge is faint. Revisit in the design refresh.
- Eval docs disagree on size: SCOPE says 20 pages (5 dev + 16 test, which is 21), DECISIONS says 15, RESULTS says 16. Settle on "16 held-out pages, plus 5 dev pages" everywhere.
