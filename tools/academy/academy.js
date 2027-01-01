const one = (sel) => document.querySelector(sel)
const stage = one('#stage'),
  frame = one('#game'),
  button = one('#embark')
const trace = [...one('#trace').children],
  walk = one('#walk'),
  verify = one('#verify')
let ticket = '',
  selected,
  active = null,
  pending = false,
  catalog = [],
  lastStep = 0,
  heartbeat = false
const query = new URL(location.href).searchParams
const requested = query.get('yard')
const preferred = /^[1-9]$/.test(query.get('vista')) ? Number(query.get('vista')) : 0
const modes = one('#modes')
let cruising = false
const vista = () =>
  cruising && selected.tour ? (selected.course === requested && preferred) || selected.tour.start : 0
const tourSteps = [
  '在「巨构」里选入口。点「穿越巨构」飞一座，或点「连飞 3 座」巡航整个勘察区。',
  '按 0 进入驾驶席，U 收起界面。低空穿过后会爬升绕行，再从另一侧穿回。',
  '按 8 暂停或继续，X 接管。连飞约 21–29 分钟。想做原科目，可从着陆区重新出动。',
]
const watches = one('#skies')
const lightNames = { dawn: '晨光', day: '白昼', dusk: '暮光', night: '夜航' }
const surveys = new Map()
let light = ['dawn', 'dusk', 'night'].includes(query.get('sky')) ? query.get('sky') : 'day'
const reload = performance.getEntriesByType('navigation')[0]?.type === 'reload'
const opening = one('#battle-opening')
let openingLimit
function coverBattle(cover) {
  clearTimeout(openingLimit)
  opening.setAttribute('aria-hidden', String(!cover))
  if (cover) {
    opening.hidden = false
    // Connection failures must never leave the pilot behind an opaque cover.
    openingLimit = setTimeout(() => coverBattle(false), 12000)
  }
}
const message = (e) => {
  coverBattle(false)
  one('#notice').hidden = false
  one('#notice span').textContent = e.message.includes('fetch') ? '本机演习连接中断。' : e.message
}
async function api(path, payload = {}) {
  const hello = path === '/arrive' || path === '/briefing'
  const response = await fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Starwake-Lobby': 'yard',
      'X-Drill-Session': ticket,
    },
    credentials: 'omit',
    cache: 'no-store',
    body: hello ? undefined : JSON.stringify({ id: active?.id || null, ...payload }),
  })
  const reply = await response.json()
  if (!response.ok) throw Error(reply.error || '无法连接本机演习。')
  return reply
}
const paths = [
  'M16 3v16m-5-5 5 5 5-5M6 10l-3 5v8l13 6 13-6v-8l-3-5M3 22l6-3m20 3-6-3',
  'M7 4h13l5 5v8M20 4v6h5M7 4v24h9M11 13h8m-8 5h5m2 6 3 3 8-9',
  'M14 5H9L3 16l6 11h5m4-22h5l6 11-6 11h-5M8 16h15m-5-5 5 5-5 5',
  'M4 25C12 11 22 6 27 7M8 27c4-6 9-10 14-12m-8 13 6-5M18 5l9 2-4 9',
  'M5 4l23 23M4 18a13 13 0 0 0 12 10m0-24a13 13 0 0 1 12 10M9 15a7 7 0 0 0 8 8m6-6a7 7 0 0 0-8-8',
  'M10 28h12M16 6l4 19h-8zM10 8a8 8 0 0 0 0 10m12-10a8 8 0 0 1 0 10M7 4a13 13 0 0 0 0 18M25 4a13 13 0 0 1 0 18',
  'M6 5v10m0 5v7m10-22v4m0 5v13M26 5v13m0 5v4M3 15h6v5H3zM13 9h6v5h-6zm10 9h6v5h-6z',
  'M4 12V4h8m8 0h8v8m0 8v8h-8m-8 0H4v-8m12-10 6 6-6 6-6-6zM8 16H2m22 0h6',
  'M16 3 28 8v7c0 6-6 11-12 14C10 26 4 21 4 15V8Z M16 9v12 M10 15h12 M12 19l4 4 4-4',
  'M3 21 10 9l6 13 6-15 7 10M1 21h4M8 9h4m2 13h4m2-15h4m3 10h4',
  'M3 19h4l3-9 4 13 4-17 4 14 3-4h4M4 8h3m18 0h3',
  'M3 16h10m6 0h10M16 3v10m0 6v10M16 6a10 10 0 1 0 .02 0M16 12a4 4 0 1 0 .02 0',
  'M15 4a12 12 0 1 0 12 14M10 23 28 5m-10 0h10v10M17 10a6 6 0 1 0 5 6',
  'M16 2l5 14-5-3-5 3zM7 13l5 14-5-3-5 3zM25 13l5 14-5-3-5 3zM16 18v9',
  'M16 28V11m-4 12 4 5 4-5M12 7l4-3 4 3-4 3zM3 9l8 6v4l-8-5zm26 0-8 6v4l8-5zM4 19l6 4m18-4-6 4',
  'M3 8l6-4 6 4-6 4zM3 8v8l6 4 6-4V8M9 12v8M17 16l6-4 6 4-6 4zM17 16v8l6 4 6-4v-8M23 20v8M19 6h6l-2-2m-10 22H7l2 2',
  'M9 10h14v12H9zM13 13h6v6h-6zM3 12h6m-6 5h6m14-5h6m-6 5h6M12 4v6m5-6v6m-5 12v6m5-6v6m5-6 5 5',
  'M16 2l11 6v15l-11 7-11-7V8zM16 8l5 9a5 5 0 1 1-10 0zM4 10l6 3m18-3-6 3M16 24v5',
  'M3 10l5-6h16l5 6v12l-5 6H8l-5-6zm5-6v24M24 4v24M8 10h5l3 3 3-3h5M8 22h5l3-3 3 3h5m-8-9v6',
  'M6 20a5 5 0 0 1 1-10 9 9 0 0 1 17-1 6 6 0 0 1 2 11M16 12v16m-5-5 5 5 5-5M8 15v4m16-4v4',
  'M16 3 4 9v6l12 14 12-14V9zM16 9v14M9 12l7 6 7-6M5 28l4-5m18 5-4-5',
  'M3 6h9v7H3zM21 3h8v8h-8zM12 21h9v8h-9zM7 13v12h5m4-4v-5h9v-5M12 9h4V6h5',
  'M11 3h10m-8 0v9l-9 13 2 4h20l2-4-9-13V3M9 19h14m-8 4h1m3 2h2',
  'M16 3v14m-6-6 6 6 6-6M3 22l6-5m20 5-6-5M3 24q13-8 26 0M7 28h18',
  'M2 27h28M4 27l4-13 5-1 2 14m3 0 2-9h5l3 9M8 13V7l4-4 3 4-2 6m4-3 5 3 7-8',
  'M16 2v28M4 9l24 14M4 23 28 9M12 5l4 4 4-4M12 27l4-4 4 4M5 14l5-2-1-5M27 18l-5 2 1 5M5 18l5 2-1 5M27 14l-5-2 1-5',
  'M2 26h28M4 26l8-16 4 3 4-3 8 16M11 14l3 4 3-2 3 4 3-4M16 8V2M11 7 7 3M21 7l4-4',
  'M25 21A13 13 0 0 1 12 3 13 13 0 1 0 29 20ZM22 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z',
  'M2 17q3-4 7 0t7 0 7 0 7 0M2 24q3-4 7 0t7 0 7 0 7 0M9 12a7 7 0 0 1 14 0M16 2v1M6 5l2 2M26 5l-2 2',
  'M8 13a9 9 0 0 1 16 8m-1 1a9 9 0 0 1-16-7M8 9q-14-1 3 9t16 3l-3-3M3 29l5-4 5 4',
  'M4 20a12 12 0 1 1 21 4M8 19a8 8 0 1 1 12 4C11 28-3 26 2 20M12 17a4 4 0 1 1 4 3',
  'M3 19c3-10 24-15 26-9S5 27 3 19M7 11a10 10 0 0 1 19 5M7 17a10 10 0 0 0 19 4M13 15h6',
  'M2 25h28M5 25V13h22v12M10 22v-6h12v6M16 2v8m-4-4 4 4 4-4',
  'M2 26h28M4 26V13l7-5v6l7-5v5l4-2V4h5v22M8 19h3m3 0h3m3 0h3',
  'M16 2 28 7 27 19 23 25 16 30 9 25 5 19 4 7zM12 21V9l9 3-9 3M9 21h14',
  'M12 2 21 6V12Q20 18 12 22Q4 18 3 12V6Z M5 12H9 M15 12H19 M12 5V9 M12 15V19 M15 12A3 3 0 1 0 9 12A3 3 0 1 0 15 12Z',
  'M16 1v9m-3 0h6l2 6H11zM8 28l5-12m11 12-5-12M1 23h30M4 14q12-9 24 0M3 29h26',
  'M16 2l3 13-3-2-3 2zM4 12l4 7-4-1-2 3zM28 12l2 9-2-3-4 1zM5 30l8-12m14 12-8-12m-3 3v7',
  'M3 17V8l6 3 7-7 7 7 6-3v9l-8 8-5-4-5 4zM16 11v10m0 4v6M6 16h5m10 0h5',
]
const num = (id) => String(id).padStart(2, '0')
function render() {
  const list = one('#courses')
  one('#course-count').textContent = '01 — ' + num(catalog.length)
  for (const [i, card] of catalog.entries()) {
    const entry = document.createElement('button'),
      text = document.createElement('span'),
      topic = document.createElement('small')
    entry.type = 'button'
    entry.dataset.course = card.course
    entry.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="${paths[i]}"/></svg>`
    topic.textContent = num(card.plan.id) + '　' + card.plan.topic
    text.append(topic, card.plan.name)
    entry.append(text)
    entry.onclick = () => {
      if (!pending) pick(card)
    }
    list.append(entry)
  }
}
function showLight() {
  const { course, plan } = selected
  const flight = surveys.get(course)
  const alternate = flight && light !== 'day'
  const destination = vista()
  const source = '/yard/' + course + (destination ? '-works' : '') + (alternate ? '-' + light : '')
  const title = destination ? selected.tour.title : plan.name
  const mission = title + (alternate ? ' · ' + lightNames[light] : '')
  const params = new URLSearchParams({ yard: course })
  if (alternate) params.set('sky', light)
  if (destination) params.set('vista', destination)
  history.replaceState(null, '', '/?' + params)
  document.title = mission + ' · 军团演习 · 星潮'
  modes.hidden = !selected.tour
  for (const b of modes.children)
    b.setAttribute('aria-pressed', String((b.dataset.mode === 'tour') === !!destination))
  watches.hidden = !flight
  for (const b of watches.children) b.setAttribute('aria-pressed', String(b.dataset.sky === light))
  if (one('#image').getAttribute('src') !== source) one('#image').src = source
  one('#mission').textContent = mission
  one('#story').textContent = destination ? selected.tour.story : alternate ? flight[light] : plan.story
  one('#time').textContent = destination ? '单座 7–11 分钟' : plan.time
  one('#index').textContent = '演习　' + num(plan.id) + '　/　' + (destination ? '巨构巡航' : plan.topic)
  one('#title').textContent = title
  instructions(one('#instructions'), destination ? tourSteps : plan.steps)
}
function instructions(list, steps) {
  list.replaceChildren(
    ...steps.map((label) => {
      const row = document.createElement('li')
      row.textContent = label
      return row
    }),
  )
}
for (const b of modes.children)
  b.onclick = () => {
    if (active || pending || !selected.tour) return
    cruising = b.dataset.mode === 'tour'
    showLight()
  }
for (const b of watches.children)
  b.onclick = () => {
    if (active || pending || !surveys.has(selected.course)) return
    light = b.dataset.sky
    showLight()
  }
// Keep the selected row inside the course list when the grid changes
// between one and four columns. Preserve the reader's page position.
function revealCourse() {
  const list = one('#courses')
  const current = list.querySelector('[aria-current]')
  if (!current || !list.clientHeight) return
  const { top, bottom } = current.getBoundingClientRect()
  const view = list.getBoundingClientRect()
  if (top < view.top) list.scrollTop += top - view.top
  else if (bottom > view.bottom) list.scrollTop += bottom - view.bottom
}
new ResizeObserver(revealCourse).observe(one('#courses'))
function pick(card) {
  selected = card
  const { plan, course } = card
  if (!card.tour) cruising = false
  if (!surveys.has(course)) light = 'day'
  showLight()
  for (const b of one('#courses').children) {
    if (b.dataset.course === course) b.setAttribute('aria-current', 'true')
    else b.removeAttribute('aria-current')
  }
  revealCourse()
  const body = surveys.get(course)?.body ?? (['dew', 'cordon', 'cask'].includes(course) ? '青鸟峭壁' : '霜降峰')
  one('#location').textContent = course === 'armada' ? '曙光星系 I · 白昼舰队' : course === 'titan' ? '霜降峰 · 晨星远征军' : body + ' · 北辰航路署'
  instructions(one('#walk ol'), plan.steps)
}
function guide(visible) {
  walk.hidden = !visible
  one('#guide').setAttribute('aria-expanded', String(visible))
  if (visible) one('#back').focus()
  else if (active) frame.focus()
}
const wing = one('#siege-fleet')
let fleet
function displayFleet(v) {
  fleet = v
  wing.hidden = !v || v.review
  if (wing.hidden) return
  const put = (selector, value) => {
    const label = one(selector)
    if (label.textContent !== String(value)) label.textContent = value
  }
  const percent = Math.max(0, Math.min(100, 100 * v.left / v.initial))
  put('#siege-hp', v.left.toLocaleString('zh-CN'))
  one('.siege-life i').style.width = percent + '%'
  put('#siege-blue', v.strength[0])
  put('#siege-red', v.strength[1])
  put('#siege-logi', v.medics)
  put('#siege-bombers', v.escorts)
  put('#siege-phase', !v.order ? '编队待命' : !v.wave ? '先遣接战' : '增援 ' + v.wave + ' / 2')
  wing.classList.toggle('danger', v.danger)
  for (const b of wing.querySelectorAll('[data-direct]')) {
    const key = b.dataset.direct
    if (key === 'flag') {
      b.disabled = !v.hostile
      b.textContent = v.hostile ? '敌旗舰' : '已击沉'
      b.setAttribute('aria-pressed', String(v.target))
    } else if (key === 'cease') b.disabled = !v.repeating
    else b.setAttribute('aria-pressed', String(key === v.order))
    if (key === 'screen') {
      b.textContent = v.marked ? '集火目标' : '清护航'
      b.setAttribute('aria-pressed', String(v.order === key && (v.focus || '') === v.marked))
    }
  }
}
wing.addEventListener('click', (e) => {
  const b = e.target.closest('[data-direct]')
  if (!b || b.disabled || !active || selected.course !== 'titan' || !fleet || fleet.review) return
  guide(false)
  frame.contentWindow.postMessage({ type: 'yard-order', exercise: active.id, action: b.dataset.direct }, active.origin)
  frame.focus()
})
function progress(step, detail, ready, route = 0, recovery) {
  const steps = selected.plan.steps.slice()
  const battle = selected.course === 'armada'
  const titan = selected.course === 'titan'
  const retry = titan && ([17, 18, 19].includes(route) || step === 3)
  if (titan) {
    if (ready && stage.dataset.ready !== 'true') frame.focus()
    stage.classList.toggle('siege-finished', retry)
    if (!ready || step === 3 || retry) displayFleet(null)
    if (fleet && step < 3) {
      if (fleet.charging) steps[step] = '「坠星」蓄能中。保持锁定，舰队仍听你指挥。'
      else if (fleet.target) steps[step] = fleet.enemyLock === 'locked'
        ? '按 F4，点「启动一轮」并确认。无需解锁天垒。'
        : fleet.enemyLock === 'pending' ? '正在锁定敌方无畏舰。锁定完成后按 F4。'
        : '按 L 锁定敌方无畏舰。无需解锁天垒。'
      else if (fleet.marked && fleet.marked !== fleet.focus)
        steps[step] = '点「集火目标」，命令舰队攻击选中的护航舰。'
      else if (step === 2) steps[2] =
        fleet.danger && fleet.order !== 'cover' && fleet.medics ? '护盾告急。点「回防」加强后勤。'
        : !fleet.repeating && !fleet.seconds ? fleet.locked
          ? '本舰停射。点「选中天垒」，按 F1 重新开火。'
          : '本舰停射。选中天垒，L 锁定后按 F1。'
        : fleet.order === 'cover' ? fleet.medics
          ? '正在保护后勤并加强回充。稳住护盾后点「集火天垒」。'
          : '后勤舰已全损。尽快压制轰炸舰或攻破天垒。'
        : fleet.order === 'screen' ? fleet.focus
          ? '舰队正在集火指定目标。击沉后转向轰炸舰。'
          : '优先击落轰炸舰。点「集火天垒」恢复攻城。'
        : fleet.hostile ? '点「敌旗舰」，L 锁定后用 F4。或点「清护航」压制轰炸。'
        : '敌方指挥中断。点「清护航」压制轰炸，或继续攻城。'
    }
    if (route === 17 && step < 3) steps[step] = '旗舰失去战斗力。点「再战」重新部署。'
    if (route === 18 && step < 3) steps[step] = '守军已完成修复。点「再战」回到最后的攻城窗口。'
    if (route === 19 && step < 3) steps[step] = '已离开攻城现场。点「再战」重新出航。'
    if (step === 3) {
      const button = one('#loot-port')
      const op = recovery?.op
      const tips = {
        slip: '点「抵近」滑跃至废墟外缘 2 km。',
        approach: '点「抵近」靠近至 2,500 米内。',
        open: '已抵达，点「拾取」查看物资。',
      }
      button.disabled = !op
      button.textContent = recovery?.label || '抵近'
      button.title = recovery?.detail || recovery?.why || ''
      steps[3] = route === 19 ? '天垒已摧毁。当前航区内没有它的废墟。'
        : tips[op] || (recovery?.seconds ? (recovery.label === '固定中' ? '推进解锁后点「抵近」。' : '正在校准，抵达后可拾取。') : button.title)
    }
  }
  const over = battle && (route === 15 || route === 16)
  if (battle) {
    one('#battle-result').textContent = over ? (route === 15 ? '蚀日旗舰沉没 · 航线保全' : '白昼旗舰沉没') : ''
    if (ready && !over) {
      steps[0] = innerWidth < 900 ? '点「选敌旗舰」，在总览里点「锁定」。' : '按 L 锁定「初始奇点」。如已切换目标，先点「选敌旗舰」。'
      if (innerWidth < 900) steps[1] = '点「攻击」启动主炮，等待首次命中。'
    }
    one('#again').hidden = !over
    one('#take-helm').hidden = over
    stage.classList.toggle('ended', over)
    if (over) steps[step] = route === 15 ? '敌方旗舰沉没，航线已保全。' : '白昼旗舰沉没。再战时尽早集火敌方旗舰。'
  }
  const flight = surveys.get(selected.course)
  if (flight?.orbital && step < 3) {
    const signal = flight.target === 4 && step === 1 ? '高层粒子带' : '晨侧磁尾'
    const tip = [
      '',
      '轨道转移中。拖动镜头看云层，等勘测舰停稳。',
      '按 L 打开地图，选「' + signal + '」，收起地图后按 R。',
      '「' + signal + '」已就绪。按 C 扫描，等待记录写入。',
      '正在扫描。保持停驻，等阵列确认。',
      '正在返舰。等母舰确认已交接的遥测。',
      '点「任务面板」重新出动。选「' + signal + '」并点「前往信号」。',
      '已选「' + signal + '」。收起地图后按 R 引导。',
    ][route]
    if (tip) steps[step] = tip
  } else if (flight && selected.course !== 'tidal' && step < 3) {
    const { code, site, sample, target } = flight
    const marker = sample + ' · ' + num(target - 7)
    const tip = [
      '',
      '正在进近。等登陆舰停在平台上方，看到「净空确认」再按 F。',
      '平台净空确认。按 F 放下起落架，等支脚落稳。',
      `按 L 打开地图，选 ${code} ${site}，再按 R 引导至平台。`,
      `阵列就绪。按 O 观察「${marker}」，按 C 采样，再按 O 返回。`,
      '采样中。保持停驻，等测绘站确认。',
      '等待登陆舰与母舰会合。升轨完成后还要交接样品。',
      `点「任务面板」重新出动，选 ${code} ${site} 并点「引导进近」。`,
      '正在落地。支脚承重后就能采样。',
      `按 L 选「${marker}」。关地图，按 R 飞向采样点。`,
      '引导飞行中。等待「阵列就绪」，再按 O 观察样本。',
      `已选「${marker}」。关地图，按 R 起飞，等阵列就绪。`,
    ][route]
    if (tip) steps[step] = tip
    if (selected.course === 'ringmoon' && step === 1) {
      if (route === 9) steps[step] = selected.plan.steps[1]
      if (route === 10) steps[step] = '跨区航程 381.83 公里。等升轨、滑行、再入结束，看到「阵列就绪」再采样。'
      if (route === 11) steps[step] = '关地图按 R。登陆舰会先升轨，再进入七弦峰附近的采样区。'
    }
  }
  if (selected.course === 'slipway') {
    if (route & 1) [steps[0], steps[1]] = [steps[1], steps[0]]
    if (route & 2) steps[2] = '四个市场清算段都在本站，选择「本站仓库」并点「开始生产」。'
  }
  if (selected.course === 'retort' && route === 1)
    steps[1] = '配方和原料都在本站。用「本站仓库」取料，点「开始生产」检查费用。'
  if (selected.course === 'dew' && route === 3) steps[1] = '重新锁定主云，靠近到 1.5 km 内再开始采集。'
  if (selected.course === 'cask' && route === 3)
    steps[1] = '在 2.5 km 内重新锁定 01 进料监测台，再选「解析 01」。'
  if (selected.course === 'cask' && route === 4)
    steps[1] = '数字越小越靠近关键节点。多试亮格，找到核心后持续攻击。'
  if (selected.course === 'cask' && route === 2) steps[step] = '监测台已损毁。退出演习，重新出发后再试。'
  if (selected.course === 'furnace' && route === 4)
    steps[2] = '燃料已送入船台个人仓。点「任务面板」取出赤氢，再点一次切回装配。'
  lastStep = step
  one('#metrics').textContent = detail
  const tower = selected.course === 'tidal' && route === 1
  const tip = one('#tip')
  if (ready && flight && (route === 12 || route === 13)) steps.splice(0, steps.length, ...tourSteps)
  if (ready && flight && route === 12) {
    tip.textContent = '选入口，点「穿越巨构」或连飞本区。切回着陆区可继续原任务。'
  } else if (ready && flight && route === 13) {
    tip.textContent = '0 切换驾驶席　8 暂停或继续　U 隐藏界面　X 接管'
  } else if (ready && tower) {
    if (!tip.firstElementChild) {
      const stops = document.createElement('span')
      stops.className = 'tower-stops'
      stops.textContent = '　1 跟车，2 环廊，3 风机，4 全景，6 升降。U 隐藏，9 回舰。'
      tip.replaceChildren('巡检艇　- 低飞　= 高飞　再按换向', stops)
    }
  } else {
    tip.textContent = !ready ? '正在接入演习频道…' : steps[step] || '本场目标已达成，可继续驾驶。'
  }
  for (const [i, a] of trace.entries()) {
    a.classList.toggle('done', i < step)
    const row = one('#walk ol').children[i]
    row.classList.toggle('done', i < step)
    if (row.textContent !== steps[i]) row.textContent = steps[i]
  }
  one('#loot-port').hidden = !titan || !ready || step !== 3 || route === 19
  one('#next').hidden = step < 3
  one('#next').classList.toggle('primary', one('#loot-port').hidden)
  one('#panel').disabled = !ready
  one('#panel').textContent = titan ? retry ? '再战' : '选中天垒' : battle ? over ? '再战' : '选敌旗舰' : '任务面板'
  one('#watch-battle').hidden = !battle || over || !ready
  stage.dataset.progress = String(step)
  stage.dataset.ready = String(ready)
}
const circuits = new Set(['signal', 'ripple', 'undertow'])
const readout = one('#receiver-link'),
  runButton = one('#request-wave'),
  rows = one('#readings')
const waves = {
  jammer: '定向干扰',
  web: '停滞网',
  rippleWeb: '停滞网幕',
  rippleIlluminate: '信号辉映',
  rippleDampen: '遥感压制',
  rippleJammer: '全频阻塞',
  rippleDistort: '复合扰断',
  distort: '武器扰断',
  dampen: '感应抑制',
  illuminate: '目标标记',
  interdict: '跃迁扰断',
  shackle: '近距扰频',
}
function reportPartner(data) {
  if (data.patrol) {
    const phase = data.patrol
    rows.textContent = {
      waiting: '正在接通归潮堡',
      ready: '归潮堡已就绪　·　投射坐标取自本舰',
      pending: '正在交接坐标',
      charging: '预警 20 秒　·　保持位置',
      active: lastStep >= 3 ? '已越过场界　·　可继续飞行' : '投射已完成　·　留意场界仪',
    }[phase]
    runButton.hidden = phase !== 'ready'
    runButton.disabled = phase !== 'ready'
  } else if (data.receivers) {
    const entries = data.receivers.map((q) => {
      const card = document.createElement('section')
      const name = document.createElement('strong')
      name.textContent = q.name + '　' + (q.offset ? 'Z ' + q.offset[2] + ' km' : '')
      const line = document.createElement('output')
      const info = q.effects.map(
        ([role, , left]) => (waves[role] || '投射') + ' ' + Math.ceil(left / 5) + 's',
      )
      const stats = [
        q.velocity && '限速 ' + q.velocity + ' m/s',
        q.signature && '信号 ' + q.signature + ' m',
        q.strength && '感应 ' + q.strength,
        q.range && '锁距 ' + +(q.range / 1000).toFixed(2) + ' km',
      ].filter(Boolean)
      line.textContent =
        q.status !== 'online' ? '等待重连' : info.length ? info.join(' · ') : '电容 ' + q.energy + '%'
      const meters = document.createElement('small')
      meters.textContent = stats.join(' / ')
      card.title = [name.textContent, line.textContent, ...stats].join('　')
      card.classList.toggle('illuminated', q.effects.length > 0)
      card.append(name, line, meters)
      return card
    })
    rows.replaceChildren(...entries)
    frame.contentWindow.postMessage(
      {
        type: 'range-return',
        exercise: active.id,
        linked: !!data.linked,
        contacts: data.receivers.map((q) => q.effects.length),
      },
      active.origin,
    )
  }
}
let lastCheck = 0
async function exchange(order) {
  if (!active || pending || heartbeat) return
  const flight = active
  runButton.disabled = heartbeat = true
  try {
    const sample = await api('/sync', { order })
    if (active === flight && !pending) reportPartner(sample)
  } catch (error) {
    if (active === flight && !pending) {
      rows.textContent = error.message
      runButton.disabled = false
      message(error)
    }
  } finally {
    heartbeat = false
    lastCheck = performance.now()
  }
}
runButton.onclick = () => exchange('start')
setInterval(() => {
  if (active && circuits.has(selected.course) && performance.now() - lastCheck > 320) exchange()
}, 175)
function show(value) {
  displayFleet(null)
  stage.classList.remove('scenic', 'ended', 'show-battle', 'siege-finished', 'port-glare')
  const battle = catalog[value?.plan - 1]?.course === 'armada'
  stage.classList.toggle('armada', battle)
  one('#camera-bank').hidden = true
  coverBattle(battle)
  active = value
  readout.hidden = !active || !circuits.has(catalog[active?.plan - 1]?.course)
  runButton.hidden = true
  readout.dataset.course = active ? catalog[active.plan - 1]?.course : ''
  rows.textContent = '正在建立演习回传…'
  lastCheck = 0
  stage.hidden = !active
  one('#port').hidden = !!active
  walk.hidden = true
  one('#guide').setAttribute('aria-expanded', 'false')
  if (active) {
    const resume = catalog[active.plan - 1]
    if (resume !== selected) pick(resume)
    progress(0, '', false)
    frame.src = active.origin + '/training.html'
  } else {
    frame.removeAttribute('src')
    button.focus({ preventScroll: true })
  }
}
function clearSeat() {
  ticket = ''
  sessionStorage.removeItem('yardSeat')
}
async function switchTo(n) {
  if (pending) return
  button.disabled = pending = true
  if (catalog[n - 1]?.course === 'armada') coverBattle(true)
  try {
    one('#notice').hidden = true
    if (!ticket) {
      const hello = await api('/arrive')
      if (!/^[a-f0-9]{64}$/.test(hello.ticket)) throw Error('本机训练席位无效。')
      ticket = hello.ticket
      sessionStorage.yardSeat = ticket
    }
    // Stop the old scene's asset requests and socket before retiring its
    // server, even when arriving from another exercise or restarting.
    if (active) frame.removeAttribute('src')
    const { active: seat } = await api('/course', { plan: n })
    show(seat)
  } catch (e) {
    if (ticket) {
      try {
        const r = await api('/session')
        if (r.active?.id !== active?.id || (active && !frame.hasAttribute('src'))) show(r.active)
      } catch {}
    }
    message(e)
  } finally {
    if (!active && ticket) {
      // /course has already closed the exercise. Retire the empty room,
      // including a reservation that could not launch a new exercise.
      await api('/finish').catch(() => {})
      clearSeat()
    }
    button.disabled = pending = false
  }
}
addEventListener('message', (e) => {
  if (!active || e.origin !== active.origin || e.source !== frame.contentWindow) return
  const m = e.data
  if (m?.type === 'flight-ready') {
    stage.classList.remove('scenic')
    e.source.postMessage(
      {
        type: 'flight-seat',
        key: active.pass,
        vista: vista(),
        light: surveys.has(selected.course) ? light : 'day',
        preload: surveys.has(selected.course) && ['wide', 'max'].includes(localStorage.swLandPreload),
        maxPreload: surveys.has(selected.course) && localStorage.swLandPreload === 'max',
        quality:
          surveys.has(selected.course) && ['high', 'compat'].includes(localStorage.swLandLight)
            ? localStorage.swLandLight
            : 'auto',
      },
      active.origin,
    )
  } else if (
    m?.type === 'yard-camera' && selected.course === 'armada' && m.exercise === active.id
  ) {
    one('#camera-bank').hidden = !m.enabled
    one('[data-shot="escort"]').hidden = !m.escort
    one('[data-shot="flag"]').hidden = !m.flag
    for (const button of one('#camera-bank').children)
      button.setAttribute('aria-pressed', String(button.dataset.shot === m.shot))
  } else if (m?.type === 'yard-in-view' && selected.course === 'armada' && m.exercise === active.id) {
    coverBattle(false)
  } else if (
    m?.type === 'yard-controls' && selected.course === 'armada' && m.exercise === active.id
  ) {
    revealBattle()
  } else if (
    m?.type === 'yard-scenic' &&
    m.exercise === active.id &&
    typeof m.clear === 'boolean'
  ) {
    stage.classList.toggle('scenic', m.clear)
    if (m.clear && selected.course === 'armada') {
      guide(false)
      revealBattle()
    }
  } else if (
    m?.type === 'yard-preload' &&
    m.exercise === active.id &&
    surveys.has(selected.course) &&
    typeof m.wide === 'boolean'
  ) {
    localStorage.swLandPreload = m.wide ? (m.maxPreload === true ? 'max' : 'wide') : 'auto'
  } else if (
    m?.type === 'yard-light' &&
    m.exercise === active.id &&
    surveys.has(selected.course) &&
    ['auto', 'high', 'compat'].includes(m.quality)
  ) {
    localStorage.swLandLight = m.quality
  } else if (
    m?.type === 'yard-fleet' && m.exercise === active.id && selected.course === 'titan'
  ) {
    displayFleet(m.orders)
  } else if (
    m?.type === 'yard-glare' && m.exercise === active.id &&
    selected.course === 'titan' && typeof m.on === 'boolean'
  ) {
    stage.classList.toggle('port-glare', m.on)
  } else if (
    m?.type === 'yard-step' &&
    m.exercise === active.id &&
    Number.isInteger(m.stage) &&
    m.stage >= 0 &&
    m.stage <= 3
  ) {
    progress(m.stage, String(m.detail).slice(0, 48), true, Number.isInteger(m.route) ? m.route : 0, m.recovery)
  }
})
one('#guide').onclick = () => guide(walk.hidden)
one('#back').onclick = () => guide(false)
one('#here').onclick = (e) => {
  e.preventDefault()
  one('#courses button[aria-current]').focus()
}
let fadeBattle
function revealBattle() {
  stage.classList.add('show-battle')
  clearTimeout(fadeBattle)
  fadeBattle = setTimeout(() => stage.classList.remove('show-battle'), 3400)
}
function watchBattle(watch) {
  if (active && selected.course === 'armada') {
    guide(false)
    frame.contentWindow.postMessage({ type: 'yard-watch', exercise: active.id, watch }, active.origin)
  }
}
// Keep controls while the pointer moves across the buttons. A parked
// pointer after a cut should not cover the film indefinitely.
one('#battle-bar').onpointermove = revealBattle
one('#camera-bank').onclick = (ev) => {
  const button = ev.target.closest('[data-shot]')
  if (!button || !active || selected.course !== 'armada') return
  guide(false)
  revealBattle()
  frame.contentWindow.postMessage(
    { type: 'yard-shot', exercise: active.id, shot: button.dataset.shot },
    active.origin,
  )
}
one('#watch-battle').onclick = () => watchBattle(true)
one('#take-helm').onclick = () => watchBattle(false)
one('#quit-battle').onclick = () => leave(0)
one('#again').onclick = () => active && switchTo(active.plan)
one('#panel').onclick = () => {
  if (stage.matches('.ended,.siege-finished') && active) return switchTo(active.plan)
  openTask()
}
one('#loot-port').onclick = openTask
function openTask() {
  guide(false)
  if (active) {
    frame.contentWindow.postMessage({ type: 'yard-panel', exercise: active.id }, active.origin)
    if (selected.course === 'titan') frame.focus()
  }
}
button.onclick = () => switchTo(selected.plan.id)
function leave(n) {
  if (!active || pending) return
  if (lastStep === 3) return switchTo(n)
  verify.returnValue = ''
  verify.onclose = () => {
    if (verify.returnValue === 'exit') switchTo(n)
    else frame.focus()
  }
  verify.showModal()
}
one('#exit').onclick = () => leave(0)
one('#next').onclick = () => leave((active.plan % catalog.length) + 1)
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !walk.hidden) guide(false)
})
try {
  ticket = reload ? sessionStorage.yardSeat || '' : ''
  if (ticket && requested === 'armada') coverBattle(true)
  const brief = await api('/briefing')
  if (!brief.resume) clearSeat()
  const session = brief.resume ? await api('/session') : brief
  catalog = session.catalog
  for (const c of catalog) if (c.flight) surveys.set(c.course, c.flight)
  render()
  cruising = !!preferred
  pick(catalog.find((c) => c.course === requested) || catalog[0])
  if (session.active) show(session.active)
  else coverBattle(false)
  button.disabled = false
  setInterval(async () => {
    if (!active || pending || heartbeat || circuits.has(selected.course)) return
    heartbeat = true
    const flight = active
    try {
      await api('/sync')
    } catch (e) {
      if (!pending && active === flight) message(e)
    } finally {
      heartbeat = false
    }
  }, 8000)
} catch (e) {
  message(e)
}
