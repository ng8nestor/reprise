import { describe, expect, it } from 'vitest'
import { splitAccent } from './accent.ts'

describe('splitAccent', () => {
  it('puts the last word in the accent', () => {
    expect(splitAccent("Today's review")).toEqual({
      lead: "Today's ",
      last: 'review',
    })
  })

  it('keeps punctuation on the last word', () => {
    expect(splitAccent('Which book?')).toEqual({
      lead: 'Which ',
      last: 'book?',
    })
    expect(splitAccent('Reading your highlights…').last).toBe('highlights…')
  })

  it('leaves a one-word heading without an accent', () => {
    expect(splitAccent('Done')).toEqual({ lead: 'Done', last: '' })
  })

  it('ignores trailing spaces', () => {
    expect(splitAccent('Saved 3 highlights ')).toEqual({
      lead: 'Saved 3 ',
      last: 'highlights',
    })
  })
})
