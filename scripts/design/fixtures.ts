// Demo data for the design screenshots. The screenshot script answers the
// app's Supabase and /api/extract requests with these, so screenshots need
// no account, no network, and no model call, and look the same before and
// after a change.
//
// The quotes are from public-domain books (Thoreau, Darwin, Franklin), so
// the screenshots can be published. Page numbers are illustrative.

import type { Code, Color, SymbolName } from '../../shared/vocabulary.ts'

interface Book {
  id: string
  title: string
  author: string
  kind: 'nonfiction' | 'biography'
}

export const BOOKS: Book[] = [
  {
    id: '00000000-0000-4000-8000-00000000b001',
    title: 'Walden',
    author: 'Henry David Thoreau',
    kind: 'nonfiction',
  },
  {
    id: '00000000-0000-4000-8000-00000000b002',
    title: 'The Autobiography of Benjamin Franklin',
    author: 'Benjamin Franklin',
    kind: 'biography',
  },
  {
    id: '00000000-0000-4000-8000-00000000b003',
    title: 'On the Origin of Species',
    author: 'Charles Darwin',
    kind: 'nonfiction',
  },
]

const [walden, franklin, darwin] = BOOKS as [Book, Book, Book]

interface Saved {
  text: string
  color: Color
  codes: Code[]
  symbols: SymbolName[]
  box: number
  book: Book
  page: number
}

// Newest first, as Browse lists them.
const SAVED: Saved[] = [
  {
    text: 'I went to the woods because I wished to live deliberately, to front only the essential facts of life',
    color: 'yellow',
    codes: ['anec'],
    symbols: [],
    box: 1,
    book: walden,
    page: 90,
  },
  {
    text: 'Our life is frittered away by detail.',
    color: 'pink',
    codes: [],
    symbols: ['surprise'],
    box: 2,
    book: walden,
    page: 91,
  },
  {
    text: "I conceiv'd the bold and arduous project of arriving at moral perfection.",
    color: 'pink',
    codes: ['L'],
    symbols: ['try'],
    box: 1,
    book: franklin,
    page: 79,
  },
  {
    text: 'the most acceptable service of God was the doing good to man',
    color: 'pink',
    codes: [],
    symbols: [],
    box: 3,
    book: franklin,
    page: 104,
  },
  {
    text: 'There is grandeur in this view of life',
    color: 'pink',
    codes: ['M'],
    symbols: ['connects'],
    box: 2,
    book: darwin,
    page: 490,
  },
  {
    text: 'I have called this principle, by which each slight variation, if useful, is preserved, by the term of Natural Selection.',
    color: 'yellow',
    codes: ['Obs'],
    symbols: [],
    box: 1,
    book: darwin,
    page: 61,
  },
  {
    text: 'The mass of men lead lives of quiet desperation.',
    color: 'pink',
    codes: [],
    symbols: ['doubt'],
    box: 4,
    book: walden,
    page: 8,
  },
]

function row(saved: Saved, index: number, withBox: boolean) {
  return {
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    text: saved.text,
    color: saved.color,
    codes: saved.codes,
    symbols: saved.symbols,
    ...(withBox ? { box: saved.box } : {}),
    page: {
      page_number: saved.page,
      book: { title: saved.book.title, kind: saved.book.kind },
    },
  }
}

// GET /rest/v1/highlights as Browse selects it.
export const BROWSE_ROWS = SAVED.map((saved, i) => row(saved, i, false))

// GET /rest/v1/highlights as today's review selects it (with box).
export const REVIEW_ROWS = [2, 4, 0, 5].map((i) => {
  const saved = SAVED[i]
  if (!saved) throw new Error(`no saved highlight ${i}`)
  return row(saved, i, true)
})

// GET /rest/v1/books
export const BOOK_ROWS = BOOKS.map(({ id, title, author, kind }) => ({
  id,
  title,
  author,
  kind,
}))

// The page "photographed" during capture: its text, with the highlighted
// runs marked, so the photo and the extraction below agree.
export const CAPTURE_BOOK = walden
export const CAPTURE_PAGE = 90

export const PAGE_PARAGRAPHS: ReadonlyArray<
  ReadonlyArray<string | { mark: Color; text: string }>
> = [
  [
    {
      mark: 'yellow',
      text: 'I went to the woods because I wished to live deliberately, to front only the essential facts of life',
    },
    ', and see if I could not learn what it had to teach, and not, when I came to die, discover that I had not lived. I did not wish to live what was not life, living is so dear; nor did I wish to practise resignation, unless it was quite necessary. ',
    {
      mark: 'pink',
      text: 'I wanted to live deep and suck out all the marrow of life',
    },
    ', to live so sturdily and Spartan-like as to put to rout all that was not life, to cut a broad swath and shave close, to drive life into a corner, and reduce it to its lowest terms.',
  ],
  [
    'Still we live meanly, like ants; though the fable tells us that we were long ago changed into men; like pygmies we fight with cranes; it is error upon error, and clout upon clout, and our best virtue has for its occasion a superfluous and evitable wretchedness. ',
    { mark: 'pink', text: 'Our life is frittered away by detail.' },
    ' An honest man has hardly need to count more than his ten fingers, or in extreme cases he may add his ten toes, and lump the rest. Simplicity, simplicity, simplicity!',
  ],
]

// POST /api/extract for that page.
export const EXTRACTION = {
  highlights: [
    {
      position: 1,
      color: 'yellow',
      text: 'I went to the woods because I wished to live deliberately, to front only the essential facts of life',
      codes: ['anec'],
      symbols: [],
    },
    {
      position: 2,
      color: 'pink',
      text: 'I wanted to live deep and suck out all the marrow of life',
      codes: [],
      symbols: ['try'],
    },
    {
      position: 3,
      color: 'pink',
      text: 'Our life is frittered away by detail.',
      codes: [],
      symbols: ['surprise'],
    },
  ],
  warnings: ['A pen mark next to highlight 2 was faint; read as ✓.'],
  raw: '{}',
  promptVersion: 'extract-v3',
  model: 'claude-sonnet-5-5',
}

// A signed-in session for supabase-js to find in localStorage. Never sent
// anywhere real: the script answers every Supabase request itself.
export function demoSession(nowSeconds: number) {
  const base64url = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  const userId = '00000000-0000-4000-8000-0000000000aa'
  const expiresAt = nowSeconds + 24 * 60 * 60
  const accessToken = [
    base64url({ alg: 'HS256', typ: 'JWT' }),
    base64url({ sub: userId, role: 'authenticated', exp: expiresAt }),
    'demo-signature',
  ].join('.')
  return {
    access_token: accessToken,
    token_type: 'bearer',
    expires_in: 24 * 60 * 60,
    expires_at: expiresAt,
    refresh_token: 'demo-refresh-token',
    user: {
      id: userId,
      aud: 'authenticated',
      role: 'authenticated',
      email: 'reader@example.com',
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-10-06T00:00:00Z',
    },
  }
}
