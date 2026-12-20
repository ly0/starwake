import {
  act,
  esc,
  icon,
  item,
  jump,
  learn,
  meter,
  names,
  note,
  num,
  pads,
  pair,
  stars,
  tab,
  title,
  when,
} from './chartkit.js'

export const towerID = (id) => id === 5347 || id === 5346
const jammer = 5346,
  beacon = 5347
const two = (n) => String(n).padStart(2, '0')
const spool = (x, now) => {
  const t = Math.max(0, (x?.pending || 0) - now)
  return two(Math.floor(t / 60)) + ':' + two(t % 60)
}
function frequency(q, now) {
  if (q?.pending)
    return {
      mode: 'spooling',
      brief: '预热 ' + spool(q, now),
      label: '干扰预热',
      gap: spool(q, now),
      caption: '预热时可点亮普通信标。干扰生效时，本地固定引导塔将离线。',
    }
  if (q?.jammer)
    return {
      mode: 'blocked',
      brief: '干扰中',
      label: '星系干扰生效',
      gap: '封锁',
      caption: '禁止新点亮普通信标，固定引导塔已熄灭。隐蔽信标、既有临时信标与跃桥照常工作。',
    }
  return {
    mode: 'clear',
    brief: '未干扰',
    label: '星系未受干扰',
    gap: '开放',
    caption: '普通信标可以点亮。使用固定信标还需要跳跃权限，建筑必须保持在线。',
  }
}
export function showFrequency(s, scene) {
  const el = document.getElementById('nav-channel')
  const n = scene.navigation
  if (!el) return
  el.hidden = !n || !(n.beacons || n.count || n.jammer)
  if (el.hidden) return
  const state = frequency(n, s.now?.() || 0)
  const description = state.label + ' · ' + state.caption + ' 点击打开航路管制'
  if (el.dataset.wave !== state.mode) {
    el.dataset.wave = state.mode
    el.title = description
    el.setAttribute('aria-label', description)
  }
  const text = el.querySelector('span')
  if (text.textContent !== state.brief) text.textContent = state.brief
}

const launch = (label, model) => tab('postTab', label, { k: 'deploy', product: model }, 'small')
const focus = (id, word = '查看设施', page = 'radio', cls = 'small') =>
  tab('ntSelect', word, { site: id, page }, cls)
const tone = (d, q) =>
  d.id === q?.jammer ? (q.pending ? 'spooling' : 'blocked') : d.warm ? 'live' : 'idle'
const indicator = (q, d) =>
  d.id === q?.jammer ? (q.pending ? '预热' : '干扰中') : d.warm ? '在线' : esc(d.phase)
export function radioTerms(s, y, type) {
  const dark = type === jammer
  const count = (dark ? y.navigation?.count : y.navigation?.beacons) || 0
  const unit = item(s, dark ? 5401 : 5402)
  return `<div class="nt-advice">
 ${pair(dark ? '静默防线' : '固定引导塔', count + ' / ' + (dark ? 3 : 1) + ' 座')}
 ${pair('所需中枢升级', names(s, dark ? 5126 : 5125))}
 ${pair('自带服务', esc(unit.name))}
 ${note('开机消耗 ' + num(unit.stats.startup) + ' 块燃料，之后每小时 ' + num(unit.stats.fuel) + ' 块。' + (dark ? '同星系仅一座能开机。预热五分钟后，固定引导塔会熄灭。' : '干扰生效时无法启用。解除后需要手动重启。'))}
 </div>`
}

