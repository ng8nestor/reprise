// Phone screenshots of every screen, plus the DESIGN.md rules measured on
// each one (contrast against the real background, 48px targets, no
// horizontal scroll at 390px and 320px). Used for the before/after evidence
// in docs/design/.
//
// No account, no network, no model call: the script plants a demo session
// in localStorage and answers every Supabase and /api/extract request
// itself with scripts/design/fixtures.ts. Nothing reaches the real project,
// and nothing is written. Chrome runs with web security off so those
// answers need no CORS handling; the profile is thrown away afterwards.
//
//   npm run build && npm run preview -- --port 4173   # in another terminal
//   node --env-file=.env scripts/design/screenshots.ts docs/design/before
//
// VITE_SUPABASE_URL must be the one the build used: supabase-js names its
// localStorage key after the project. Env: BASE_URL (default
// http://localhost:4173), CHROME_PATH.
//
// Design directions: DIRECTION=<folder> layers <folder>/style.css (and runs
// <folder>/transform.js, if present) over the app on every screen, so a
// proposal is previewed and audited on the real screens before any source
// changes. Its /__direction/fonts/* URLs are served from FONT_DIR.

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { launchChrome } from './cdp.ts'
import {
  BOOK_ROWS,
  BROWSE_ROWS,
  CAPTURE_BOOK,
  CAPTURE_PAGE,
  EXTRACTION,
  PAGE_PARAGRAPHS,
  REVIEW_ROWS,
  demoSession,
} from './fixtures.ts'

