// The two scales of the helm (AU and ly) share a single placement and
// dismissal policy. Cards are passive so the pointer never enters them.
export function helmCard(s, key, buttons, build, width, valid = () => true) {
  const box = document.createElement('aside')
  box.id = key
  box.hidden = true
  box.setAttribute('role', 'tooltip')
  document.body.append(box)
  let current = null,
    timer = 0
  function hide() {
    clearTimeout(timer)
    if (!current) return
    current.removeAttribute('aria-describedby')
    current = null
    box.hidden = true
    box.replaceChildren()
  }
  function available(b) {
    return (
      !!b &&
      !b.hidden &&
      b.getClientRects().length > 0 &&
      innerWidth >= 620 &&
      innerHeight >= 398 &&
      !s.skyMenu?.visible() &&
      document.getElementById('disconnected').hidden &&
      !document.querySelector('dialog[open]:not(.folded)') &&
      valid(b)
    )
  }
  function show(b) {
    if (!available(b) || !b.matches(':hover,:focus-visible')) return
    hide()
    current = b
    const rect = (id) => document.getElementById(id).getBoundingClientRect()
    const bounds = b.getBoundingClientRect()
    const left = rect('mission').right + 9
    const right =
      Math.min(
        innerWidth,
        ...['overview', 'services'].map((id) => {
          const r = rect(id)
          return r.width ? r.left : innerWidth
        }),
      ) - 9
    const fit = right - left >= Math.max(274, width - 64)
    box.style.width = (fit ? Math.min(width, right - left) : width) + 'px'
    box.hidden = false
    if (build(box, b) === false || !current) return hide()
    const x = fit
      ? Math.max(left, Math.min(bounds.left, right - box.offsetWidth))
      : Math.max(6, Math.min(Math.max(bounds.left, left), innerWidth - box.offsetWidth - 9))
    const locks = rect('locks')
    const y = Math.max(
      locks.width ? locks.bottom + 9 : 6,
      Math.min(bounds.bottom + (innerWidth >= 900 ? 29 : 7), innerHeight - box.offsetHeight - 8),
    )
    if (y + box.offsetHeight > innerHeight) return hide()
    box.style.left = x + 'px'
    box.style.top = y + 'px'
    b.setAttribute('aria-describedby', box.id)
  }
  for (const b of buttons) {
    b.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return
      clearTimeout(timer)
      timer = setTimeout(() => show(b), 220)
    })
    b.addEventListener('focus', () => {
      if (b.matches(':focus-visible')) show(b)
    })
    b.addEventListener('blur', hide)
    b.addEventListener('pointerleave', hide)
  }
  window.addEventListener('resize', hide)
  window.addEventListener('blur', hide)
  document.addEventListener('pointerdown', hide, true)
  document.addEventListener('keydown', hide, true)
  return {
    box,
    hide,
    active() {
      if (!current) return false
      if (available(current)) return true
      hide()
      return false
    },
  }
}
