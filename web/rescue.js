import { icon, num, escapeHTML as esc } from './icons.js'
import { cols, section, fly, go, KV } from './controls.js'
import { localBounds, unobstructed } from './localorbit.js'
import { orbitOf } from './astrometry.js'

const hz = 5
const callSign = 'TT-41'
const wait = (sec) =>
  String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(Math.ceil(sec) % 60).padStart(2, '0')
const value = (node, str) => {
  if (node.textContent !== str) node.textContent = str
}
const pc = (n) => (Math.min(1, Math.max(0, n)) * 100).toFixed(2) + '%'
const total = (pods, match, field = 'people') => pods.reduce((n, b, i) => n + (match(i) ? b[field] : 0), 0)
const seat = ['01', '02', '03']
const gap = (n) => (n == null ? '—' : n.toFixed(2) + ' km')
const rate = (n) => (n == null ? '—' : Math.ceil(n) + ' m/s')
const busy = new Set(['spool', 'standby', 'align', 'cross', 'slip', 'jump', 'receive', 'dock'])
export function duty(s) {
  const rules = s.catalog.rescue,
    { pods } = rules
  const log = s.brief?.career?.rescue || {}
  const signal = s.scene?.rescue
  const port = s.entities.find((e) => e.kind === 'station')
  const ship = signal && s.entities.find((e) => e.id === signal.id)
  const live = !!(ship && !signal.finished && signal.left > 0)
  const boarded = (i) => !!(log.mask & (1 << i))
  const people = total(pods, boarded)
  const pay = total(pods, boarded, 'pay')
  const ready = Math.max(0, (log.ready || 0) - s.now())
  const other = !!people && log.incident !== signal?.id
  const available = total(pods, (i) => !signal?.pods[i]?.done)
  const docked = s.self.docked
  const active = signal?.pods.findIndex((q) => q.owner === s.id && !q.done) ?? -1
  const held = live && s.self.target === ship.id && s.self.action === 'hold' && s.self.orbitKm === 3
  const blocked = busy.has(s.self.action)
  const distance = !docked ? ship?.distance : null,
    speed = !docked ? ship?.vector?.speed : null
  const time = Math.max(0, Math.ceil((signal?.left || 0) / hz))
  return {
    rules,
    cruise: s.self.maxSpeed,
    log,
    signal,
    ship,
    port,
    live,
    ready,
    other,
    available,
    docked,
    active,
    held,
    blocked,
    distance,
    speed,
    time,
    people,
    pay,
    boarded,
  }
}

// A readiness indication is advisory. The server verifies both bounds on
// receipt and every simulation step, including the cabin's approach.
export function limits(d, i) {
  const b = d.rules.pods[i],
    q = d.signal?.pods[i]
  if (q?.done) return '已撤离'
  if (q?.back) return '返航 ' + Math.ceil(q.back / hz) + 's'
  if (q?.owner) return '接驳中'
  if (!d.live || d.other || d.ready) return '等待'
  if (d.signal.left < (b.seconds + d.rules.link) * hz) return '时间不足'
  if (d.docked) return '待离港'
  if (d.blocked) return '航行中'
  if (d.active !== -1) return '待接驳'
  if (d.distance == null || d.speed == null) return '测量中'
  if (d.distance < d.rules.near) return '过近'
  if (d.distance > b.range) return '靠近'
  if (d.speed > b.speed) return '减速'
  return ''
}

