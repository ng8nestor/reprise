# DESIGN.md

The design system for reprise, v2 (the v0.2 design refresh). Tokens live in `src/styles/tokens.css` and faces in `src/styles/fonts.css`; no colour, size, weight or timing value appears anywhere else. The two directions considered for v2, previewed on the real screens, are in [docs/design/directions](docs/design/directions/README.md).

## Inspirations

| Source                                                        | What it contributes                                                                                                           |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| [My portfolio](https://nestor-gonzalez-portfolio.vercel.app/) | The family: cool paper, black ink, Inter Tight with an italic Newsreader accent, pills and hairlines. nest-finance shares it. |
| Apple                                                         | One focal element per screen. Type does the work, not decoration.                                                             |
| Stripe                                                        | Calm precision: hairline structure instead of shadows, generous spacing, nothing decorative.                                  |
| Tesla                                                         | Boldness on exactly one screen: the daily review is a dark stage with one lit thing on it.                                    |
| Duolingo                                                      | Exactly one signature animation, and nothing else competes with it.                                                           |

## Rules

1. **Colour is semantic, never decorative.** Every colour token names a job (`--color-danger`, `--color-highlight-pink`, `--color-stage`), not a hue.
2. **Pink means claim, their words only.** Pink marks what the author claims (or, in a biography, the person's own words). Buttons are ink, never pink.
3. **Colour never stands alone.** Every colour-coded thing also carries a written label.
4. **4.5:1 minimum contrast** for every text/background pair, and 3:1 for control edges and focus rings, enforced by `test/tokens.test.ts`. `scripts/design/screenshots.ts` also measures every visible text node on every screen against the background actually behind it.
5. **48px tap targets** (`--tap-min`) for everything interactive; the main actions are 64px (`--tap-large`).
6. **Responsive down to 320px.** Layout caps at `--content-max` and never needs horizontal scroll.
7. **Respect `prefers-reduced-motion`.** Both duration tokens drop to `0ms`, so any animation built on them turns off automatically.
8. **Light theme, except the daily review stage.** While a review card is up, the screen is the dark stage (`--color-stage`). It is one deliberate surface, not a dark mode: every other screen, including the review's empty and "all done" screens, stays light, and dark mode stays deferred (SCOPE.md).
9. **The accent does one job.** Green (`--color-accent`) is the focus ring on light screens. It never marks a highlight and never fills a button.

## Type

| Role                          | Face                  | Token                                        |
| ----------------------------- | --------------------- | -------------------------------------------- |
| UI, labels, buttons, headings | Inter Tight 400–700   | `--font-ui`                                  |
| Quotes (the words being read) | Newsreader 400        | `--font-quote`                               |
| Heading accent, wordmark      | Newsreader 400 italic | `.step-heading em`, `src/brand/Wordmark.tsx` |

- **Headings** are tight sans (`--tracking-display`) with the last word in the italic serif: "Today's _review_". `src/brand/Accent.tsx` does the split, so every screen gets it the same way, and a one-word heading gets no accent.
- **The wordmark** is Newsreader Italic traced to an SVG path, drawn in `currentColor`. The sign-in screen never downloads the italic face; it needs Inter Tight alone, which `index.html` preloads.
- **`font-synthesis: none`.** Newsreader ships one weight, so the browser never fakes a bold or an italic.

### The font files

Self-hosted in `public/fonts/` (SIL Open Font License, texts alongside). The sources are the portfolio's files (`nestor-gonzalez-portfolio/public/fonts`), which are Google Fonts' Latin builds. They were cut down once with [fontTools](https://github.com/fonttools/fonttools) 4.60.1, a one-time local tool and not a project dependency:

```bash
python3 -m venv /tmp/ft && /tmp/ft/bin/pip install fonttools==4.60.1 brotli
```

```bash
U="U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2039-203A"
LF="kern,liga,calt,ccmp,locl,mark,mkmk,lnum,pnum,tnum"
P=../portfolio/public/fonts
/tmp/ft/bin/fonttools varLib.instancer $P/newsreader-latin-opsz-normal.woff2 wght=400 -o /tmp/nr.ttf
/tmp/ft/bin/fonttools varLib.instancer $P/newsreader-latin-opsz-italic.woff2 wght=400 -o /tmp/ni.ttf
/tmp/ft/bin/fonttools varLib.instancer $P/inter-tight-latin.woff2 wght=400:700 -o /tmp/it.ttf
/tmp/ft/bin/pyftsubset /tmp/nr.ttf --unicodes="$U" --layout-features="$LF" --flavor=woff2 --output-file=public/fonts/newsreader-400.woff2
/tmp/ft/bin/pyftsubset /tmp/ni.ttf --unicodes="$U" --layout-features="$LF" --flavor=woff2 --output-file=public/fonts/newsreader-400-italic.woff2
/tmp/ft/bin/pyftsubset /tmp/it.ttf --unicodes="$U" --layout-features="$LF" --flavor=woff2 --output-file=public/fonts/inter-tight-400-700.woff2
```

| File                          | Source   | Subset  | What was kept                                                         |
| ----------------------------- | -------- | ------- | --------------------------------------------------------------------- |
| `inter-tight-400-700.woff2`   | 44.9 KB  | 23.6 KB | Weights 400–700 (variable), Latin-1 and typographic punctuation       |
| `newsreader-400.woff2`        | 132.0 KB | 53.7 KB | Weight 400, optical size 6–72 (a 32px quote is drawn finer than 18px) |
| `newsreader-400-italic.woff2` | 146.9 KB | 59.9 KB | Same, italic                                                          |

The symbols ✓ ✗ → aren't in either face and fall back to the system font, as before.

The wordmark and `public/favicon.svg` were traced from the italic instance (`/tmp/ni.ttf`, optical size 36) with fontTools' `SVGPathPen`, coordinates rounded to whole font units.

## Signature animation: highlighter sweep

The one animation in the product.

- **When:** a review card appears.
- **What:** the highlight tint draws left to right behind the quote, like a highlighter pen passing over the text. On the stage it is the only lit thing on a dark screen.
- **Timing:** `--duration-sweep` (600ms) with `--ease-out`.
- **Reduced motion:** the duration token is `0ms`, so the highlight appears instantly.
- **Status:** implemented in `src/review/review.css` (`.review-quote-text`).

## The daily review stage

While a card is up (`.review-stage`), the whole screen is `--color-stage`. The quote is set at `--text-review` in Newsreader on its highlighter tint. Ink on the tint is the same pair as everywhere else, so the quote's contrast doesn't change. "Know it" is a white pill and "Again" an outlined one, both 64px and pinned in the thumb zone. Secondary text and the code and symbol marks are `--color-on-stage-muted`. The focus ring turns white, and the grade error turns white too, because danger red is too dark on the stage.

## Decisions

| Decision             | Chosen                                                    | Alternative                            | Why                                                                                                                                                                                                                              | Revisit when                                                      |
| -------------------- | --------------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| v2 direction         | B · Portfolio                                             | A · Paper (v1 sharpened, system fonts) | Brand: reprise, nest-finance and the portfolio read as one designer's system. A was safe but read as "Apple default". Both passed every measured rule.                                                                           | The family changes                                                |
| UI and quote fonts   | Inter Tight + Newsreader, self-hosted subsets (137 KB)    | System UI + system serif (0 KB, v1)    | A **brand** decision, not a legibility one: type is most of the family's identity. v1's trigger ("quotes look wrong on a non-Apple device") was not met.                                                                         | Fonts measurably hurt LCP on a real phone, or the brand changes   |
| Font delivery        | Subset with fontTools, sign-in needs Inter Tight only     | The portfolio's files as is (324 KB)   | 58% smaller. The wordmark is a traced path, so the italic waits for the first heading.                                                                                                                                           | A glyph is missing in real text                                   |
| Inter Tight loading  | `font-display: optional`, preloaded                       | `swap`                                 | Measured: both give mobile LCP 2.0 s (Performance 99), but `swap` repainted the sign-in labels when the font landed and `optional` doesn't. A slow first visit may show the system font for that one view.                       | Inter Tight often fails to appear on first visits on a real phone |
| Daily review         | Dark stage, full screen (rule 8)                          | Light, bold through scale only         | The one screen meant to be bold. A stage, not a theme: everything else stays light.                                                                                                                                              | It feels heavy in daily use, or dark mode lands                   |
| Main button          | Ink pill (white pill on the stage)                        | Brand pink; 12px radius (v1)           | Pink means claim. Pills match the family.                                                                                                                                                                                        | Never while pink means "claim"                                    |
| Accent colour        | Green, focus ring only                                    | Green CTAs like the portfolio          | One job keeps it semantic, and buttons stay ink.                                                                                                                                                                                 | A second state needs a colour                                     |
| Control edges        | `--color-control-edge` (3:1)                              | v1's `--color-border-strong` (1.5:1)   | The edge shows the control's shape. Now tested.                                                                                                                                                                                  | Never                                                             |
| Signature animation  | Highlighter sweep                                         | Card toss                              | Unchanged from v1.                                                                                                                                                                                                               | Sweep feels slow in daily use                                     |
| Capture review cards | Collapsed summary, one open at a time                     | Every card open                        | Unchanged from v1.                                                                                                                                                                                                               | I edit most cards, so Edit is a tap too many                      |
| Save button          | Sticky bar at the bottom, count on the label              | Inline after the cards                 | Unchanged from v1. The grade buttons now follow the same pattern.                                                                                                                                                                | The bar covers something I need to tap                            |
| Retake / Discard     | Quiet text buttons above Save                             | Full outline buttons                   | Unchanged from v1. Sign out and the review's Back to Home are quiet too.                                                                                                                                                         | They get tapped by mistake, or I can't find them                  |
| Signed-in code       | One lazy chunk, preloaded when a sign-in field is focused | Eager (v1); one chunk per screen       | The sign-in screen skips the code it never runs. One chunk, so moving between screens never waits on the network.                                                                                                                | The signed-in chunk grows enough that per-screen splitting pays   |
