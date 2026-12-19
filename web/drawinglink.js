// A drawing shared in local, fleet or guild chat can only open a preview.
// Treat all other text (including malformed numbers) as ordinary chat.
import { escapeHTML as esc } from './icons.js'
import {unpack,idOf} from './fitdata.js'
import { decode, codeOf } from './drawings.js'
import { simulate, foundation } from './workshop.js'
import { workshopStats } from './fitphysics.js'
import { thresholdTime } from './propulsion.js'

export function chatText(s, text) {
  if (!s.catalog || !text || !/sw[12]-/i.test(text)) return esc(text)
  let out = '',
    last = 0
  for (const match of text.matchAll(
    /(?:^|[^a-z0-9_-])(SW1-[0-9A-Z]{2}-[0-9A-Z]{6}-[0-9A-Z]{2}|SW2-[a-z0-9_-]{44})(?![a-z0-9_-])/gi,
  )) {
    const v2=match[1].startsWith('SW2-')
    const p = v2 ? unpack(s,match[1]):decode(s, match[1])
    if (!p) continue
    const code=v2?match[1]:codeOf(p)
    const end = match.index + match[0].length
    const names = p.slots
      .filter(Boolean)
      .map((i) => v2?s.catalog.hardware[idOf(i)].name:s.catalog.modules[i].name)
      .join('、')
    out += esc(text.slice(last, end - code.length))
    out += `<button type="button" class="bf-link" data-drawing="${code}" title="点击试装 · ${esc(names || '空载')}"><span>${esc(s.catalog.hulls[p.hull].name)} · 试装</span> ${code}</button>`
    last = end
  }
  return out + esc(text.slice(last))
}

export function drawingCard(s, d) {
  const drawing=unpack(s,d.code)
  const plan = drawing || decode(s, d.code)
  if (!plan) return null
  const { hull, core, slots } = plan
  const spec = drawing?workshopStats(s,drawing):simulate(s,hull,slots,core)
  const list = slots.filter(Boolean).map((i) => drawing?s.catalog.hardware[idOf(i)].name:s.catalog.modules[i].name)
  return {
    kind: 'outfit',
    key: 'fit-' + d.id,
    section: 'private',
    name: d.name,
    sub: spec.name + ' · ' + list.length + ' 件 · 配装方案',
    icon: 'ship',
    tint: '#7cdcc5',
    alias: [spec.name, spec.code, d.code, ...list, foundation[core][0], '我的方案 配船 方案码 preset'].join(' '),
    fields: [
      ['舰型', spec.name],
      ['核心阵列', foundation[core][0]],
      ...(drawing?[['CPU',spec.usedCPU+' / '+spec.cpu+' tf']]:[]),
      ['能量栅格', spec.draw + ' / ' + spec.power + ' MW'],
      ['巡航上限', spec.speed.toLocaleString('en-US') + ' m/s'],
      ...(spec.drive ? [['至 75%', thresholdTime(spec.drive).toFixed(1) + ' s']] : []),
      ['方案码', d.code],
    ],
    text: list.join('、') || '空载方案',
    image: ['ship', hull],
    target: { page: 'ship', opts: { tab: drawing?'outfit':'bluefit', pattern: d.code } },
    open: '整套试装',
  }
}
