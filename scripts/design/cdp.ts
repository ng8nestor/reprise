// A minimal Chrome DevTools Protocol client with no dependencies: Node's
// global WebSocket and fetch. Enough to drive one headless tab for the
// design screenshots (scripts/design/screenshots.ts).

import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

type Params = Record<string, unknown>
type Handler = (params: Params) => void

export interface Cdp {
  // The result's shape depends on the method; callers say what they expect.
  send<T = Params>(method: string, params?: Params): Promise<T>
  on(method: string, handler: Handler): void
  close(): void
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

interface Target {
  type: string
  webSocketDebuggerUrl: string
}

async function pageSocketUrl(port: number): Promise<string> {
  for (let i = 0; i < 50; i++) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json`)
      const targets = (await response.json()) as Target[]
      const page = targets.find((t) => t.type === 'page')
      if (page) return page.webSocketDebuggerUrl
    } catch {
      // Chrome isn't listening yet.
    }
    await sleep(200)
  }
  throw new Error('Chrome did not start')
}

export async function launchChrome(
  extraArgs: readonly string[] = [],
): Promise<Cdp> {
  const port = 9300 + Math.floor(Math.random() * 500)
  const chrome: ChildProcess = spawn(
    process.env.CHROME_PATH ??
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      // A fresh, throwaway profile every run.
      `--user-data-dir=${mkdtempSync(join(tmpdir(), 'cdp-'))}`,
      '--hide-scrollbars',
      '--no-first-run',
      ...extraArgs,
      'about:blank',
    ],
  )

  const ws = new WebSocket(await pageSocketUrl(port))
  await new Promise((resolve) =>
    ws.addEventListener('open', resolve, { once: true }),
  )

  let nextId = 0
  const pending = new Map<
    number,
    { resolve: (value: Params) => void; reject: (error: Error) => void }
  >()
  const handlers = new Map<string, Handler[]>()

  ws.addEventListener('message', (event) => {
    const message = JSON.parse(String(event.data)) as {
      id?: number
      method?: string
      params?: Params
      result?: Params
      error?: { message: string }
    }
    if (message.id !== undefined) {
      const call = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) call?.reject(new Error(message.error.message))
      else call?.resolve(message.result ?? {})
    } else if (message.method) {
      for (const handler of handlers.get(message.method) ?? []) {
        handler(message.params ?? {})
      }
    }
  })

  return {
    send<T>(method: string, params: Params = {}) {
      return new Promise<T>((resolve, reject) => {
        const id = ++nextId
        pending.set(id, {
          resolve: (value) => resolve(value as T),
          reject,
        })
        ws.send(JSON.stringify({ id, method, params }))
      })
    },
    on(method, handler) {
      handlers.set(method, [...(handlers.get(method) ?? []), handler])
    },
    close() {
      ws.close()
      chrome.kill()
    },
  }
}