export function render(s) {
  const d = duty(s),
    r = d.rules
  const summary = d.people
    ? '已接回 ' + d.people + ' 人'
    : !d.port
      ? '前往空间站'
      : d.ready
        ? '补给中 ' + wait(d.ready)
        : d.live
          ? '等待撤离 ' + d.available + ' 人'
          : d.signal
            ? '本轮搜救结束'
            : '等待应答'
  const action = fly(
    'rescueDesk',
    d.people && (d.docked || d.other || !d.live)
      ? '查看移交清单'
      : d.live && !d.ready
        ? '进入搜救现场'
        : '打开搜救信道',
    null,
    'primary',
  )
  const side =
    section('港务救援', icon('rescue', 17)) +
    `<div class="rx-unit">${icon('rescue', 36)}<div><small>白滩测星院</small><b>鲸灯搜救</b></div></div>
 <div class="rx-stats">${KV('累计移交', num(d.log.saved) + ' 人')}${KV('本船接回', d.people + ' 人')}${KV('待结报酬', num(d.pay) + ' CR')}</div>
 <div class="rx-where"><strong>${esc(d.port?.name || '本航区没有空间站')}</strong><p>${summary}</p>${d.port || d.people ? action : fly('orbits', '查找停靠点')}</div>`
  const main = `<article class="rx-brief">
 <div class="rx-hero">
 <div><small>${callSign}　/　潮汐观测船</small><h2>最后一班值更</h2>
 <p>“这里是鲸灯。左侧三片光帆无法展开，观测台已撤空。请求接应十二名船员。”</p></div>
 <div class="model-holder" role="img" aria-label="鲸灯观测船" data-persist data-model="18" style="--portrait:url('media/hulls/18.webp')"></div></div>
 ${section('撤离顺序自选', '<small>单人或多人　/　' + r.seconds / 60 + ' 分钟</small>')}
 <div class="rx-contracts">${r.pods.map((b, i) => `<div><span>${seat[i]}</span><b>${b.name} <small>${b.people} 人</small></b><span>${b.range.toFixed(1)} km 内</span><span>≤ ${b.speed} m/s</span><span>${r.link + b.seconds} 秒</span><strong>${num(b.pay)} CR</strong></div>`).join('')}</div>
 <div class="rx-plan">
 <div><b>01　接听求救</b><p>在任一空间站航区按 Alt+K，接通信道。同处这座港口的飞行员可以分头接应，每舱只需一艘船。</p></div>
 <div><b>02　并航接驳</b><p>保持 3 km 或手动配速。须留出 ${r.near} km 间隔。校准和转移全程都要控制相对速度，超限可重试。</p></div>
 <div><b>03　返港移交</b><p>登船的人员不占货舱。可继续接驳，也可在任意港口一并移交，领取报酬。移交后补给 ${r.rest / 60} 分钟。</p></div>
 </div>
 <div class="rx-next">${go('scan', '查看舰型档案', { tab: 'signals', item: 18 })}${d.port || d.people ? action : fly('orbits', '查找停靠点')}</div></article>`
  return cols(side, main, 'rescue-office')
}

function layout(rules) {
  return `<header>${icon('rescue', 17)}<strong>鲸灯搜救</strong><time></time>
 <button data-rx="brief" title="查看救援说明" aria-label="查看救援说明">${icon('info', 16)}</button>
 <button data-rx="fold" title="收起或展开" aria-label="收起或展开">${icon('minus', 15)}</button>
 <button data-rx="close" title="关闭信道 [Esc]" aria-label="关闭搜救信道">${icon('close', 14)}</button></header>
 <div class="rx-work">
 <div class="rx-cover"><img alt="鲸灯" src="media/hulls/18.webp"/><div><small>${callSign}　/　潮汐观测船</small><strong>求救呼叫</strong><em></em></div></div>
 <div class="rx-state"><div><span>间距</span><b></b><i><u></u></i></div>
 <div><span>相对速度</span><b></b><i><u></u></i></div>
 <button data-rx="group" hidden title="同时观察本地接应船与救生舱">${icon('fleet', 16)}<span>全队</span></button>
 <button data-rx="pair" title="将两船放进同一画面">${icon('focus', 16)}<span>同框</span></button></div>
 <canvas class="rx-podplot" aria-label="接驳侧视图" role="img" hidden></canvas>
 <div class="rx-hint" role="status"></div>
 <div class="rx-actions">
 <button data-rx="answer">${icon('link', 16)} 接听求救</button>
 <button data-rx="follow">${icon('hold', 16)}<span>并航 · 3 km</span></button>
 <button data-rx="vectors" title="比较惯性轨迹 [Alt+R]">并航仪</button>
 </div>
 <div class="rx-cabins">${rules.pods
   .map(
     (b, i) => `<div data-cabin="${i}">
 <span>${seat[i]}</span>
 <div><strong>${b.name} <small>${b.people} 人</small></strong><em>${b.range.toFixed(1)} km · ${b.speed} m/s</em></div>
 <div class="rx-description"><b>${b.seconds + rules.link} s</b><em>${num(b.pay)} CR</em></div>
 <button data-rx="take" data-slot="${i}" aria-label="接驳${b.name}">接驳</button><i><u></u></i>
 </div>`,
   )
   .join('')}</div>
 </div>
 <footer><div><strong></strong><em></em></div>
 <button data-rx="dock">${icon('dock', 16)} 返港</button>
 <button data-rx="deliver">移交</button>
 <button data-rx="ports">找港口</button>
 </footer>`
}

