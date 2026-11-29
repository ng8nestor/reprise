// Runs inside the page (Runtime.evaluate) from scripts/design/screenshots.ts.
// Plain JS on purpose: it needs DOM types, and the scripts are type-checked
// for Node. Returns a JSON string with the DESIGN.md rules measured on the
// screen as rendered, not on the tokens:
//
// - contrast: every visible text node (and empty-field placeholder) against
//   the background actually behind it, 4.5:1 (3:1 for large text);
// - targets: every control at least 48px tall and wide (--tap-min);
// - overflow: no horizontal scroll.
;(() => {
  const MIN_TARGET = 48

  function parseColor(value) {
    const match = /rgba?\(([^)]+)\)/.exec(value)
    if (!match) return null
    const [r, g, b, a] = match[1]
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number)
    return { r, g, b, a: Number.isNaN(a) || a === undefined ? 1 : a }
  }

  // Paints `top` over `bottom` (both {r,g,b,a}, bottom opaque).
  function over(top, bottom) {
    const a = top.a
    return {
      r: top.r * a + bottom.r * (1 - a),
      g: top.g * a + bottom.g * (1 - a),
      b: top.b * a + bottom.b * (1 - a),
      a: 1,
    }
  }

  function luminance({ r, g, b }) {
    const lin = (c) => {
      const s = c / 255
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
  }

  function ratio(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }

  // The colour behind an element: the nearest backgrounds up the tree,
  // composited, including a flat linear-gradient (the highlighter tint).
  function backgroundOf(element) {
    const layers = []
    for (let el = element; el; el = el.parentElement) {
      const style = getComputedStyle(el)
      const image = style.backgroundImage
      if (image.startsWith('linear-gradient')) {
        const tint = parseColor(image)
        if (tint) {
          layers.push(tint)
          if (tint.a === 1) break
        }
      }
      const color = parseColor(style.backgroundColor)
      if (color && color.a > 0) {
        layers.push(color)
        if (color.a === 1) break
      }
    }
    let result = { r: 255, g: 255, b: 255, a: 1 }
    for (const layer of layers.reverse()) result = over(layer, result)
    return result
  }

  function visible(element) {
    for (let el = element; el; el = el.parentElement) {
      const style = getComputedStyle(el)
      if (style.display === 'none' || style.visibility === 'hidden') {
        return false
      }
      // .visually-hidden: read by screen readers, not seen.
      if (style.clipPath === 'inset(50%)') return false
    }
    const rect = element.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0
  }

  function isLarge(style) {
    const size = parseFloat(style.fontSize)
    return size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700)
  }

  const contrast = []
  function check(element, text, color) {
    const style = getComputedStyle(element)
    const background = backgroundOf(element)
    const fg = parseColor(color)
    if (!fg) return
    const value = ratio(over(fg, background), background)
    const min = isLarge(style) ? 3 : 4.5
    contrast.push({ text: text.slice(0, 40), ratio: +value.toFixed(2), min })
  }

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent.trim()
    const parent = node.parentElement
    if (!text || !parent || !visible(parent)) continue
    check(parent, text, getComputedStyle(parent).color)
  }
  for (const field of document.querySelectorAll(
    'input[placeholder], textarea[placeholder]',
  )) {
    if (field.value === '' && visible(field)) {
      check(
        field,
        `placeholder: ${field.placeholder}`,
        getComputedStyle(field, '::placeholder').color,
      )
    }
  }

  // A radio or checkbox hidden behind a chip is tapped through its label.
  const controls = [
    ...document.querySelectorAll(
      'button, a[href], select, summary, textarea, input:not([type="hidden"])',
    ),
  ].map((el) =>
    el.matches('input') && !visible(el) ? (el.closest('label') ?? el) : el,
  )
  const targets = []
  for (const el of new Set(controls)) {
    if (!visible(el)) continue
    const rect = el.getBoundingClientRect()
    if (rect.height < MIN_TARGET || rect.width < MIN_TARGET) {
      targets.push({
        control: (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName)
          .trim()
          .slice(0, 40),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      })
    }
  }

  const failures = contrast.filter((c) => c.ratio < c.min)
  return JSON.stringify({
    width: innerWidth,
    overflow: document.documentElement.scrollWidth > innerWidth,
    textChecked: contrast.length,
    lowestContrast: contrast.reduce(
      (low, c) => (low && low.ratio <= c.ratio ? low : c),
      null,
    ),
    contrastFailures: failures,
    targetFailures: targets,
  })
})()
