# v0.2 design directions

**Chosen: B · Portfolio** (Nov 29, 2026). The implemented result and its measurements are in the README's [Design refresh](../../../README.md#design-refresh-v02) section; the decisions are in [DESIGN.md](../../../DESIGN.md).

Two directions for the refresh, previewed on the real app before any source change. Each is a stylesheet layered over the v1 CSS by the screenshot script (`DIRECTION=… node --env-file=.env scripts/design/screenshots.ts …`), so the screens, data and behavior are the app's own. Data is demo fixtures from public-domain books.

![Before, direction A and direction B on four screens at 390px](compare.png)

Full sets: [`before/`](../before), [`a-paper/shots/`](a-paper/shots), [`b-portfolio/shots/`](b-portfolio/shots).

## Measured on every screen

The script measures each of the 9 screens at 390px and 320px: contrast of every visible text node against the background actually behind it, the size of every control, and horizontal scroll.

|                                 | Before (v1) | A · Paper | B · Portfolio |
| ------------------------------- | ----------- | --------- | ------------- |
| Text nodes checked              | 412         | 412       | 426           |
| Lowest contrast                 | 5.57:1      | 6.57:1    | 6.38:1        |
| Contrast failures (4.5:1 / 3:1) | 0           | 0         | 0             |
| Controls under 48px             | 0           | 0         | 0             |
| Horizontal scroll at 320px      | none        | none      | none          |

## The two directions

**A · Paper** (Apple/Stripe calm, v1 sharpened). It keeps the warm paper, warm ink and system fonts, and adds hairline structure, display-weight headings and a slim header. Home becomes one focal button plus a grouped list. The daily review is bold through scale alone: a 28px quote, a taller card, and grade buttons pinned in the thumb zone.