function guidance(d) {
  const { people, live, ready, ship, available, active, docked, signal, port, rules, other, blocked, held } =
    d
  if (people && docked) return '确认移交后开始 ' + rules.rest / 60 + ' 分钟补给。'
  if (people && (!live || other || !available))
    return port ? '撤离人员已登船。停靠后交给医疗队。' : '请停靠任一空间站，再向医疗队移交。'
  if (!port) return '请先前往空间站航区。'
  if (ready) return '医疗队正在补给，' + wait(ready) + ' 后可出动。'
  if (!live)
    return ship
      ? '港务队已接管，等待鲸灯离开。'
      : '校准 ' + rules.link + ' 秒后转移。保持间距，超限时救生舱将自行返回。'
  if (active < 0 && d.cruise < 350 && !blocked && (docked || !held))
    return '鲸灯巡航约 300–345 m/s。本舰巡航 ' + num(d.cruise) + ' m/s，建议换乘快速舰船，或在航线前方接应。'
  if (docked) return '离港后跟随鲸灯，或自行调整航向。'
  if (blocked) return '当前正在航行，抵达后可重新接驳。'
  if (active >= 0) {
    const q = signal.pods[active],
      b = rules.pods[active]
    const step = q.time || 0
    return (
      b.name +
      ' · ' +
      (step < rules.link * hz ? '校准中' : '转移中') +
      '　' +
      (b.seconds + rules.link - step / hz).toFixed(1) +
      ' s　保持并航'
    )
  }
  if (rules.pods.some((b, i) => !limits(d, i))) return '选择舱位接驳。全程保持间距与相对速度。'
  if (rules.pods.every((b, i) => signal.pods[i].done || signal.pods[i].owner)) return '其他舰船正在接驳。'
  if (
    rules.pods.every(
      (b, i) => signal.pods[i].done || signal.pods[i].owner || signal.left < (b.seconds + rules.link) * hz,
    )
  )
    return '剩余时间不足，请等待下一轮搜救。'
  if (d.distance < rules.near) return '太近了，保持至少 ' + rules.near + ' km 间距。'
  if (held) return '正在追平速度。接驳前请留出减速距离。'
  return '建议保持 3 km。接驳时请留出 ' + rules.near + ' km 间距。'
}

