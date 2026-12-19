import { groups, gateType, passages, KM_LY, wayAt } from './galaxy.js'
import { icon, escapeHTML as esc } from './icons.js'
import { separation, orbitOf } from './astrometry.js'
import { reviewState, bracket, homeward } from './wayledger.js'
import { beaconText, lengthText, mountTrace } from './traceview.js'

const n = (x) => String(x).padStart(2, '0')
const ly = (x) => x.toFixed(4) + ' 光年'
const time = (ms) => {
  const d = new Date(ms)
  return [n(d.getHours()), n(d.getMinutes()), n(d.getSeconds())].join(':')
}
const title = (e) => e.star.name + ' · ' + beaconText(e)
const description = (e) =>
  e.jump ? e.start.star.name + ' → ' + e.end.star.name : beaconText(e.start) + ' → ' + beaconText(e.end)
const tag = (e) =>
  e.jump ? passages[gateType(e.start.star, e.end.star)] + '过门' : e.start.star.name + ' · 折航'
const text = (e) => (e.jump ? ly(e.ly) : separation(e.au))
const metric = (name, value, note) =>
  `<div><small>${esc(name)}</small><b>${esc(value)}</b><span>${esc(note)}</span></div>`

export function reviewButton(book) {
  if (!book?.legs?.length) return ''
  return `<button type="button" data-do="tReview" aria-label="行程复盘" title="选择多段已飞航程并对照直距">${icon('ruler', 17)}<span>行程复盘</span></button>`
}
export function logReview(s, v) {
  const m = reviewState(s.brief.career.travel, v)
  if (!m) return ''
  const { rows, from, to, trip: t, active: e } = m
  const home = s.scene.sector.id
  const { reason } = homeward(t, home, orbitOf(s))
  const leg = rows
    .map((r, i) => {
      const selected = i >= from.index && i <= to.index
      const discontinuity = i && r.segment !== rows[i - 1].segment
      const key = `data-log-key="${r.key}"`
      const hint = description(r)
      const values = `<button data-do="tReviewLeg" ${key} aria-pressed="${r === e}" title="${esc(hint)}">
     <i>${n(i + 1)}</i>
     <span><small>${icon(r.jump ? 'gate' : 'slip', 13)} ${esc(tag(r))}</small><b>${esc(hint)}</b></span>
     <span><time>${time(r.row.at)}</time><em>${text(r)}</em></span>
   </button>`
      const limit = (op, which, name) =>
        `<button data-do="${op}" ${key} aria-label="第 ${i + 1} 段${name}" aria-pressed="${which === r}" title="${name}">${op === 'tReviewStart' ? '起' : '止'}</button>`
      return (
        (discontinuity ? ' <div class="tr-cut">航区不连续</div>' : '') +
        `<div class="tr-row${selected ? ' on' : ''}${e === r ? ' active' : ''}" data-key="tr-${r.key}">
    ${values}${limit('tReviewStart', from, '设为起段')}${limit('tReviewEnd', to, '设为末段')}
   </div>`
      )
    })
    .join('')
  const draws = t.rows.filter((r) => !r.jump && r.row.charge?.v === 1)
  const ledger =
    draws.length && draws.length === t.folds
      ? '实扣 ' + draws.reduce((n, r) => n + r.row.charge.spent, 0) + ' 点'
      : '航标间'
  const stellar = t.jumps > 0
  const same = t.start.star === t.end.star
  const gateTotal = ly(t.gateKm / KM_LY)
  const pathNote =
    t.jumps +
    ' 跳 · ' +
    (t.jumps < 2
      ? '主星间'
      : !t.straight
        ? '回到原星系'
        : '直距的 ' + (t.stellar / t.straight).toFixed(2) + ' 倍')
  const current = [from.key, to.key, e.key, +!!v.reviewDetail, +!!v.reviewSide].join('/')
  const detail = v.reviewDetail || t.rows.length === 1
  const station = !!wayAt(t.start.star, t.start.way)[5]
  const activeInfo = e.jump
    ? '主星距 ' + ly(e.ly) + '　·　门心距 ' + (e.km / KM_LY).toFixed(6) + ' 光年'
    : separation(e.au) + '　·　' + Math.round(e.km).toLocaleString('en-US') + ' km'
  const mode = (op, text, on) => `<button data-do="${op}" aria-pressed="${on}">${text}</button>`
  const titleA = title(t.start),
    titleB = title(t.end)
  return `<section class="travel-book trip-study">
 <header class="tr-header"><button data-do="tReviewExit">${icon('left', 16)} 航迹簿</button><b>行程复盘</b><span>${rows.length} 条抵达记录</span><button data-do="tReviewRecent">最新连续航段</button></header>
 <div class="tr-summary">${metric('系内折航', t.au ? separation(t.au) : '0 AU', t.folds + ' 段 · ' + ledger)}
 ${metric('星际航程', ly(t.stellar), pathNote)}
 ${metric('门心累计跨度', gateTotal, '按每对门址相加')}
 ${metric('起终航标直距', lengthText(t.direct, !same), same ? '同一星系 · 航标间' : '主星直距 ' + ly(t.straight))}
 </div>
 <main class="tr-field">
   <div class="tr-ends"><div><small>起 · 第 ${n(from.index + 1)} 段</small> <b>${esc(titleA)}</b></div>${icon('right', 16)}<div><small>止 · 第 ${n(to.index + 1)} 段</small><b>${esc(titleB)}</b></div></div>
   <div class="tr-tools">${t.rows.length > 1 ? mode('tReviewRun', '全程', !detail) + mode('tReviewDetail', '本段', !!detail) : '<b>单段测距</b>'}
   ${!detail ? mode('tReviewSide', '侧看', !!v.reviewSide) : ''}<span>${detail ? esc(tag(e)) : stellar ? '主星间连线 · ' + t.visited + ' 个星系' : '航标连线 · ' + esc(t.start.star.name)}</span>
   </div>
   <div class="tr-map" role="img" aria-label="${esc(detail ? description(e) : titleA + ' 至 ' + titleB)}" data-persist data-key="${current}"></div>
   <div class="tr-key">${detail ? '实飞航段 · ' + esc(description(e)) : `<span>${stellar ? '过门' : '折航'}</span><span>当前段</span><span>${(stellar ? t.straight : t.direct) ? (stellar ? '主星直距 ' : '航标直距 ') + (stellar ? ly(t.straight) : lengthText(t.direct)) : '回到原点'}</span>`}</div>
   <div class="tr-focus">
     <div><small>第 ${n(e.index + 1)} 段　${esc(groups[e.start.star.group].name)}　${time(e.row.at)} 抵达</small>
     <b>${esc(description(e))}</b><span>${esc(activeInfo)}</span></div>
     <button data-do="tReviewInspect">${icon('ruler', 14)} ${e.start.old || e.end.old ? '查看现址' : e.jump ? '两侧门址' : '查看航段'}</button>
   </div>
 </main>
 <aside class="tr-list"><header><b>按抵达时间</b><small>${m.moved ? '记录已更新，请重新选段' : '点「起」「止」选段'}</small></header><section>${leg}</section></aside>
 <footer class="tr-bottom"><div><b>${t.rows.length} 段　${t.visited} 个星系　${t.crossings} 次跨星座　${t.borders} 次跨星域</b>
 <small>${reason ? esc(reason) : '按相反顺序途经各星系，' + (t.start.old ? '返回起点现址' : station ? '回到起点站停靠' : '停在起点航区') + '。不含中途停靠。'}</small></div>
 <button data-do="tReviewReturn" ${reason ? 'disabled' : ''}>${icon('map', 16)} 规划返航</button></footer>
 </section>`
}

