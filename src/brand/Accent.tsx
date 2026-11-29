import { splitAccent } from './accent.ts'

// A heading's text with its last word in <em>, styled by .step-heading em.
export function Accent({ text }: { text: string }) {
  const { lead, last } = splitAccent(text)
  return (
    <>
      {lead}
      {last && <em>{last}</em>}
    </>
  )
}
