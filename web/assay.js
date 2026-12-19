import { vehicleSpec } from './capspec.js'
// The right-hand tray reuses the overview's selection and lock channels.
// Choosing a deposit or editing a list is observational. Only the labelled
// commit button sends an order to the simulator.
import { icon, num, escapeHTML as esc, dist } from './icons.js'
import { moonType, moonGrade, moonIcon, moonColor, oreCounts, oreCaption } from './moonore.js'
import { items, good, extractionRoom } from './ui.js'
import { orbitOf } from './astrometry.js'
import { stars } from './galaxy.js'
import { fieldAt } from './minerals.js'
import { stockList } from './stocklist.js'
import { oreSamples } from './oresamples.js'
import { surveyPulse } from './orescan.js'
import { productionTrace, remaining, readyRecipe, oreTones, ordinaryDraw, highDraw } from './oreplan.js'
import { plotCycles, pointerCycle } from './assayplot.js'

const labels = { fill: '装满', amount: '定量', recipe: '按蓝图' }
const valid = (e) => e?.kind === 'asteroid' && e.hp > 0
// #7135 is a 40 m³ article. Its legacy spectral band only identifies the
// targeting filter and is never an inventory or recipe key.
const crystal = (e) => !!moonType(e) || !!e?.id?.includes('-prism-')
const type = (e) => moonType(e) || (crystal(e) ? 7135 : e.variant || 0)
const tone = (e) => (moonType(e) ? moonColor(moonType(e)) : crystal(e) ? '#c4f2c1' : oreTones[type(e)])
const sampleIcon = (e, label = '') =>
  moonType(e)
    ? moonIcon(moonType(e))
    : crystal(e)
      ? '<img class="goods" src="/art/mill/7135.webp" alt="虹析岩">'
      : good(type(e), label)
const blocked = (m) =>
  !m ||
  m.docked ||
  ['jump', 'align', 'receive', 'cross', 'slip', 'spool', 'standby', 'dock'].includes(m.action)
const set = (n, t) => {
  if (n.textContent !== String(t)) n.textContent = t
}
const markup = (n, t) => {
  if (n._lines !== t) {
    n.innerHTML = t
    n._lines = t
  }
}
const pressed = (n, t) => {
  if (n.getAttribute('aria-pressed') !== String(t)) n.setAttribute('aria-pressed', String(t))
}
function buttons() {
  return `<div class="assay-head">
      <button class="assay-ore" data-ore="survey" aria-label="重新扫过本地矿脉" title="目视复扫 · 仅标注已知储量"></button>
      <div><strong></strong><small></small></div>
      <button data-act="lock" title="锁定或解锁此矿脉 [L]" aria-label="锁定或解锁矿脉">${icon('target', 16)}</button>
      <button data-ore="crystals" title="采矿晶体与压缩" aria-label="采矿晶体与压缩">${icon('quarry',16)}</button>
      <button data-ore="trade" title="查看该原矿行情" aria-label="原矿行情">${icon('market', 16)}</button>
    </div>
    <div class="assay-section">
      <div class="assay-heading">采集计划 <span class="assay-hold"></span></div>
      <div class="assay-tabs">${Object.entries(labels)
        .map(([name, text]) => `<button data-amount="${name}">${text}</button>`)
        .join('')}</div>
      <div class="assay-fixed" hidden><label for="ore-goal">舰内可用量达到</label>
        <input type="number" id="ore-goal" inputmode="numeric" min="1" step="1" autocomplete="off"><span>份</span>
        <button data-ore="max">最大</button></div>
      <div class="assay-plan" hidden>
        <div class="assay-pick">
          <select id="ore-output" aria-label="选择制造蓝图"></select>
          <input type="number" id="ore-count" aria-label="蓝图批次" inputmode="numeric" min="1" max="25" step="1">
          <span>批</span>
        </div>
        <div class="assay-needs"></div>
        <div class="assay-links">
          <button data-ore="design">查看蓝图 ↗</button>
          <button data-ore="fit" title="保留现有货物，按空余舱容选择批数"></button>
          <button data-ore="forget">取消跟踪</button>
        </div>
      </div>
      <div class="assay-progress"><span></span><b></b></div>
      <div class="assay-track"><i></i><em></em></div>
      <div class="assay-actions">
        <button class="assay-order" data-ore="start"></button>
        <button data-act="dock" title="本航区有港则就近停靠，否则返回中心港 [5]">${icon('dock', 15)}返港</button>
      </div>
    </div>
    <div class="assay-section assay-output">
      <div class="assay-heading"><span>作业预报</span><button data-ore="wide" title="5 km 内查看本舰、矿脉与同采舰船">全景</button><strong></strong></div>
      <div class="assay-power">
        <button data-ore="normal"><span>常规</span><strong></strong></button>
        <button data-ore="power" title="采集开始后可以变更功率。电容不足时回落至常规。">
          <span>${icon('energy', 13)} 高功率</span><strong></strong>
        </button>
      </div>
      <div class="assay-graph">
        <div><span>单轮入舱</span><em>剩余电容</em></div>
        <canvas aria-label="各轮产量与剩余电容预报" role="img"></canvas>
        <div class="assay-readout"></div>
      </div>
      <div class="assay-chance" hidden><div><span>本轮期望</span><strong></strong></div><i></i><small></small></div><div class="assay-condition"></div>
    </div>
    <div class="assay-list">
      <div class="assay-heading">本地矿脉 <button data-ore="survey" title="重新扫过本航区矿脉">复扫</button><span>距离　 /　 共享储量</span></div>
      <div class="assay-rows"></div>
    </div>`
}