export function drawReview(s, v) {
  const el = document.querySelector('.tr-map')
  if (!el) return
  const state = reviewState(s.brief.career.travel, v)
  if (!state) return
  mountTrace(el, state, v)
  const list = document.querySelector('.tr-list section')
  const target = list?.querySelector('[aria-pressed=true][data-do=tReviewLeg]')
  if (!target || list.dataset.follow === state.active.key) return
  list.dataset.follow = state.active.key
  const row = target.getBoundingClientRect(),
    box = list.getBoundingClientRect()
  if (row.y < box.y || row.bottom > box.bottom)
    list.scrollTop += row.y - box.y - (box.height - row.height) * 0.5
}

export function reviewAction(op, d, { s, v, update, open, toast }) {
  const m = reviewState(s.brief.career.travel, v)
  if (!m || op === 'tReviewExit') return update({ review: false })
  const reset = () => {
    const newest = m.rows.at(-1)
    return update({
      review: true,
      reviewDetail: false,
      reviewSide: false,
      reviewEnd: newest.key,
      reviewLeg: newest.key,
      reviewStart: m.rows.find((r) => r.segment === newest.segment).key,
    })
  }
  if (op === 'tReview' || op === 'tReviewRecent') return reset()
  if (op === 'tReviewSide') return update({ reviewSide: !v.reviewSide })
  if (op === 'tReviewRun' || op === 'tReviewDetail')
    return update({ reviewDetail: op === 'tReviewDetail' })
  if (op === 'tReviewInspect') {
    const e = m.active
    if (e.jump)
      return open('map', {
        tab: 'planner',
        item: e.end.star.id,
        pair: [e.start.star.id, e.end.star.id],
        theme: 'footprints',
      })
    return open('map', {
      tab: 'orbits',
      system: e.end.star.id,
      anchor: e.start.way,
      way: e.end.way,
    })
  }
  if (op === 'tReviewReturn') {
    const plan = homeward(m.trip, s.scene.sector.id, orbitOf(s))
    if (plan.reason) return toast(plan.reason, false)
    return open('map', plan)
  }
  const change = bracket(
    m,
    d.logKey,
    op === 'tReviewStart' ? 'start' : op === 'tReviewEnd' ? 'end' : 'leg',
  )
  if (change) {
    update(change)
    const parent = document.querySelector('#content')
    if (op === 'tReviewLeg' && parent?.clientWidth <= 780) parent.scrollTop = 0
  }
}
