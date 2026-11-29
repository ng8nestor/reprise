// Lighthouse scores for the design refresh (docs/design/).
//
// Runs Lighthouse through npx (not a project dependency) against a running
// production preview, RUNS times per form factor, and records the median of
// each category. Medians because performance varies run to run; the other
// three categories are deterministic.
//
// Only the sign-in screen has a URL a fresh browser can open: everything
// else is behind a session, and the app has no routes. It is also the cold
// load every visit starts with, so it is where bundle size shows up.
//
//   npm run build && npm run preview -- --port 4173   # in another terminal
//   node scripts/design/lighthouse.ts docs/design/before
//
// Env: BASE_URL (default http://localhost:4173), RUNS (default 3),
// CHROME_PATH (default: Google Chrome on macOS).

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const outDir = process.argv[2]
if (!outDir)
  throw new Error('usage: node scripts/design/lighthouse.ts <outdir>')

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const RUNS = Number(process.env.RUNS ?? 3)
process.env.CHROME_PATH ??=
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

// Same version as nest-finance, so the two case studies compare.
const LIGHTHOUSE = 'lighthouse@13.6.0'
const CATEGORIES = [
  'performance',
  'accessibility',
  'best-practices',
  'seo',
] as const
const FORM_FACTORS = ['mobile', 'desktop'] as const

type Category = (typeof CATEGORIES)[number]

interface Report {
  categories: Record<Category, { score: number }>
  audits: Record<string, { displayValue?: string; numericValue?: number }>
}

// Only the fields read below; Lighthouse's JSON is trusted local output.
function readReport(file: string): Report {
  return JSON.parse(readFileSync(file, 'utf8')) as Report
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN
}

const score = (report: Report, category: Category) =>
  Math.round(report.categories[category].score * 100)

const work = mkdtempSync(join(tmpdir(), 'lh-'))
const results: Record<string, Record<string, unknown>> = {}

for (const formFactor of FORM_FACTORS) {
  const runs: Report[] = []
  for (let run = 1; run <= RUNS; run++) {
    const file = join(work, `signin-${formFactor}-${run}.json`)
    execFileSync(
      'npx',
      [
        '-y',
        LIGHTHOUSE,
        `${BASE}/`,
        ...(formFactor === 'desktop' ? ['--preset=desktop'] : []),
        '--output=json',
        `--output-path=${file}`,
        '--chrome-flags=--headless=new',
        '--quiet',
      ],
      { stdio: 'inherit' },
    )
    runs.push(readReport(file))
  }

  const performance = runs.map((r) => score(r, 'performance'))
  // The run with the median performance score supplies the timings, so the
  // numbers in a row come from one real run.
  const typical =
    runs[performance.indexOf(median(performance))] ?? runs[0] ?? null
  if (!typical) throw new Error('no Lighthouse runs')
  const metric = (id: string) => typical.audits[id]?.displayValue ?? 'n/a'

  results[`signin-${formFactor}`] = {
    ...Object.fromEntries(
      CATEGORIES.map((c) => [c, median(runs.map((r) => score(r, c)))]),
    ),
    performanceRange: [Math.min(...performance), Math.max(...performance)],
    fcp: metric('first-contentful-paint'),
    lcp: metric('largest-contentful-paint'),
    tbt: metric('total-blocking-time'),
    cls: metric('cumulative-layout-shift'),
    // Bytes over the wire for the whole page load (compressed).
    transferKB: Math.round(
      (typical.audits['total-byte-weight']?.numericValue ?? 0) / 1024,
    ),
  }
  console.log(formFactor, results[`signin-${formFactor}`])
}

mkdirSync(outDir, { recursive: true })
writeFileSync(
  join(outDir, 'lighthouse.json'),
  JSON.stringify(
    { lighthouse: LIGHTHOUSE, runs: RUNS, base: BASE, results },
    null,
    2,
  ) + '\n',
)
