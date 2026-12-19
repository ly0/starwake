// The private career, order book and directory update independently of
// the public 5 Hz flight snapshot. Coalesce bursts without losing the
// final revision. An explicit action always schedules a fresh reply.
import { herePort } from './galaxy.js'
export function datalink(s, send, redraw) {
  const pending = new Map(),
    last = new Map()
  let next = 0,
    delta = 0,
    connected = false,
    timer
  s.now = () => Math.floor(Date.now() / 1000 + delta)
  function flush() {
    clearTimeout(timer)
    if (!connected || !pending.size) return
    const wait = next - performance.now()
    if (wait > 0) {
      timer = setTimeout(flush, Math.ceil(wait))
      return
    }
    const [mode, params] = pending.entries().next().value
    pending.delete(mode)
    if (send('brief', { ...params, mode })) {
      next = performance.now() + 139
      last.set(mode, performance.now())
      if (pending.size) flush()
    }
  }
  function request(mode = '', params = {}) {
    if (!connected) return
    pending.set(mode, params)
    flush()
  }
  s.request = request
  function idle(mode, ms) {
    return performance.now() - (last.get(mode) ?? -Infinity) > ms
  }
  function receive(m) {
    if (m.time) delta = m.time - Date.now() / 1000
    // The corporate bulletin and the pilot's navigation list travel on
    // separate channels. Refresh berth labels for other online members too.
    if (m.type === 'social' && s.brief) {
      const office = (v) => v?.guild?.members?.[s.id] || 0
      const changed = office(m) !== office(s.social) || m.guild?.id !== s.social?.guild?.id
      if (changed || m.premises?.some((x) => {
        if (!(x.size || x.xl) || x.realm !== s.scene?.sector?.id) return false
        const site = s.brief.citadels?.find((q) => q.id === x.id)
        return site ? site.name !== x.name || Boolean(site.restricted) === x.allowed : x.allowed
      })) request()
    }
    s[m.type] = m
    redraw(m.type)
  }
  function sync() {
    if (!connected || !s.scene || !s.self) return
    const revision = s.self.rev || 0,
      b = s.brief
    if (
      idle('', 450) &&
      (!b ||
        b.sector !== s.scene.sector.id ||
        (b.offers?.[0]?.ports && b.offers[0].ports.from !== herePort(s)) ||
        revision !== b.rev ||
        b.facilities?.some((until) => until > 0 && until <= s.now()) ||
        Math.floor(s.now() / 1200) !== Math.floor(b.time / 1200))
    )
      request()
    if ((s.self.manifest || 0) !== (s.freight?.active?.id || 0) && idle('freight', 1300))
      request('freight', { value: herePort(s) })
    if (idle('social', 750) && (s.self.comms || 0) !== (s.social?.rev || 0))
      request('social', { ...s.socialParams, note: s.search || '' })
  }
  function connect(on) {
    connected = on
    clearTimeout(timer)
    pending.clear()
    last.clear()
    if (on) {
      s.regatta = s.freight = s.planet = s.inspect = null
      s.social = s.parcel = s.press = s.parts = s.exchange = s.atlas = s.brief = null
      request()
      request('social')
    }
  }
  return { sync, receive, connect }
}