const outDir = process.argv[2]
if (!outDir) throw new Error('usage: screenshots.ts <outdir>')
const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const SUPABASE_URL = process.env.VITE_SUPABASE_URL
if (!SUPABASE_URL) throw new Error('VITE_SUPABASE_URL is not set')
const STORAGE_KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`

const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }
const NARROW = { ...PHONE, width: 320, height: 640 }

const AUDIT = readFileSync(
  new URL('./audit.browser.js', import.meta.url),
  'utf8',
)

mkdirSync(outDir, { recursive: true })
const cdp = await launchChrome(['--disable-web-security'])
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// --- Network: everything off the preview origin is answered here --------

interface Paused {
  requestId: string
  request: { url: string; method: string }
}

const unexpected: string[] = []
let heldExtract: string | null = null

function json(requestId: string, status: number, body: unknown) {
  return cdp.send('Fetch.fulfillRequest', {
    requestId,
    responseCode: status,
    responseHeaders: [
      { name: 'Content-Type', value: 'application/json' },
      { name: 'Access-Control-Allow-Origin', value: '*' },
    ],
    body: Buffer.from(JSON.stringify(body)).toString('base64'),
  })
}

const DIRECTION = process.env.DIRECTION
const FONT_DIR = process.env.FONT_DIR
const TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
}

function serveDirectionFile(requestId: string, path: string) {
  const file = path.startsWith('fonts/')
    ? FONT_DIR && join(FONT_DIR, path.slice('fonts/'.length))
    : DIRECTION && join(DIRECTION, path)
  if (!file || path.includes('..') || !existsSync(file)) {
    unexpected.push(`missing direction file ${path}`)
    return json(requestId, 404, {})
  }
  return cdp.send('Fetch.fulfillRequest', {
    requestId,
    responseCode: 200,
    responseHeaders: [
      { name: 'Content-Type', value: TYPES[extname(file)] ?? 'text/plain' },
    ],
    body: readFileSync(file).toString('base64'),
  })
}

cdp.on('Fetch.requestPaused', (params) => {
  const { requestId, request } = params as unknown as Paused
  const url = new URL(request.url)
  if (url.pathname === '/api/extract') {
    // Held so the "Reading…" screen can be captured; answered later.
    heldExtract = requestId
    return
  }
  if (url.pathname.startsWith('/__direction/')) {
    void serveDirectionFile(
      requestId,
      url.pathname.slice('/__direction/'.length),
    )
    return
  }
  if (url.origin === new URL(BASE).origin || url.protocol === 'data:') {
    void cdp.send('Fetch.continueRequest', { requestId })
    return
  }
  if (request.method === 'GET' && url.pathname === '/rest/v1/highlights') {
    const review = url.searchParams.get('select')?.includes('box') ?? false
    void json(requestId, 200, review ? REVIEW_ROWS : BROWSE_ROWS)
  } else if (request.method === 'GET' && url.pathname === '/rest/v1/books') {
    void json(requestId, 200, BOOK_ROWS)
  } else {
    unexpected.push(`${request.method} ${url.origin}${url.pathname}`)
    void json(requestId, 404, { message: 'Not in the demo fixtures' })
  }
})

// --- Page helpers ---------------------------------------------------------

async function evaluate<T>(expression: string): Promise<T> {
  const reply = await cdp.send<{
    result: { value: T }
    exceptionDetails?: { text: string }
  }>('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  })
  if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.text)
  return reply.result.value
}

async function navigate(url: string) {
  const loaded = new Promise<void>((resolve) =>
    cdp.on('Page.loadEventFired', () => resolve()),
  )
  await cdp.send('Page.navigate', { url })
  await loaded
}

async function waitForText(text: string) {
  const expression = `document.body.innerText.includes(${JSON.stringify(text)})`
  for (let i = 0; i < 100; i++) {
    if (await evaluate<boolean>(expression)) {
      // Fonts and images, then one more frame for layout.
      await evaluate(
        `Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))])`,
      )
      await sleep(150)
      return
    }
    await sleep(100)
  }
  throw new Error(`Timed out waiting for "${text}"`)
}

async function click(label: string) {
  const found = await evaluate<boolean>(`(() => {
    const el = [...document.querySelectorAll('button')]
      .find((b) => b.textContent.trim().startsWith(${JSON.stringify(label)}))
    el?.click()
    return Boolean(el)
  })()`)
  if (!found) throw new Error(`No button "${label}"`)
}

async function shot(name: string, full = false) {
  const { data } = await cdp.send<{ data: string }>('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: full,
  })
  writeFileSync(join(outDir, `${name}.png`), data, 'base64')
}

const audits: Record<string, unknown> = {}
async function audit(name: string) {
  const result: Record<string, unknown> = {}
  for (const metrics of [PHONE, NARROW]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', metrics)
    await sleep(100)
    result[metrics.width] = JSON.parse(await evaluate<string>(AUDIT))
  }
  await cdp.send('Emulation.setDeviceMetricsOverride', PHONE)
  audits[name] = result
}

// --- A "photographed" page for the capture flow -----------------------------

async function makePagePhoto(): Promise<string> {
  const marks = {
    pink: 'rgb(255 92 160 / 0.42)',
    yellow: 'rgb(255 230 0 / 0.55)',
  }
  const paragraphs = PAGE_PARAGRAPHS.map(
    (parts) =>
      `<p>${parts
        .map((part) =>
          typeof part === 'string'
            ? part
            : `<span style="background:${marks[part.mark]}">${part.text}</span>`,
        )
        .join('')}</p>`,
  ).join('')
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;height:100vh;display:grid;place-items:center;background:#6b5643}
    .page{width:760px;padding:56px 64px 72px;background:#f3eddf;transform:rotate(-1.2deg);
      box-shadow:0 24px 60px rgb(0 0 0/.45);font:27px/1.6 Georgia,serif;color:#2a2622;position:relative}
    .head{display:flex;justify-content:space-between;font-size:18px;letter-spacing:.2em;color:#6d6557;margin-bottom:28px}
    p{margin:0 0 22px;text-indent:1.6em;text-align:justify}
    .pen{position:absolute;font:italic 30px 'Bradley Hand','Comic Sans MS',cursive;color:#1d3a8a}
  </style><div class="page"><div class="head"><span>WALDEN</span><span>${CAPTURE_PAGE}</span></div>
    ${paragraphs}<span class="pen" style="left:8px;top:120px">anec</span>
    <span class="pen" style="left:14px;top:330px">✓</span></div>`
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1000,
    height: 1300,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await navigate(
    `data:text/html;base64,${Buffer.from(html).toString('base64')}`,
  )
  const { data } = await cdp.send<{ data: string }>('Page.captureScreenshot', {
    format: 'jpeg',
    quality: 85,
  })
  const file = join(mkdtempSync(join(tmpdir(), 'page-')), 'page.jpg')
  writeFileSync(file, data, 'base64')
  return file
}

