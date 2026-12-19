import { systemOf, gridOf, stars, herePort, passages, groups, regions } from './galaxy.js'
import { separation, underway } from './astrometry.js'
import { gateSymbol, icon, num } from './icons.js'
import { price, items, portrait, grade, seconds, timer, deadline, taskNames } from './ui.js'
import { go, cmd, button, tab, fly, pick, section } from './controls.js'
import { installation } from './installation.js'
import { portDesign } from './dockplans.js'
import { transferSheet } from './freightchart.js'
import { scenery } from './regions.js'
import {
  mailPlan,
  mailQuote,
  mailTitle,
  describeSite,
  category,
  shortAddress,
  localDistance,
  rowAddress,
  receipt,
  receiver,
} from './mailroute.js'

const workType = { all: '全部', local: '站间', relay: '跨星系', work: '作业' }
const copy = [
  '',
  '把封好的交接档案交给港务官。抵达后请在本站办完签收。',
  '月面精炼炉在等新一批测温探头。别拆隔热层，直接送到精炼所。',
  '总装台缺一组轴承。船台已经腾空，只等你靠上码头。',
  '救生舱的冷剂快用完了。冰库会换好储罐，途中请保持铅封完整。',
  '日照阵列即将换班。请把这一箱备用滤光片带到能源站。',
  '观测记录已写入晶片。学宫要用它们修正下一季的星历。',
]
function cargoText(a) {
  if (a.units >= 100) return '医疗舱正在维持伤员的生命。封条完好，接应的医师就能直接接管。'
  if (a.units === 22) return '把这封信交给收件站的航路官。信号会被干扰，纸上的字不会。'
  if (a.dest !== a.origin) return '救援队在收件站等这批急救包。过门后再核对一次站名，中心港没有人接货。'
  return copy[stars[a.dest].ways[gridOf(a.ports.to)][5]]
}

export function dispatchList(s, v) {
  const { offers, time } = s.brief
  const tabs = Object.keys(workType)
  const ids = offers.map((_, i) => i)
  const lists = Object.fromEntries(
    tabs.map((t) => [t, ids.filter((i) => t === 'all' || category(offers[i]) === t)]),
  )
  const filter = lists[v.post]?.length ? v.post : 'all'
  const active = lists[filter].includes(v.item) ? v.item : lists[filter][0]
  const controls = tabs
    .map((t) =>
      lists[t].length
        ? pick(workType[t], { post: t, item: lists[t][0] }, 'small ' + (t === filter ? 'post-current' : ''))
        : '',
    )
    .join('')
  const rows = lists[filter]
    .map((i) => {
      const a = offers[i],
        agent = s.catalog.agents[a.agent],
        kind = category(a)
      const label = a.ports ? rowAddress(a) : taskNames[a.event]
      const description = a.ports ? (kind === 'local' ? localDistance(a) : mailTitle(a)) : agent.name
      const reward = num(a.pay) + ' CR' + (s.features?.equipmentMarket ? ' +160 LP' : '')
      const body = `<span class="post-agent">${portrait(agent.portrait, agent.name)}<span><b>${label}</b><small>${description} <em>${reward}</em></small></span></span>`
      return button(
        'pick',
        body,
        { changes: JSON.stringify({ item: i }), 'mail-row': i, 'mail-type': kind },
        'shelf-item ' + (i === active ? 'chosen' : ''),
      )
    })
    .join('')
  return {
    i: active,
    side:
      section('本港委托', '刷新 ' + timer((1 + Math.floor(time / 1200)) * 1200)) +
      `<div class="post-switch">${controls}</div><div data-key="dispatch-${filter}" class="shelf-track">${rows}</div>` +
      (s.brief.career.task.event ? tab('active', '已有委托 · 查看进度', 'text') : ''),
  }
}

function address(port) {
  const a = stars[systemOf(port)]
  return a.name + ' ' + shortAddress(port)
}
function cover(s, a, owned, ready) {
  const { to, from } = a.ports
  const b = stars[a.dest],
    w = gridOf(to)
  const model = portDesign(b, w, installation(b, w, s.catalog).variant)
  const type = mailTitle(a)
  const state = ready ? '等待签收' : owned ? '运输中' : '星港委托'
  return `<header class="post-cover" style="--plate:url(media/${scenery[b.region].sky}.webp)">
    <img src="media/plan/port${model}.webp" alt="">
    <div><small>${state}　/　${type}　·　${a.units} m³</small>
     <h3>${grade(b.security)} ${shortAddress(to)}</h3>
     <b>${icon('station', 15)} ${regions[b.region].name}　/　${groups[b.group].name}　/　${b.name}</b>
     <span>发件站　${address(from)}</span>
    </div></header>`
}

