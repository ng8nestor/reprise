// Splits a heading into the words set in the sans and the last word, which
// is set in the italic serif (DESIGN.md: "Today's *review*"). A one-word
// heading has no accent: an all-italic heading would lose the contrast.
export function splitAccent(text: string): { lead: string; last: string } {
  const trimmed = text.trimEnd()
  const cut = trimmed.lastIndexOf(' ')
  if (cut === -1) return { lead: trimmed, last: '' }
  return { lead: trimmed.slice(0, cut + 1), last: trimmed.slice(cut + 1) }
}