export function rescueDesk(s, { view, send, select, act, toast, route, makeSpace, audio, panel }) {
  const root = document.querySelector('#rescue'),
    entry = document.querySelector('#call-rescue')
  const get = (q) => root.querySelector(q)
  const cmd = (name) => get('[data-rx="' + name + '"]')
  let tracking = '',
    folded = false,
    last,
    pending = '',
    receipt,
    feedback = 0,
    callAfter = 0
  const present = () => !!(s.features?.rescue && s.scene && s.catalog?.rescue && s.me && s.self)
  const invisible = () => root.hidden
  let panelBox,
    guests = [],
    fleet = true
  const measure = () => {
    panelBox = root.hidden ? null : root.getBoundingClientRect()
  }
  const sizes = new ResizeObserver(measure)
  sizes.observe(root)
  window.addEventListener('resize', measure)
  function viewport(w, h) {
    if (root.hidden || !panelBox) return
    const bounds = localBounds(w, h)
    // The condensed console carries its own camera controls, so on a
    // short mobile screen the title no longer reserves a second row.
    if (!folded && w < 900 && h <= 685 && root.dataset.stage === 'flight') {
      bounds.top = Math.min(bounds.top, w < 650 && h >= 540 ? 118 : 100)
    }
    return unobstructed(bounds, panelBox)
  }
  function close() {
    if (invisible()) return false
    root.hidden = true
    entry.setAttribute('aria-expanded', 'false')
    pending = ''
    if (tracking && view.wingFocus() === tracking) view.leaveWorld()
    tracking = ''
    guests = []
    return true
  }
  function sync() {
    if (!present()) {
      entry.hidden = true
      close()
      return
    }
    const d = duty(s)
    const {
      log,
      signal,
      ship,
      available,
      port,
      people,
      pay,
      active,
      live,
      ready,
      blocked,
      docked,
      held,
      other,
      time,
      rules,
    } = d
    entry.hidden = !(port || people)
    const activeMission = (live && !ready) || people > 0
    entry.classList.toggle('rx-live', activeMission)
    value(
      entry.querySelector('b'),
      people ? people + ' 人在船' : ready ? '补给 ' + wait(ready) : live ? wait(time) : '接听求救',
    )
    if (last && last.id === s.id && last.score < (log.saved || 0) && last.people) {
      receipt = { id: s.id, n: (log.saved || 0) - last.score, amount: last.pay }
      feedback = performance.now() + 15000
      if (!invisible()) audio.cue('reward')
    }
    if (!invisible() && last && people > last.people && last.id === s.id) audio.cue('reward')
    const moving = active !== -1 && !!signal?.pods[active].point
    if (last?.id === s.id && !invisible()) {
      if (live && last.key !== signal.id) audio.cue('distress')
      if (active !== -1 && last.active !== active) audio.cue('equalize')
      if (moving && !last.moving) audio.cue('evacuation')
      if (last.active !== -1 && active === -1 && live && !signal.pods[last.active]?.done) audio.cue('recall')
    }
    last = { score: log.saved || 0, people, pay, id: s.id, active, key: signal?.id, moving }
    if (invisible()) return
    if (!port && !people) {
      close()
      return
    }
    if (!ship || ship.id !== tracking) tracking = ''
    if (!live || pending !== ship.id) pending = ''
    if (pending && ship && live && !docked && held && pending === ship.id) {
      pending = ''
      if (s.selected !== ship.id) select(ship.id)
      if (view.available && !s.tactical && view.wingFocus() !== ship.id) pair(ship)
    }
    if (ship && signal && !docked) {
      // Include cabin owners first, then pilots already holding station
      // nearby. Distant passers-by must not pull the camera across the grid.
      const owners = signal.pods.map((q) => q.owner)
      guests = s.entities
        .filter(
          (e) =>
            e.kind === 'player' &&
            e.id !== s.id &&
            !e.docked &&
            (owners.includes(e.id) || (e.action === 'hold' && e.target === ship.id)) &&
            Math.hypot(e.x - ship.x, e.y - ship.y, (e.z || 0) - (ship.z || 0)) <= 7,
        )
        .sort(
          (a, b) => Number(owners.includes(b.id)) - Number(owners.includes(a.id)) || a.id.localeCompare(b.id),
        )
        .slice(0, 5)
        .map((e) => e.id)
    } else guests = []
    const paid = receipt?.id === s.id && performance.now() < feedback && ready
    const can = live && !other && !ready
    const flying = can && !docked
    const focus = flying && view.available && view.wingFocus() === ship.id
    root.dataset.stage = paid
      ? 'paid'
      : docked && people
        ? 'arrival'
        : flying
          ? 'flight'
          : activeMission
            ? 'duty'
            : 'call'
    root.dataset.target = ship?.id || ''
    root.classList.toggle('rx-mini', folded)
    value(
      get('header time'),
      ready
        ? wait(ready)
        : people && docked
          ? '待移交'
          : live
            ? wait(time)
            : people
              ? '待移交'
              : signal
                ? '已结束'
                : wait(rules.seconds),
    )
    value(
      get('header strong'),
      folded
        ? active >= 0
          ? rules.pods[active].name + ' · 接驳'
          : people
            ? '已接 ' + people + ' 人'
            : '鲸灯 · ' + (live ? available + ' 人' : '搜救')
        : '鲸灯搜救',
    )
    get('.rx-cover').hidden = flying
    value(
      get('.rx-cover strong'),
      paid
        ? '移交完成'
        : people
          ? '等待移交'
          : ready
            ? '补给中'
            : live
              ? '救援进行中'
              : signal
                ? '救援结束'
                : '求救呼叫',
    )
    value(
      get('.rx-cover em'),
      paid
        ? receipt.n + ' 人获救 · +' + num(receipt.amount) + ' CR'
        : people
          ? people + (docked ? ' 人安全抵港' : ' 人安全登船')
          : ready
            ? '累计救回 ' + num(log.saved) + ' 人'
            : live
              ? '待转移 ' + available + ' 人'
              : port
                ? '12 人 · 3 个舱位 · 可多人接应'
                : '需要前往空间站',
    )
    get('.rx-state').hidden = !flying
    get('.rx-podplot').hidden = !(flying && s.tactical && active !== -1)
    cmd('group').hidden = !(view.available && !s.tactical && guests.length)
    cmd('group').setAttribute('aria-pressed', String(!!(focus && fleet && guests.length)))
    cmd('pair').disabled = !view.available || s.tactical
    cmd('pair').setAttribute('aria-pressed', String(!!focus))
    const metrics = get('.rx-state').querySelectorAll('div')
    const next =
      active === -1
        ? rules.pods.findIndex((b, i) => !signal?.pods[i]?.done && !signal?.pods[i]?.owner)
        : active
    const goal = rules.pods[Math.max(0, next)]
    for (const [j, node] of [...metrics].entries()) {
      const n = j ? d.speed : d.distance,
        max = j ? goal.speed : goal.range
      value(node.querySelector('b'), j ? rate(n) : gap(n))
      node.classList.toggle('rx-safe', n != null && n <= max && (j || n >= rules.near))
      node.querySelector('u').style.width = pc((n || 0) / max)
      node.title = '按' + goal.name + '判断上限'
    }
    const hint = get('.rx-hint')
    value(hint, guidance(d))
    const answering = port && !signal && !people && !ready
    cmd('answer').hidden = !answering
    cmd('answer').disabled = blocked
    cmd('follow').hidden = !can || !!(docked && people)
    cmd('follow').disabled = blocked || held || active !== -1
    value(
      cmd('follow').querySelector('span'),
      docked ? '离港并航 · 3 km' : held ? '已设并航 · 3 km' : '并航 · 3 km',
    )
    cmd('vectors').hidden = !flying
    cmd('vectors').disabled = blocked
    get('.rx-actions').hidden = (!answering && !can) || (docked && people > 0)
    get('.rx-cabins').hidden = !!paid || (!!ready && !people)
    rules.pods.forEach((b, i) => {
      const row = get('[data-cabin="' + i + '"]'),
        btn = row.querySelector('button')
      const q = other ? null : signal?.pods[i]
      const mine = active === i
      const who = q?.owner && s.entities.find((e) => e.id === q.owner)?.name
      const taken = d.boarded(i) || (q?.done && q.owner === s.id)
      const why = limits(d, i)
      const label = taken ? '已登船' : mine ? '撤回' : other ? '—' : why || '接驳'
      const phase = taken
        ? 'own'
        : q?.done
          ? 'done'
          : q?.back
            ? 'back'
            : q?.owner
              ? mine
                ? 'link'
                : 'busy'
              : !why
                ? 'ready'
                : 'wait'
      row.dataset.phase = phase
      value(btn, label)
      btn.disabled = (!mine && !!why) || !!taken
      btn.setAttribute('aria-label', b.name + ' · ' + label)
      btn.title = mine ? '中止接驳，让救生舱返回鲸灯' : b.name + ' · ' + label
      value(
        row.querySelector('.rx-description b'),
        taken ? '本船' : who || (q?.owner ? '其他舰船' : b.seconds + rules.link + ' s'),
      )
      row.querySelector('.rx-description b').title = who || ''
      row.querySelector('u').style.width = pc(
        taken || q?.done ? 1 : q?.back ? q.back / (3 * hz) : (q?.time || 0) / ((rules.link + b.seconds) * hz),
      )
    })
    value(
      get('footer strong'),
      people ? people + ' 人在船' : can ? '剩余 ' + available + ' 人' : '累计救回 ' + num(log.saved) + ' 人',
    )
    value(
      get('footer em'),
      people
        ? '待结算 ' + num(pay) + ' CR'
        : can
          ? '同航区共享进度'
          : '每次移交后补给 ' + rules.rest / 60 + ' 分钟',
    )
    cmd('dock').hidden = !people || docked || !port
    cmd('dock').disabled = blocked || active !== -1
    cmd('deliver').hidden = !docked || !people
    value(cmd('deliver'), '移交 ' + people + ' 人')
    cmd('ports').hidden = !!port
    cmd('fold').setAttribute('aria-expanded', String(!folded))
    root.dataset.work = String(active)
    root.dataset.people = String(people)
  }
  function pair(ship) {
    const leave = view.wingFocus() === ship.id
    view.leaveWorld()
    tracking = leave ? '' : ship.id
    if (!leave) view.pair(s.scene.sector.id, orbitOf(s), ship.id)
  }
  function toggle(open = false) {
    if (!open && !invisible()) {
      close()
      return
    }
    if (!present()) return toast('正在等待搜救信道', false)
    const d = duty(s)
    if (!d.port && !d.people) return panel.open('tasks', { tab: 'rescue' })
    makeSpace()
    s.pilotage.close(true)
    if (!root.firstElementChild) root.innerHTML = layout(d.rules)
    folded = false
    root.hidden = false
    measure()
    entry.setAttribute('aria-expanded', 'true')
    sync()
    if (!open) root.scrollTop = 0
  }
  root.addEventListener('click', (ev) => {
    const target = ev.target.closest('[data-rx]')
    if (!target || target.disabled || !present()) return
    const op = target.dataset.rx
    if (op === 'close') return close()
    if (op === 'fold') {
      folded = !folded
      sync()
      return
    }
    if (op === 'brief') {
      close()
      return panel.open('tasks', { tab: 'rescue' })
    }
    if (op === 'ports') {
      close()
      return act('orbits')
    }
    const d = duty(s)
    const { signal, ship, port, log } = d
    const issue = (mode, args) =>
      send('rescue', { mode, target: signal?.id, origin: s.scene.sector.id + 1, slot: orbitOf(s), ...args })
    if (op === 'answer' && port && !signal) {
      if (performance.now() < callAfter) return
      callAfter = performance.now() + 900
      return issue('answer', { target: port.id })
    }
    if (op === 'deliver' && d.people && d.docked)
      return issue('deliver', { target: log.incident, value: log.mask })
    if (op === 'dock' && port && d.people) {
      tracking = ''
      view.leaveWorld()
      select(port.id)
      route.interrupt()
      return send('dock', { target: port.id })
    }
    if (!d.live || d.other || d.ready || root.dataset.target !== ship.id) return sync()
    if (op === 'group') {
      if (view.wingFocus() === ship.id) fleet = !fleet
      else {
        fleet = true
        pair(ship)
      }
      sync()
      return
    }
    if (op === 'pair') {
      pair(ship)
      sync()
      return
    }
    if (op === 'vectors') {
      if (s.selected !== ship.id) select(ship.id)
      if (!s.passing.active()) act('parallel')
      if (innerWidth < 900) folded = true
      sync()
      return
    }
    if (op === 'follow') {
      route.cancel()
      if (!d.docked && s.selected !== ship.id) select(ship.id)
      if (issue(d.docked ? 'depart' : 'follow')) pending = ship.id
      return
    }
    if (op === 'take') {
      const item = Number(target.dataset.slot)
      if (d.active === item) return issue('release', { item })
      if (!limits(d, item)) issue('take', { item })
    }
  })
  function drawInset(pods) {
    if (root.hidden || folded) return
    const canvas = get('.rx-podplot')
    if (canvas.hidden) return
    const i = Number(root.dataset.work)
    const b = s.scene.rescue?.pods[i]
    if (!b || b.owner !== s.id || b.done) return
    const source = s.entities.find((e) => e.id === s.scene.rescue.id)
    if (!source) return
    drawSide(canvas, source, s.me, pods[i] || source, i)
  }
  return {
    sync,
    toggle,
    close,
    viewport,
    drawInset,
    crew: () => (!invisible() && fleet ? guests : []),
    visible: () => !invisible(),
  }
}