const duration = (seconds) => (seconds < 100 ? seconds.toFixed(1) + ' s' : Math.ceil(seconds / 60) + ' 分')
function routeRow(s, r, last, profile = false) {
  const id = last ? r.id : r.from,
    way = last ? r.way : r.gate,
    start = r.origin
  const dep = describeSite(id, start, s.catalog)
  const dest = describeSite(id, way, s.catalog)
  const detail = r.time ? dep + '　→　' + dest : dest
  const range = r.time ? separation(r.au) : '本航区'
  const content = `<span class="post-sign">${icon(last ? 'station' : 'slip', 18)}</span><span class="post-line"><b>${stars[id].name}</b><small>${detail}</small></span>
   <span class="post-measure"><b>${range}</b><small>${r.time ? r.time.toFixed(1) + ' s 折航' : last ? '停靠' : '接近星门'}</small></span>${icon('right', 14)}`
  const options = { tab: 'orbits', system: id, way, sheet: last ? 'ports' : 'gates' }
  if (way !== start) options.anchor = start
  if (profile && r.time) {
    const drawing = `<span class="post-strip">${transferSheet(stars[id], start, way)}
        <span><b>${dep}</b><b>${dest}</b></span></span>`
    return go('map', content + drawing, options, 'post-leg post-drawing')
  }
  return go('map', content, options, 'post-leg')
}
function crossing(r, duration, a) {
  const from = stars[r.from],
    b = stars[r.id]
  const title = `<span class="post-sign">${icon(gateSymbol(r.type), 18)}</span><span class="post-line"><b>${passages[r.type]}星门　${grade(b.security)}</b><small>${from.name}　→　${b.name}</small></span>
  <span class="post-measure"><b>${r.d.toFixed(3)} 光年</b><small>进门约 ${duration.toFixed(1)} s</small></span>${icon('right', 14)}`
  // The corridor view pairs two actual docks. Preserve the manifest's
  // addresses even after the pilot has reached the departure gate.
  const pickup = stars[r.from].ways[r.origin][5] ? r.origin : r.from === a.origin ? gridOf(a.ports.from) : 0
  const drop = r.id === a.dest ? gridOf(a.ports.to) : 0
  return go(
    'map',
    title,
    { tab: 'planner', item: r.id, arrival: drop, pair: [r.from, r.id, pickup, drop] },
    'post-leg post-door',
  )
}
function timeline(s, plan, a, owned) {
  const { report, path, delivered, blocked } = plan
  const headline = delivered
    ? '合同参考航程'
    : plan.inFlight
      ? '航行中'
      : owned
        ? '从当前位置出发'
        : '运输航程'
  const map = go('map', '查看星图 ' + icon('right', 14), { item: a.ports.to, berth: true }, 'small text')
  const summary = `<div class="post-path"><b>${headline}</b><span>${report.warps} 次折航　${path.length} 跳</span>${map}</div>`
  let rows = report.legs
    .map((r, i) => routeRow(s, r, false) + crossing(r, plan.time.approaches[i], a))
    .join('')
  rows += routeRow(s, report.landing, true, !report.legs.length)
  const cost = delivered
    ? '已到站'
    : plan.inFlight
      ? '抵达后重算'
      : blocked
        ? '请核对星图设置'
        : '预计 ' + duration(plan.seconds)
  const foot = `<div class="post-total"><span>折航合计 ${separation(report.au)}${report.length ? '　·　主星间 ' + report.length.toFixed(3) + ' 光年' : ''}</span><b title="计入接近星门和停靠。不计等待电容、通信延迟和其他航行干扰。">${cost}</b></div>`
  return summary + `<div class="post-steps">${rows}</div>` + foot
}

