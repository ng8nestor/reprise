// Side-by-side image of screenshot sets, one row per screen, for the
// README and the directions doc. Uses the same headless Chrome as the
// screenshots (scripts/design/cdp.ts); no image tooling needed.
//
//   node scripts/design/compare.ts docs/design/before-after.png \
//     "Before (v1)=docs/design/before" "After (v2)=docs/design/after"
//
// Env: SCREENS (default "02-home,03-daily-review,08-capture-review,04-browse").

import { rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { launchChrome } from './cdp.ts'

const [outFile, ...columnArgs] = process.argv.slice(2)
if (!outFile || columnArgs.length === 0) {
  throw new Error('usage: compare.ts <out.png> "Label=dir" ["Label=dir" ...]')
}
const columns = columnArgs.map((arg) => {
  const [label, dir] = arg.split('=')
  if (!label || !dir) throw new Error(`expected "Label=dir", got ${arg}`)
  return { label, dir: resolve(dir) }
})
const screens = (
  process.env.SCREENS ?? '02-home,03-daily-review,08-capture-review,04-browse'
).split(',')

const SHOT_WIDTH = 390
const GAP = 28
const LABEL = 150
const width = 80 + LABEL + columns.length * (SHOT_WIDTH + GAP)

const escape = (s: string) =>
  s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
const grid = `grid-template-columns:${LABEL}px repeat(${columns.length},${SHOT_WIDTH}px)`
const html = `<!doctype html><meta charset="utf-8"><style>
  body{margin:0;padding:40px;background:#e9eaec;font:600 26px system-ui,sans-serif;color:#111}
  .row,.head{display:grid;${grid};gap:${GAP}px;align-items:start;margin-bottom:${GAP}px}
  img{width:${SHOT_WIDTH}px;border-radius:18px;box-shadow:0 2px 12px rgb(0 0 0/.15)}
  .label{writing-mode:vertical-rl;transform:rotate(180deg);justify-self:end;color:#444;font-size:24px}
</style>
<div class="head"><span></span>${columns.map((c) => `<span>${escape(c.label)}</span>`).join('')}</div>
${screens
  .map(
    (screen) =>
      `<div class="row"><span class="label">${escape(screen.replace(/^\d+-/, ''))}</span>${columns
        .map(
          (c) => `<img src="${pathToFileURL(`${c.dir}/${screen}.png`).href}">`,
        )
        .join('')}</div>`,
  )
  .join('\n')}`

const cdp = await launchChrome(['--allow-file-access-from-files'])
await cdp.send('Page.enable')
await cdp.send('Emulation.setDeviceMetricsOverride', {
  width,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
})
const page = resolve(outFile.replace(/\.png$/, '.html'))
writeFileSync(page, html)
const loaded = new Promise<void>((done) =>
  cdp.on('Page.loadEventFired', () => done()),
)
await cdp.send('Page.navigate', { url: pathToFileURL(page).href })
await loaded
const { data } = await cdp.send<{ data: string }>('Page.captureScreenshot', {
  format: 'png',
  captureBeyondViewport: true,
})
writeFileSync(outFile, data, 'base64')
// The HTML was only the layout; the PNG is the artifact.
rmSync(page)
cdp.close()
console.log(`wrote ${outFile}`)