**B · Portfolio** (one family with your portfolio and nest-finance). It uses cool paper, black ink, Inter Tight, and Newsreader for quotes and as the italic accent on headings and the wordmark (the portfolio's "I build software _& make films._"). Buttons are pills and rows are hairlines. Green does one job: focus rings and "done". The daily review is the one Tesla screen: a black stage, the quote at 32px Newsreader on its highlighter tint, and a white "Know it" pill.

## Tokens

What changes from v1 (`src/styles/tokens.css`). Everything not listed stays.

| Token                    | v1           | A · Paper            | B · Portfolio                 |
| ------------------------ | ------------ | -------------------- | ----------------------------- |
| `--color-bg`             | `#faf8f5`    | same                 | `#f6f7f9`                     |
| `--color-ink`            | `#1f1c19`    | same                 | `#000000`                     |
| `--color-ink-muted`      | `#6b635a`    | `#5c554d`            | `#555b65`                     |
| muted on pink tint       | 4.25:1 ✗     | 5.28:1               | 4.8:1                         |
| `--color-on-ink`         | `#faf8f5`    | same                 | `#ffffff`                     |
| `--color-border`         | `#e7e1d8`    | `#ebe5dc`            | `#e3e6eb`                     |
| `--color-border-strong`  | `#d9d1c5`    | same                 | `#ced2d9`                     |
| `--color-control-edge`   | (new)        | `#8a8178`            | `#868c97`                     |
| `--color-accent`         | (none)       | (none)               | `#006847`, focus and done     |
| `--color-stage`          | (none)       | (none)               | `#0b0c0e`, daily review only  |
| `--color-on-stage`       | (none)       | (none)               | `#ffffff` (19.6:1)            |
| `--color-on-stage-muted` | (none)       | (none)               | `#a9afb9` (8.9:1)             |
| `--color-stage-edge`     | (none)       | (none)               | `#6b717c` (4.0:1, edges only) |
| `--font-ui`              | system       | system               | Inter Tight                   |
| `--font-quote`           | system serif | system serif         | Newsreader                    |
| `--text-display` (h2)    | 1.75rem      | 2rem                 | 2.25rem, −0.045em             |
| `--text-review` (quote)  | 1.25rem      | 1.75rem              | 2rem                          |
| `--radius-md` (buttons)  | 12px         | 12px                 | pill                          |
| `--shadow-card`          | soft drop    | hairline + soft drop | hairline only                 |

Pink and yellow tints and their inks are unchanged in both: pink still means claim. `--color-control-edge` is new in both because the v1 secondary buttons draw their edge in `--color-border-strong` (1.5:1). WCAG doesn't require more when the label identifies the button, but the edge was faint.

## Decisions

| Decision            | A · Paper                    | B · Portfolio                                   | Recommend | Why                                                                                                                                                                                  |
| ------------------- | ---------------------------- | ----------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Overall             | v1, sharpened                | Same family as portfolio + nest                 | **B**     | Three projects that read as one designer's system say more in an interview than one polished app. A is safe but reads as "Apple default".                                            |
| Fonts               | System (0 KB)                | Inter Tight 45 KB + Newsreader (see cost below) | B         | Type is most of B's identity. This revisits the v1 decision "System serif, revisit when quotes look wrong on a non-Apple device" for brand, not legibility. That is a judgment call. |
| Daily review        | Scale only, stays light      | Black stage, full screen                        | B         | This is the screen you asked to make bold. It bends DESIGN rule 8 ("Light theme only") for one screen: the theme stays light, and the stage is a single deliberate surface.          |
| Buttons             | Ink, 12px radius             | Ink pills (white pill on the stage)             | B         | Matches the portfolio. Still ink, never pink.                                                                                                                                        |
| Accent colour       | None                         | Green for focus and "done" only                 | B         | Semantic, one job. Pink stays claim.                                                                                                                                                 |
| Home                | Focal button + grouped list  | Focal pill + hairline rows                      | either    | Same structure; only the styling differs.                                                                                                                                            |
| Header              | Slim bar, text "Sign out"    | Italic wordmark, text "Sign out"                | either    | The v1 bordered Sign out button competed with the focal action on every screen.                                                                                                      |
| Signature animation | Highlighter sweep, unchanged | Highlighter sweep, unchanged (on the stage)     | either    | Still the only animation; `prefers-reduced-motion` still turns it off.                                                                                                               |

## Costs and judgment calls

- **Fonts (B).** Self-hosted `woff2`, no Google Fonts request, `font-display: swap`. Inter Tight (45 KB) is the only font the sign-in screen needs if the wordmark becomes an inline SVG, as nest did. Newsreader roman is 132 KB and italic is 147 KB as the portfolio ships them; nest's italic subset is 63 KB. Making a roman subset needs `fonttools` (a Python tool), so I'll ask before using it. Without it I'd use the portfolio files unchanged. Fonts load only on screens that use them.
- **Dark stage (B).** DESIGN.md rule 8 becomes: light theme; the daily review card session is a dark stage. Dark mode itself stays deferred.
- **Arrow glyphs on Home rows** are decoration. In the real CSS they get empty alt text (`content: '→' / ''`) so screen readers don't read "right arrow".
- **Preview limits.** These are stylesheets plus, for B, a script that italicizes the last heading word. The real implementation puts the `<em>` in the components and updates `test/tokens.test.ts`. That covers the new pairs, including the 3:1 control and stage edges.

## Both directions also get

- **Code-split, like nest-finance.** The signed-in area (Home, Capture, Review, Browse, zod) becomes one lazy chunk, fetched as soon as a session is found, so signed-in users don't wait on a second request. The sign-in screen then ships about 55 KB less minified JS. In the before build, app code is only 42 KB of the 572 KB; react-dom (202 KB), Supabase (~200 KB) and Sentry (88 KB) are the bulk.
  - Supabase's realtime client (55 KB) is bundled but never used. Dropping it means calling `@supabase/auth-js`, `postgrest-js` and `storage-js` directly instead of `supabase-js`: three direct dependencies and a bigger change. Parked unless you want it.
- **Lighthouse fixes:** a favicon (the 404 costs Best practices 96 → 100), a meta description and a real `robots.txt` (SEO 82 → 100).
- **Performance is already 100** on the sign-in screen (mobile and desktop, median of 3). The code split will show up as bytes and unused JS, not as a higher score.