function terms(s, a, owned) {
  const raised = !owned && s.brief.facilities?.[0] > s.now()
  const space = s.self.capacity - items(s.self)
  const item = (k, value, cls = '') => `<div class="${cls}"><small>${k}</small><b>${value}</b></div>`
  return `<div class="post-fees">
   ${item(raised ? '航标接力 +25%' : '委托报酬', price(a.pay) + (s.features?.equipmentMarket ? ' +160 LP' : ''), 'post-pay')}
   ${item(owned ? '待退押金' : '押金', price(a.cost))}
   ${item(owned ? '已封装' : '可用货舱', (owned ? a.units : space) + ' m³', !owned && space < a.units ? 'loss' : '')}
   ${item(owned ? '剩余时间' : '交付时限', owned ? deadline(a) : seconds(a.until - s.brief.time))}
  </div>`
}
function controls(s, a, i, owned, plan) {
  const { from, to } = a.ports
  const token = receipt(a)
  const wrong = s.self.docked && herePort(s) !== from
  if (!owned) {
    const busy = s.brief.career.task.event
    const why = busy
      ? '请先结清已有委托'
      : !s.self.docked
        ? '需要在发件站停靠'
        : wrong
          ? '正在同步发件站'
          : s.self.capacity - items(s.self) < a.units
            ? '可用货舱不足'
            : s.self.credits < a.cost
              ? '押金不足'
              : ''
    const helper = busy
      ? tab('active', '我的委托')
      : !s.self.docked
        ? fly('dock', '返回空间站')
        : s.self.capacity - items(s.self) < a.units
          ? go('cargo', '整理货舱')
          : ''
    return helper + cmd(why || '接受委托', mailQuote(a, i, s.brief.time), 'primary', why)
  }
  const stop = button('abandon', '放弃委托', { ref: token }, 'red')
  const expired = a.until <= s.now() ? '委托已到期' : ''
  if (plan.delivered)
    return cmd('交付　' + price(a.cost + a.pay), { op: 'deliver', ref: token }, 'primary', expired)
  const next = expired || (plan.blocked ? '航线受限' : plan.inFlight ? '航行中' : '')
  const enrolled =
    s.route.active() && s.route.end() === a.dest && s.route.port() === gridOf(to) && !s.route.manual()
  const plot = button('mailPlot', '标记航线', { ref: token, to }, 'small', next)
  const sail = button(
    'mailSail',
    enrolled
      ? '自动导航中'
      : plan.path.length
        ? '导航至收件站'
        : plan.report.warps
          ? '折航并停靠'
          : '停靠收件站',
    { ref: token, to },
    'primary',
    next || (enrolled ? '已开启导航' : ''),
  )
  return stop + plot + sail
}
export function mailPanel(s, a, i, owned) {
  const plan = mailPlan(a, s, owned)
  const agent = s.catalog.agents[a.agent]
  const misplaced = owned && !plan.delivered && s.self.docked && herePort(s) !== a.ports.from
  const text = misplaced
    ? '你停靠在' + address(herePort(s)) + '。快件仍在货舱，请送至' + address(a.ports.to) + '。'
    : owned
      ? plan.delivered
        ? '这里是' + address(a.ports.to) + '，收件人已到岗。请在时限内交付密封快件。'
        : '交付地点为' + address(a.ports.to) + '。只有在该站停靠才能签收。'
      : cargoText(a)
  const warning = plan.blocked
    ? '当前星图的安全等级或避让设置阻止这条航线。航程仅供参考。'
    : plan.low
      ? '途经低安航区。'
      : ''
  return `<article class="post-order" data-key="mail-${owned}-${a.ports.from}-${a.ports.to}-${i}" data-to="${a.ports.to}" data-from="${a.ports.from}" data-received="${plan.delivered}">
   ${cover(s, a, owned, plan.delivered)}
   <section>
     <div class="post-brief${misplaced ? ' post-divert' : ''}">${portrait(agent.portrait, agent.name)}<div><b>${agent.name}</b> <small>${agent.network}　·　${agent.role}</small><p>${text}</p></div></div>
     ${terms(s, a, owned)}
     ${timeline(s, plan, a, owned)}
   </section>
   <footer>
    <div class="post-note">${icon('info', 15)}<span>${warning ? '<b>' + warning + '</b> ' : ''}${plan.delivered ? '报酬与押金将在签收时一并入账。' : '放弃或超时会失去押金。'}</span></div>
    <div class="post-controls">${controls(s, a, i, owned, plan)}</div>
   </footer>
  </article>`
}

export function sailMail(op, d, { s, route, toast, confirm, close }) {
  const auto = op === 'mailSail'
  const current = () => {
    const a = s.brief?.career.task
    if (
      !a?.ports ||
      receipt(a) !== +d.ref ||
      a.ports.to !== +d.to ||
      a.until <= s.now() ||
      receiver(a, s) ||
      underway(s)
    )
      return null
    const plan = mailPlan(a, s, true)
    if (!plan.blocked) return plan
  }
  const plan = current()
  if (!plan) return toast('请核对当前航区、委托和星图设置')
  const alerts = []
  if (route.active()) alerts.push('这将替换当前航线。')
  if (plan.risk.length) alerts.push('将进入低安星系 ' + plan.risk.map((i) => stars[i].name).join('、') + '。')
  if (auto && plan.seconds >= s.brief.career.task.until - s.now()) alerts.push('预计到站时已超过合同期限。')
  function run() {
    const check = current()
    if (
      !check ||
      check.start !== plan.start ||
      check.grid !== plan.grid ||
      check.path.join() !== plan.path.join()
    )
      return toast('航程已变化，请重新核对')
    route.start(check.path, true, gridOf(+d.to), !auto)
    close()
  }
  if (alerts.length)
    confirm((auto ? '导航至' : '标记') + address(+d.to), alerts.join(' '), run, auto ? '开始导航' : '标记')
  else run()
}
