import { esc, num, title, note, pads, tab, quote, credit } from './chartkit.js'
import { padCode, district } from './landingnames.js'

const benefits = ['每班运输量 +8', '成品仓上限 +60', '本站供电 +4 MW']
const degrees = (angle) => (((angle * 180) / Math.PI + 360) % 360).toFixed(1)
export function monumentList(v, b, q) {
  const d = q.district,
    survey = d.survey
  const i = d.pads[v.districtSlot] != null ? v.districtSlot : 0
  const area = d.pads[i],
    base = d.stations[i],
    work = d.works[i]
  const plots = survey.plots.slice(area * 3, area * 3 + 3)
  const slot = v.monumentSlot ?? 0
  const site = plots[slot],
    ticket = base?.id
  const index = area * 3 + slot + 1
  const line = work.line
  const busy = plots.find((p) => p.station === ticket && p.job?.ready > b.time)
  const offline = line?.paused || work.flow.watt > work.flow.power
  const hold =
    work.hold ||
    (!line?.first
      ? '先铺设本站产线，等待首批成品下线。'
      : offline
        ? '恢复供电并开机后可立项。'
        : busy
          ? '等待本站施工队完工。'
          : '')
  const state = (p) =>
    p.job
      ? p.job.ready > b.time
        ? p.ruin
          ? '修复中'
          : '施工中'
        : '已交付'
      : p.ruin
        ? '古老遗迹'
        : '未开发'
  const design = site.job?.kind || site.ruin
  const visit = design
    ? tab(
        'visitMonument',
        '穿越' + esc(survey.designs[design - 1]),
        { index },
        'primary',
        !d.overhead || b.docked ? '请先到这颗行星的临空轨道' : '',
      )
    : ''
  const siteHeading = padCode(area) + ' / 0' + (slot + 1)
  const choices = survey.designs
    .map((name, k) => {
      if (design && k + 1 !== design) return ''
      const j = site.ruin ? 1 : 0
      const req = { slot: i, ticket, node: slot, count: k + 1, mode: j ? 'restore' : 'build' }
      const rate = credit(survey.rates[j])
      const label = site.job && site.station !== ticket ? '所属站点 #' + site.station : benefits[k]
      const wait = site.job ? Math.max(0, site.job.ready - b.time) : survey.wait[j]
      const info = site.job
        ? wait
          ? '剩余 ' + num(wait) + ' 秒'
          : site.station === ticket && offline
            ? '产线停机'
            : '已交付'
        : num(wait) + ' 秒'
      return `<div class="ct-deed-order">${title(esc(name), info)}
   <small>${label}</small>
   ${site.job ? '' : pads(quote((j ? '复工' : '建造') + ' · ' + rate, 'monument', req, line?.raw || 0, 'small', hold))}</div>`
    })
    .join('')
  const rows = d.pads.map((pad, j) =>
    tab(
      'monumentArea',
      j < 3 ? padCode(pad) : '分站 #' + d.stations[j].id,
      { slot: j },
      j === i ? 'selected' : '',
    ),
  )
  const description = site.job
    ? '巨构随地表资产移交。停机或供电不足时，设备停止运转。'
    : site.ruin
      ? '保留原有结构和航道，按原设计逐处复工。勘察无需靠港。'
      : '选择一份图纸。个人出资，交付给军团，选址后不能迁移。'
  return `<div class="ct-segments ct-site-switch">${rows.join('')}</div>
 <section class="ct-card ct-works-survey">${title(district(d, area), '军团巨构')}
 <div class="ct-deed-chooser">${plots
   .map((p, j) => {
     const kind = p.job?.kind || p.ruin
     const label = kind ? esc(survey.designs[kind - 1]) : '可选址'
     return tab(
       'monumentPlot',
       '0' +
         (j + 1) +
         '　' +
         label +
         '<small>' +
         state(p) +
         ' · ' +
         (p.distance / 1000).toFixed(1) +
         ' km</small>',
       { node: j },
       j === slot ? 'selected' : '',
     )
   })
   .join('')}</div>
 ${title(siteHeading + '　' + state(site), degrees(site.azimuth) + '°　' + (site.distance / 1000).toFixed(2) + ' km')}
 ${note('纬度 ' + ((site.at[0] * 180) / Math.PI).toFixed(4) + '°　经度 ' + ((site.at[1] * 180) / Math.PI).toFixed(4) + '°')}
 ${visit ? pads(visit) : ''}
 ${choices}
 ${note(description)}
 ${site.job ? '' : note(esc(hold), 'caution')}
 ${!base ? pads(tab('landTab', '查看登陆站', { k: 'ports' }, 'small')) : !site.job ? pads(tab('millSite', '查看产线', { slot: i }, 'small')) : ''}
 </section>`
}
