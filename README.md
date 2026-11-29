# reprise

A phone app that turns photos of highlighted book pages into a spaced-repetition review queue.

**Live:** https://reprise-five-kappa.vercel.app

Signups are closed. reprise is a single-user app, so the live site is a sign-in screen for its owner. The code, the decisions behind it, and the accuracy method are all in this repository.

| Capture review                                             | Daily review                                           | Browse                                     |
| ---------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------ |
| ![Capture review](docs/design/after/08-capture-review.png) | ![Daily review](docs/design/after/03-daily-review.png) | ![Browse](docs/design/after/04-browse.png) |

Screenshots use demo data from public-domain books (Thoreau, Darwin, Franklin); see [Design refresh](#design-refresh-v02).

## What it does

**Capture.** Pick a book, or add one by title and mark it nonfiction or biography. Type the page number, then take or choose a photo of the page. The browser shrinks the photo to at most 1568 px on the long edge and sends it to a server function, which asks Claude to read the highlights, their colors, and the pen codes and symbols written beside them. The reply is checked against a schema before the app sees it.

**Review.** The extracted highlights come back as compact cards, one open at a time. I can fix the text, switch the color, toggle codes and symbols, delete a highlight, or add one the model missed. Retake and Discard sit above a sticky Save bar.

**Save.** Saving uploads the photo to a private Storage bucket, then writes the page and all its highlights in one database transaction. The model's original reply is stored with the page, next to the highlights as I corrected them. New highlights are first due the next day.

**Daily review.** Each day shows up to 10 due highlights, oldest due date first, one card at a time. Two buttons: Know it moves a highlight up one Leitner box (1, 3, 7, 14, then 30 days); Again sends it back to box 1, due tomorrow. Each grade is saved before the next card appears, so leaving halfway keeps the progress. A new card draws its highlight behind the quote with a short highlighter sweep, which turns off under `prefers-reduced-motion`.

**Browse.** Every saved highlight, newest page first, 50 at a time. Filter by book, color, and code; the filters run in the database.

## How I annotate

The app is built around a fixed annotation system, so extraction is a classification problem with a closed vocabulary rather than open-ended reading.

Two highlighter colors. What each means depends on the kind of book, and the app always shows the label next to the color:

| Color  | In nonfiction | In a biography |
| ------ | ------------- | -------------- |
| Pink   | Claim         | Their words    |
| Yellow | Evidence      | Turning point  |

Ten pen codes in the margin, each belonging to exactly one highlight: `H`, `A`, `C`, `RCT`, `Obs`, `Meta`, `n=`, `M`, `anec`, `L`.

Codes are conventions of the book, not of the app: the same letter can mean different things in different books. Two examples:

- **Protocols** (science): `H` human study, `A` animal study, `C` cell study (in vitro), `M` mechanism, `RCT` randomized controlled trial, `Obs` observational study, `Meta` meta-analysis, `n=` sample size, `anec` anecdote.
- **Napoleon: A Life** (biography): `L` leadership lesson. Pink marks Napoleon's own decisions and words, yellow marks turning points.

Symbols in both: ✓ try, ? doubt, ! surprising, ✗ disagree, → connects to.

v0.1 uses one fixed vocabulary for every book (`shared/vocabulary.ts`), so all ten codes are valid on any page. Custom codes per book are planned for v0.2.

Anything else on the page is ignored. The vocabulary lives in one file, `shared/vocabulary.ts`. The Zod schemas and the UI import it, and a test checks that the database's check constraints match it.

## Architecture

```mermaid
flowchart LR
  Phone["Phone browser<br/>React + Vite"]

  subgraph Vercel
    Static["Static app"]
    API["/api/extract<br/>serverless function"]
  end

  Claude["Claude API"]

  subgraph Supabase
    Auth["Auth"]
    DB["Postgres<br/>RLS on every table"]
    Storage["Storage<br/>private photo bucket"]
  end

  Sentry["Sentry<br/>errors only"]

  subgraph GitHub["GitHub Actions"]
    CI["CI on push and PR"]
    KeepAlive["Daily keep-alive"]
  end

  Phone -->|loads| Static
  Phone -->|"photo + access token"| API
  API -->|"verify token"| Auth
  API -->|"photo + prompt"| Claude
  Phone -->|"sign in"| Auth
  Phone -->|"queries and save_page, as the user"| DB
  Phone -->|"photo upload"| Storage
  KeepAlive -->|"keep_alive()"| DB
  Phone -->|"errors, scrubbed to the user id"| Sentry
  Static -.->|"source maps, uploaded at build"| Sentry
```

The browser is a React single-page app. It talks to Supabase directly with the signed-in user's session, so Row Level Security decides what each request can see or change. The one thing the browser cannot do is call Claude: that happens in `api/extract.ts`, a Vercel function that checks the caller's Supabase token, validates the image, runs the extraction, and returns parsed highlights. The function never touches the database. Errors in the browser go to Sentry, scrubbed down to what happened and the signed-in user's id. Source maps are uploaded to Sentry during the Vercel build and never published, so stack traces point at the TypeScript source. A scheduled workflow pings the free-tier Supabase project once a day so it is not paused for inactivity, and CI checks every push.

## Key engineering decisions

The full table, with the alternative considered and when to revisit each, is in [DECISIONS.md](DECISIONS.md).

- **The API key stays on the server, and the endpoint checks auth first.** `ANTHROPIC_API_KEY` is read only in `api/extract.ts`, and a lint rule stops browser code from importing `server/`. The function verifies the bearer token with Supabase before it reads the request body, so a stranger can't spend the key.
- **No server-side database access.** The browser writes with the user's own session; there is no service-role key in the code. Tables have explicit grants (signed-in users only; the anonymous role gets nothing) instead of Supabase's default exposure.
- **Ownership is enforced by the schema, not just by policies.** Every table has RLS, and child rows point at their parent with composite foreign keys on `(id, user_id)`. A page cannot be attached to someone else's book even by a role that bypasses RLS.
- **Saving a page is atomic.** A `save_page` database function inserts the page and all of its highlights in one transaction. It runs as `security invoker`, so the same grants and policies apply as for direct inserts. If the database rejects the save, the app removes the uploaded photo (best effort).
- **A request time budget with the arithmetic written down and tested.** Auth is capped at 10 s and each Claude call at 130 s, with at most two attempts, for a worst case of 270 s, under Vercel's 300 s limit. The phone gets a JSON error instead of a platform timeout. SDK retries are off because the SDK sleeps for as long as `retry-after` says, which would make the worst case unbounded.
- **Deterministic fixes live in tested code, not the prompt.** Line-break hyphens are joined by a small normalizer after parsing. The prompt asks for it too, but during the kill test the model reported joining hyphens that it had not joined. Replies are parsed as text and validated with Zod; if one fails, the model is shown its own bad reply and the error and gets one retry.
- **Error tracking that knows who, not what.** Browser errors go to Sentry with the SDK's data collection switched off and an allow-list scrub on every event: the error, its stack, the browser, and the user's id survive; email, highlight and book text, photos, request bodies, and query strings do not. There is no tracing and no session replay. The user id is set the moment a session arrives, before the signed-in screens render, so errors from the first render carry it too. Source maps are uploaded at build time and deleted from the output, and a build check fails the deploy if a served file contains a secret key, the commit message, or any non-public environment value.
- **The eval is built from human-corrected output.** Every saved page keeps the model's raw reply next to the highlights I corrected, so accuracy can be measured later without new model calls or a separate labeling pass. The script signs in with the publishable key, so RLS applies, and its output contains counts only, never book text.

## Measuring the AI

### Kill test

Before building the app around the model, I ran a go/no-go test on 5 real annotated pages (1 biography, 4 nonfiction), photographed in direct sun with hard shadows, a sticky note, and facing pages in frame. The pass rules were fixed in advance: at most 1 color mistake, at most 2 code mistakes, no missing or extra sentences. Model: `claude-sonnet-5-5`.

| Prompt version                        | Colors | Codes |
| ------------------------------------- | ------ | ----- |
| v1                                    | 26/26  | 7/7   |
| v2 (hyphen normalizer, pen-mark rule) | 24/24  | 7/7   |
| v3 (gap rule)                         | 27/27  | 7/7   |

Declared a pass, and the prompt was frozen at v3. The remaining issues at v3 were one highlight cut at a line break and one typo. Full per-version notes and lessons are in [eval/KILL_TEST.md](eval/KILL_TEST.md). Those five pages are the dev set and are excluded from the reported accuracy.

### Accuracy

Run on 2026-11-19 with model `claude-sonnet-5-5` and prompt `extract-v3`. The eval set is 16 pages of _Napoleon: A Life_ (pp. 48–63) with 42 labeled highlights. The model returned 45, and 41 of them matched a label. None of these pages were used while tuning the prompt.

Accuracy per field, on 16 held-out pages:

| Field                 | Measure                         | Result    | Count |
| --------------------- | ------------------------------- | --------- | ----- |
| Highlights (detected) | Recall                          | **97.6%** | 41/42 |
| Highlights (detected) | Precision                       | **91.1%** | 41/45 |
| Highlights (detected) | F1                              | **94.3%** |       |
| Color                 | Accuracy, on matched highlights | **100%**  | 41/41 |
| Text                  | Exact match, on matched         | **100%**  | 41/41 |
| Codes and symbols     | Precision, on matched           | **83.3%** | 5/6   |
| Codes and symbols     | Recall, on matched              | **83.3%** | 5/6   |

Per-page counts are in [eval/RESULTS.md](eval/RESULTS.md).

**Where the errors are.** There are four extra highlights and one miss.

- Three of the four extras are text from the facing page that was in the photo (p. 60 and p. 63). The model read a page that was not the one I was capturing.
- The fourth is a single highlight that came back with only half of its text (p. 48). That is below the 0.6 match threshold, so it counts twice: once as a missed label and once as an extra highlight. This is the only miss.
- The code and symbol errors are on p. 56: one extra mark and one missing mark.

**Method.** For each saved page, `npm run eval` compares what the model returned (`pages.raw_extraction`) with the highlights as I corrected them in the review screen, which count as ground truth. Highlights are paired one-to-one by text similarity (at least 0.6 on a normalized edit-distance measure, best pairs first). It then reports:

- detection: precision, recall, and F1 for finding highlights;
- color accuracy, exact-text rate, and mean text similarity, over matched highlights;
- precision, recall, and F1 for codes and symbols, over matched highlights.

**Limits.**

- One book, and a biography. The results say little about nonfiction pages, where the pink and yellow roles and the codes differ. One page of this book (p. 3) was in the five-page kill-test set, so the prompt has seen the book, but not any of the pages scored here.
- Small sample: 42 highlights, and only 6 codes and symbols. Results vary from run to run (the kill test showed this), so small differences between prompt versions are noise.
- Anchoring bias. The ground truth is the model's output after I edited it. A mistake I didn't notice during review counts as correct, so every figure is a ceiling on true accuracy, not an estimate of it. To limit this, I checked each page against the book while reviewing it.
- The match threshold is a judgment call. It is documented in `scripts/eval/metrics.ts`, and very short highlights can be paired wrongly.

**Next step.** Prompt v4 will pass the page number I type to the model so it can ignore the facing page. I will measure it on the same stored photos, so the comparison with v3 changes only the prompt.

## Design refresh (v0.2)

v0.2 redesigned every screen without changing behaviour or data. It puts reprise in the same visual family as [my portfolio](https://nestor-gonzalez-portfolio.vercel.app/) and nest-finance: cool paper, black ink, Inter Tight with an italic Newsreader accent on headings, ink pills and hairlines. The daily review is the one bold screen: while a card is up, the screen goes dark and the quote is the only thing lit, drawn by the same highlighter sweep as v1. The rules, tokens and every decision with its alternative are in [DESIGN.md](DESIGN.md).

![Before and after at 390px: home, daily review, capture review, browse](docs/design/before-after.png)

**How it was chosen.** Two directions were written as stylesheets over the real app and previewed and audited on every screen before any source changed. Direction B was chosen over a calmer "v1, sharpened" direction for brand continuity. The comparison and decision table are in [docs/design/directions](docs/design/directions/README.md).

### Measured results

Lighthouse 13.6 on a local production build (`vite preview`), median of 3 runs per form factor, with the same script before and after ([`scripts/design/lighthouse.ts`](scripts/design/lighthouse.ts); raw numbers in [before](docs/design/before/lighthouse.json) and [after](docs/design/after/lighthouse.json)). Only the sign-in screen can be audited this way: everything else is behind a session, and the app has no routes.

| Sign-in screen | Performance | Accessibility | Best practices | SEO          | LCP           | Transfer        |
| -------------- | ----------- | ------------- | -------------- | ------------ | ------------- | --------------- |
| Mobile         | 100 → 99    | 100           | **96 → 100**   | **82 → 100** | 0.8 s → 2.0 s | 171 KB → 184 KB |
| Desktop        | 100         | 100           | **96 → 100**   | **82 → 100** | 0.2 s → 0.4 s | 171 KB → 184 KB |

- **Best practices and SEO** were the measurable gaps. `/favicon.ico` was a 404 (now an SVG favicon traced from the wordmark), there was no meta description, and `robots.txt` was answered with the app's HTML (now a real file).
- **LCP is the cost of a web font, and I'm reporting it rather than hiding it.** v1's largest element was the text wordmark in the system font. In v2 the wordmark is an SVG path, so Lighthouse's largest element is now a form label set in Inter Tight. Lighthouse's throttled model puts that 23 KB font on the critical path and simulates it on slow 4G, which gives 2.0 s. On a real device the font is preloaded with `font-display: optional`, which caps the wait at 100 ms and never repaints the text late. I measured `swap` too; it gave the same 2.0 s and a visible repaint. Desktop stays at Performance 100, with LCP 0.2 s → 0.4 s for the same reason.
- **Transfer is up 13 KB** because the font (23 KB) is more than the code split saved (11 KB of JavaScript).

The code split, from the Vite build (minified, with gzip):

|                                           | Before          | After                               |
| ----------------------------------------- | --------------- | ----------------------------------- |
| JavaScript loaded on the sign-in screen   | 587 KB (173 KB) | **540 KB (161 KB)**                 |
| Signed-in screens, loaded after sign-in   | (in the above)  | 55 KB (16 KB), one lazy chunk       |
| Unused JavaScript on sign-in (Lighthouse) | 124 KiB         | 112 KiB                             |
| Web fonts                                 | none            | 137 KB subset (source files 324 KB) |

The signed-in chunk is fetched as soon as a sign-in field gets focus, so it is normally there before the session is. The rest of the sign-in bundle is react-dom (202 KB), Supabase (~200 KB, of which 55 KB is the realtime client the app never uses; dropping it is parked in [PARKING_LOT.md](PARKING_LOT.md)) and Sentry (88 KB), which must start before the app does.

**The design rules, measured on every screen.** [`scripts/design/screenshots.ts`](scripts/design/screenshots.ts) drives headless Chrome through all 9 screens at 390px and 320px. On each one it measures every visible text node against the background actually behind it, the size of every control, and horizontal scroll ([before](docs/design/before/audit.json), [after](docs/design/after/audit.json)).

|                                  | Before (v1) | After (v2) |
| -------------------------------- | ----------- | ---------- |
| Text nodes measured              | 412         | 408        |
| Lowest contrast                  | 5.57:1      | **6.38:1** |
| Below 4.5:1 (3:1 for large text) | 0           | 0          |
| Controls under 48px              | 0           | 0          |
| Horizontal scroll at 320px       | none        | none       |

The audit also caught a regression during the build: the account email stayed grey on the dark review screen (2.86:1), and it was fixed before these numbers. `test/tokens.test.ts` now checks 4.5:1 for every text pair, the review stage included, and 3:1 for control edges and focus rings.

### What changed

- **Tokens** (`src/styles/tokens.css`): new paper, ink and muted values. The muted grey now passes on the pink highlight, where v1's measured 4.25:1. New roles: a 3:1 control edge, a green accent that only draws focus rings, and the review stage. Pink and yellow highlights and their meanings are unchanged.
- **Type**: Inter Tight and Newsreader, self-hosted and cut down with fontTools from 324 KB to 137 KB (exact commands in DESIGN.md). Headings set their last word in the italic serif through one helper (`src/brand/Accent.tsx`). The wordmark is the italic traced to a path, so the sign-in screen needs only Inter Tight.
- **Screens**: a slim header with a quiet Sign out; Home as one focal pill plus hairline rows; the review stage with 64px grade buttons pinned in the thumb zone; pills everywhere else.
- **Code split**: the signed-in screens are one lazy chunk (`src/signedInChunk.ts`).

### Reproduce

The screenshots need no account: the script plants a demo session and answers every Supabase and `/api/extract` request itself, with public-domain fixtures, so nothing reaches a real project. Its only dependency is Chrome; it talks to it over the DevTools protocol with Node's built-in WebSocket.

```bash
npm run build && npm run preview -- --port 4173
```

```bash
node scripts/design/lighthouse.ts docs/design/after
```

```bash
node --env-file=.env scripts/design/screenshots.ts docs/design/after
```

```bash
node scripts/design/compare.ts docs/design/before-after.png "Before (v1)=docs/design/before" "After (v2)=docs/design/after"
```

## Testing and CI

There are 407 tests in 36 files, run with Vitest. They cover:

- the Leitner scheduler, including date handling in the phone's time zone;
- the extraction parser and hyphen normalizer;
- the `/api/extract` handler: auth, image type and size checks, error mapping, and the time-budget arithmetic;
- save, review, browse-filter, and error-message logic, written as pure functions;
- the eval scoring;
- Sentry: what an event may carry after scrubbing, that the user id is set before the signed-in screens render, the build-time upload settings, the debug-ID fix that keeps uploaded source maps lined up, and the bundle leak check;
- WCAG contrast in the design tokens: 4.5:1 for every text and background pair (including the review stage), 3:1 for control edges and focus rings;
- the heading accent split (`src/brand/accent.ts`);
- a check that the database's allowed colors, codes, and symbols match `shared/vocabulary.ts`.

What is not covered: no test talks to a live database, so RLS and the foreign keys are not exercised in CI, and there are no component or end-to-end tests.

CI (`.github/workflows/ci.yml`) runs on every push and pull request with placeholder environment values and no secrets: `npm ci`, `npm run build` (type check plus Vite build), `npm test`, `npm run lint` (oxlint), `npm run format:check` (Prettier), and `npm audit --audit-level=high`.

`main` is protected by a repository ruleset: changes go through a pull request, the `check` job must pass, and force-pushes and branch deletion are blocked. It requires zero approving reviews, since there is one contributor.

## Run it locally

You need Node 22 (see `.nvmrc`), the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), your own Supabase project, and an Anthropic API key.

```bash
git clone https://github.com/ng8nestor/reprise.git
cd reprise
npm install
cp .env.example .env
```

Fill in `.env`: `ANTHROPIC_API_KEY`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY`. The `EVAL_*` values are only for `npm run eval`. Leave `VITE_SENTRY_DSN` empty locally: Sentry stays off, with no network calls.

```bash
supabase link --project-ref <your-project-ref>
supabase db push
npm run dev
```

The app has no sign-up screen, so create your user in the Supabase dashboard under Authentication, then sign in with it.

`npm run dev` starts Vite only, which does not serve `/api/extract`. Everything except photo extraction works with it. `/api/extract` needs Vercel's runtime, so capture has two options. A Vercel preview deploy works. Running it locally with the Vercel CLI (`vercel dev`) should also work, but I have not tested it.

For Sentry on a deploy, set `VITE_SENTRY_DSN` in Vercel's environment variables. For readable stack traces, also set `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT` there; the build then uploads source maps and removes them from the output. They are read from the real environment only, never from `.env`, so a local build never uploads anything. To check it end to end, open `/#sentry-test` while signed in: it sends one test error, and its top frame should read `src/lib/sentryTest.ts`.

Other scripts: `npm test`, `npm run lint`, `npm run format:check`, `npm run extract` (run extraction over images in `eval/pages/`, macOS only), and `npm run eval`.

## Scope and roadmap

[SCOPE.md](SCOPE.md) is the contract for v0.1 and v0.2, and anything outside it goes to [PARKING_LOT.md](PARKING_LOT.md) instead of into code.

**In v0.1:** single-user email login with RLS on every table; photo capture with extraction, editing, and atomic save; daily review on a Leitner schedule; browsing with book, color, and code filters; unit tests and CI; an accuracy eval; Sentry error tracking in the browser, scrubbed to the user id, with source maps.

**Cut:**

- **Text search box.** It was first in the cut order. Browsing by book, color, and code covers narrowing down highlights, and capture, storage, and review were never to be cut.

**In v0.2 (done):** a review pass for bugs, then the [design refresh](#design-refresh-v02), with behaviour and data unchanged.

**Next:**

- Handwritten margin notes, beyond the fixed codes.
- Custom codes defined per book, and later per reader, so another reader can use their own colors and codes.

Other deferred items, such as semantic search, linking highlights with →, and page-number extraction, are listed in SCOPE.md.
