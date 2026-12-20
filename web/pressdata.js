// Resolve one physical sheet. Catalog entries are never used as an owned
// drawing. An edition can also be entered directly from its market listing.
import { herePort } from './galaxy.js'
export const modes = {
  buy: '购买原件',
  redeem: '兑换副本',
  me: '材料效率',
  te: '时间效率',
  copy: '复制',
  adapt: '改良',
  invent: '发明',
  make: '制造',
  deliver: '交付作业',
  pack: '装入货舱',
  store: '存入本港',
  list: '发布合同',
  acquire: '购买合同',
  cancel: '撤回合同',
  retire: '销毁蓝图',
  sold: '合同收入',
  register: '登记原封蓝图',
  seal: '转至标准品仓库',
  lost: '发明未成功',
}
export const issue = {
  site: '勘探',
  original: '原件',
  loyalty: '势力',
  adaptation: '改良',
  invention: '发明',
}
export const cardFor = (s, id) => id >= 5000 && s.press?.formulary?.find((x) => x.item === id)
export const pressId = (s, v) => (s.catalog?.pressPlans?.[v.part] || cardFor(s, v.part) ? v.part : 77)
export const availableReport = (s) =>
  s.press &&
  s.press.port === (s.self?.citadel ? s.scene.sector.id : herePort(s)) &&
  s.press.docked === (!!s.self?.docked && !s.self?.citadel)
    ? s.press
    : null
export const itemPlan = (s, id) => {
  const d = cardFor(s, id)
  return d
    ? { source: d.issuer ? 'loyalty' : 'site', runs: d.runs, price: d.cost || 0, lp: d.lp || 0 }
    : s.catalog.pressPlans[id]
}
export const gearFor = (s, id) => {
  const d = cardFor(s, id)
  return d ? { name: d.name, category: '制剂蓝图', corp: d.issuer } : s.catalog.hardware[id]
}
export const maxRuns = (op, sheet) =>
  op === 'copy'
    ? 25
    : op === 'me'
      ? 10 - (sheet?.me || 0)
      : op === 'te'
        ? 10 - (sheet?.te || 0) / 2
        : op === 'make'
          ? sheet?.runs || 25
          : 1
