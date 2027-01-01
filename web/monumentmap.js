import { placard, tagHit } from './factorymark.js'
import { rangeBearing } from './geodesy.js'
import { plotName, districtOf, monumentState, gateAt } from './monumentnames.js'
import { padCode } from './landingnames.js'

export const traverseMenu = `<div class="da-visit" hidden>
<select aria-label="巨构航点"></select>
<button data-air="locateGate" title="在地图上查看巨构和入口">定位</button>
<button data-air="markGate" title="将入口设为导航目标，按 R 引导飞行">标记入口</button>
<button data-air="visit" class="da-accent">穿越</button></div>`

// A selection only pans the map. Mark the surveyed approach, never the centre
// of the works. It remains possible to explore without accepting a tour.
export function monumentAtlas(menu, chart, locate, pointAt) {
  const list = menu.querySelector('select'),
    visit = menu.querySelector('[data-air=visit]'),
    mark = menu.querySelector('[data-air=markGate]')
  let plans
  const spots = []
  const chosen = () => plans?.find((m) => m.index === Number(list.value))
  const description = (m) => plotName(m) + '　' + m.name + ' · ' + monumentState(m)
  function focus(m) {
    if (!m) return
    list.value = m.index
    list.title = description(m)
    visit.title = '从轨道、入口或 ' + padCode(districtOf(m)) + ' 上空悬停处开始穿越'
    locate(m.at)
  }
  list.onchange = () => focus(chosen())
  return {
    get vista() {
      return chosen()?.index
    },
    update(s) {
      if (plans !== chart.monuments) {
        const saved = Number(list.value)
        plans = chart.monuments
        menu.hidden = !plans?.length
        list.replaceChildren()
        if (!menu.hidden) {
          const distance = (m) => rangeBearing(s.at, m.at, chart.radius).range
          const nearest = [...plans].sort((a, b) => distance(a) - distance(b))[0]
          const target =
            plans.find((m) => m.index === (saved || s.vista)) || gateAt(chart, s.mark) || nearest
          for (const m of plans) list.add(new Option(description(m), m.index))
          list.value = target.index
          list.title = description(target)
          visit.title = '从轨道、入口或 ' + padCode(districtOf(target)) + ' 上空悬停处开始穿越'
        }
      }
      if (!menu.hidden) {
        mark.disabled = !!s.legs
        visit.disabled = !!(
          s.legs ||
          s.auto ||
          s.recall ||
          s.reading ||
          !['air', 'ground', 'orbit'].includes(s.phase)
        )
      }
    },
    command(key) {
      const m = chosen()
      if (!m) return
      if (key === 'locateGate') focus(m)
      if (key === 'markGate' && !mark.disabled) {
        focus(m)
        pointAt(m.entry.at)
      }
    },
    draw(g, w, h, place, mode, reserved, top, bottom) {
      spots.length = 0
      if (mode !== 'local' || !plans?.length) return
      const selection = chosen()
      for (const m of plans) {
        const p = place(m.at),
          entry = place(m.entry.at)
        if (!p) continue
        const [x, y] = p,
          [a, b] = entry || [],
          active = m === selection
        const color = m.stage === 3 ? '#7df1ce' : '#ffd189'
        if (active && entry && ((x >= 0 && x < w && y >= 0 && y < h) || (a >= 0 && a < w && b >= 0 && b < h))) {
          g.save()
          g.strokeStyle = color
          g.lineWidth = 1.6
          g.setLineDash([7, 5])
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(a, b)
          g.stroke()
          g.setLineDash([])
          g.translate(a, b)
          g.rotate(Math.atan2(y - b, x - a))
          g.beginPath()
          g.moveTo(8, 0)
          g.lineTo(-5, -5)
          g.lineTo(-2, 0)
          g.lineTo(-5, 5)
          g.closePath()
          g.fillStyle = '#0a1825'
          g.fill()
          g.stroke()
          g.restore()
        }
        if (x < 0 || x > w || y < 0 || y > h) continue
        g.save()
        g.fillStyle = '#041625'
        g.strokeStyle = color
        g.lineWidth = active ? 2.5 : 1.4
        g.beginPath()
        g.arc(x, y, 7, 0, 2 * Math.PI)
        g.fill()
        g.stroke()
        g.fillStyle = color
        g.fillRect(x - 2.5, y - 2.5, 5, 5)
        g.restore()
        const box = placard(g, w, h, p, 0, monumentState(m), reserved, top, bottom, {
          kind: 'lift',
          name: m.name,
        })
        spots.push({ x, y, m, box })
      }
    },
    tap(x, y) {
      const spot = spots.find((p) => tagHit(p.box, x, y) || Math.hypot(x - p.x, y - p.y) < 12)
      if (!spot || !chart.monuments?.includes(spot.m)) return false
      focus(spot.m)
      return true
    },
  }
}
