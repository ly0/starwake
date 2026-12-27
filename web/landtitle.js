import { esc, num, stamp, pair, title, note, pads, tab, quote } from './chartkit.js'

const scopes = ['本军团', '同盟', '公开']
const badge = `<svg width="46" height="46" viewBox="0 0 48 48" aria-hidden="true" fill="none"
 stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">
  <path d="M24 3 42 10 41 27 35 36 24 44 13 36 7 27 6 10Z" fill="currentColor" fill-opacity=".05"/>
  <circle cx="24" cy="23" r="10.5"/><path d="M12 24Q8 27 9 29C12 35 41 20 39 16Q38 14 34 15M24 8v5M24 33v5"/>
  <path d="M20 25v-6l8 1-8 4" fill="currentColor"/>
</svg>`

export function occupancy(q) {
  const d = q.district
  if (!d) return ''
  const a = d.title
  return pair(tab('landTab', '行星所有权', { k:'title' }, 'small text'),
    esc(a.name || '尚未申领') + (a.owner && a.owner !== d.corp ? ' · 轨道争夺中' : ''))
}

function policy(a, key, name) {
  const active = a.owner ? (a[key] || 0) : 2
  if (!a.manager) return pair(name, scopes[active])
  const choices = scopes.map((label, i) => {
    if (i === active) return `<span aria-current="true">${label}</span>`
    const request = {
      ticket:a.claimed, slot:key === 'build' ? i : a.build || 0, node:key === 'port' ? i : a.port || 0,
    }
    return quote(label, 'planetPolicy', request, 0, 'small')
  })
  return `<div class="ct-permission" data-policy="${key}"><b>${name}</b>${choices.join('')}</div>`
}

function gate(on, label) {
  return `<span class="ct-claim-step" data-passed="${on}">
    <i>${on ? '✓' : ''}</i><b>${label}</b></span>`
}

export function charterTitle(s, v, b, q) {
  const d = q.district, a = d.title
  const owner = a.owner ? esc(a.name) : '尚未申领'
  const disputed = a.owner && a.owner !== d.corp
  const claimant = disputed ? '申请接管' : '申领所有权'
  const state = a.member ? '本军团领地' : disputed ? '轨道争夺中' : a.owner ? '行星领地' : '开放申领'
  const why = a.block || ''
  const program = a.member ? '' : `
   <section class="ct-card">
    ${title('本军团申领进度', a.productive ? '已投产' : '')}
    <div class="ct-claim-steps">${gate(a.control,'控制轨道')}${gate(a.established,'建站通航')}${gate(a.productive,'首件入库')}</div>
    ${note(esc(why), 'caution')}
    ${pads(quote(claimant, 'planetClaim', {ticket:d.orbit || 0}, 0, disputed ? 'red' : 'primary', why),
       a.established && !a.productive
         ? tab('landTab','查看产线',{k:'works',slot:d.stations.findIndex(x=>x && x.corp===d.corp && !x.former && x.anchor===d.orbit)})
         : tab('landTab','查看登陆站',{k:'ports'},'small'))}
   </section>`
  const estates = (a.estates || []).map(e => `<button data-do="ct" class="ct-estate-row"
      data-cmd="estatePick" data-meta='${JSON.stringify({ref:e.id})}'>
      <b>园区 #${e.id}</b><small>${e.pins} 座设施 · ${e.routes} 条物流</small>
      <span>${q.estate === e.id ? '已选' : '打开 ›'}</span></button>`)
  return `<section class="ct-card ct-title-report" data-disputed="${!!disputed}">
    <div class="ct-title-flag">${badge}<div><small>${state}</small><strong>${owner}</strong></div></div>
    ${a.claimed ? pair('登记时间',stamp(a.claimed)) : ''}
    ${pair('轨道控制',esc(d.operator || '空缺') + (d.orbit ? d.above ? ' · 在线' : ' · 未就绪' : ''))}
    ${pair('地表设施',num(a.sites)+' 座站点 · '+num(a.lines)+' 条军团产线')}
   </section>${program}
   <section class="ct-card">
    ${title('行星许可',a.manager ? '变更需确认' : '')}
    ${a.owner ? policy(a,'build','新建站') + policy(a,'port','公共港') :
      note('轨道控制方可部署首站。通航后可以建立个人殖民地。')}
    ${a.owner ? note((a.buildOK ? '可新建站' : '不可新建站') + '　·　' +
       (a.berthOK ? '可使用公共港' : '公共港限行') + '　·　野外勘察和迫降自由。') : ''}
   </section>
   ${estates.length ? '<section class="ct-card">'+title('军团接管园区',a.manager?'可调度':'只读')+estates.join('')+'</section>' : ''}
   ${note('申领成功会接管整颗行星的军团和个人地表设施、产线、在制品及地面库存。海关私人寄存、在轨发射箱和舰船仍归原主。','caution')}`
}

export function estateHeader(q) {
  if (!q.estate) return ''
  return `<div class="ct-estate-badge"><b>军团园区 #${q.estate}</b>
    ${tab('estatePick','返回个人设施',{ref:0},'small')}</div>`
}

export function titleHistory(q, zone) {
  if (!q.cessions?.length) return ''
  return `<div class="ct-card">${title('地表移交记录', '原私人寄存仍可提取')}
    ${q.cessions.map(x => pair(tab('landPick',zone(x.realm,x.planet), {i:x.realm,j:x.planet}, 'small text'),
      stamp(x.when))).join('')}</div>`
}
