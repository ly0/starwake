import { maxArrivalKM } from './flightbounds.js'
import { fieldMark } from './minerals.js'
import { icon, escapeHTML as esc } from './icons.js'
import { wayAt, portList, stationName, gateDest, stars, bodyCode, surfaces } from './galaxy.js'
import { arrivalWay, arrivalName, arrivalType, inSpace, rangeLimit, stopAt } from './destination.js'
import { bearingName, separation } from './astrometry.js'

export function parseFinish(value) {
  if (!value) return null
  return /^o\d+$/.test(value) ? stopAt(Number(value.slice(1))) : Number(value)
}
export function terminalIcon(a, i) {
  return gateDest(a, i) != null
    ? 'gate'
    : wayAt(a, i)[5]
      ? 'station'
      : fieldMark(a, i)
        ? 'asteroid'
        : i < 5
          ? 'location'
          : 'planet'
}
export function landingList(a, value, catalog, local, leg, marks = []) {
  const ports = portList(a.id)
  const way = arrivalWay(value),
    space = inSpace(value)
  const selected = value?.fix ? 'p' + value.bookmark : space ? 'o' + way : String(value ?? '')
  const choice = (v, label) =>
    `<option value="${v}" ${String(v) === selected ? 'selected' : ''}>${esc(label)}</option>`
  const group = (name, options) =>
    options.length ? `<optgroup label="${name}">${options.join('')}</optgroup>` : ''
  const entries = [
    choice('', local ? '选择本地航点' : '抵达入境门后待机'),
    group(
      '个人航标 · 抵达后停船',
      marks.flatMap((q, i) =>
        q.id === a.id
          ? [choice('p' + i, q.name + ' · ' + bearingName({ catalog }, q.orbit || 0, a.id))]
          : [],
      ),
    ),
    group(
      '空间站 · 停靠',
      ports.map((i) => choice(i, stationName(a.id, i))),
    ),
    group(
      '星门 · 只到门前',
      a.gates.map((i) => choice('o' + i, arrivalName(a.id, stopAt(i), catalog))),
    ),
    group(
      '空间站 · 只到站外',
      ports.map((i) => choice('o' + i, arrivalName(a.id, stopAt(i), catalog))),
    ),
    group(
      '测绘航标',
      [1, 2, 3, 4].map((i) =>
        choice('o' + i, catalog?.orbits ? bearingName({ catalog }, i, a.id) : '测绘点 ' + i),
      ),
    ),
    group(
      '行星和卫星 · 巡天台',
      a.bodies.flatMap((_, n) => {
        const i = n + 5,
          w = wayAt(a, i)
        return w[5]
          ? []
          : [
              choice(
                'o' + i,
                bodyCode(w) +
                  ' ' +
                  surfaces[w[4]] +
                  (w[3] ? '卫星' : '行星') +
                  ' · ' +
                  (fieldMark(a, i)?.name || '巡天台'),
              ),
            ]
      }),
    ),
  ].join('')
  const base = `<label class="landing-select">${icon(way == null ? 'flag' : terminalIcon(a, way), 16)}<select aria-label="抵达后的目的地" title="抵达星系后，可停靠空间站或折航至指定门区、站外或观测点">${entries}</select></label>`
  if (!space || !leg?.stop) return base
  if (value.fix) {
    const detail = leg.time
      ? '折航 ' + separation(leg.au) + ' · ' + leg.time.toFixed(1) + ' s'
      : (local ? '本地机动 ' : '入境后飞行 ') + (leg.localKm || 0).toFixed(2) + ' km'
    const releasing = !local && !leg.time && leg.localKm > 0
    const note = releasing
      ? '进入星系后自动飞向航标，会结束离门保护。'
      : '按原坐标和高度进场，抵达后停船。'
    return (
      base +
      `<div class="terminal-leg" title="${note}"><button type="button" data-nav="inspect" data-id="${a.id}" aria-label="查看航标所在轨道">${icon('flag', 16)}<span><b>${esc(bearingName({ catalog }, way, a.id))}</b><small>${detail}</small></span></button></div>` +
      (releasing ? '<small class="pin-warning">入境后向航标移动，将结束离门保护</small>' : '')
    )
  }
  const min = rangeLimit(a.id, way)
  const direct = leg.origin === way
  const mark = gateDest(a, leg.origin)
  const source = local ? '当前位置' : mark != null ? stars[mark].name + '门' : '入境门'
  const gate = gateDest(a, way)
  const finish =
    gate != null
      ? stars[gate].name + '门'
      : wayAt(a, way)[5]
        ? arrivalType(a.id, value)
        : way >= 5
          ? fieldMark(a, way)?.addr || bodyCode(wayAt(a, way)) + ' 巡天台'
          : arrivalName(a.id, value, catalog)
  const desc = direct ? (local ? '已在目标航区' : '由目标门入境 · 12 km') : `${source} → ${finish}`
  const amount = direct ? '无需折航' : separation(leg.au) + ' · ' + leg.time.toFixed(1) + ' s'
  const tip = direct
    ? local
      ? '保持当前位置'
      : '接收门就是终点。保持静止可保留离门保护，无额外折航。'
    : `${source}到${arrivalName(a.id, value, catalog)}。到达后停船。`
  const stops =
    min && !direct ? Array.from({ length: maxArrivalKM + 1 - min }, (_, i) => i + min) : []
  const range = stops.length
    ? `<select class="terminal-km" aria-label="终点落距" title="折航到终点后距${min === 2 ? '星门' : '停靠信标'}的距离"><option value="0">标准落点</option>${stops.map((n) => `<option value="${n}" ${leg.rangeKm === n ? 'selected' : ''}>${n} km</option>`).join('')}</select>`
    : ''
  return (
    base +
    `<div class="terminal-leg" title="${esc(tip)}"><button type="button" data-nav="inspect" data-id="${a.id}" aria-label="查看终点轨道">${icon('orbit', 16)}<span><b>${esc(desc)}</b><small>${amount}</small></span></button>${range}</div>`
  )
}
