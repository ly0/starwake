import { flightWatch } from './flightwatch.js'
import { processorDeck } from './stationoptics.js'
import { deckOrders } from './deckorders.js'
import { updateDOM } from './controls.js'
import { icon, esc, num, item } from './chartkit.js'
import { metres } from './dropdata.js'
import {
  available,
  balance,
  board,
  contact,
  control,
  count,
  dataPanel,
  fireBlock,
  hardware,
  mark,
  seconds,
  status,
  tracking,
  whyLocked,
} from './battery.js'
import { sailings, escortStrip, bystanders } from './pierwatch.js'
import { rippleUnit, ripples, ripplePlot } from './rippleplot.js'
import { isArc, liveArc, arcConfirm, arcList } from './arcbridge.js'
import { bulwark } from './bulwark.js'

const layout = `<div class="bp-glass" title="拖动环视 · 滚轮缩放 · 双击复位"></div>
<div class="bp-marks" hidden></div>
<div class="bp-top"></div>
<div class="bp-lenses"></div>
<div class="bp-feed" role="status"></div>
<div class="bp-center">
  <div class="bp-escort"></div><div class="bp-traffic"></div><div class="bp-keys"></div>
</div>
<section class="bp-left"></section>
<section class="bp-right">
 <div class="bp-track"></div>
 <div class="bp-group"></div>
 <div class="bp-list" role="group" aria-label="港外目标"></div>
</section>
<div class="bp-bottom"><div class="bp-weapons"></div><div class="bp-fire"></div></div>`
export const wallRound = (h) => ['guidedBomb', 'batteryMissile'].includes(h?.shape)
export function arrival(h, e) {
  if (h?.shape === 'fortArc' || h?.shape === 'ripple') return seconds(h.fuseMS)
  if (!h?.next || !h.from || !h.to || !h.mark) return ''
  const gap = Math.max(0, Math.hypot(...h.from.map((x, i) => h.to[i] - x)) / 1e6 - (e?.rimM || 0) / 1000)
  const speed = Math.hypot(...h.next) / 1e6
  return speed > 0.001 ? '约 ' + seconds((1000 * gap) / speed) : ''
}
// A moving aim point can carry the danger area with it. A round without
// a target keeps flying but must no longer produce a false blast warning.
export function threat(m, id) {
  if (!m.hazards?.length) return []
  const me = m.entities.find((e) => e.id === id)
  if (!me || me.docked) return []
  return m.hazards
    .filter((h) => {
      if (h.shape === 'fortArc') return h.mark === id || h.arc?.includes(id)
      if (h.shape !== 'ripple' && (!wallRound(h) || !h.mark)) return false
      if (h.mark === id) return true
      return (
        h.radius &&
        h.to &&
        Math.hypot(h.to[0] / 1e6 - me.x, h.to[1] / 1e6 - me.y, h.to[2] / 1e6 - (me.z || 0)) * 1000 <=
          h.radius + (h.weapon === 5364 ? 0 : me.rimM || 0)
      )
    })
    .sort((a, b) => Number(b.mark === id) - Number(a.mark === id) || (b.radius || 0) - (a.radius || 0))
}
export function gunPost(s, { view, send, toast, hud, panel, catalog }) {
  const root = document.getElementById('gunpost')
  const box = document.getElementById('gun-relief')
  const alarm = document.getElementById('battery-warning')
  root.innerHTML = layout
  const el = (name) => root.querySelector('.bp-' + name)
  const write = (name, str) => updateDOM(el(name), str)
  const lens = bulwark(el('glass'), el('marks'), document.getElementById('world'))
  const deck = () => s.self?.defenseDeck
  const active = () => session > 0
  const src = new Map(),
    loads = new Map()
  let selection = '',
    slot = -1,
    session = 0,
    filter = false,
    exterior = false,
    tactical = false,
    relief = null,
    designate = null,
    salvo = null,
    voyage = null,
    v,
    t,
    r
  const wing = flightWatch()
  let drawer = '',
    tucked = false
  const dismiss = () => {
    if (box.open) box.close()
    relief = null
    salvo = null
    designate = null
    box.classList.remove('ripple-fix')
    box.style.removeProperty('--rip')
    voyage = null
  }
  const orders = deckOrders((p) => send('gunnery', p), toast)
  const signal = orders.signal
  function warning(m) {
    const inbound = threat(m, s.id)
    alarm.hidden = !inbound.length
    if (!inbound.length) return
    const h = inbound[0],
      e = m.entities.find((u) => u.id === h.mark)
    const name = m.entities.find((u) => u.id === h.sender)?.name
    const kind =
      h.shape === 'ripple'
        ? (ripples[h.weapon]?.[0] || '范围投射') + ' · 离开预警区'
        : h.shape === 'fortArc'
          ? h.mark === s.id
            ? '天弧锁定 · 首击'
            : '跳弧预警 · 第 ' + h.arc.indexOf(s.id) + ' 跳'
          : h.mark === s.id
            ? h.radius
              ? '制导炸弹来袭'
              : '城防导弹来袭'
            : '进入预估波及区'
    updateDOM(
      alarm,
      `${icon('target', 20)}<div><b>${kind} × ${inbound.length}</b> <time>${arrival(h, e)}</time>
 <small>${esc(name || '驻港火控')}${h.shape === 'fortArc' ? ' · 拉开舰距或跃迁' : h.radius ? ' · 半径 ' + metres(h.radius) : ''}</small></div>`,
    )
  }
  function open() {
    if (!deck()) return toast('本港没有授予驻港火控权限', false)
    const a = deck()
    if (a.reason) return toast(a.reason, false)
    if (active()) return
    if (a.helm && !a.watch) return toast('正在值守 · ' + a.helm, false)
    panel.close()
    catalog(s)
    if (a.watch) {
      relief = { ref: a.post, target: a.incumbent, runId: a.watch, mode: 'relieve' }
      box.innerHTML = `<h3 id="relief-title">接替驻港火控</h3><p>${esc(a.helm)} 正在值守 ${esc(s.self.dockName || '本港')}。接管会清除当前锁定并停止连射。已发射的弹药会继续飞行。</p>
 <div>${control('cancel', '取消')}${control('relieve', '确认接替', '', 'bp-blue')}</div>`
      box.showModal()
      box.querySelector('button').focus()
      return
    }
    signal({ ref: a.post, mode: 'claim' })
  }
  box.addEventListener('click', (e) => {
    const op = e.target.closest('button')?.dataset.bp
    if (!op) return
    if (op === 'accept' && voyage) {
      const item = Number(e.target.closest('button').dataset.level)
      const rate = v?.sail?.slots[item - 1]
      if (
        v?.session === voyage.runId &&
        v.sequence === voyage.trade &&
        rate &&
        !rate.need &&
        !v.sail.reason
      ) {
        if (
          signal({ ...voyage, item }) &&
          drawer === 'hangar' &&
          matchMedia('(max-width: 960px)').matches
        )
          tucked = true
      } else toast('班次或值守人已变更，请重新选择航班', false)
    }
    if (op === 'relieve' && relief) signal(relief)
    if (op === 'authorize' && designate) salvo = designate.confirm()
    if (op === 'authorize' && salvo) {
      const a = deck()
      const part = a?.racks?.find((m) => m.slot === salvo.slot)
      if (
        a?.session === salvo.runId &&
        a.sequence === salvo.trade &&
        (part?.clip.stamp || 0) === salvo.price &&
        part &&
        part.mount === salvo.item &&
        (salvo.mode === 'ripple'
          ? rippleUnit(part) && !fireBlock(s, a, part, null, src)
          : salvo.mode === 'ignite'
            ? isArc(part) &&
              salvo.target === t?.id &&
              !fireBlock(
                s,
                a,
                part,
                a.contacts?.find((c) => c.id === salvo.target),
                src,
              )
            : part.radius && !fireBlock(s, a, part, null, src))
      ) {
        signal(salvo)
      } else toast('射击条件已变化，请重新核对', false)
    }
    dismiss()
  })
  box.addEventListener('cancel', dismiss)
  function muster() {
    session = v.session
    exterior = s.exterior
    tactical = s.tactical
    s.exterior = true
    s.entryShot = null
    panel.close()
    s.rangeDial?.close(true)
    s.pointHelm?.cancel()
    view.mode(false)
    view.reset()
    root.hidden = false
    root.dataset.drawer = ''
    root.classList.toggle('bp-plan', !view.available)
    document.body.classList.add('fort-control', 'exterior')
    root.focus({ preventScroll: true })
    slot = -1
    selection = ''
    filter = false
    drawer = ''
    tucked = false
    wing.reset()
    orders.reset()
    loads.clear()
    lens.reset()
    if (!s.products)
      catalog(s).then(() => {
        if (active()) sync()
      })
  }
  function depart() {
    if (!active()) return
    if (salvo || voyage || designate) dismiss()
    s.perimeter = null
    lens.use(null)
    s.arcPlot = null
    root.hidden = true
    document.body.classList.remove('fort-control')
    session = 0
    orders.reset()
    src.clear()
    s.exterior = !!(exterior && s.self?.docked)
    document.body.classList.toggle('exterior', s.exterior)
    view.mode(!!tactical)
    view.reset()
    hud.redraw()
  }
  function disconnect() {
    dismiss()
    depart()
    alarm.hidden = true
  }
  function sync() {
    v = deck()
    if (
      relief &&
      (relief.ref !== v?.post || relief.runId !== v?.watch || relief.target !== v?.incumbent)
    ) {
      dismiss()
      if (!v?.session) toast('值守人已变更，请重新核对', false)
    }
    if (!v?.session || !s.self?.docked) return depart()
    if (active() && v.session !== session) depart()
    if (!active()) muster()
    src.clear()
    for (const e of s.entities || []) src.set(e.id, e)
    const a = v.contacts || [],
      u = v.spec
    t = a.find((c) => c.id === selection)
    // Never retarget a fire button if its contact vanishes while held.
    if (!t && !selection && a.length)
      t =
        a.find((c) => c.left >= 0) ||
        a.find((c) => !c.reason && ['pirate', 'raider', 'warden'].includes(src.get(c.id)?.kind)) ||
        a.find((c) => src.get(c.id)?.kind === 'player') ||
        a.find((c) => !c.reason) ||
        a[0]
    if (t) selection = t.id
    r = v.racks?.find((m) => m.slot === slot) || v.racks?.[0]
    slot = r?.slot ?? -1
    const compatible = available(s, r)
    if (r && !compatible.some((c) => c.id === loads.get(slot)))
      loads.set(
        slot,
        r.clip.charge || compatible.find((c) => count(v, c.id) > 0)?.id || compatible[0]?.id,
      )
    orders.receive(v, (p, q) => {
      if (p.mode === 'halt') return !!q.target
      if (p.mode === 'load' || p.mode === 'unload')
        return (
          !q.next && !q.loading && !q.target && (p.mode === 'unload' || p.origin === loads.get(q.slot))
        )
      return !q.radius && !isArc(q) && p.target === t?.id && !fireBlock(s, v, q, t, src)
    })
    const picked = loads.get(slot)
    const watch = a.filter((c) => c.left >= 0)
    const repeat = v.racks?.filter((q) => q.target)?.length || 0
    const home = esc(s.self.dockName || src.get(v.host)?.name || '港口')
    s.perimeter = r?.radius ? { host: v.host, radius: r.radius, exposed: r.exposed || 0 } : null
    if (designate) {
      if (
        designate.rev !== v.sequence ||
        designate.slot !== r?.slot ||
        designate.mount !== r.mount ||
        fireBlock(s, v, r, null, src)
      ) {
        dismiss()
        toast('投射条件已变化，请重新标定', false)
      } else designate.refresh(v)
    }
    if (salvo) {
      if (
        salvo.runId !== session ||
        salvo.trade !== v.sequence ||
        salvo.slot !== r?.slot ||
        salvo.item !== r?.mount ||
        (r.clip.stamp || 0) !== salvo.price ||
        (salvo.mode === 'ignite' && salvo.target !== t?.id) ||
        fireBlock(s, v, r, salvo.mode === 'ignite' ? t : null, src)
      ) {
        dismiss()
        toast('当前机架已变化，已取消射击确认', false)
      } else if (salvo.mode === 'ignite') {
        box.querySelector('[data-arc-counter]').textContent = t.arc.length
        updateDOM(box.querySelector('[data-watchlist]'), arcList(v, r, t.arc, src))
      } else {
        box.querySelector('[data-risk]').textContent = r.exposed || 0
        box.querySelector('[data-safe]').textContent = r.sheltered || 0
        updateDOM(box.querySelector('[data-watchlist]'), bystanders(v, src))
      }
    }
    if (
      voyage &&
      (voyage.runId !== v.session || voyage.trade !== v.sequence || !v.sail || v.sail.reason)
    ) {
      dismiss()
      toast(v.sail?.reason || '值守状态已变化，请重新确认航班', false)
    }
    const crossing = s.scene?.convoy
    const pier = crossing?.arrival?.host === v.host ? crossing : null
    const discharge = liveArc(s, v)
    const route = discharge?.arc || (isArc(r) ? t?.arc : null)
    lens.use(v, t, pier, route)
    s.arcPlot = route && !discharge ? route : null
    write('escort', escortStrip(s, v, t, src, lens.camera()))
    const optics = (u.optics?.items.length || 0) + (u.trim?.panels?.length || 0)
    if ((drawer === 'optics' && !optics) || (drawer === 'hangar' && !v.hangar)) drawer = ''
    const tubes = v.hangar?.tubes || []
    const sorties = tubes.filter((u) => u.live)
    if (drawer !== 'hangar') tucked = false
    root.classList.toggle('fw-tucked', tucked)
    const air = drawer === 'hangar' && s.products ? wing.render(s, v, src, t, lens.camera()) : null
    write(
      'top',
      `<strong>${icon('target', 24)}驻港火控</strong>
 <div class="bp-home">${home}</div>
 <div class="bp-spec"><span>扫描 ${u.resolution} mm</span><span>锁距 ${metres(u.distance)}</span>
 <span>通道 ${watch.length} / ${u.locks}</span></div>
 ${optics ? control('optics', icon('equipment', 16) + '<span>改装 </span>' + optics, '', 'bp-optics', `aria-label="驻防改装" aria-expanded="${drawer === 'optics'}"`) : ''}
 ${tubes.length ? control('hangar', icon('drone', 17) + '<span>中队</span><b>' + sorties.length + ' / ' + tubes.length + '</b>', '', 'fw-toggle', `aria-label="城防中队" title="城防中队 [G] · ${sorties.length} 队在外" aria-expanded="${drawer === 'hangar'}"`) : ''}
 <div class="bp-shield" title="建筑武器保持完全保护，无法解除">${icon('shield', 15)}<span>完全保护</span></div>
 ${control('release', icon('undock', 15) + '交还火控', '', 'bp-leave', 'title="交还火控 [Esc] · 召回中队，在途弹药继续飞行"')}`,
    )
    write(
      'lenses',
      watch
        .map((c) =>
          control(
            'select',
            `<i>${icon('target', 14)}</i><span>${esc(mark(src, c.id))}</span>
 <b>${c.left ? tracking(c.left) : metres(c.range)}</b>`,
            '',
            c.left ? 'bp-seeking' : 'bp-fixed',
            `data-mark="${esc(c.id)}" data-key="l${esc(c.id)}" aria-pressed="${c === t}"`,
          ),
        )
        .join(''),
    )
    write(
      'keys',
      (air
        ? control(
            'wingControls',
            icon('drone', 15) + (tucked ? '展开指令' : '收起指令'),
            '',
            '',
            `aria-expanded="${!tucked}"`,
          )
        : control(
            'mag',
            icon('cargo', 15) + (r?.cost ? '机架' : '弹仓'),
            '',
            '',
            `aria-pressed="${drawer === 'mag'}"`,
          )) +
        control(
          'reset',
          icon('focus', 15) + (lens.track() || lens.camera() || lens.wide() ? '港区' : '复位'),
        ) +
        control(
          'list',
          icon('scan', 15) + '目标 ' + a.length,
          '',
          '',
          `aria-pressed="${drawer === 'list'}"`,
        ),
    )
    write(
      'group',
      `<h3>港外目标 · ${a.length}${control('filter', filter ? '仅许可' : '全部', '', '', `aria-pressed="${filter}" title="保留当前选择与已有锁定"`)}</h3>`,
    )
    write('list', board(s, v, t, src, filter))
    write('track', contact(s, v, t, src, lens.track()))
    write(
      'left',
      air?.panel ||
        balance(v, r) +
          (s.products
            ? drawer === 'optics'
              ? processorDeck(s, v)
              : dataPanel(s, v, r, picked, t, src)
            : titleCatalog()),
    )
    write('weapons', air?.tubes || hardware(s, v, r))
    write('fire', air?.bar || status(s, v, t, r, src))
    root.dataset.drawer = drawer
    root.dataset.firing = String(repeat)
    const flights = (s.scene?.hazards || []).filter((h) => wallRound(h) && h.sender === v.host)
    const changeView = route?.length
      ? control('chain', lens.wide() ? '返回港区' : '弧链全景', '', '', `aria-pressed="${lens.wide()}"`)
      : ''
    const flying =
      flights.find((h) => h.key === lens.salvo()) ||
      flights.find((h) => t && h.mark === t.id) ||
      flights[0]
    write(
      'traffic',
      discharge
        ? `<b>${icon('attack', 16)}天弧 · ${seconds(discharge.fuseMS)}</b><span>${esc(mark(src, discharge.mark))} · 预计 ${discharge.arc?.length || 0} 艘</span>${changeView}`
        : changeView
          ? `<b>跳弧预判</b> <span>${route.length} 艘</span>${changeView}`
          : flying
            ? `<b>${icon('attack', 16)}在途 ${flights.length}</b> <span>${esc(item(s, flying.weapon)?.name.split(' · ')[0] || '弹药')}
 ${flying.mark ? ' → ' + esc(mark(src, flying.mark)) + ' ' + arrival(flying, src.get(flying.mark)) : ' · 失去制导'}</span>${control('salvo', lens.salvo() ? '返回' : '随弹观察', '', '', `data-round="${flying.key}"`)}`
            : '',
    )
    const hit = s.impacts?.findLast(
      (e) =>
        (e.source === v.host || sorties.some((u) => u.live === e.source)) &&
        e.amount > 0 &&
        performance.now() * 0.001 - e.start < 2.8,
    )
    write(
      'feed',
      hit
        ? `<b>${num(hit.amount)} ${hit.effect === 'siphon' ? 'GJ</b> 中和' : 'HP</b> 命中'} ${esc(mark(src, hit.victim))}`
        : '',
    )
  }
  function titleCatalog() {
    return s.productIssue ? control('retry', '重新读取弹药目录') : '正在同步公共储罐…'
  }
  function choose(id) {
    if (!v.contacts?.some((c) => c.id === id)) return
    selection = id
    sync()
  }
  function order(mode, unit = r, aim = t?.id) {
    if (!active() || box.open || deck()?.session !== session) return
    const packet = { mode, ref: v.post, runId: session, trade: v.sequence }
    const ripple = rippleUnit(unit) && (mode === 'once' || mode === 'repeat')
    const wide = unit?.radius && (mode === 'once' || mode === 'repeat')
    if (ripple) {
      if (mode === 'repeat') return toast('涟波投射需逐次标定坐标', false)
      const why = fireBlock(s, v, unit, null, src)
      if (why) return toast(why, false)
    } else if (wide) {
      const why = fireBlock(s, v, unit, null, src)
      if (why) return toast(why, false)
      packet.mode = mode === 'once' ? 'scatter' : 'scatterRepeat'
    } else if (['lock', 'unlock', 'once', 'repeat'].includes(mode)) {
      if (!aim || aim !== t?.id) return toast('请重新选择目标', false)
      packet.target = aim
      if (mode === 'lock') {
        const why = whyLocked(v, t)
        if (why) return toast(why, false)
      }
      if (mode === 'repeat' || mode === 'once') {
        const why = fireBlock(s, v, unit, t, src)
        if (why) return toast(why, false)
      }
    }
    if (['load', 'unload', 'once', 'repeat', 'halt'].includes(mode)) {
      if (!unit) return
      const m = unit.clip
      Object.assign(packet, {
        slot: unit.slot,
        item: unit.mount,
        charge: m.charge || 0,
        price: m.stamp || 0,
        value: m.units || 0,
      })
      if (mode === 'load') packet.origin = loads.get(unit.slot)
    }
    if (ripple) {
      designate = ripplePlot(box, s, v, unit, src, t, packet, control)
      if (!designate) return toast('等待建筑位置同步', false)
      box.showModal()
      box.querySelector('[data-bp="cancel"]').focus()
      return
    }
    if (isArc(unit) && mode === 'repeat') return toast('天弧只可单次放电', false)
    if (isArc(unit) && mode === 'once') {
      packet.mode = 'ignite'
      salvo = packet
      box.innerHTML = arcConfirm(s, v, unit, t, src, control)
      box.showModal()
      box.querySelector('[data-bp="cancel"]').focus()
      return
    }
    if (wide) {
      const a = item(s, unit.mount)
      salvo = packet
      box.innerHTML = `<h3 id="relief-title">${mode === 'once' ? '点防御齐射' : '持续点防御'} · 友舰风险</h3>
        <p>${esc(a.name)} 将向建筑外缘 ${metres(unit.extent || a.stats.radiusM)} 内全向开火。<br>
        可见目标中有 <b data-risk>${unit.exposed || 0}</b> 个可能被击中，另有 <b data-safe>${unit.sheltered || 0}</b> 个受保护。隐形舰船也可能受损。</p>
        <ul data-watchlist aria-label="当前预计会击中的可见目标">${bystanders(v, src)}</ul>
        <p>每轮消耗 <b>${num(a.stats.salvoUnits)} 发</b> 和 <b>${num(unit.cost)} GJ</b>。${mode === 'repeat' ? '每 ' + seconds(unit.delay) + ' 再次齐射，自动从公共储罐补弹。按 X 全部停火。' : '本次发射一轮。'}目标进出会改变实际命中。</p>
        <div>${control('cancel', '取消')}${control('authorize', mode === 'once' ? '确认齐射' : '确认持续齐射', '', 'bp-danger')}</div>`
      box.showModal()
      box.querySelector('button').focus()
      return
    }
    signal(packet)
  }
  root.addEventListener('click', (e) => {
    e.stopPropagation()
    const button = e.target.closest('button')
    if (!button || button.disabled || !active()) return
    const d = button.dataset
    if (d.bp?.startsWith('tube') || d.bp?.startsWith('fw')) {
      if (drawer !== 'hangar' || box.open || deck()?.session !== session) return
      wing.handle(e, button, v, t, lens, signal, toast)
      if (d.bp === 'fwLook') tucked = !!lens.camera()
      if (d.bp === 'fwTube') tucked = false
      return sync()
    }
    switch (d.bp) {
      case 'wingManifest':
      case 'manifest':
        if (box.open || !v.sail || v.sail.reason || !s.catalog?.convoys) return
        voyage = { mode: 'escort', ref: v.post, runId: session, trade: v.sequence }
        box.innerHTML = sailings(s, v)
        box.showModal()
        box.querySelector('[data-bp="cancel"]').focus()
        return
      case 'chain':
        lens.overview()
        drawer = ''
        break
      case 'accompany': {
        const c = s.scene?.convoy
        if (c?.arrival?.host === v.host && src.has(c.id)) lens.accompany(c.id)
        drawer = ''
        break
      }
      case 'engage':
        if (!s.scene?.convoy?.arrival?.raiders?.some((a) => a.id === d.mark)) return
        choose(d.mark)
        if (t?.id === d.mark && t.left < 0) order('lock', r, t.id)
        return
      case 'select':
        choose(d.mark)
        if (e.ctrlKey || e.metaKey) order(t?.left < 0 ? 'lock' : 'unlock', r, d.mark)
        return
      case 'rack':
        slot = +d.slot
        break
      case 'charge':
        loads.set(slot, +d.item)
        break
      case 'reset':
        lens.reset()
        drawer = ''
        break
      case 'salvo':
        if (lens.salvo()) lens.reset()
        else if (s.scene?.hazards?.some((h) => h.key === +d.round && h.sender === v.host))
          lens.follow(+d.round)
        drawer = ''
        break
      case 'track':
        lens.reset(!lens.track())
        drawer = ''
        break
      case 'wingControls':
        if (drawer === 'hangar') tucked = !tucked
        break
      case 'hangar':
      case 'mag':
      case 'optics':
      case 'list':
        drawer = drawer === d.bp ? '' : d.bp
        break
      case 'filter':
        filter = !filter
        break
      case 'retry':
        catalog(s).then(sync)
        break
      default:
        return order(d.bp, r, d.aim)
    }
    sync()
  })
  function key(e) {
    if (!active() || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return
    e.stopImmediatePropagation()
    if (box.open) {
      if (e.key === 'Escape') {
        e.preventDefault()
        dismiss()
      } else if (e.code === 'KeyX') {
        dismiss()
        order('cease')
      } else if (/^F[1-8]$/.test(e.key)) e.preventDefault()
      return
    }
    if (['Tab', 'Enter', ' '].includes(e.key)) return
    e.preventDefault()
    if (e.repeat) return
    if (e.key === 'Escape') {
      if (drawer) {
        drawer = ''
        sync()
      } else order('release')
      return
    }
    if (e.code === 'KeyL' && t) return order(t.left < 0 ? 'lock' : 'unlock')
    if (e.code === 'KeyX') return order('cease')
    if (e.code === 'KeyC' && t) {
      lens.reset(!lens.track())
      drawer = ''
      return sync()
    }
    if (e.code === 'KeyG' && v.hangar) {
      drawer = drawer === 'hangar' ? '' : 'hangar'
      return sync()
    }
    if (drawer === 'hangar' && v.hangar) {
      if (e.code === 'KeyR') el('fire').querySelector('[data-bp="tubeRecall"]')?.click()
      if (/^F[1-5]$/.test(e.key)) {
        const i = +e.key.slice(1) - 1
        if (v.hangar.tubes[i]) {
          if (e.shiftKey) {
            if (!wing.toggle(v, i)) toast('请同时选择在外中队，或同时选择待命中队', false)
          } else wing.pick(i)
          tucked = false
        }
        sync()
      }
      return
    }
    if (e.code === 'KeyR' && r) return order('load')
    if (/^F[1-8]$/.test(e.key)) {
      const q = v.racks?.[Number(e.key.slice(1)) - 1]
      if (q) {
        slot = q.slot
        if (drawer === 'optics') drawer = ''
        sync()
        order(q.target ? 'halt' : e.shiftKey ? 'repeat' : 'once', q)
      }
    }
  }
  window.addEventListener('keydown', key, true)
  return {
    active,
    open,
    salvo: lens.salvo,
    sync,
    disconnect,
    warning,
    viewpoint: lens.viewpoint,
    labels: lens.labels,
  }
}
