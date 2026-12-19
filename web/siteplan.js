// An archived plan uses the chart's static installation metadata only.
// A separate local view owns actor IDs and all live targeting operations.
import { installation } from './installation.js'
import { leg, separation, bearingName, distanceDuring } from './astrometry.js'
import { diagramScale, outline } from './outlines.js'
import { approach, graticule } from './nearplot.js'
import { label, line, disc, reticle, gold, frost } from './skycontrol.js'

export function sitePlan(element, star, runtime) {
  const badge = element.querySelector('.site-info')
  const title = badge.querySelector('b'),
    range = badge.querySelector('span')
  let current = -1
  const profile = (way) => ({ x: 0, y: 0, e: installation(star, way, runtime.catalog) })
  function fit(way, w, h) {
    return diagramScale(profile(way), star.id, way, runtime.catalog, w, h)
  }
  function clear() {
    current = -1
    badge.hidden = true
    delete element.dataset.plan
    delete badge.dataset.asset
  }
  function draw(c, { x, y, w, h, k, way, here, anchor, trip, ready }) {
    current = way
    const p = { ...profile(way), u: x, v: y, hub: true }
    const from = anchor >= 0 ? anchor : Math.max(here, 0)
    const name = bearingName(runtime, way, star.id)
    const span = anchor < 0 && trip ? distanceDuring(trip, way) : leg(star.id, from, way).au
    const fromLabel =
      anchor >= 0 ? '距测距起点' : trip ? '距本舰' : here < 0 ? '距中心港' : '距当前航点'
    const distance =
      span > 0
        ? fromLabel + ' ' + separation(span)
        : anchor >= 0
          ? '测距起点'
          : here < 0
            ? '星系中心港'
            : '当前位置'
    if (title.textContent !== name) title.textContent = name
    if (range.textContent !== distance) range.textContent = distance
    if (element.dataset.plan !== String(way)) element.dataset.plan = String(way)
    badge.hidden = false
    c.save()
    c.fillStyle = '#050d19ae'
    c.fillRect(0, 0, w, h)
    graticule(c, w, h, x, y, k)
    approach(c, w, h, x, y, k, p.e.kind, 0, (p.e.rimM||0)/1000)
    const plate = outline(c, p, star.id, way, runtime.catalog, k, w, h, null, ready)
    if (plate) badge.dataset.asset = plate.key
    else delete badge.dataset.asset
    disc(c, x, y, 5, '#011520')
    disc(c, x, y, 2.8, gold)
    reticle(c, x, y, 13, gold, 0.05)
    const field = p.e.kind === 'station' ? '停靠信标' : p.e.kind === 'gate' ? '通行点' : '定位信标'
    if (x > 5 && y > 55 && x < w - 15 && y < h - 62) {
      const dir = x > w - 155 ? -1 : 1
      const dy = y > h - 113 ? -1 : 1
      line(c, x + dir * 12, y + dy * 12, x + dir * 31, y + dy * 31, gold + '9f', 1)
      line(c, x + dir * 31, y + dy * 31, x + dir * 42, y + dy * 31, gold + '9f', 1)
      label(c, field, x + dir * 47, y + dy * 31, gold, 11.5, 500, dir === 1 ? 'left' : 'right')
    }
    if (w >= 550 && h > 340) {
      const a = star.ways[way]
      const bearing = Math.atan2(-a[1], -a[0])
      const u = w - 48,
        v = h - 54
      disc(c, u, v, 20, '#acdaff38', 1)
      line(c, u, v, u + Math.cos(bearing) * 15, v + Math.sin(bearing) * 15, frost, 1.1)
      disc(c, u + Math.cos(bearing) * 15, v + Math.sin(bearing) * 15, 2.3, frost)
      label(c, '主星', u, v - 30, frost, 10, 500, 'center')
    }
    c.restore()
  }
  return { fit, draw, clear, way: () => current }
}