export function ingredients(s, item, count = 1, me = 0) {
  const r = itemPlan(s, item)
  if (!r) return []
  return [...r.lines, ...(r.base ? [[1000 + r.base, 1]] : [])].map(([item, units]) => ({
    item,
    full: units * count,
    need: Math.max(count, Math.ceil((units * count * (100 - me)) / 100)),
  }))
}
export function samePressRequest(a, b) {
  return (
    !!a &&
    !!b &&
    ['action', 'plate', 'item', 'job', 'count', 'offer', 'price', 'cargo', 'purchase', 'stabilize'].every(
      (k) => (a[k] || 0) === (b[k] || 0),
    )
  )
}
export function decide(s, v) {
  const m = availableReport(s)
  let item = pressId(s, v)
  const selectedJob =
    !v.contract &&
    !v.newSheet &&
    ((m?.ledger?.jobs || []).find((j) => j.id === v.job) ||
      (v.sheet && (m?.ledger?.jobs || []).find((j) => j.plate === v.sheet)))
  if (selectedJob) item = selectedJob.item
  const plan = itemPlan(s, item)
  const dose = cardFor(s, item)
  const gear = gearFor(s, item)
  const { blueprints: owned = [], jobs = [], log = [] } = m?.ledger || {}
  const offers = m?.offers || [],
    port = herePort(s)
  const idle = (b) => !b.offer && !b.forge && !jobs.some((j) => j.plate === b.id)
  const local = (b) => b.port === port && idle(b)
  const original = (k) => owned.find((b) => b.item === k && local(b) && !b.runs)
  const localSheet = (k) => original(k) || owned.find((b) => b.item === k && local(b))
  const possible = owned.filter((b) => b.item === item)
  const pick = owned.find((b) => b.id === v.sheet)
  const sale = offers.find((b) => b.offer === v.contract && b.item === item)
  const base = plan.base
  // Research does not inherit efficiency. Offer the least-researched copy
  // first and let the pilot choose another by its unique serial number.
  const sources = owned
    .filter((b) => b.item === base && local(b) && b.runs > 0)
    .sort((a, b) => 2 * a.me + a.te - (2 * b.me + b.te) || a.runs - b.runs || a.id - b.id)
  const source = v.inputChoice ? sources.find((b) => b.id === v.inputChoice) : sources[0]
  const creative = plan.source === 'invention' || plan.source === 'adaptation'
  const derive = plan.source === 'invention' ? 'invent' : 'adapt'
  const selected =
    pick?.item === item
      ? pick
      : localSheet(item) ||
        possible.find((b) => b.port === port && jobs.some((j) => j.item === item && j.plate === b.id)) ||
        possible.find((b) => b.port === -1) ||
        possible.find((b) => b.port === port) ||
        (dose && possible[0])
  let sheet = v.newSheet ? null : selected
  if (selectedJob) sheet = owned.find((b) => b.id === selectedJob.plate)
  const job = selectedJob || (!v.contract && sheet && jobs.find((j) => j.plate === sheet.id))
  const contract = !!v.contract
  let mode = v.task || ''
  if (contract) {
    sheet = sale
    mode = sale?.own ? 'cancel' : 'acquire'
  } else if (job) mode = 'deliver'
  else if (sheet?.offer) mode = 'cancel'
  else if (sheet?.port === -1) mode = 'store'
  else if (sheet?.item === item && !v.newSheet) {
    if (
      !['me', 'te', 'make', 'copy', 'list', 'pack', 'retire'].includes(mode) ||
      (sheet.runs && ['me', 'te', 'copy'].includes(mode))
    )
      mode = 'make'
  } else if (creative) {
    sheet = source
    mode = derive
  } else {
    sheet = null
    mode = plan.source === 'loyalty' ? 'redeem' : 'buy'
  }
  if (dose && !contract) {
    if (sheet?.forge || (sheet && sheet.port >= 0 && sheet.port !== port) || (!sheet && !dose.issuer))
      mode = 'discover'
    else if (sheet && !sheet.offer && sheet.port === port && !['pack', 'list', 'retire'].includes(mode))
      mode = 'pack'
  }
  const count = Math.max(1, Math.min(v.batch || 1, maxRuns(mode, sheet)))
  const request = { action: mode, item }
  if (sheet) request.plate = sheet.id
  if (mode === 'deliver' && job) request.job = job.id
  if (mode === 'acquire' || mode === 'cancel') request.offer = sheet?.offer || v.contract
  if (mode === 'list') request.price = Number(v.ask) || 0
  if (['make', 'copy', 'me', 'te', 'adapt', 'invent'].includes(mode)) request.count = count
  if (['make', 'adapt', 'invent'].includes(mode)) {
    if (v.takeHold !== false) request.cargo = true
    if (v.fillOrder) request.purchase = true
  }
  if (mode === 'invent' && v.keyStone) request.stabilize = true
  const readOnly = mode === 'discover'
  const ready = m && (readOnly || (samePressRequest(m.request, request) && !!m.quote))
  const q = ready && !readOnly ? m.quote : null
  const invalid =
    v.invalid && (v.invalid === 'ask' ? mode === 'list' : ['me', 'te', 'make', 'copy'].includes(mode))
  const quoteReady = ready && !!q?.key && !q.blocked && !invalid
  const remote = sheet && sheet.port >= 0 && sheet.port !== port
  const catalog = s.catalog
  const root = plan.base || item
  const variants = catalog.pressPlans.flatMap((r, k) => (r?.base === root ? [k] : []))
  const receipt = v.receipt?.item === item && v.receipt.port === port ? v.receipt : null
  const showList = v.smallView === 'list' || (!v.smallView && v.page === 'cargo' && !v.part)
  return {
    m,
    q,
    receipt,
    showList,
    request,
    dose,
    item,
    gear,
    plan,
    mode,
    sheet,
    sale,
    job,
    count,
    port,
    root,
    variants,
    possible,
    owned,
    offers,
    log,
    jobs,
    creative,
    source,
    sources,
    base,
    original,
    localSheet,
    remote,
    ready,
    quoteReady,
    invalid,
  }
}
export function ask(s, v) {
  if (!s.features?.industryPrints || !s.catalog?.pressPlans) {
    s.request('press')
    return
  }
  const { request } = decide(s, v)
  v.requested = performance.now()
  if (request.action === 'discover') s.request('press')
  else s.request('press', { press: request })
}
export function clearPress(id = 77, patch = {}) {
  return {
    part: id,
    sheet: 0,
    task: '',
    batch: 1,
    contract: 0,
    job: 0,
    ask: '',
    newSheet: false,
    keyStone: false,
    unfold: false,
    fillOrder: false,
    preview: false,
    manage: false,
    smallView: 'work',
    receipt: null,
    invalid: '',
    inputChoice: 0,
    develop: 0,
    ...patch,
  }
}

// A quote is silent. Only a newly acknowledged order or a transition in
// the pilot's private production list can trigger a sound. A reconnect
// receives a complete snapshot, not a backlog of old notifications.
export function pressSignal(previous, update) {
  if (!previous) return ''
  if (update.type === 'brief') {
    return update.production?.some(
      (j) => j.ready && previous.production?.some((old) => old.id === j.id && !old.ready),
    )
      ? 'pressReady'
      : ''
  }
  if (update.type !== 'press' || !update.done || !(update.ledger?.ref > previous.ledger?.ref)) return ''
  if (update.done === 'make') return 'pressEngage'
  if (['copy', 'me', 'te', 'invent', 'adapt'].includes(update.done)) return 'pressResearch'
  if (update.done === 'deliver')
    return update.ledger.log?.at(-1)?.mode === 'lost' ? 'pressEmpty' : 'pressCollect'
  return ''
}