export function assayDesk(s, { view, select, route, act, send, makeSpace, toast, fold, panel, redraw }) {
  const root = document.getElementById('assay'),
    parent = document.getElementById('overview')
  const back = document.getElementById('assay-back')
  const el = (q) => root.querySelector(q)
  root.innerHTML = buttons()
  const input = el('#ore-goal'),
    batches = el('#ore-count'),
    product = el('#ore-output')
  const graph = el('canvas'),
    order = el('[data-ore=start]')
  let current = '',
    grid = '',
    mode = 'fill',
    aimX = null
  const stock = stockList(s),
    records = oreSamples()
  const pulse = surveyPulse()
  const survey = () => pulse.begin(s.me, performance.now() / 1000)
  const sweep = (t) =>
    active() && !s.minimal && !s.saver && !document.body.classList.contains('cinema') ? pulse.at(t) : null
  let preset = false
  const workers = new Map()
  function sample(m) {
    records.sample(m, address())
    if (m.mining?.run) preset = false
  }
  const active = () => !root.hidden
  const find = (id) => s.entities.find((e) => valid(e) && e.id === id)
  const address = () => s.scene.sector.id + '/' + orbitOf(s)
  const nearby = () => s.entities.filter(valid).sort((a, b) => a.distance - b.distance)
  const live = () => (s.self.action === 'mine' && s.self.mining?.target === current ? s.self.mining : null)
  const name = (item) =>
    item >= 7195 ? oreCaption(s, item) : item === 7135 ? '虹析岩' : s.catalog.goods[item].name
  const selected = () => ({ id: Number(product.value), count: Number(batches.value) })
  function design(p = stock.read()) {
    if (!p) return
    panel.open('industry', { tab: 'design', item: p.id, count: p.count })
  }
  function close() {
    if (!active()) return false
    if (view.oreView()) view.oreView(view.oreView())
    pulse.clear()
    root.hidden = back.hidden = true
    parent.classList.remove('assaying')
    delete root.dataset.target
    current = grid = ''
    aimX = null
    preset = false
    return true
  }
  function setup(ore) {
    const recipes = []
    for (const [id, r] of s.catalog.recipes.entries()) {
      if (!readyRecipe(s.catalog, id, 1)) continue
      recipes.push(`<option value="${id}">${esc(name(r.product))} × ${r.units}</option>`)
    }
    markup(product, recipes.join(''))
    const plan = stock.read()
    const def = s.catalog.recipes.findIndex((r, i) => readyRecipe(s.catalog, i, 1) && r.inputs[ore])
    product.value = String(plan?.id ?? Math.max(0, def))
    batches.value = String(plan?.count || 1)
  }
  function show(e, keep = false) {
    if (!valid(e)) return
    current = e.id
    root.dataset.target = e.id
    const item = type(e)
    const job = live()
    preset = false
    if (!keep) {
      setup(item)
      mode = stock.read() ? 'recipe' : job?.goal ? 'amount' : 'fill'
    } else if (mode === 'fill' && job?.goal) mode = 'amount'
    el('[data-amount=recipe]').hidden = crystal(e)
    if (crystal(e) && mode === 'recipe') mode = job?.goal ? 'amount' : 'fill'
    const suggest = Number(s.catalog.recipes[Number(product.value)]?.inputs[item]) || 20
    const status = oreCounts(s, e)
    input.value = crystal(e)
      ? String(job?.goal || Math.max(1, (status?.held || 0) + Math.min(100, status?.room || 0)))
      : String(
          job?.goal ||
            Math.min(
              stock.held(item) + extractionRoom(s.self, item),
              Math.max(suggest, stock.held(item) + 1),
            ),
        )
    if (s.selected !== current) select(current, true)
    refresh()
  }
  function toggle(working = false) {
    if (active() && (!working || current === s.self?.mining?.target)) {
      if (parent.classList.contains('collapsed')) {
        makeSpace()
        fold('List', false)
        return
      }
      close()
      return
    }
    if (!s.features?.mining || !s.catalog || !s.brief?.career || !s.scene || blocked(s.self))
      return toast('请在港外常规航行时使用测矿仪', false)
    const need = stock.summary()?.missing
    const e =
      (working && find(s.self.mining?.target)) ||
      find(s.selected) ||
      find(s.self.target) ||
      (need && nearby().find((r) => need.some((part) => part.item === type(r)))) ||
      nearby()[0]
    if (!e) return act('findBelt', need?.find((part) => part.item < 4)?.item)
    s.passing.close()
    s.rangeDial.close(true)
    if (document.body.classList.contains('cinema')) act('hide')
    if (parent.classList.contains('collapsed')) {
      makeSpace()
      fold('List', false)
    }
    grid = address()
    root.hidden = back.hidden = false
    parent.classList.add('assaying')
    root.scrollTop = 0
    survey()
    show(e)
  }

  function recipeState() {
    const pick = selected()
    if (!readyRecipe(s.catalog, pick.id, pick.count)) return null
    return stock.summary(pick)
  }
  function demand(e) {
    const item = type(e),
      held = crystal(e) ? oreCounts(s, e)?.held || 0 : stock.held(item)
    const room = crystal(e) ? oreCounts(s, e)?.room || 0 : extractionRoom(s.self, item)
    let goal = 0,
      why = '',
      plan = null
    if (mode === 'recipe') {
      plan = recipeState()
      if (!plan) why = '批次须为 1 至 25'
      else {
        const resource = plan.needs.find((r) => r.item === item)
        if (!resource) why = '请选用料中的矿种'
        else goal = resource.goal
      }
    }
    if (mode === 'amount') {
      goal = Number(input.value)
      if (!Number.isSafeInteger(goal) || goal < 1) why = '请输入目标总量'
    }
    if (why) goal = 0
    const { need, reachable, short } = remaining(goal, held, room, e.hp)
    if (!why) {
      if (crystal(e) && oreCounts(s, e)?.target !== e.id) why = '等待前沿同步'
      else if (s.brief?.stats?.equipment?.miners === 0) why = '未装配可用采矿器'
      else if (plan && !plan.missing.length) why = '原料已齐'
      else if (goal && held >= goal) why = '该矿已备齐'
      else if (room <= 0) why = moonType(e) ? '不足 10 m³' : crystal(e) ? '不足 40 m³' : '货舱已满'
      else if (short || (plan && plan.fits < plan.count)) why = '剩余舱容不足'
    }
    return { room, goal, held, need, reachable, plan, why, short }
  }
  function prefer(p) {
    const first = p?.missing.find((row) => row.item < 4) || p?.needs.find((row) => row.item < 4)
    if (!first) return
    const e = find(current)
    if (e && type(e) === first.item) return
    const rock = nearby().find((r) => type(r) === first.item)
    if (rock) show(rock, true)
  }
  function choose(modeName) {
    mode = modeName
    if (mode === 'recipe') {
      if (!stock.read()) setup(type(find(current) || {}))
      prefer(recipeState())
    }
    refresh()
  }
  function ingredient(r) {
    const { item, goal, held, missing } = r
    const rock = item < 4 && nearby().some((e) => type(e) === item)
    const hint = rock ? '选择最近的' + name(item) + '矿脉' : '查看' + name(item) + '行情'
    return `<button data-part="${item}" class="${missing ? '' : 'ready'}" title="${esc(hint)}">
      ${good(item)}<span>${esc(name(item))}</span><b>${num(held)} / ${num(goal)}</b>
      ${icon(rock ? 'target' : 'market', 14)}</button>`
  }
  function drawDemand(e, d, job) {
    for (const n of root.querySelectorAll('[data-amount]')) pressed(n, mode === n.dataset.amount)
    el('.assay-fixed').hidden = mode !== 'amount'
    el('.assay-plan').hidden = mode !== 'recipe'
    input.max = String(d.room + d.held)
    if (mode === 'recipe') {
      const p = stock.read(),
        tracked = p && p.id === d.plan?.id && p.count === d.plan?.count
      markup(el('.assay-needs'), d.plan ? d.plan.needs.map(ingredient).join('') : '')
      const forget = el('[data-ore=forget]')
      forget.disabled = !d.plan
      set(forget, tracked ? '取消跟踪' : '跟踪此蓝图')
      el('[data-ore=design]').disabled = !d.plan
      const fit = el('[data-ore=fit]')
      fit.hidden = !d.plan?.fits || d.plan.fits >= d.plan.count
      if (!fit.hidden) set(fit, '改为 ' + d.plan.fits + ' 批')
    }
    const limit = d.goal || d.room + d.held
    const start = d.held / Math.max(1, limit)
    const bay = s.self.oreBay
    set(el('.assay-hold'), bay ? '矿物舱 ' + num(Math.ceil(bay.litres / 1000)) + ' / ' + num(bay.capacity) : '货舱 ' + num(items(s.self)) + ' / ' + num(s.self.capacity))
    set(el('.assay-progress span'), name(type(e)) + '　' + num(d.held) + ' / ' + num(limit))
    set(el('.assay-progress b'), d.why || (d.need > e.hp ? '可采 ' + num(e.hp) : '还需 ' + num(d.need)))
    el('.assay-track i').style.width = Math.min(100, 100 * start) + '%'
    el('.assay-track em').style.width =
      Math.min(100, (100 * (d.reachable + d.held)) / Math.max(1, limit)) + '%'
    const same = job && (job.goal || 0) === d.goal
    const change = s.self.action === 'mine' && s.self.target !== e.id
    order.disabled = !!(d.why || same)
    set(
      order,
      d.why ||
        (same
          ? s.self.sensors?.extracting
            ? '采集中'
            : '接近并锁定'
          : job
            ? d.goal
              ? '更新至 ' + num(d.goal) + ' 份'
              : '改为装满'
            : change
              ? '改采 ' + name(type(e))
              : d.goal
                ? '采集 ' + num(d.reachable) + ' 份'
                : '开始采集'),
    )
    order.title =
      d.why ||
      (same
        ? '可在状态条停止采集'
        : change
          ? '结束当前作业后，接近并采集此矿脉'
          : '自动接近并完成计时锁定，再在 2 km 内开采')
  }

  function showRecord(r, d) {
    const count = r.lines.length
    const sample = pointerCycle(graph, count, aimX)
    const row = sample != null ? r.lines[sample] : null
    set(el('.assay-output .assay-heading span'), '作业记录')
    set(
      el('.assay-output .assay-heading strong'),
      '入舱 ' + num(r.count) + ' 份 · ' + num(r.low + r.high) + ' 轮',
    )
    set(
      el('.assay-readout'),
      row
        ? '第 ' + (sample + 1) + ' 轮　+' + row.taken + ' 份　剩余电容 ' + row.energy
        : '共消耗 ' + r.spent + ' 电容' + (count ? '　结束时剩余 ' + r.energy : ''),
    )
    const tip =
      d.why === '原料已齐'
        ? '返港后可提交制造订单。'
        : r.result === 'full'
          ? '请返港卸货。'
          : '可调整目标或选择下一条矿脉。'
    set(el('.assay-condition'), tip)
    set(
      el('.assay-power [data-ore=normal] strong'),
      r.low + ' 轮 · ' + r.low * ordinaryDraw * r.miners + ' 电容',
    )
    set(
      el('.assay-power [data-ore=power] strong'),
      r.high + ' 轮 · ' + r.high * highDraw * r.miners + ' 电容',
    )
    for (const n of root.querySelectorAll('.assay-power button')) {
      n.disabled = true
      n.title = '已完成的作业'
      n.removeAttribute('aria-pressed')
    }
    markup(el('[data-ore=power] span'), icon('energy', 13) + ' 高功率')
    graph.setAttribute('aria-label', '已完成的各轮产量与剩余电容')
    plotCycles(graph, r, r.peak, r.initial, sample, '部分采样缺失，仅显示合计')
  }
  function showTrace(e, d, job, others) {
    el('.assay-graph').hidden = crystal(e)
    el('.assay-chance').hidden = !crystal(e)
    const record = !crystal(e) && !job && d.why && records.forTarget(e.id, d.held)
    const replay = record && ['原料已齐', '该矿已备齐', '货舱已满'].includes(d.why)
    el('.assay-output').classList.toggle('replay', !!replay)
    if (replay) return showRecord(record, d)
    set(el('.assay-output .assay-heading span'), '作业预报')
    graph.setAttribute('aria-label', '各轮产量与剩余电容预报')
    const gear = s.brief.stats
    const bonus = fieldAt(stars[s.scene.sector.id], orbitOf(s))
    let base = gear?.mine ?? vehicleSpec(s.catalog, s.self.class || 0).mine
    if (bonus != null && (orbitOf(s) === 2 || type(e) === bonus)) base += Math.max(1, Math.floor(base / 2))
    if (s.scene.sector.security < 0.5) base += 3
    const values = job
      ? { ...job, fraction: s.self.cellFraction || 0 }
      : {
          miners: gear?.equipment?.miners,
          fraction: s.self.cellFraction || 0,
          base,
          peak: base + Math.max(1, Math.floor(base / 2)),
          recharge: gear?.energy || 5,
        }
    const active = !!s.self.sensors?.extracting && !!job
    const high = el('[data-ore=power]')
    const normal = el('[data-ore=normal]')
    const boosted = job ? !!job.high : preset
    high.disabled = normal.disabled = !!(d.why && !job)
    pressed(high, boosted)
    pressed(normal, !boosted)
    normal.title = job ? '下轮起使用常规功率' : '计划以常规功率开始采集'
    const n = values.miners ?? 1
    set(
      normal.querySelector('strong'),
      n ? values.base + ' 份 · ' + n * ordinaryDraw + ' 电容' : '无可用采矿器',
    )
    set(high.querySelector('strong'), n ? values.peak + ' 份 · ' + n * highDraw + ' 电容' : '无可用采矿器')
    markup(
      high.querySelector('span'),
      icon('energy', 13) + (boosted ? (job ? ' 高功率 · 开' : ' 高功率 · 预选') : ' 高功率'),
    )
    high.title = boosted
      ? '切回常规功率'
      : (job ? '下轮起提升产量。' : '按下采集后以高功率开始。') + '电容不足时自动切回常规。'
    if (crystal(e)) {
      const mineral = moonType(e)
      const size = mineral ? 10 : 40
      const on = mineral || s.self.crystal?.stable > s.now()
      const rate = on ? 1 : 0.1
      const average = n ? Math.min(d.reachable, ((boosted ? values.peak : values.base) * rate) / size) : 0
      const whole = Math.floor(average),
        chance = average - whole
      const estimate = (x) => Math.min(d.reachable, (x * rate) / size).toFixed(3)
      set(el('.assay-output .assay-heading span'), '采收效率')
      set(
        el('.assay-output .assay-heading strong'),
        mineral ? '月矿 R' + moonGrade(mineral) + ' · 10 m³' : on ? '相位稳定 · 100%' : '相位偏移 · 10%',
      )
      if (n) {
        set(
          normal.querySelector('strong'),
          '均 ' + estimate(values.base) + ' 份 · ' + n * ordinaryDraw + ' 电容',
        )
        set(high.querySelector('strong'), '均 ' + estimate(values.peak) + ' 份 · ' + n * highDraw + ' 电容')
      }
      set(el('.assay-chance strong'), average.toFixed(3) + ' 份')
      el('.assay-chance i').style.setProperty('--fill', 100 * (chance || Math.min(1, average)) + '%')
      set(
        el('.assay-chance small'),
        chance ? whole + ' 份保底　·　' + (chance * 100).toFixed(2) + '% 再得 1 份' : '本轮 ' + whole + ' 份',
      )
      set(
        el('.assay-condition'),
        d.why || '每份 ' + size + ' m³。未满一份按比例抽取。实际结果受临时增益、可用电容与共享储量影响。',
      )
      return
    }
    const trace = productionTrace(values, d.why ? 0 : d.reachable, s.self.energy, boosted)
    const rounds = trace?.lines.length || 0
    set(
      el('.assay-output .assay-heading strong'),
      rounds
        ? (active ? '约 ' + (trace.ticks / 5).toFixed(1) + ' s · ' : '预计 ') + num(rounds) + ' 轮'
        : d.why || '作业完成',
    )
    const sample = pointerCycle(graph, rounds, aimX)
    const details = sample != null ? trace.lines[sample] : null
    plotCycles(graph, trace, values.peak, s.self.energy, sample, d.why || '无需继续采集')
    set(
      el('.assay-readout'),
      details
        ? '第 ' + (sample + 1) + ' 轮　+' + details.taken + ' 份　剩余电容 ' + details.energy
        : rounds
          ? '末轮 +' + trace.lines.at(-1).taken + ' 份　预计剩余电容 ' + trace.energy
          : '本舰可用 ' + num(d.held) + ' 份',
    )
    const note =
      d.need > e.hp
        ? '此处余量不足，采空后需要换矿。'
        : others
          ? others + ' 艘同采，预报按当前余量估算。'
          : trace.fallback
            ? '第 ' + trace.fallback + ' 轮预计回落至常规功率。'
            : !active
              ? '按当前电容估算，进入采集范围后校准。'
              : '按当前回充与储量预报，不含其他设备。'
    set(
      el('.assay-condition'),
      d.why
        ? d.why === '原料已齐'
          ? '返港后可提交制造订单。'
          : d.plan && d.plan.fits < d.plan.count
            ? '还缺 ' +
              num(d.plan.missing.reduce((n, r) => n + r.missing, 0)) +
              ' 份原料，余舱 ' +
              num(d.room) +
              (d.plan.fits ? ' 格。' : ' 格，请先卸货。')
            : d.short
              ? '可再装入 ' + num(d.room) + ' 份，请调低目标或先卸货。'
              : '可点选其他矿脉或调整采集计划。'
        : note,
    )
  }

  function displayList(rocks) {
    const target = el('.assay-rows')
    // Keep each key on the same button while another pilot is pressing
    // it. Use the deposit number for order; distances are live, not keys.
    const keys = rocks.map((r) => r.id).join('|')
    if (target.dataset.keys !== keys) {
      target.dataset.keys = keys
      markup(
        target,
        rocks
          .map(
            (r) => `<button data-rock="${esc(r.id)}" style="--ore:${tone(r)}">
        ${sampleIcon(r)}<span>${esc(r.name)}</span><small></small><strong></strong><i></i></button>`,
          )
          .join(''),
      )
    }
    for (const [i, e] of rocks.entries()) {
      const node = target.children[i]
      pressed(node, e.id === current)
      node.classList.toggle('working', s.self.action === 'mine' && e.id === s.self.target)
      const count = workers.get(e.id) || 0
      set(node.querySelector('small'), (count ? count + ' 艘 · ' : '') + dist(e.distance))
      set(node.querySelector('strong'), num(e.hp))
      node.querySelector('i').style.width = (100 * e.hp) / e.maxHp + '%'
    }
  }
  function refresh() {
    if (!active()) return
    if (blocked(s.self) || !s.scene || !s.brief || !s.me || grid !== address() || !s.features?.mining)
      return close()
    const rocks = s.entities.filter(valid).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
    if (!rocks.length) return close()
    workers.clear()
    for (const c of s.scene.cuts || [])
      if (c.ship !== s.id) workers.set(c.rock, (workers.get(c.rock) || 0) + 1)
    let e = find(current)
    if (s.selected !== current && find(s.selected)) {
      return show(find(s.selected), true)
    }
    if (!e) {
      // Do not replace a depleted rock with a different active button
      // under the pointer. Require explicit selection of another vein.
      order.disabled = true
      set(order, '矿脉已枯竭')
      set(el('.assay-head small'), '请在下方选择矿脉')
      root.classList.add('depleted')
      displayList(rocks)
      return
    }
    if (s.selected && s.selected !== current && s.target()?.kind !== 'asteroid') return close()
    if (parent.classList.contains('is-system')) return close()
    root.classList.remove('depleted')
    const item = type(e),
      job = live()
    const others = workers.get(e.id) || 0
    root.style.setProperty('--ore', tone(e))
    markup(el('.assay-ore'), sampleIcon(e, name(item)))
    set(el('.assay-head strong'), e.name)
    const lock = s.sensorTrack(e.id)
    const state = lock?.left ? (lock.waiting ? '待锁定' : '锁定中') : lock ? '已锁定' : ''
    set(
      el('.assay-head small'),
      [dist(e.distance), num(e.hp) + ' 份', others ? others + ' 艘同采' : state].filter(Boolean).join(' · '),
    )
    pressed(el('[data-act=lock]'), !!lock)
    const wide = el('[data-ore=wide]')
    const full = view.oreView() === current
    wide.hidden = !view.available || s.tactical
    wide.disabled = !full && e.distance > 4.98
    set(wide, full ? '近景' : '全景')
    pressed(wide, full)
    wide.title = full ? '返回本舰视角' : '5 km 内查看本舰、矿脉与同采舰船'
    const d = demand(e)
    drawDemand(e, d, job)
    showTrace(e, d, job, others)
    displayList(rocks)
  }
  function power(high) {
    const m = s.self,
      job = m?.mining
    if (m?.action !== 'mine' || !job?.run || job.result) return
    send('miningPower', {
      target: job.target,
      origin: s.scene.sector.id + 1,
      item: orbitOf(s),
      ref: job.run,
      value: (high ?? !job.high) ? 1 : 0,
    })
  }
  function commit() {
    const e = find(current)
    if (!e || blocked(s.self) || grid !== address() || s.selected !== current) return
    const d = demand(e)
    if (d.why) return toast(d.why, false)
    if (d.plan) stock.record(d.plan.id, d.plan.count)
    const job = live()
    const packet = {
      origin: s.scene.sector.id + 1,
      item: orbitOf(s),
      slot: e.variant || 0,
      target: e.id,
      value: d.goal,
      ref: job?.run || 0,
    }
    if (!job) packet.mode = preset ? 'high' : 'normal'
    route.interrupt()
    if (send('mineTo', packet) && innerWidth < 900) fold('List', true)
  }
  function handle(ev) {
    const b = ev.target.closest('button')
    if (!b || b.disabled) return
    const d = b.dataset
    if (d.rock) return show(find(d.rock), true)
    if (d.ore === 'survey') return survey()
    if (d.ore === 'crystals') {
      close()
      return panel.open('ship',{tab:'shipSystems',sysTab:'industry'})
    }
    if (d.ore === 'wide' && find(current)) {
      view.oreView(current)
      if (innerWidth < 900) fold('List', true)
      return refresh()
    }
    if (d.amount) return choose(d.amount)
    if (d.part != null) {
      const rock = nearby().find((r) => type(r) === +d.part)
      return rock ? show(rock, true) : panel.open('market', { item: +d.part })
    }
    const e = find(current)
    if (d.ore === 'power' || d.ore === 'normal') {
      const job = live()
      const next = d.ore === 'power' && !(job ? job.high : preset)
      if (job) return power(next)
      preset = next
      return refresh()
    }
    if (d.ore === 'start') return commit()
    if (d.ore === 'trade' && e)
      return panel.open('market', crystal(e) ? { tab: 'supply', product: type(e) } : { item: type(e) })
    if (d.ore === 'max' && e) {
      input.value = input.max
      return refresh()
    }
    if (d.ore === 'fit') {
      const plan = recipeState()
      if (plan?.fits && plan.fits < plan.count) {
        batches.value = String(plan.fits)
        prefer(recipeState())
        refresh()
      }
      return
    }
    if (d.ore === 'design') return design(selected())
    if (d.ore === 'forget') {
      const p = selected(),
        currentPlan = stock.read()
      if (p.id === currentPlan?.id && p.count === currentPlan.count) stock.clear()
      else stock.record(p.id, p.count)
      refresh()
      redraw()
    }
  }

  root.addEventListener('click', handle)
  root.addEventListener('input', (ev) => {
    if (ev.target === product) prefer(recipeState())
    refresh()
  })
  root.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && ev.target.matches('input')) {
      ev.preventDefault()
      ev.target.blur()
      order.focus()
    }
  })
  graph.addEventListener('pointermove', (ev) => {
    aimX = ev.clientX
    refresh()
  })
  graph.addEventListener('pointerleave', () => {
    aimX = null
    refresh()
  })
  back.addEventListener('click', close)
  return { toggle, close, active, refresh, power, design, stock, sample, sweep, workers }
}