// Rotate the local horizontal axes so the line between ships runs
// left-to-right, keeping the same pixels/km vertically. Label the full
// 3D distance even when the capsule is out of the section plane.
export function cabinSection(a, b, p, w, h) {
  const x = b.x - a.x,
    y = b.y - a.y,
    span = Math.hypot(x, y)
  const u = span > 1e-8 ? x / span : 1,
    v = span > 1e-8 ? y / span : 0
  const h0 = a.z || 0,
    h1 = (b.z || 0) - h0
  const x2 = u * (p.x - a.x) + v * (p.y - a.y)
  const y2 = (p.z || 0) - h0
  const low = Math.min(0, h1, y2),
    high = Math.max(0, h1, y2)
  const start = Math.min(0, x2),
    end = Math.max(span, x2)
  const scale = Math.min((w - 78) / Math.max(0.1, end - start), (h - 34) / Math.max(0.52, high - low))
  const point = (a, b) => [
    (a - (end + start) * 0.5) * scale + w * 0.5,
    h * 0.5 - (b - (low + high) * 0.5) * scale + 7,
  ]
  return {
    left: point(0, 0),
    right: point(span, h1),
    pod: point(x2, y2),
    metres: Math.round(Math.hypot(p.x - b.x, p.y - b.y, (p.z || 0) - (b.z || 0)) * 1000),
  }
}
function drawSide(canvas, source, own, pod, i) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (w < 90 || h < 50) return
  const dpr = Math.min(2, devicePixelRatio || 1)
  const rect = cabinSection(source, own, pod, w, h)
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  const c = canvas.getContext('2d')
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, w, h)
  c.strokeStyle = '#86bfde19'
  c.beginPath()
  for (let x = (w / 2) % 20; x < w; x += 20) {
    c.moveTo(x, 0)
    c.lineTo(x, h)
  }
  for (let y = 10; y < h; y += 20) {
    c.moveTo(0, y)
    c.lineTo(w, y)
  }
  c.stroke()
  const { left, right, pod: at, metres } = rect
  const color = ['#80f2d6', '#aae1ff', '#ffcb84'][i]
  c.font = '11px system-ui, sans-serif'
  c.fillStyle = '#98b9ca'
  c.textAlign = 'left'
  c.fillText('接驳侧视　/　' + seat[i], 13, 15)
  c.fillStyle = color
  c.textAlign = 'right'
  c.fillText('距本船 ' + num(metres) + ' m', w - 12, 15)
  c.strokeStyle = '#94bdda69'
  c.setLineDash([4, 4])
  c.beginPath()
  c.moveTo(...left)
  c.lineTo(...right)
  c.stroke()
  c.setLineDash([])
  c.strokeStyle = color
  c.beginPath()
  c.moveTo(...left)
  c.lineTo(...at)
  c.stroke()
  for (const [j, [x, y]] of [left, right].entries()) {
    c.fillStyle = j ? '#d4f4ff' : '#ffdca8'
    c.fillRect(x - 3, y - 3, 6, 6)
    c.textAlign = j ? 'left' : 'right'
    c.fillText(j ? '本船' : '鲸灯', x + (j ? 8 : -8), y + 4)
  }
  c.fillStyle = color
  c.beginPath()
  c.arc(...at, 3, 0, Math.PI * 2)
  c.fill()
  c.beginPath()
  c.arc(...at, 7, 0, Math.PI * 2)
  c.stroke()
}
