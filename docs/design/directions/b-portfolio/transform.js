// Preview only: wraps the last word of each step heading in <em>, the
// markup direction B would add in the components. Watches for new headings
// as screens change.
;(() => {
  function accent(root) {
    for (const heading of root.querySelectorAll('.step-heading')) {
      if (heading.querySelector('em') || heading.childNodes.length !== 1) {
        continue
      }
      const text = heading.textContent
      const cut = text.trimEnd().lastIndexOf(' ')
      if (cut === -1) continue
      const em = document.createElement('em')
      em.textContent = text.slice(cut + 1)
      heading.textContent = text.slice(0, cut + 1)
      heading.append(em)
    }
  }
  new MutationObserver(() => accent(document)).observe(document, {
    childList: true,
    subtree: true,
  })
})()
