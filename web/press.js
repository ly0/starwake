import { ask, availableReport, decide, clearPress, maxRuns } from './pressdata.js'
import { render as body, invoice, shelfMode } from './pressview.js'
import { trial } from './partsdata.js'
export { ask } from './pressdata.js'

const running = ['make', 'copy', 'te', 'me', 'adapt', 'invent']
function receive(s, v) {
  const m = availableReport(s)
  if (!m || !v.sentRef) return
  if (m === v.sentBefore || (!m.done && !m.message)) {
    if (performance.now() - v.sentAt > 4800) {
      v.sentRef = 0
      v.sentBefore = null
      ask(s, v)
    }
    return
  }
  const op = v.signed
  const same = m.done === op.action && m.ledger.ref === v.sentRef
  v.sentRef = 0
  v.sentBefore = null
  if (same) {
    const dest = clearPress(op.item, { sheet: m.result, listKind: shelfMode(v) })
    if (running.includes(op.action)) {
      const j = m.ledger.jobs?.find((t) => t.plate === op.plate)
      dest.job = j?.id || 0
      if (op.action === 'copy') dest.develop = v.develop
    }
    if (op.action === 'deliver') {
      const lost = m.ledger.log?.at(-1)?.mode === 'lost'
      if (v.finished) {
        dest.receipt = { ...v.finished, lost, result: m.result }
      }
      if (v.finished?.mode === 'copy' && v.develop) {
        dest.part = v.develop
        dest.inputChoice = m.result
        dest.sheet = 0
        dest.newSheet = true
        dest.receipt = null
      }
      if (lost) dest.sheet = 0
    }
    if (op.action === 'list' || op.action === 'acquire') dest.listKind = 'own'
    if (op.action === 'retire') dest.sheet = 0
    if (op.action === 'buy' && v.develop) {
      dest.task = 'copy'
      dest.batch = 1
      dest.develop = v.develop
    }
    Object.assign(v, dest)
  }
  s.request()
  ask(s, v)
}
export function render(s, v) {
  receive(s, v)
  return body(s, v)
}
const mark = new WeakMap()
export function after({ s, v }) {
  const m = decide(s, v)
  const names = document.querySelector('.pb-bed')?.partNames
  if (v.preview && v.roles !== names) {
    v.roles = names
  }
  const main = document.querySelector('#content .pb-main')
  if (main) {
    const next = [m.item, m.sheet?.id, m.job?.id, m.sale?.offer, !!m.receipt, !!v.preview, v.smallView].join(
      '/',
    )
    if (mark.get(main) !== next) {
      mark.set(main, next)
      main.scrollTop = 0
      for (const el of main.querySelectorAll('.pb-work,.pb-detail,.pb-centre')) el.scrollTop = 0
    }
    for (const el of main.querySelectorAll('input[data-pb]')) {
      const k = el.dataset.pb
      if (el === document.activeElement || v.invalid === k) continue
      const value = String(k === 'batch' ? m.count : v[k] || '')
      if (el.value !== value) el.value = value
    }
  }
  const pane = document.querySelector('#content .pb-list')
  const active = pane?.querySelector('.pb-row.chosen')
  if (active && mark.get(pane) !== active) {
    const box = pane.getBoundingClientRect(),
      item = active.getBoundingClientRect()
    if (item.top < box.top || item.bottom > box.bottom)
      pane.scrollTop += item.top - box.top - (box.height - item.height) * 0.5
    mark.set(pane, active)
  }
  if (v.sentRef) return
  if (!m.ready && (!v.requested || performance.now() - v.requested > 275)) ask(s, v)
  else if (m.job && m.m.time < m.job.end && s.now() >= m.job.end && performance.now() - v.requested > 310)
    ask(s, v)
}
function apply(ctx, changes, resend = true) {
  const { s, v, refresh } = ctx
  if (v.sentRef) return
  Object.assign(v, changes)
  if (resend) ask(s, v)
  refresh()
}
function confirmOrder(ctx, m) {
  const { s, v, commit, confirm, refresh } = ctx
  if (!m.quoteReady || v.sentRef) return
  const packet = {
    op: 'press',
    origin: m.port + 1,
    ref: m.m.ledger.ref + 1,
    target: m.q.key,
    press: m.request,
  }
  const ok = () => {
    v.signed = m.request
    v.finished = m.job
    v.sentRef = packet.ref
    v.sentAt = performance.now()
    v.sentBefore = s.press
    refresh()
    commit(packet)
  }
  if (['store', 'pack', 'deliver', 'cancel'].includes(m.mode)) return ok()
  const { title, form } = invoice(s, m)
  confirm(title, form, ok, m.mode === 'retire' ? '永久销毁' : '确认')
}
export function action(op, d, ctx) {
  if (op !== 'press') return
  const { s, v, open, toast, commit, confirm } = ctx
  const m = decide(s, v)
  const { item, sheet, mode } = m
  const next = (change) => apply(ctx, change)
  const show = (change) => apply(ctx, change, false)
  if (v.sentRef) return
  switch (d.task) {
    case 'entry':
      return next(clearPress(+d.arg, { sheet: +d.id, contract: +d.bid, develop: 0 }))
    case 'filter':
      return show({ filterPlan: d.arg })
    case 'doctors':
      return next(clearPress(+d.arg, {listKind:'catalog', filterPlan:'dose', needle:''}))
    case 'contracts':
      return show({listKind:'offers', filterPlan:'dose', smallView:'list', needle:m.gear.name})
    case 'custody':
      return show({listKind:'own',filterPlan:'dose', smallView:'list',needle:m.gear.name})
    case 'clear':
      return show({ needle: '', filterPlan: 'all' })
    case 'catalog':
      return show({ needle: '', filterPlan: 'all', listKind: 'catalog', smallView: 'list' })
    case 'shelf':
      return show({ listKind: d.arg, needle: '', filterPlan: 'all', smallView: 'list' })
    case 'view':
      return show({ smallView: m.showList ? 'work' : 'list' })
    case 'job': {
      const j = m.jobs.find((t) => t.id === +d.arg)
      if (j) return next(clearPress(j.item, { job: j.id, sheet: j.plate }))
      return
    }
    case 'variant': {
      const plan = s.catalog.pressPlans[+d.arg]
      const useCopy =
        sheet?.runs &&
        sheet.item === plan.base &&
        sheet.port === m.port &&
        !m.job &&
        !sheet.offer &&
        ['adaptation', 'invention'].includes(plan.source)
      return next(
        clearPress(+d.arg, {
          needle: '',
          filterPlan: 'all',
          listKind: 'catalog',
          ...(useCopy ? { inputChoice: sheet.id, newSheet: true } : {}),
        }),
      )
    }
    case 'input':
      return next({ inputChoice: +d.arg, newSheet: true, receipt: null })
    case 'continue':
      return next({ receipt: null })
    case 'retry':
      return next(clearPress(item, { newSheet: true }))
    case 'resale':
      return open('market', { tab: 'parts', item, lotToList: m.receipt?.count || 1 })
    case 'activity':
      return next({
        task: d.arg,
        batch: 1,
        ask: '',
        fillOrder: false,
        manage: false,
        invalid: '',
        receipt: null,
      })
    case 'base': {
      const original = m.original(+d.arg)
      return next(
        clearPress(+d.arg, {
          sheet: original?.id || 0,
          newSheet: !original,
          task: 'copy',
          develop: item,
          listKind: 'catalog',
        }),
      )
    }
    case 'another':
      return next(clearPress(item, { newSheet: true }))
    case 'manage':
      return show({ manage: !v.manage })
    case 'less':
    case 'more':
    case 'max': {
      const max = maxRuns(mode, sheet)
      return next({
        invalid: '',
        batch: d.task === 'max' ? max : Math.min(max, Math.max(1, m.count + (d.task === 'more' ? 1 : -1))),
      })
    }
    case 'cargo':
      return next({ takeHold: v.takeHold === false })
    case 'buyMissing':
      return next({ fillOrder: !v.fillOrder })
    case 'stabilize':
      return next({ keyStone: !v.keyStone })
    case 'unfold':
      return show({ unfold: !v.unfold })
    case 'inspect':
      return show({
        preview: !v.preview,
        roles: document.querySelector('.pb-bed')?.partNames,
        heldPart: '',
        solo: false,
      })
    case 'role':
      return show({ heldPart: d.arg, solo: !!d.arg && v.solo })
    case 'solo':
      return show({ solo: !v.solo })
    case 'reset':
      return show({ resetBed: (v.resetBed || 0) + 1, heldPart: '', solo: false, unfold: false })
    case 'restore': {
      const bed=document.querySelector('#content .pb-bed')
      if (bed) {
        delete bed.pressFault
        delete bed.dataset.pressFault
      }
      return show({})
    }
    case 'refresh':
      return next({})
    case 'checkfit':
      return show({ checkFit: !v.checkFit })
    case 'seat':
      return show({ seat: +d.arg })
    case 'trial': {
      const result = trial(s, item, v.seat)
      if (!result.plan) return toast(result.reason || '本舰无兼容槽位')
      return open('ship', { tab: 'outfit', pattern: result.code, fromControls: true, focusSlot: result.idx })
    }
    case 'sign':
      if (m.mode === d.arg) return confirmOrder(ctx, m)
      return
    case 'settle':
      return confirm(
        '提取待清算款',
        '提取包括装备、商品和蓝图合同在内的全部待清算款。',
        () => {
          commit({ op: 'settle' })
          ask(s, v)
        },
        '提取',
      )
  }
}
export function dismiss(ctx) {
  if (!ctx.v.preview) return false
  apply(ctx, { preview: false }, false)
  return true
}
export function input(el, ctx, event) {
  const { v } = ctx
  const key = el.dataset.pb
  if (!key || v.sentRef) return
  if (key === 'needle') return apply(ctx, { needle: el.value }, false)
  if (key === 'batch' || key === 'ask') {
    const { mode, sheet } = decide(ctx.s, v)
    const limit = key === 'batch' ? maxRuns(mode, sheet) : 1000000
    const n = el.valueAsNumber
    const invalid = !Number.isSafeInteger(n) || n < 1 || n > limit
    if (invalid) {
      return apply(ctx, { invalid: key }, false)
    }
    return apply(ctx, { invalid: '', [key]: n })
  }
}
