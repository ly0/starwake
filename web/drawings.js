import { codeOf, installed } from './coredata.js'
export {codeOf,installed,decode} from './coredata.js'
import { simulate, live } from './workshop.js'
import { own, has, items } from './ui.js'
import { busy } from './controls.js'
import { herePort } from './galaxy.js'

export function readyMade(s) {
  const h = s.catalog.hulls
  return [
    ['轻装快线', 0, 0, 17, 18, 3],
    ['近港调度', 0, 0, 17, 18],
    ['六秒追光', 0, 0, 19, 17, 20],
    ['巡回采集', 0, 0, 1, 2, 17],
    ['长途护航', 0, 0, 5, 17, 4],
    ['极昼信使', 1, 3, 3, 17, 18, 20],
    ['移动精炼', 2, 1, 1, 2, 15],
    ['远端支援', 6, 2, 13, 10, 9, 5, 17, 18],
  ].map(([name, hull, core, ...mods]) => {
    const slots = Array.from({ length: 6 }, (_, i) => mods[i] || 0)
    return { name, code: codeOf({ hull, core, slots }), hull, slots, core, type: h[hull] }
  })
}

// Reuse the shipyard's stat resolver. Every comparison uses the current
// character's own level and skills, regardless of who supplied the code.
export function quote(s, plan) {
  const { hull, slots, core } = plan,
    m = s.self,
    c = s.brief.career
  const spec = simulate(s, hull, slots, core),
    baseline = live(s),
    code = codeOf(plan)
  const current = codeOf(installed(s)),
    destination = codeOf(installed(s, hull))
  const needed = [],
    locked = [],
    names = []
  let unlock = 0,
    total = 0
  for (const id of slots) {
    if (has(c, id)) continue
    const part = s.catalog.modules[id]
    if (!part.cost || busy(s, 'module', id)) {
      locked.push(id)
      continue
    }
    needed.push(id)
    names.push(part.name)
    total += part.cost
    unlock |= 1 << id
  }
  const over = Math.max(0, spec.draw - spec.power),
    shortage = Math.max(0, items(m) - spec.hold)
  const blocked = !s.features?.designs
    ? '当前主机仅支持模拟'
    : !m.docked
      ? '停靠后可换装'
      : current === code
        ? '已是当前配置'
        : !own(c, hull)
          ? '尚未取得舰船'
          : !(m.blueprints & (1 << core))
            ? '尚未取得阵列'
            : locked.length
              ? '需先制造并取货'
              : over
                ? '功率超出 ' + over + ' MW'
                : shortage
                  ? '货舱缺 ' + shortage + ' m³'
                  : m.credits < total
                    ? '授权余额不足'
                    : ''
  return {
    spec,
    baseline,
    code,
    current,
    destination,
    plan,
    over,
    shortage,
    needed,
    names,
    locked,
    total,
    blocked,
    packet: {
      op: 'refit',
      target: code,
      price: total,
      origin: m.docked ? herePort(s) + 1 : 0,
      refit: { current, destination, unlock },
    },
  }
}

// Choosing an occupied device swaps the sockets. A movable component
// always appears at most once, even after exchanging two filled positions.
export function insert(plan, index, id) {
  const slots = [...plan.slots],
    old = id ? slots.indexOf(id) : -1
  if (old !== -1) slots[old] = slots[index]
  slots[index] = id
  return { ...plan, slots }
}
