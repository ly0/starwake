import { ledger } from './course.js'
import { leg, orbitOf, separation, manifest } from './astrometry.js'
import { courser } from './courser.js'

export function flightRecorder(s, panel, toast) {
  const history = ledger()
  let view = null
  function clear() {
    history.reset()
    view?.close()
  }
  function arrive(sector) {
    if (sector.id !== s.scene.sector.id) {
      history.reset()
      view?.stop()
      return
    }
    const r = history.land(sector.id, orbitOf(s), sector.orbit || 0)
    if (!r) return
    view?.finish(r)
    return { ...r, range: separation(leg(r.id, r.from, r.to, r.hull, r.inbound).au) }
  }
  function observe(info) {
    history.update(info, s.self.class)
    view?.observe(info)
  }
  function show(record, live, backToDrive) {
    if (!record) return toast('还没有完成的折航。可在总览中右键远方航点，选「航程观测」。', false)
    if (view || !s.self || s.scope.active() || document.querySelector('dialog[open]:not(.folded)'))
      return
    s.finder?.close()
    view = courser(
      s,
      panel,
      record,
      live,
      () => {
        view = null
      },
      backToDrive,
    )
    if (!view) toast('航程过短，无法显示星际航迹', false)
  }
  function open() {
    const m = manifest(s)
    if (m)
      return show(
        {
          id: m.a.id,
          from: m.from,
          to: m.to,
          hull: s.self.class || 0,
          rangeKm: m.rangeKm,
          pace: m.pace,
          group: m.group,
          lane: m.lane,
          fix: m.fix,
          inbound: m.inbound,
        },
        m,
      )
    show(history.last())
  }
  function preview(id, from, to, backToDrive) {
    if (from !== to) show({ id, from, to, hull: s.self.class || 0 }, null, backToDrive)
  }
  return {
    clear,
    observe,
    arrive,
    preview,
    open,
    replay: (k) => show(history.read(k)),
    active: () => !!view,
  }
}