// --- The run ----------------------------------------------------------------

await cdp.send('Page.enable')
await cdp.send('Runtime.enable')
await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
// Reduced motion: the highlighter sweep shows its finished state.
await cdp.send('Emulation.setEmulatedMedia', {
  features: [
    { name: 'prefers-reduced-motion', value: 'reduce' },
    { name: 'prefers-color-scheme', value: 'light' },
  ],
})

const photo = await makePagePhoto()
await cdp.send('Emulation.setDeviceMetricsOverride', PHONE)

if (DIRECTION) {
  const transform = existsSync(join(DIRECTION, 'transform.js'))
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `document.addEventListener('DOMContentLoaded', () => {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = '/__direction/style.css'
      document.head.append(link)
      ${transform ? "const s = document.createElement('script'); s.src = '/__direction/transform.js'; document.head.append(s)" : ''}
    })`,
  })
}

await navigate(`${BASE}/`)
await waitForText('Sign in')
await shot('01-sign-in')
await audit('sign-in')

await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
  source: `localStorage.setItem(${JSON.stringify(STORAGE_KEY)}, ${JSON.stringify(
    JSON.stringify(demoSession(Math.floor(Date.now() / 1000))),
  )})`,
})
await navigate(`${BASE}/`)
await waitForText('Review today')
await shot('02-home')
await audit('home')

await click('Review today')
await waitForText('Know it')
await shot('03-daily-review')
await audit('daily-review')

await click('Back to Home')
await waitForText('Browse highlights')
await click('Browse highlights')
await waitForText('Showing')
await shot('04-browse')
await shot('04-browse-full', true)
await audit('browse')

await click('Back to Home')
await waitForText('Capture a page')
await click('Capture a page')
await waitForText(CAPTURE_BOOK.title)
await shot('05-capture-book')
await audit('capture-book')

await evaluate(`[...document.querySelectorAll('.option')]
  .find((b) => b.textContent.includes(${JSON.stringify(CAPTURE_BOOK.title)}))
  .click()`)
await waitForText('Which page?')
await evaluate(`document.querySelector('input[name="page"]').focus()`)
await cdp.send('Input.insertText', { text: String(CAPTURE_PAGE) })
await shot('06-capture-page')
await audit('capture-page')
await click('Continue')
await waitForText('Photograph the page')

const { root } = await cdp.send<{ root: { nodeId: number } }>('DOM.getDocument')
const { nodeId } = await cdp.send<{ nodeId: number }>('DOM.querySelector', {
  nodeId: root.nodeId,
  selector: 'input[type="file"]',
})
await cdp.send('DOM.setFileInputFiles', { nodeId, files: [photo] })
await waitForText('Reading your highlights')
for (let i = 0; i < 50 && heldExtract === null; i++) await sleep(100)
await shot('07-capture-reading')
await audit('capture-reading')

if (heldExtract === null) throw new Error('/api/extract was never called')
await json(heldExtract, 200, EXTRACTION)
await waitForText('Review highlights')
await shot('08-capture-review')
await shot('08-capture-review-full', true)
await audit('capture-review')

await click('Edit')
await waitForText('Codes')
await shot('09-capture-edit')
await shot('09-capture-edit-full', true)
await audit('capture-edit')

writeFileSync(
  join(outDir, 'audit.json'),
  JSON.stringify(audits, null, 2) + '\n',
)
cdp.close()

// One line per screen: the worst contrast, and any rule broken.
for (const [screen, widths] of Object.entries(audits)) {
  for (const [width, raw] of Object.entries(
    widths as Record<string, unknown>,
  )) {
    const a = raw as {
      overflow: boolean
      lowestContrast: { ratio: number; text: string } | null
      contrastFailures: unknown[]
      targetFailures: unknown[]
    }
    console.log(
      `${screen.padEnd(16)} ${width}px  lowest ${a.lowestContrast?.ratio ?? '-'}:1` +
        `  contrast fails ${a.contrastFailures.length}` +
        `  small targets ${a.targetFailures.length}` +
        (a.overflow ? '  HORIZONTAL SCROLL' : ''),
    )
  }
}
if (unexpected.length > 0) {
  console.log('Requests the fixtures did not cover:', [...new Set(unexpected)])
}
