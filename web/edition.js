// A reconnected socket does not replace the code, meshes or textures in
// this tab. Check the same origin, then let the pilot choose a safe moment.
export function editionWatcher(state, notify) {
  const selector = 'meta[name="application-version"]'
  const current = document.querySelector(selector)?.content
  const settings = document.querySelector('.tools [data-page=settings]')
  let joined = false
  let last = -Infinity
  let hiddenAt = null
  let run = 0
  async function check(force = false) {
    if (!current || !settings || (!force && performance.now() - last < 30000)) return
    last = performance.now()
    const request = ++run
    try {
      const response = await fetch('/', {
        cache: 'no-store',
        signal: AbortSignal.timeout(5500),
      })
      if (!response.ok || response.redirected) return
      const text = await response.text()
      const found = text.match(/<meta\s+name="application-version"\s+content="(\d{1,6}\.\d{1,6}\.\d{1,6})"/i)
      if (!found || request !== run) return
      const next = found[1] === current ? '' : found[1]
      if (next === (state.nextEdition || '')) return
      state.nextEdition = next
      settings.classList.toggle('edition-ready', !!next)
      settings.title = next ? '星潮 ' + next + ' 可用，打开设置刷新' : '设置与操作指南'
      settings.setAttribute('aria-label', next ? settings.title : '设置')
      const button = document.querySelector('[data-do=refreshEdition]')
      if (button) {
        button.hidden = !next
        button.textContent = '刷新至 ' + next
      }
      if (next) notify('星潮 ' + next + ' 已就绪。可在设置中刷新页面，载入新模型与界面。', false)
    } catch {
      // A missed check must never interrupt entry, recovery or flight.
    }
  }
  settings?.addEventListener('click', () => check())
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = performance.now()
    else if (joined && hiddenAt !== null && performance.now() - hiddenAt >= 30000) check()
  })
  return () => {
    if (joined) check(true)
    joined = true
  }
}