// Nodes correspond to deployed towers in this system. Vacant registrations
// use dashed outlines. The first column carries the local field state.
function radioPlot(q, list) {
  const left = list.find((o) => o.item === beacon)
  const rows = list.filter((o) => o.item === jammer)
  const jack = (o, x, y, tag) => {
    const style = o ? tone(o, q) : 'empty'
    return `<g class="nt-jack ${style}" transform="translate(${x} ${y})">
   <circle r="14"/><path d="M -3 -7 L 3 -7 6 0 3 7 -3 7 -6 0 Z"/>
   <text x="21" y="4">${tag}</text></g>`
  }
  return `<svg class="nt-diagram" viewBox="0 0 216 118" aria-hidden="true">
 <path d="M 71 19 H 91 L 106 34 V 84 L 91 99 H 71 M 71 59 H 143"/>
 ${[0, 1, 2].map((i) => jack(rows[i], 24, 19 + 40 * i, 'J' + (i + 1))).join('')}
 ${jack(left, 158, 59, 'B1')}
 <path class="nt-cut" d="M 118 53 L 128 65 M 118 65 L 128 53"/>
 </svg>`
}

export function systemPanel(s, y) {
  const q = y.navigation
  const state = frequency(q, s.now())
  const list = (y.list || [])
    .filter((o) => towerID(o.item) && o.realm === y.system)
    .sort((a, b) => a.id - b.id)
  const active = list.find((o) => o.id === q?.jammer)
  if (!stars[y.system] || stars[y.system].security > 0) {
    return `<section class="ct-card">${title('航路管制', '非主权航区')}
   ${note('固定引导塔与静默防线部署在已有主权的零安星系。临时信标可在低安或零安使用。')}
   ${pads(tab('postTab', '引擎跳跃', { k: 'jumps' }, 'small'), launch('查看固定引导塔', beacon), launch('查看静默防线', jammer))}</section>`
  }
  const right = (d, tag) =>
    d
      ? `<div class="nt-line">
 <i class="${tone(d, q)}">${tag}</i>
 <div><b>${esc(d.title)}</b><small>${d.item === jammer ? '静默防线' : '固定引导塔'}　·　${d.admin ? '可管理' : esc(d.tag || d.banner || '外部设施')}</small></div>
 <span class="${tone(d, q)}">${indicator(q, d)}</span>
 ${focus(d.id, '查看', 'radio', 'small' + (d.id === y.current?.id ? ' selected' : ''))}
 </div>`
      : ''
  const j = list.filter((o) => o.item === jammer)
  const b = list.filter((o) => o.item === beacon)
  return `<section class="ct-card nt-stations" data-wave="${state.mode}">
 ${title('航路管制', esc(stars[y.system].name) + '　/　本星系')}
 <div class="nt-meter">
 ${radioPlot(q, list)}
 <div><small>${state.label}</small><strong>${state.gap}</strong><span>${active ? esc(active.title) : '无生效的干扰场'}</span>
 ${q?.pending ? meter(100 * (1 - (q.pending - s.now()) / 300)) : ''}</div></div>
 ${note(state.caption, q?.jammer ? 'caution' : '')}
 <div class="nt-counts"><span>静默防线　${j.length} / 3</span><span>已开机　${q?.jammer ? 1 : 0} / 1</span><span>引导塔　${b.length} / 1</span></div>
 ${j.map((o, i) => right(o, 'J' + (i + 1))).join('')}
 ${b.map((o, i) => right(o, 'B' + (i + 1))).join('')}
 ${pads(launch('部署静默防线', jammer), launch('部署引导塔', beacon), tab('postTab', '引擎跳跃', { k: 'jumps' }, 'small'))}
 </section>`
}
export function radioDetail(s, y, d, why, work) {
  const r = y.radio,
    x = y.settings
  if (!r || !towerID(d?.item)) return ''
  const dark = d.item === jammer
  const label = dark ? '开启干扰' : '点亮信标'
  const unit = item(s, r.unit)
  const standby = r.state.pending && r.state.jammer === d.id
  const cost = unit.stats.startup,
    supply = unit.stats.fuel
  const problem =
    why ||
    (x.recover > s.now()
      ? '等待自动修复'
      : d.freeze > s.now()
        ? '强化保护中'
        : !d.warm
          ? r.cause || ((x.fuel || 0) < cost ? '燃料还差 ' + num(cost - (x.fuel || 0)) + ' 块' : '')
          : '')
  const prep = dark
    ? '启动即占用唯一开机名额。可在预热完成前停机，燃料不会退回。'
    : '星系干扰生效或中枢断供时，信标熄灭。恢复供能后仍需重新开机。'
  const hub = y.list?.find((o) => o.item === 5129 && o.realm === d.realm && o.admin)
  const freeze = d.freeze > s.now()
  return `<section class="ct-card nt-select" data-radio="${d.id}">
 ${title(esc(d.title), esc(d.name))}
 <header class="nt-unit ${tone(d, r.state)}">${icon('habitat', 26)}
 <div><strong>${names(s, d.item)}</strong><small>${x.radio?.builtin ? '内置' : '已安装'} · ${esc(unit.name)}</small></div>
 <b>${standby ? spool(r.state, s.now()) : indicator(r.state, d)}</b></header>
 ${y.system === d.realm && !s.self.docked ? pads(
   act(!d.here ? '跃迁至现场' : d.distance >= 150 ? '滑跃至设施' : '接近设施', 'yard', { ref: d.id }, 'primary'),
   d.here ? jump('survey', '建筑侦察', { signalPane: 'intel', intelID: d.id }, 'small') : ''
 ) : ''}
 ${pair('依赖升级', names(s, r.required))}
 ${pair('开机 / 每小时', num(cost) + ' / ' + supply + ' 块燃料')}
 ${d.admin ? pair('剩余燃料', num(x.fuel || 0) + ' 块') : ''}
 ${dark ? '' : pair('本舰接入权限', r.permitted ? '许可' : '拒绝', r.permitted ? 'ct-good' : 'ct-gold')}
 ${d.admin ? pads(work(d.warm ? (standby ? '取消预热' : '停止服务') : label, d.warm ? 'yardDisable' : 'yardEnable', d, { node: 0 }, unit.id, 'primary', problem), tab('postTab', '装配与燃料', { k: 'rack' }, 'small'), hub ? focus(hub.id, '中枢供能', 'rack') : '', tab('postTab', '管理权限', { k: 'policy' }, 'small')) : ''}
 ${d.admin && problem ? note(esc(problem), 'caution') : ''}
 ${note(prep)}
 <div class="nt-strength">${['护盾', '装甲', '结构']
   .map((word, i) => {
     const left = d.layers[i] - d.wounds[i]
     return `<div>${pair(word, num(left) + ' / ' + num(d.layers[i]))}${meter((left * 100) / d.layers[i])}</div>`
   })
   .join('')}</div>
 ${freeze ? pair('强化结束', when(s, d.freeze), 'ct-gold') : x.recover > s.now() ? pair('自动修复', when(s, x.recover) + (r.paused ? ' · 受击暂停' : ''), 'ct-gold') : ''}
 ${note('全层抗性 20%。每秒最多承受 5,000 点伤害，实伤满 500 点的秒数暂停修复。强化结束后自动修复需 15 分钟。')}
 ${pads(learn(r.required, '查看升级', 'small'), focus(d.id, '设施总览', 'home'))}
 </section>`
}
export function radioGuide(s, y) {
  const hub = y.list?.find((o) => o.item === 5129 && o.realm === y.system && o.admin)
  return `<section class="ct-card nt-select">${title('开机条件', '军团航路设施')}
 ${note('在已有主权的零安星系部署。两类设施都需要所属联盟持有主权，辖区中枢持续供能。选择左侧设施核对服务。')}
 ${radioTerms(s, y, beacon)}${radioTerms(s, y, jammer)}
 ${pads(hub ? focus(hub.id, '查看中枢', 'rack') : '', tab('postTab', '锚定许可', { k: 'anchorage' }, 'small'))}
 </section>`
}
