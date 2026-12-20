import { debitBill } from './pressdoses.js'
import { orbitalSheet } from './orbitrights.js'
import { plantSheet } from './stationpower.js'
import {productionPanel} from './workcell.js'
import {factorySheet} from './materialdesk.js'
import {cuttingBill} from './tooling.js'
import { supplySheet } from './fittingstore.js'
import {
  icon,
  esc,
  credit,
  num,
  stat,
  tab,
  names,
  remaining,
  rowItems,
  note,
  empty,
  field,
  useSignal,
  useWing,
} from './chartkit.js'
import { realmOf } from './reach.js'
import * as sky from './signalroom.js'
import * as spectrum from './sciencerack.js'
import {prismSheet} from './refraction.js'
import * as shipboard from './shipboard.js'
import {clearReadings} from './shipdevices.js'
import * as bearings from './bearings.js'
import * as medical from './medicaldesk.js'
import * as holds from './holdbay.js'
import * as ledger from './ledgerview.js'
import * as roll from './handbooks.js'

import { awaitingLaunch } from './probefeed.js'
import * as airfield from './flightbay.js'
import * as worlds from './landdesk.js'
import { harborPlates } from './portcast.js'
import * as posts from './postdesk.js'
import * as directory from './bookroom.js'
import * as consulate from './consulate.js'
import * as soundchart from './soundchart.js'
import * as sorties from './operations.js'
const desks = {
  operations: ['tasks', 'operations', '作战行动', 'battle', sorties],
  consulate:['market','tenders','云海交换所','beacon',consulate],
  beam: ['scan', 'direction', '定向扫描', 'scan', bearings],
  directory: ['map','locations','航标库','flag',directory],
  soundchart: ['map', 'shoals', '虫洞航图', 'hole', soundchart],
  stead: ['industry', 'estates', '远港设施', 'habitat', posts],
  planet: ['industry', 'colonies', '行星生产', 'planet', worlds],
  wing: ['ship', 'squadrons', '无人机', 'drone', airfield],
  course: ['skills', 'specialty', '专业技能', 'skills', medical],
  clinic: ['skills', 'clinic', '克隆与植入', 'player', medical],
  market: ['market', 'supply', '星港物资', 'market', ledger],
  holds: ['cargo', 'specialCargo', '专用舱', 'cargo', holds],
  cargo: ['cargo', 'reserves', '物资库存', 'cargo', ledger],
  systems: ['ship','shipSystems','舰载系统','tune',shipboard],
  electronic: ['ship','radio','电子战装配','battle',spectrum],
  survey: ['scan', 'signal', '探针扫描', 'scan', sky],
  records: ['profile', 'origins', '出身与声望', 'player', roll],
}
const tabKeys = new Map(Object.entries(desks).map(([k, [, tab]]) => [tab, k]))
export const managed = (tab) => tabKeys.has(tab)
export const desk = (v) => tabKeys.get(v.tab)
export function access(panel, key, opts = {}, remember = true) {
  const row = desks[key]
  if (row) panel.open(row[0], { ...opts, tab: row[1] }, remember)
}
export function catalog(s) {
  if (s.products) return Promise.resolve(s.products)
  if (!s.loadingProducts) {
    s.loadingProducts = harborPlates()
      .then((chart) => {
        s.products = chart
        s.productIssue = ''
        return chart
      })
      .catch((e) => {
        s.loadingProducts = null
        s.productIssue = e.message
      })
  }
  return s.loadingProducts
}
let seq = 0
function next() {
  seq = (seq + 1) >>> 0
  return seq || ++seq
}
function sources(s, v) {
  const key = desk(v)
  return { page: key, ...desks[key][4].source?.(s, v, key) }
}
function ask(c, args) {
  const { s, v } = c
  const { item: chosen = 0, ...filters } = sources(s, v)
  const entry = next()
  const work = { ...filters, ...args?.r, sequence: entry }
  if (args) {
    work.action = args.action
    for (const [key, formKey] of Object.entries(args.values || {})) {
      work[key] = field(v, formKey, work[key] ?? '')
    }
  }
  v.ctKey = entry
  v.requested = performance.now()
  v.stamp = s.id + '/' + s.scene.sector.id + '/' + (s.scene.sector.orbit || 0) + '/' + !!s.self.docked
  v.previewing = args?.action || ''
  s.request('workshop', { item: args?.id || chosen, work })
}
function query(s, v) {
  const key = desk(v)
  if (key === 'survey' || key === 'soundchart') s.request('survey')
}
export function need(c) {
  const { s, v, refresh } = c
  if (!s.features?.workshop) return
  if (desk(v)==='operations') return sorties.need(c)
  if (!s.products) catalog(s).then(() => refresh())
  if(desk(v)==='directory')return directory.need(c)
  if(desk(v)==='systems')shipboard.request(c,true)
  // A pending field edit (e.g. a runs spinner losing focus) can flush its
  // debounce after the invoice opens. Keep that invoice's reply channel.
  if(v.previewing || v.check || v.sending)return
  ask(c)
  query(s, v)
}
export function poll(c, confirming) {
  const { s, v, refresh } = c
  if (confirming) return
  if (desk(v)==='operations') return sorties.poll(c)
  if(desk(v)==='directory')return directory.poll(c)
  if(desk(v)==='systems'&&!v.check&&!v.sending)shipboard.request(c)
  const age = performance.now() - (v.requested || 0)
  const changed =
    v.stamp !== s.id + '/' + s.scene.sector.id + '/' + (s.scene.sector.orbit || 0) + '/' + !!s.self.docked
  const key = desk(v)
  if (v.previewing && age > 6300) {
    v.previewing = ''
    v.ctKey = 0
    v.problem = '没有收到报价，请重新核对库存'
  }
  if (!v.previewing && !v.check && !v.sending && (changed || age > ((key==='consulate'&&v.board?.pages?.consulate?.local>=0 || key==='stead'&&(v.plot?.flying||v.yardTab==='radio'||v.board?.pages?.stead?.radio||v.yardTab==='jumps')) ? 750 : v.board ? 5500 : 3100))) ask(c)
  if (key === 'survey' || key === 'soundchart') {
    const q = s.survey,
      now = performance.now()
    // Query at the first half-second refresh after the scheduled launch.
    // A late acknowledgement never implies the probes actually took off.
    const delay =
      awaitingLaunch(q) ||
      changed ||
      !q ||
      q.realm !== realmOf(s.scene.sector.id, s.scene.sector.orbit || 0) ||
      q.site !== (s.scene.sector.orbit || 0) ||
      (v.signalPane==='recovery'&&q.recovery) || (v.signalPane==='intel' && !q.recon?.active) || (q.ready && q.ready <= s.now()) || v.signalPane === 'moon' && q.lunar?.moon && !q.lunar.aligned && s.self.action==='cruise'
        ? 450
        : q?.room?.decode || q?.recon?.active
          ? 2500
          : q?.room || q?.hole || q?.recovery || q?.ready || q?.feed?.queued || q?.feed?.transit || q?.feed?.readyMs || v.signalPane==='moon'
            ? 1150
            : 5200
    if (now - (v.lastProbe || v.requested || 0) > delay || changed) {
      v.lastProbe = now
      query(s, v)
    }
  }
  if (key === 'wing' && performance.now() - (v.lastAir || 0) > (v.live?.crew?.some(u=>u.returnStage) ? 400 : 1200)) {
    v.lastAir = performance.now()
    useWing(c, 'query')
  }
  if (v.sending && performance.now() - v.sending > 8000) {
    v.sending = 0
    v.check=null
    v.problem = '交割回执超时，请查看最新库存和流水'
    ask(c)
  }
  refresh()
}
export function receive(c, m) {
  if (!c) return
  const { s, v } = c
  const key = desk(v)
  if (!key) return
  if (key==='operations') return sorties.receive(c,m)
  if(key==='directory')return directory.receive(c,m)
  if (m.type === 'workshop') {
    if (m.request.sequence !== v.ctKey) return
    v.previewing = ''
    v.board = m
    v.sending = 0
    v.problem = ''
    if (m.done) {
      v.check = null
      v.receipt = { text: m.message, time: performance.now() }
      desks[key][4].signed?.(c, m)
      s.request()
      need(c)
    } else if (m.message) {
      v.check = null
      v.problem = m.message
      ask(c)
    } else if (m.quote) {
      v.check = m
      if (m.quote.blocked) v.problem = m.quote.blocked
    }
  }
  desks[key][4].receive?.(c, m)
}
function sheet(s, v) {
  const w = v.check
  if (!w) return ''
  const q = w.quote
  const lines = (label, o) =>
    rowItems(o)
      .map(
        ([id, n]) =>
          `<div class="ct-transfer"><span>${label}</span>${names(s, id)}<b class="${n > 0 ? 'ct-good' : 'ct-bad'}">${n > 0 ? '+' : ''}${num(n)}</b></div>`,
      )
      .join('')
  return `<div class="ct-veil"><div class="ct-sheet" role="alertdialog" aria-modal="true" aria-labelledby="ct-title">
    <div class="ct-heading"><strong id="ct-title">${esc(q.label || (q.blocked ? '未满足操作条件' : '确认交割'))}</strong><span>${icon(q.blocked ? 'info' : 'wallet', 19)}</span></div>
    ${q.office ? orbitalSheet(s,q) : ''}${prismSheet(s,w)}
    ${note(esc(q.warning), 'caution')}${note(esc(q.blocked), 'alert')}
    ${debitBill(q.debit)}${supplySheet(s,q)}${plantSheet(q.plant)}${productionPanel(s,q.production,true)}${factorySheet(w,q)}${cuttingBill(q)}
    ${q.fills?.length ? `<div class="ct-facts">${q.fills.map((f) => stat('订单 #' + f.id, num(f.units) + ' × ' + credit(f.price))).join('')}</div>` : ''}
    ${q.left ? note((q.action === 'cancel' ? '退回库存　' : '未成交，继续挂单　') + num(q.left) + ' 件') : ''}
    ${q.clear ? note('计入待提取资金　' + credit(q.clear), 'ct-gold') : ''}
    ${q.mounts ? `<div class="ct-stats">${stat('装配后 CPU', q.mounts.usedCPU + ' / ' + q.mounts.cpu + ' tf')}${stat('能量栅格', q.mounts.usedPG + ' / ' + q.mounts.pg + ' MW')}${stat('炮台挂点', q.mounts.turrets + ' / ' + q.mounts.total)}</div>` : ''}
    ${lines('个人仓库', q.vault)}${lines(w.port<0 && q.port>=0?'主站驳运':'本站', q.changes)} ${lines('货舱', q.cargo)}${lines('外置货架', q.bulk)}
    ${q.wait > 0 ? note((q.action === 'dose' ? '持续时间　' : q.action === 'swap' ? '跨站冷却　' : '预计耗时　') + remaining(q.wait)) : ''}
    ${q.charge || q.credit ? `<div class="ct-stats">${stat('付出', credit(q.charge), 'ct-gold')}${stat('收入', credit(q.credit), 'ct-good')}${stat('结算后', credit(w.balance - q.charge + q.credit))}</div>` : ''}
    <div class="ct-confirm">${tab('abort', q.blocked ? '知道了' : '取消', {}, '', v.sending ? '正在处理' : '')}${q.blocked ? '' : tab('commit', v.sending ? '正在处理…' : q.office ? (q.office.mode==='scrap'?'永久拆毁':'付款并接收') : ({prismCreate:'确认永久重构',prismMelt:'确认拆解',prismBuy:'接受并交割',prismOffer:'签发合同'})[q.action]||'确认执行', { sequence: w.request.sequence }, q.office?.mode==='scrap'||q.action==='prismMelt'?'red':'primary', v.sending ? '正在处理' : '')}</div>
  </div></div>`
}
export function render(s, v) {
  if (!s.features?.workshop) return empty('此服务端尚未开放远港事务')
  if (desk(v)==='operations') return sorties.render(s,v)
  if (s.productIssue) return note(esc(s.productIssue), 'alert') + tab('refresh', '重试')
  const b = v.board,
    key = desk(v)
  if (!s.products || !b) return empty('正在同步星港数据', desks[key][3])
  const notice = v.previewing
    ? '核对明细中…'
    : v.problem
      ? esc(v.problem)
      : v.receipt && performance.now() - v.receipt.time < 4400
        ? esc(v.receipt.text)
        : ''
  let body = desks[key][4].render(s, v, b, key)
  return `<div class="ct-desk ct-${key}" data-key="${key}">
    <div class="ct-window" ${v.check ? 'inert' : ''}>${body}</div>
    <div class="ct-signal ${v.problem ? 'ct-bad' : ''}" role="status" ${notice && !v.check ? '' : 'hidden'}>${notice}</div>${sheet(s, v)}</div>`
}
function cancel(c) {
  const { v } = c
  if (v.sending) return
  v.check = null
  v.previewing = ''
  v.problem = ''
  c.need()
  c.refresh()
}
export function dismiss(c) {
  if (c.v.check || c.v.previewing) {
    cancel(c)
    return true
  }
  return false
}
export function preview(c, x) {
  if (c.v.previewing || c.v.check || c.v.sending) return
  c.v.problem = ''
  ask(c, x)
  c.refresh()
}
export function action(op, d, c, ev) {
  if (op !== 'ct') return
  const { v, refresh, need, send } = c
  const x = JSON.parse(d.meta || '{}')
  if (d.cmd === 'commit') {
    const w = v.check
    if (v.sending || !w?.quote?.key || x.sequence !== w.request.sequence) return
    v.ctKey=w.request.sequence
    v.sending = performance.now()
    if (
      !send('workshop', {
        item: w.item,
        target: w.quote.key,
        origin: w.port + 1,
        ref: w.ref + 1,
        work: w.request,
      })
    )
      v.sending = 0
    refresh()
    return
  }
  if (d.cmd === 'abort') return cancel(c)
  if (v.check || v.sending) return
  v.problem = ''
  if (d.cmd === 'refresh') {
    need()
    refresh()
    return
  }
  if (d.cmd === 'jump') {
    const { desk: k, ...opts } = x
    return access(c, k, opts)
  }
  if (d.cmd === 'set') {
    if (x.fromPile) {
      v.product = 0
      v.inspect = 0
      v.sheetPage = 0
      v.narrow = false
      x.request = true
    }
    if (x.stall) v.inspect = 0
    if (v.inspect && x.part === '') v.solo = false
    Object.assign(v, x)
    if (x.request) {
      delete v.request
      need()
    }
    return refresh()
  }
  if (d.cmd === 'quote') return preview(c, x)
  if (d.cmd === 'signal') return useSignal(c, x.mode, x.args, x.confirm)
  if (d.cmd === 'wing') return useWing(c, x.mode, x.args, x.confirm)
  if (d.cmd === 'pilot') return c.choose(x.id, x.kind)
  if (d.cmd === 'focus') {
    c.select(x.id)
    return refresh()
  }
  if (d.cmd === 'castoff') {
    c.act('undock')
    return
  }
  return desks[desk(v)][4].action?.(d.cmd, x, c, ev)
}
export function input(el, c, kind) {
  const key = el.dataset?.ct
  if (!key || c.v.check) return
  const { v } = c
  v.fields ??= {}
  v.fields[key] = el.type === 'checkbox' ? el.checked : el.value
  if (desks[desk(v)][4].change?.(key, el, c, kind)) return
  c.refresh()
}
export function after(c) {
  const { v } = c
  if (v.check) {
    if (v.check.request.sequence !== v.focused) {
      v.focused = v.check.request.sequence
      document.querySelector('.ct-confirm button')?.focus({ preventScroll: true })
    }
    return
  }
  desks[desk(v)][4].after?.(c)
}
export function connect(s) {
  clearReadings(s)
  s.operationStatus = null
  s.operations = null
  s.operationTimer = 0
  s.survey = null
  s.wingStatus = null
  s.workshop = null
  s.locations=null
  if (s.features?.workshop) catalog(s)
}
export function keys(ev, panel, s) {
  if (
    ev.code === 'KeyV' &&
    !ev.ctrlKey &&
    !ev.shiftKey &&
    !ev.metaKey &&
    !ev.altKey &&
    !ev.repeat &&
    !ev.isComposing &&
    !ev.target.closest?.('input,select,textarea,[contenteditable]')
  ) {
    const b = document.querySelector('#dialog[open]:not(.folded) .ct-beam .ct-top [data-cmd=beam]')
    if (b) {
      ev.preventDefault()
      b.click()
      return true
    }
  }
  if (
    !s.features?.workshop ||
    !ev.shiftKey ||
    ev.ctrlKey ||
    ev.metaKey ||
    ev.altKey ||
    ev.repeat ||
    ev.isComposing ||
    ev.target.closest?.('input,select,textarea,[contenteditable]')
  )
    return
  const id = {
    KeyY: s.features.operations ? 'operations' : '',
    KeyF: 'systems',
    KeyX: 'survey',
    KeyL: 'directory',
    KeyO: 'stead',
    KeyP: 'planet',
    KeyK: 'course',
    KeyA: 'wing',
    KeyN: 'clinic',
    KeyR: 'market',
  }[ev.code]
  if (!desks[id]) return
  ev.preventDefault()
  access(panel, id, id === 'systems' && s.clinic?.guide ? { sysTab: 'industry' } : {}, false)
  return true
}
