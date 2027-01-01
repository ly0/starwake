// Appended to the temporary training client only. Progress observes live
// receipts. The Titan command strip relays explicit clicks through the
// normal client and server command checks.
;((origin) => {
  if (parent === window || !sessionStorage.swGuest) return
  const { exercise, course, portal, stops, id } = origin
  const home = stops[0],
    key = 'yard-' + exercise
  const report = (type, fields) => parent.postMessage({ type, exercise, ...fields }, portal)
  let stage = Number(sessionStorage.getItem(key)) || 0
  let started = false,
    previous = '',
    officer = Number(sessionStorage.getItem(key + '-post')) || null
  function savedPlot() {
    // Only coordinates survive a reload. All quotes, distances,
    // permissions and inventory are requested from the server again.
    let plan
    try {
      plan = JSON.parse(sessionStorage.getItem(key + '-site'))
    } catch {
      return null
    }
    if (
      !plan ||
      !['ref', 'way', 'east', 'north', 'up', 'bearing'].every((k) => Number.isSafeInteger(plan[k]))
    )
      return null
    const fields = {
      placeBody: String(home.planet),
      plotRef: String(plan.ref),
      'plot-bearing': String(plan.bearing),
    }
    for (const axis of ['east', 'north', 'up']) fields['plot-' + axis] = String(plan[axis] / 1000)
    return {
      fields,
      plot: {
        system: home.sector,
        item: 5347,
        planet: home.planet,
        plan,
        original: { ...plan },
        edit: true,
        saved: true,
      },
    }
  }
  function advance(n) {
    if (n <= stage || n > 3) return
    stage = n
    sessionStorage.setItem(key, String(n))
  }
  const refitHead = { next: stage ? 5392 : 5390, hint: '取个人仓的棱脊 II' }
  // Job evidence survives a reload of this one exercise only. The
  // simulation owns every receipt, warehouse, due date and pause.
  const apprentice = ['salvage', 'furnace', 'slipway'].includes(course)
  const shiftKey = key + '-work'
  const brief = {
    order: 0,
    end: 0,
    held: false,
    picked: 0,
    sent: 0,
    returnLots: 0,
    reverse: 0,
    atPort: 0,
  }
  if (apprentice) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(shiftKey))
      for (const name of Object.keys(brief)) {
        const value = saved?.[name]
        if (name === 'held' ? typeof value === 'boolean' : Number.isSafeInteger(value) && value >= 0)
          brief[name] = value
      }
    } catch {}
  }
  function shipyard(open) {
    if (course === 'salvage' && !stage)
      return charter.access(panel, 'market', {
        product: 8341,
        stall: 'tooling',
        scrapFrom: 'hold',
        fields: { match: '8341', scrapLots: '2' },
      })
    if (course === 'furnace' && stage === 2 && brief.returnLots)
      return open('custody', home.fort, {
        product: 8414,
        bucket: 'mine',
        fields: { storeLots: String(brief.returnLots) },
      })
    if (course === 'furnace' && stage >= 2)
      return open('rack', home.fort, {
        gradePick: 8414,
        fields: { blocks: String(Math.max(1, 40 - brief.sent)) },
      })
    return open('workshop', home.fort, {
      product: course === 'slipway' ? 5332 : course === 'salvage' ? 8360 : 8414,
      fields: { runs: '1' },
    })
  }
  function surface(m, y) {
    if (stage === 3) return
    if (
      course === 'salvage' &&
      m.done === 'salvageCut' &&
      m.item === 8341 &&
      m.request.mode === 'hold' &&
      m.stock?.[8341] >= 80
    )
      advance(1)
    if (y?.system === home.sector && y.current?.id === home.fort) {
      const own = (y.jobs || []).filter((j) => j.user === id)
      if (course === 'slipway') {
        if (m.done === 'yardDeliver') {
          if (m.item === 8396) brief.picked |= 1
          if (m.item === 8388) brief.picked |= 2
          if (brief.picked === 2) brief.reverse = 1
          if (brief.picked) advance(brief.picked === 3 ? 2 : 1)
        }
        if (stage === 2 && m.done) brief.atPort = Number(m.stock?.[8396] >= 4)
        if (stage === 2 && m.done === 'yardBuild' && m.item === 5332 && own.some((j) => j.product === 5332))
          advance(3)
      } else {
        const restore = course === 'salvage'
        const product = restore ? 8360 : 8414
        const active = restore ? 2 : 1
        if (m.done === 'yardBuild' && m.item === product && stage === active - 1) {
          const job = own.findLast((j) => j.product === product)
          if (job) {
            brief.order = job.id
            advance(active)
          }
        }
        const job = own.find((j) => j.id === brief.order && j.product === product)
        if (job) {
          brief.held = !!job.pause
          brief.end = job.until
        }
        if (
          stage === active &&
          m.done === 'yardDeliver' &&
          m.item === product &&
          m.request.node === brief.order &&
          !job
        ) {
          advance(active + 1)
        }
        if (!restore && stage === 2 && m.done && m.item === 8414) {
          // A trainee can select private delivery, or feed / drain the
          // tank in several orders. Never count a returned block twice.
          if (m.done === 'yardFuel') brief.sent += m.request.count
          if (m.done === 'yardDrain') brief.sent = Math.max(0, brief.sent - m.request.count)
          const missing = Math.max(0, 40 - brief.sent - (m.stock?.[8414] || 0))
          brief.returnLots = Math.min(missing, y.private?.[8414] || 0)
          if (brief.sent >= 40) advance(3)
        }
      }
    }
    const encoded = JSON.stringify(brief)
    if (encoded !== sessionStorage.getItem(shiftKey)) sessionStorage.setItem(shiftKey, encoded)
  }
  function shiftStatus() {
    if (course === 'slipway')
      return [
        '两张完工单待领',
        brief.picked === 1 ? '领承力龙骨段' : '领市场清算段',
        '核对两仓 · 启动南泉总装',
        '南泉内垒已开工',
      ][stage]
    const repair = course === 'salvage'
    if (stage === 3) return repair ? '修复件已交付' : '已注入赤氢燃料 · ' + brief.sent + ' 块'
    if (repair && stage === 0) return '选随舰货舱 · 拆检两份'
    if (stage === (repair ? 1 : 0)) return repair ? '船台开工 · 复原寻迹基片' : '开工 · 赤氢燃料块'
    if (!repair && stage === 2 && brief.returnLots) return '从个人仓取回 · ' + brief.returnLots + ' 块'
    if (!repair && stage === 2) return '注入赤氢 · ' + brief.sent + ' / 40 块'
    const left = Math.max(0, Math.ceil(brief.end - s.now()))
    if (brief.held) return '工单已暂停 · 检查服务和供能'
    return left
      ? '生产中 · ' + Math.floor(left / 60) + ' 分 ' + String(left % 60).padStart(2, '0') + ' 秒'
      : '生产队列 · 领取成品'
  }
  const landing = home.landing
  // New flights get a new port. Send just the chosen display option
  // back to the permanent training entrance for the next launch.
  if (landing)
    addEventListener(
      'change',
      (e) => {
        if (e.target.matches?.('select[data-land-preload]') && authenticated && s.id === id)
          report('yard-preload', {
            wide: e.target.value === 'wide' || e.target.value === 'max',
            maxPreload: e.target.value === 'max',
          })
        if (e.target.matches?.('select[data-land-light]') && authenticated && s.id === id)
          report('yard-light', { quality: e.target.value })
      },
      true,
    )
  // A training brief sets the initial selection only. It never calls
  // launch, scan or return. Every completion bit comes from this orbit.
  if (landing) s.trainingField = course === 'tidal' ? { ...landing, tour: true } : landing
  const district = landing?.label
  let flightRoute = 0
  // The course observes pilot-only survey receipts. A button press, a visit
  // to a different platform or starting a scan does not grant a badge.
  function flightStatus() {
    const f = s.self.descent
    const selecting =
      !f && document.querySelector('#sw-landing[open] [data-air=monuments][aria-current=true]')
    if (f?.vista || selecting) {
      flightRoute = selecting ? 12 : 13
      return selecting
        ? '巨构航线 · 选定入口'
        : f.circuit
          ? f.circuit < 0
            ? '悬停观察 · 8 继续'
            : f.series?.length
              ? '本区连飞 ' +
                (f.series.indexOf(f.vista) + 1) +
                ' / ' +
                f.series.length +
                (f.circuit === 9 ? ' · 转场' : '')
              : '穿越巨构 ' + f.circuit + ' / 8'
          : '飞向巨构入口'
    }
    if (course === 'tidal') {
      flightRoute = 0
      if (!f || f.way !== landing.way) {
        if (!document.querySelector('#sw-landing[open]') && s.target()?.variant === 9182)
          return s.self.action === 'move' ? '轨道港穿越 · 0 切换驾驶舱 · Ctrl + F9 隐藏界面' :
            '按 A 穿越 · 点「任务面板」返回行星'
        return '珊瑚岬 · 选择 A-01 引导进近'
      }
      if (f.phase === 'entry') return '正在下降 · 0 切换驾驶舱'
      // Looking around the shaft never counts as a flight or a landing.
      if (f.phase === 'ground' && document.querySelector('#sw-landing[open] .da-posts.da-survey'))
        flightRoute = 1
      if (f.circuited) {
        advance(2)
        if (f.phase === 'ground' && f.distance < 48) advance(3)
        return stage === 3 ? '已完成绕塔巡航及着陆' : '已绕港一周 · 在 A-01 按 F 着陆'
      }
      if (f.circuit) {
        advance(1)
        return f.circuit < 0 ? '悬停观察 · 8 继续' : '绕塔巡航 ' + f.circuit + ' / 8 · U 收起界面'
      }
      if ((f.phase === 'air' || f.phase === 'ground') && f.distance < 100) {
        advance(1)
        if (flightRoute) return '塔冠 · 5 暂停或继续 · 9 回舰'
        return f.phase === 'ground' ? 'A-01 · 5 看塔冠 · 8 巡航' : 'A-01 · 按 8 开始巡航'
      }
      return '请回到 A-01 悬停 · 8 从头巡航'
    }
    const { pad, target, sample } = landing
    const flag = 1 << (target - 3)
    const step = (route, line) => {
      flightRoute = route
      return line
    }
    if (s.scene.sector.id !== landing.sector || s.scene.sector.orbit !== landing.way)
      return step(0, '已离开' + landing.name + ' · 可离场重试')
    const log = f?.log ?? s.self.footprint
    if (landing.orbital) {
      // A scan is a record. Only the post-flight receipt confirms that
      // the mother ship took it and paid, including after a second sortie.
      const single = target === 3
      const required = single ? 1 : 3
      const local = (f?.way ?? log?.way) === landing.way
      const seen = local ? (log?.seen ?? 0) & required : 0
      if ((single && local && f?.phase === 'orbit') || seen & 1) advance(1)
      if (seen === required) advance(2)
      if (!f && local && (log?.handed & required) === required) advance(3)
      if (stage === 3) return step(0, single ? '晨侧磁尾已交接' : '两组遥测已交接')
      if (!f) return step(stage ? 6 : 0, landing.name + ' · 轨道考察')
      if (f.recall || f.phase === 'board') return step(5, '交接航程中')
      if (seen === required) return step(0, single ? '晨侧磁尾已收录' : '两组遥测已收录')
      const slot = seen & 1 ? 4 : 3
      const marker = slot === 3 ? '晨侧磁尾' : '高层粒子带'
      if (f.reading === slot) return step(4, marker + ' · 正在扫描')
      if (f.phase !== 'orbit') return step(1, '飞向轨道信号')
      if (f.candidate === slot && !f.err) return step(3, marker + ' · 阵列就绪')
      if (f.target === slot) return step(7, marker + ' · R 引导')
      return step(2, marker + ' · L 选点')
    }
    if (log && (f?.way ?? log.way) === landing.way && log.ports & (1 << pad)) {
      advance(1)
      if (log.seen & flag) advance(2)
      if (!f && log.handed & flag) advance(3)
    }
    if (stage === 3) return step(0, sample.name + ' × ' + sample.units + ' 已入舱')
    if (!f) {
      if (stage === 2) return step(7, '尚未交接 · 检查母舰货舱')
      return step(stage ? 7 : 0, landing.name + ' · 临空航标')
    }
    if (f.recall || f.phase === 'board') return step(6, '返舰中 · 等待交接')
    if (stage === 2) return step(0, sample.name + '待交接')
    if (f.phase === 'settle' && f.surface.site === pad) return step(8, district + ' · 垂直着陆')
    if (f.auto || ['depart', 'coast', 'entry'].includes(f.phase)) {
      if (f.target === pad) return step(1, '飞往' + district)
      if (stage && f.target === target) return step(10, '飞往采样点')
      return step(3, '核对目的地')
    }
    if (!stage) {
      if (f.phase === 'air' && f.surface.site === pad && !f.risk) return step(2, district + ' · 净空确认')
      return step(3, '目标 · ' + district)
    }
    if (f.reading === target) return step(5, sample.name + ' · 采样中')
    if (f.target === target && f.candidate === target && !f.err) return step(4, sample.name + ' · 阵列就绪')
    if (f.target === target) return step(11, sample.name + ' · R 引导飞行')
    if (f.phase !== 'ground' || f.surface.site !== pad) return step(9, '选择' + sample.name + '采样点')
    return step(0, district + '已着陆')
  }
  const watch = home.lab
  let assayRoute = 0
  let highlight = null
  // The receiving line is below the two bills of materials. Bring it
  // into view exactly once on entry, then let the player scroll freely.
  function positionSlip() {
    if (highlight === null || document.querySelector('.ct-veil')) return
    const selector =
      highlight === 0
        ? '.ct-postline[data-key="job-' + watch.order + '"]'
        : highlight === 1
          ? '.mk-desk'
          : '.rx-board'
    const row = document.querySelector('#dialog[open] ' + selector)
    if (row?.offsetWidth) {
      row.scrollIntoView({ block: 'center', inline: 'nearest' })
      highlight = null
    }
  }
  function assayDesk(m, y) {
    if (stage === 3 || y?.system !== home.sector || y.current?.id !== home.fort) return
    const { order, result, sheet } = watch
    const own = (y.jobs || []).filter((j) => j.user === id && j.product === result)
    if (own.some((j) => j.id === order)) return
    if (own.some((j) => j.id !== order && j.units === 30 && j.service === 'serum')) {
      advance(3)
      return
    }
    if (m.stock?.[sheet] || y.private?.[sheet]) {
      if (!stage) highlight = 1
      advance(1)
      assayRoute = m.stock?.[sheet] ? 1 : 0
    }
    if (
      stage === 1 &&
      m.item === result &&
      m.request?.ticket === home.fort &&
      m.request.count === 1 &&
      m.quote?.key &&
      m.quote.action === 'yardBuild' &&
      (m.quote.changes?.[sheet] === -1 || m.quote.vault?.[sheet] === -1)
    )
      advance(2)
  }
  function assayStatus() {
    if (course === 'retort') {
      positionSlip()
      return [
        '夜班成品 · 等待交付',
        assayRoute ? '配方在本站仓库' : '配方已退回个人仓',
        '复核工时和配方占用',
        '夏汐精炼厂 · 新班次开工',
      ][stage]
    }
    const room = s.survey?.room
    const current = room?.id === watch.site
    if (stage < 3 && (s.scene.sector.id !== watch.sector || s.self.docked)) return '已离开演习区 · 可离场重试'
    if (course === 'cordon') {
      const fight = s.scene.rift
      if (fight?.wave >= 1) {
        if (fight.remaining < fight.size) advance(1)
        if (fight.wave === 2) advance(2)
        return '第 ' + fight.wave + ' / 2 波 · ' + fight.remaining + ' 艘'
      }
      if (current && room.open) advance(3)
      return stage === 3 ? '厂区解封 · 解码组就位' : stage ? '打开任务面板 · 确认厂区解封' : '准备迎战'
    }
    if (!current) return '点任务面板 · 检查现场'
    if (course === 'dew') {
      const node = room.clouds?.[0]
      if (node?.product !== watch.gas) return '主云不可用 · 可离场重试'
      if (node.locked) advance(1)
      assayRoute = stage === 1 && !node.locked ? 3 : 0
      const n = s.workshop?.cargo?.[watch.gas] || 0
      if (node.units < node.initial && n > 0) {
        advance(2)
        if (!room.drift) advance(3)
      }
      if (room.drift) return '本周期余 ' + room.drift + ' 秒 · 已装 ' + n + ' 份'
      return stage === 3
        ? '采集器已关闭 · ' + n + ' 份入舱'
        : stage
          ? '保持在采集器射程内'
          : '选主云 · ' + node.gap.toFixed(2) + ' km'
    }
    const node = room.vaults?.find((q) => q.index === 0)
    if (node?.locked) advance(1)
    if (node) assayRoute = stage === 1 && !node.locked ? 3 : room.decode ? 4 : 0
    if (node?.open && node.contents?.[watch.sheet]) advance(2)
    if (!node && room.lab?.taken && s.workshop?.cargo?.[watch.sheet]) advance(3)
    if (stage === 3) return '配方已装入随舰货舱'
    if (!node && room.lab?.lost) {
      assayRoute = 2
      return '监测台已损毁 · 可离场重试'
    }
    return node?.open ? '监测台开启 · 提取配方' : '01 进料监测台 · 余 ' + (node?.tries ?? 0) + ' 次'
  }
  const firstPort = course === 'frontier'
  const dueKey = key + '-opening'
  let opening = Number(sessionStorage.getItem(dueKey)) || 0
  function frontierStatus() {
    if (!opening) return '曙光 III · 选择 A-01'
    const left = Math.ceil(opening - s.now())
    if (left > 0) return '珊瑚岬施工中 · 余 ' + left + ' 秒'
    const flight = s.self.descent
    if (flight?.sector === home.sector && flight.way === home.approach && (flight.ports?.open & 1)) {
      advance(2)
      if (flight.log?.ports & 1) advance(3)
    }
    if (stage === 3) return '珊瑚岬已通航 · 首次着陆完成'
    if (stage === 2) return 'A-01 · 等待悬停后按 F'
    return '已通航 · 点「任务面板」进近'
  }
  let refinery
  function quarryStatus() {
    if (stage === 3) return '首批货物已抵达轨道海关'
    if (!refinery?.built) return '珊瑚岬 · 选矿区后投建'
    const m = refinery.line, f = refinery.flow
    if (m.stock) return '成品仓 · ' + m.stock + ' 份可发运'
    if (m.paused) return '产线已暂停 · 点恢复生产'
    if (f.watt > f.power) return '供电不足 · 先扩建电站'
    if (m.cycles) return '精炼中 · 余 ' + m.cycles + ' 个周期'
    return '炉前存料 · ' + m.feed + ' / ' + f.dose
  }
  let holdingPlanet
  function charterStatus() {
    if (stage === 3) return '公共港已限行 · 野外仍可进入'
    if (stage === 2) return '所有权 · 调整公共港许可'
    if (stage === 1) return '行星已登记 · 打开军团园区'
    return holdingPlanet?.block || '曙光 III · 核对申领条件'
  }
  let watchRing, watchTime
  function picketStatus() {
    if (stage === 3) return '近轨执法已授权 · 友军豁免'
    if (stage === 2) return '弹仓就绪 · 下达执法指令'
    if (stage === 1) return watchRing?.ready > watchTime ? '轨位施工 · 等待投运' : 'A 轨防御台 · 请补充弹药'
    return '曙光 III · 在 A 轨位部署防御台'
  }
  // Enter the same view used by Ctrl+F9. Selection is local. Only
  // the pilot can acquire a lock or start a firing cycle.
  let resultAt = 0
  function selectFlag() {
    const q = s.scene?.armada
    if (q && !q.result) select(q.flags[1])
  }
  // Only the exercise frame knows which camera was actually drawn.
  // A keyboard change, free look or loss of the escort can all supersede a tap.
  const steady = course === 'armada' && matchMedia('(prefers-reduced-motion: reduce)')
  const cameraAvailable = () => !!(s.scene?.armada && view.available && !s.tactical && !s.self?.docked)
  const canFollow = () => {
    const q = s.scene?.armada
    return q && !q.result && !steady.matches && !s.saver && s.entities.some((e) => e.id === q.escort)
  }
  function ownFlag() {
    const q = s.scene?.armada
    if (!q || q.result) return
    const first = q.flags[0]
    if (s.entities.some((e) => e.id === first && e.kind === 'guard' && e.hp > 0)) return first
  }
  let lastCamera = ''
  function reportCamera() {
    const enabled = cameraAvailable()
    const angle = document.querySelector('#world')?.dataset.armada
    const tracking = angle === 'pursuit' || angle === 'pursuit-loss'
    const seated = document.querySelector('[data-act=helmSeat][aria-pressed=true]')
    const flagship = !!document.querySelector('#world[data-flag-deck]')
    const flag = enabled && !!ownFlag()
    const shot = flagship ? 'flag' : seated ? 'seat' : tracking ? 'escort' : angle ? 'auto' : 'manual'
    const escort = !!(tracking || (enabled && canFollow()))
    const state = [shot, enabled, escort, flag].join('/')
    if (state === lastCamera) return
    lastCamera = state
    report('yard-camera', { enabled, escort, shot, flag })
  }
  function chooseCamera(shot) {
    if (!document.body.classList.contains('cinema') || !cameraAvailable()) return
    if (!['auto', 'seat', 'escort', 'flag'].includes(shot) || (shot === 'escort' && !canFollow())) return
    if (shot === 'flag' && !ownFlag()) return
    view.reset()
    s.followEscort = shot === 'escort'
    if (shot === 'flag') view.helmSeat(ownFlag())
    if (shot === 'seat') view.helmSeat()
  }
  function watchBattle(watch) {
    s.followEscort = false
    if (watch || document.querySelector('#world[data-flag-deck]')) view.reset()
    if (document.body.classList.contains('cinema') !== watch) act('hide', 'clean')
    if (!watch) selectFlag()
  }
  if (course === 'armada') {
    // Reserve the default output under the cover. The exercise can
    // request playback after the live flight is ready.
    audio.prepare()
    let last = -1000
    const controls = () => {
      if (!started || !document.body.classList.contains('cinema') || performance.now() - last < 350) return
      last = performance.now()
      report('yard-controls')
    }
    window.addEventListener('pointermove', controls, { passive: true })
    window.addEventListener('pointerdown', controls, { passive: true })
    window.addEventListener('message', (e) => {
      if (!started || e.origin !== portal || e.source !== parent || e.data?.exercise !== exercise) return
      if (e.data.type === 'yard-watch' && typeof e.data.watch === 'boolean') watchBattle(e.data.watch)
      if (e.data.type === 'yard-shot') chooseCamera(e.data.shot)
    })
  }
  // Only the exercise publishes both flag IDs. A missing contact on
  // its own is not evidence of a sinking, even at the end of a volley.
  let flagPanel
  function flagshipStatus(report) {
    const title = document.getElementById('missionTitle')
    if (!report && !flagPanel) return
    const heading = report ? '旗舰战况' : '任务追踪'
    if (title.textContent !== heading) title.textContent = heading
    if (!report) {
      flagPanel.remove()
      flagPanel = null
      return
    }
    if (!flagPanel) {
      flagPanel = document.createElement('div')
      flagPanel.id = 'fleet-flags'
      flagPanel.className = 'body'
      flagPanel.setAttribute('role', 'group')
      flagPanel.setAttribute('aria-label', '选中旗舰')
      for (const [side, label] of ['白昼', '蚀日'].entries()) {
        const row = document.createElement('button')
        row.type = 'button'
        row.innerHTML =
          '<span><b></b><strong></strong></span><span><small></small><small></small></span><i aria-hidden="true"></i>'
        row.querySelector('b').textContent = label
        row.onclick = () => {
          const id = s.scene?.armada?.flags[side]
          if (id && !row.disabled) select(id)
        }
        flagPanel.append(row)
      }
      document.getElementById('air-live').after(flagPanel)
    }
    for (const [side, id] of report.flags.entries()) {
      const contact = s.entities.find((e) => e.id === id)
      const sunk = report.result === (side ? 'held' : 'lost')
      const row = flagPanel.children[side]
      const active = !!contact && !sunk
      const hp = active && contact.maxHp ? Math.min(100, Math.ceil(100 * contact.hp / contact.maxHp)) : 0
      const shield = active ? contact.shield || 0 : 0
      const name = active ? contact.name.split(' · ').at(-1) : row.querySelector('strong').textContent || '旗舰'
      const selected = active && s.selected === id
      const status = sunk ? '已沉没' : !active ? '信号中断' : shield ? '护盾 ' + shield : '护盾耗尽'
      const key = [id, name, selected, status, hp].join('/')
      if (row.dataset.reading === key) continue
      row.dataset.reading = key
      row.disabled = !active
      row.setAttribute('aria-pressed', String(selected))
      row.querySelector('strong').textContent = name
      const [field, hull] = row.querySelectorAll('small')
      field.textContent = status
      hull.textContent = active ? '舰体 ' + hp + '%' : ''
      row.style.setProperty('--integrity', hp + '%')
    }
  }
  function battleStatus() {
    const q = s.scene.armada
    flagshipStatus(q)
    if (!q) return '已离开会战航区'
    const id = q.flags[1]
    if (s.self.sensors?.tracks?.some((c) => c.id === id && !c.left)) advance(1)
    if (s.impacts?.some((b) => b.source === s.id && b.victim === id && b.amount > 0)) advance(2)
    if (q.result) {
      if (q.result === 'held') advance(3)
      resultAt ||= performance.now()
      return q.result === 'held' ? '蚀日旗舰沉没' : '白昼旗舰沉没'
    }
    let allies = 0, enemies = 0
    for (const e of s.entities) {
      if (e.livery !== 73) continue
      if (e.kind === 'guard') allies++
      else if (e.kind === 'pirate') enemies++
    }
    return '白昼 ' + allies + '　蚀日 ' + enemies
  }
  const citadelID = course === 'titan' ? 'yard-' + home.fort.toString(16) : ''
  const siegeTarget = () => s.entities.find((e) => e.id === citadelID && e.kind === 'habitat' && e.variant === 5340)
  const siegeRuin = () => s.entities.find((e) => e.kind === 'wreck' && e.id === 'ruin-' + home.fort.toString(16))
  if (course === 'titan') s.onPortGlare = (on) => report('yard-glare', { on })
  let siegeRoute = 0, recovery, destroyedAt = 0, orders, lastOrders = ''
  let lastStrike = 0, delivered = Number(sessionStorage.getItem(key + '-hit')) || 0
  function siegeStatus() {
    // A flight entry proves launch only. Score each accepted damage
    // receipt once, including split volleys and partial final hits.
    for (const fx of s.impacts || []) {
      if (fx.seq <= lastStrike || fx.victim !== citadelID || stage === 3) continue
      lastStrike = fx.seq
      if (fx.source === s.id && fx.amount > 0 && fx.parts?.[2] > 0) {
        delivered += fx.parts[2]
        sessionStorage.setItem(key + '-hit', String(delivered))
      }
      if (fx.effect === 'shatter' && fx.wreck) {
        destroyedAt = performance.now()
        advance(3)
      }
    }
    // A pilot who rejoins during impact can miss the short-lived
    // receipts. The registered wreck proves loss without replaying it.
    const battle = s.scene.siege
    const wreck = siegeRuin()
    const batteries = s.self.systems?.runs?.filter((r) => r.id === 7847 && r.left > 0 && r.target === citadelID) || []
    const seconds = batteries.length ? Math.ceil(Math.min(...batteries.map((r) => r.left)) / 5) : 0
    const focus = s.target()
    const locks = s.self.sensors?.tracks || []
    const lock = locks.find((t) => t.id === citadelID)
    const enemy = battle?.hostile && locks.find((t) => t.id === battle.hostile)
    const charging = s.self.systems?.runs?.find((r) => r.id === 7651 && r.delay > 0)
    orders = battle?.lead === s.id && !battle.result && !s.self.docked && s.self.class === 199 ? {
      order: battle.order, focus: battle.focus, hostile: battle.hostile, wave: battle.wave,
      strength: battle.strength, medics: battle.medics, escorts: battle.escorts,
      left: battle.left, initial: battle.initial,
      repeating: batteries.some((r) => r.repeat), seconds,
      locked: !!lock && !lock.left && !lock.waiting,
      enemyLock: !enemy ? 'free' : enemy.left || enemy.waiting ? 'pending' : 'locked',
      charging: charging ? Math.ceil(charging.delay / 5) : 0,
      marked: focus?.livery === 73 && focus.kind === 'pirate' ? focus.id : '',
      review: !!document.querySelector('dialog[open]'),
      target: s.selected === battle.hostile && !!battle.hostile,
      danger: s.self.shield < 0.34 * s.self.maxShield,
    } : null
    const stamp = JSON.stringify(orders)
    if (stamp !== lastOrders) {
      lastOrders = stamp
      report('yard-fleet', { orders })
    }
    if ((wreck || battle?.result === 'won') && stage !== 3) advance(3)
    if (stage === 3) {
      siegeRoute = wreck ? 0 : 19
      recovery = wreck && ruinOrder(s.self, wreck)
      if (!wreck || (destroyedAt && performance.now() - destroyedAt < 4000))
        return delivered ? '本舰命中　' + delivered.toLocaleString('zh-CN') : '天垒已摧毁'
      if (recovery?.seconds) return recovery.label + '　' + recovery.seconds + ' 秒'
      return wreck.distance < 5
        ? '外缘 ' + Math.round(wreck.distance * 1000).toLocaleString('zh-CN') + ' m'
        : '外缘 ' + wreck.distance.toFixed(1) + ' km'
    }
    const tower = siegeTarget()
    const flights = s.scene.signals?.filter((x) => x.unit && x.ship === s.id && x.mark === citadelID) || []
    const fixed = lock && !lock.left && !lock.waiting
    const next = flights.length || battle?.order ? 2 : fixed ? 1 : 0
    if (stage !== next) {
      stage = next
      sessionStorage.setItem(key, String(stage))
    }
    const recovered = tower?.hp === tower?.maxHp && tower?.maxHp > 0
    siegeRoute = battle?.result === 'lost' || s.self.class !== 199 ? 17 : recovered ? 18 : !tower ? 19 : 0
    if (siegeRoute === 18) return '天垒已修复'
    if (siegeRoute === 19) return '目标不在本航区'
    if (siegeRoute === 17) return '指挥中断'
    if (orders?.charging) return '坠星蓄能　' + orders.charging + ' 秒'
    if (flights.length) return '巡航导弹　' + flights.length + ' 枚在途'
    if (orders?.target) return '敌方指挥舰'
    if (seconds) return (orders?.repeating ? '下轮齐射　' : '装填　') + seconds + ' 秒'
    if (lock?.left) return '锁定　' + (lock.left / 5).toFixed(1) + ' 秒'
    if (!fixed) return '泰坦 · 初始奇点'
    return '结构　' + Number(lock.layers?.left?.[2] ?? tower.hp).toLocaleString('zh-CN')
  }
  function openBrief() {
    if (course === 'titan') {
      if (siegeTarget()) select(citadelID)
      else if (stage === 3) {
        const ruin = siegeRuin()
        if (!ruin || document.querySelector('.ct-veil')) return
        select(ruin.id)
        act('salvage')
      }
      if (innerWidth < 900) fold('List', true)
      return
    }
    if (course === 'armada') {
      selectFlag()
      // Open the same tray a pilot would use to lock on a touch screen.
      if (innerWidth < 900) fold('List', false)
      return
    }
    if (document.querySelector('#checkAction [data-do=yes]') || document.querySelector('.ct-veil')) return
    const open = (yardTab, focusPost, extra) =>
      panel.open('industry', { tab: 'estates', yardTab, focusPost, ...extra }, true)
    if (course === 'quarry') return charter.access(panel, 'planet', {
      solar: home.sector, body: home.planet, landTab: 'works', districtSlot: 0, globe: 'off',
    })
    if (course === 'charter') return charter.access(panel, 'planet', {
      solar: home.sector, body: home.planet, landTab:'title', districtSlot:0, globe:'off',
    })
    if (course === 'picket') return charter.access(panel, 'planet', {
      solar: home.sector, body: home.planet, landTab:'ring', ringSlot:0,
    })
    if (firstPort) {
      if (!opening || opening > s.now())
        return charter.access(panel, 'planet', { solar: home.sector, body: home.planet,
          landTab: 'ports', districtSlot: 0, globe: 'off' })
      if (!s.self.descent && !s.descent.active()) {
        panel.close()
        s.descent.open()
      }
      return
    }
    if (landing) {
      if (!s.self.descent && !s.descent.active()) s.descent.open()
      return
    }
    if (watch) {
      if (course === 'retort') {
        highlight = stage === 2 ? 1 : stage
        return open('workshop', home.fort, { product: watch.result, fields: { runs: '1' } })
      }
      if (course !== 'cordon' || (!s.scene.rift && stage >= 2))
        return charter.access(panel, 'survey', { signalPane: 'local' })
      panel.close()
      return
    }
    if (apprentice) return shipyard(open)
    if (course === 'refit') return open('rack', home.fort, { product: refitHead.next, frame: 1 })
    if (course === 'undertow') {
      document.querySelector('[data-act=leaveField]:not([hidden])')?.focus()
      return
    }
    if (['watch', 'arc', 'signal', 'ripple', 'sortie', 'aircover'].includes(course)) {
      if (!s.self.defenseDeck?.session) {
        panel.close()
        const btn = document.querySelector('#services [data-act=gunPost]')
        btn?.scrollIntoView({ block: 'nearest' })
        btn?.focus({ preventScroll: true })
      }
      return
    }
    if (course === 'sweep') return charter.access(panel, 'survey', { signalPane: 'intel', intelID: home.hub })
    if (course === 'balance') return open('rack', home.hub)
    if (course === 'cast' || course === 'contract') {
      if (stage === 3 && officer) return open('home', officer)
      return open('deploy', home.gate, {
        product: 5347,
        fields: { placeBody: String(home.planet) },
        planetRef: home.planet,
        ...savedPlot(),
      })
    }
    if (course === 'relay')
      return open('relays', s.scene.sector.id === home.sector ? home.gate : stops[1].gate)
    const tower = course === 'approach' || (course === 'break' && stage >= 2) ? home.light : home.arrays[0]
    open('radio', tower)
  }
  addEventListener('message', (e) => {
    if (course === 'titan' && started && authenticated && e.origin === portal && e.source === parent &&
        e.data?.exercise === exercise && e.data.type === 'yard-order') {
      const battle = s.scene?.siege
      if (battle?.lead !== s.id || battle.result || battle.post !== home.fort ||
          s.self?.docked || s.self?.class !== 199 || document.querySelector('dialog[open]')) return
      const mode = e.data.action
      const grid = { origin: s.scene.sector.id + 1, item: orbitOf(s) }
      if (mode === 'flag') {
        if (battle.hostile && s.entities.some(x => x.id === battle.hostile && x.kind === 'player')) select(battle.hostile)
      } else if (mode === 'cease') {
        for (const r of s.self.systems?.runs || []) {
          if (r.id === 7847 && r.repeat && r.target === citadelID)
            send('systemCycle', { ...grid, value: r.id, slot: r.slot, pulse: 3, runId: r.key, ref: s.brief.career.equipment.order })
        }
      } else if (['siege','screen','cover'].includes(mode)) {
        const mark = mode === 'screen' && s.target()?.kind === 'pirate' && s.target().livery === 73 ? s.selected : ''
        send('siegeOrder', { ...grid, ref: battle.post, mode, target: mark })
        if (mode === 'siege' && siegeTarget()) select(citadelID)
      }
      return
    }
    if (
      e.origin === portal &&
      e.source === parent &&
      e.data?.exercise === exercise &&
      e.data.type === 'yard-panel' &&
      started
    ) {
      openBrief()
    }
  })
  let linked = false,
    confirmed = 0
  window.addEventListener('message', (e) => {
    if (
      e.origin !== portal ||
      e.source !== parent ||
      e.data?.exercise !== exercise ||
      e.data.type !== 'range-return'
    )
      return
    linked = e.data.linked === true
    confirmed = e.data.contacts.filter((n) => n > 0).length
  })
  const receive = panel.message
  panel.message = (m) => {
    receive(m)
    if (m.type !== 'workshop' || !authenticated || s.id !== id) return
    if (course === 'quarry') {
      const q = m.pages?.planet
      if (q?.sector !== home.sector || q.planet !== home.planet ||
          q.district?.stations?.[0]?.anchor !== home.hub) return
      refinery = q.district.works[0]
      if (refinery?.built && refinery.line) {
        advance(1)
        if (refinery.line.made > 0) advance(2)
        if (refinery.line.sent > 0) advance(3)
      }
      return
    }
    if (course === 'charter') {
      const q = m.pages?.planet
      if (q?.sector !== home.sector || q.planet !== home.planet || q.district?.orbit !== home.hub) return
      holdingPlanet = q.district.title
      if (holdingPlanet?.manager) {
        advance(1)
        if (q.estate && q.colony?.links?.length) advance(2)
        if (stage >= 2 && !holdingPlanet.port) advance(3)
      }
      return
    }
    if (course === 'picket') {
      const q = m.pages?.planet
      if (q?.sector !== home.sector || q.planet !== home.planet || q.district?.orbit !== home.hub) return
      watchRing = q.district.ring?.sites[0]
      watchTime = m.time
      if (watchRing) {
        advance(1)
        if (watchRing.ammo > 0) advance(2)
        if (stage >= 2 && watchRing.mode === 1) advance(3)
      }
      return
    }
    if (firstPort) {
      const q = m.pages?.planet
      const site = q?.district?.stations[0]
      if (q?.sector === home.sector && q.planet === home.planet && site?.anchor === home.hub) {
        opening = site.ready
        sessionStorage.setItem(dueKey, String(opening))
        advance(1)
      }
      return
    }
    const y = m.pages?.stead
    if (course === 'retort') return assayDesk(m, y)
    if (apprentice) return surface(m, y)
    if (!y || y.system !== home.sector) return
    const d = y.current
    switch (course) {
      case 'cast':
      case 'contract': {
        const q = y.survey?.chart
        if (q?.course && q.item === 5347 && y.survey.planet === home.planet) {
          sessionStorage.setItem(key + '-site', JSON.stringify(q.course))
          advance(1)
          if (course === 'cast' && q.range >= 50000 && q.range <= 75000) advance(2)
          if (m.quote?.key && m.quote.action === 'yardDeploy' && m.request?.site) advance(2)
        }
        if (d?.item === 5347 && d.admin && y.settings?.pad?.some(Boolean)) {
          officer = d.id
          sessionStorage.setItem(key + '-post', String(d.id))
          advance(3)
        }
        break
      }
      case 'refit': {
        if (d?.id !== home.fort || !y.fitStores) break
        // An offline fit only counts after the actual power-up. Quotes
        // never advance the task. The return needs a signed receipt.
        const q = y.stats?.fire?.trim
        const first = q?.panels?.includes(5390)
        const second = q?.panels?.includes(5392)
        refitHead.next = first ? 5392 : 5390
        if (m.done && first && !y.private?.[5390]) {
          advance(1)
          if (second && !y.locker?.[5392] && q.velocity > 1.1) advance(2)
          if (
            stage === 2 &&
            !second &&
            m.done === 'yardRemove' &&
            m.item === 5392 &&
            m.request.bin === 'shared' &&
            y.locker?.[5392] === 1
          )
            advance(3)
        }
        if (stage === 3) break
        const has = (id) => y.settings?.parts?.some((part) => part.item === id)
        const source = (id) => (y.private?.[id] ? '个人保管仓' : y.locker?.[id] ? '公共储罐' : '随舰库存')
        refitHead.hint = !first
          ? has(5390)
            ? '让棱脊 II 上线'
            : source(5390) + ' · 装配棱脊 II'
          : !second
            ? has(5392)
              ? '让闻笛 I 上线'
              : source(5392) + ' · 装配闻笛 I'
            : '选择公共储罐 · 卸下闻笛 I'
        break
      }
      case 'balance': {
        const parts = y.settings?.parts
        if (d?.id !== home.hub || !parts?.some((x) => x.item === 5126)) break
        advance(1)
        if (m.quote?.action === 'yardPrioritize' && m.quote.key && m.item === 5126) advance(2)
        if (parts[0]?.item === 5126) advance(3)
        break
      }
      case 'relay':
        if (d?.id === home.gate) advance(1)
        break
      case 'approach':
        if (d?.id === home.light) advance(1)
        break
      case 'silence':
        if (d?.id === home.arrays[0]) advance(1)
        break
      case 'break':
        if (d?.id === home.arrays[0]) advance(1)
        if (!y.navigation?.jammer && d?.id === home.light && d.warm) advance(3)
    }
  }
  function status() {
    if (course === 'titan') return siegeStatus()
    if (course === 'armada') return battleStatus()
    if (course === 'quarry') return quarryStatus()
    if (course === 'charter') return charterStatus()
    if (course === 'picket') return picketStatus()
    if (firstPort) return frontierStatus()
    if (landing) return flightStatus()
    if (watch) return assayStatus()
    const q = s.scene.navigation,
      y = s.workshop?.pages?.stead
    if (s.scene.sector.id === home.sector) {
      if (apprentice) return shiftStatus()
      if (course === 'refit') return stage === 3 ? '闻笛 I 已归还 · 棱脊 II 在线' : refitHead.hint
      if (course === 'signal') {
        const deck = s.self.defenseDeck
        if (stage >= 3) return '两项回传完成'
        if (!deck?.session) return '接管归潮堡 · 定向干扰'
        const target = deck.contacts?.find((t) => s.entities.find((e) => e.id === t.id)?.name === '满江')
        if (!target || target.left < 0) return '选择满江 · 等待锁定'
        if (target.left > 0) return '正在扫描雷达频段'
        advance(1)
        const rack = deck.racks.find((r) => r.mount === 5360)
        if (rack?.clip.charge !== 8338) return '雷达 · 强度 ' + target.strength
        advance(2)
        // A lucky hit before tuning is still a genuine report from the ship.
        // Credit this step only when the post also confirms a tuned hit.
        if (rack.beam?.hit && rack.beam.target === target.id) sessionStorage.setItem(key + '-tuned', '1')
        if (linked && sessionStorage.getItem(key + '-tuned') === '1') {
          advance(3)
          return '两项回传完成'
        }
        return '定频完成 · 等待两项回传'
      }
      if (course === 'ripple') {
        const deck = s.self.defenseDeck
        if (linked || stage >= 3) {
          advance(3)
          return '同次放电 · 两船均命中'
        }
        if (!deck?.session) return '接管归潮堡 · 标定空域'
        const wave = s.scene.hazards?.find((h) => h.shape === 'ripple' && h.sender === deck.host)
        if (wave) {
          advance(2)
          return '距放电 ' + (wave.fuseMS / 1000).toFixed(1) + ' 秒'
        }
        if (document.querySelector('#gun-relief.ripple-fix[open]')) advance(1)
        return stage === 2 ? '回报 ' + confirmed + ' / 2　·　可换机架重试' : '两船相隔 14 km'
      }
      if (course === 'undertow') {
        if (stage >= 3) return '已驶出场界 · 跃迁解锁'
        const wave = s.scene.hazards?.find((h) => h.shape === 'ripple' && h.weapon === 5364)
        if (wave) {
          advance(1)
          return '预警倒计时 ' + (wave.fuseMS / 1000).toFixed(1) + ' 秒'
        }
        const field = s.scene.hazards?.find((h) => h.shape === 'rippleField' && h.weapon === 5364)
        const meter = s.self.interdiction
        if (field && meter?.source === field.sender) {
          if (meter.depth > 0) advance(2)
          if (stage === 2 && meter.depth === 0) {
            advance(3)
            return '安全出界'
          }
          return (meter.depth ? '场内 ' : '场外 ') + (Math.abs(meter.margin) / 1000).toFixed(2) + ' km'
        }
        return stage === 2
          ? '场已消散 · 请重开本场'
          : stage === 1
            ? '未进入场内 · 请重开本场'
            : '等待投射请求'
      }
      if (course === 'arc') {
        const v = s.self.defenseDeck
        if (!v?.session) return '归潮堡 · 接管驻港火控'
        const ships = v.contacts?.filter((t) => t.capital) || []
        const wave = s.scene.hazards?.find((h) => h.shape === 'fortArc' && h.sender === v.host)
        if (wave) {
          advance(2)
          return '距放电 ' + (wave.fuseMS / 1000).toFixed(2) + ' 秒 · 预计 ' + (wave.arc?.length || 0) + ' 艘'
        }
        if (v.racks?.[0].next && !ships.length) {
          advance(3)
          return '验收通过 · 六艘退役旗舰已清除'
        }
        if (v.racks?.[0].next) return '尚有 ' + ships.length + ' 艘 · 可从头再试'
        if (ships.some((t) => t.arc?.length === 6)) {
          advance(1)
          return '可串联 6 艘 · 按 F1 核对首击'
        }
        return '从舰列端头开始 · 锁定退役 01'
      }
      if (course === 'sortie') {
        if (stage >= 3) return '18 架安全回港'
        const deck = s.self.defenseDeck,
          tubes = deck?.hangar?.tubes
        if (!deck?.session || !tubes) return '归潮堡 · 接管驻港火控'
        const [heavy, reserve, light] = tubes
        if (reserve.live) return '先把 02 号管的纸鸥召回'
        if (heavy.model !== 6721 || light.model !== 6751 || heavy.count + light.count !== 18)
          return '01 号管装 6 架雨蝶，03 装 12 架斑斓'
        if (stage === 2 && !heavy.live && !light.live) {
          advance(3)
          return '回收完成 · 18 架'
        }
        if (heavy.live && light.live) {
          advance(1)
          if (heavy.mode === 'vector' && light.mode === 'vector') advance(2)
        }
        if (stage === 2) {
          const back = [heavy, light].filter((a) => !a.live).reduce((n, a) => n + a.count, 0)
          if ([heavy, light].some((a) => ['recall', 'slip'].includes(a.mode)) || back)
            return '入管 ' + back + ' / 18 架 · 等待其余中队回港'
          return '两队已改航 · 按 R 召回'
        }
        if (!heavy.live || !light.live) return '按 G · 选 01 和 03 放飞'
        return '选 01、03 · 设航点后前往'
      }
      if (course === 'aircover') {
        const c = s.scene.convoy,
          deck = s.self.defenseDeck,
          h = deck?.hangar
        if (stage === 3) return '运输舰已靠泊 · 护翼任务完成'
        if (!deck?.session || !h) return '归潮堡 · 接管驻港火控'
        const wings = h.tubes.filter((a) => a.live)
        const tally = h.scores?.reduce((n, k) => n + k, 0) || 0
        if (c?.arrival) {
          if (c.phase === 'lost') return '接应失败 · 可重新演习'
          if (c.phase === 'safe') {
            if (s.self.duty?.paid && tally > 0) {
              advance(3)
              return '护送成功 · 中队得分 ' + tally
            }
            return '需要中队战果并在席结算'
          }
          if (tally) advance(2)
          if (c.phase === 'defend')
            return '第 ' + c.wave + ' 波 · 剩 ' + c.threats + ' 艘 · 中队 ' + tally + ' 分'
          if (c.phase === 'ready') return '准备锁敌 · ' + Math.ceil(c.ready / 5) + ' s'
          return '进港 ' + Math.floor(c.progress / 10) + '% · 中队 ' + tally + ' 分'
        }
        if (wings.length < 5) return '按 G · 选待命放飞 ' + wings.length + ' / 5 队'
        if (!wings.every((a) => a.screen === 1)) return '全选五队 · 航道集结选白鹭号'
        advance(1)
        const far = Math.max(...wings.map((a) => a.shift || 0))
        if (far <= 2000) return '五队就位 · 接应入港选白鹭号'
        if (wings.every((a) => !a.drive)) return '点编队推进 · 最远偏差 ' + (far / 1000).toFixed(1) + ' km'
        return '集结中 · 最远偏差 ' + (far / 1000).toFixed(1) + ' km'
      }
      if (course === 'watch') {
        const c = s.scene.convoy,
          v = s.self.defenseDeck,
          a = s.self.duty
        if (c?.arrival && a?.paid && c.phase === 'safe') {
          advance(3)
          return '护航成功 · ' + a.points + ' 分'
        }
        if (!v?.session) return '归潮堡 · 接管驻港火控'
        if (!c?.arrival) return '接应入港 · 选择白鹭号'
        if (c.phase === 'lost') return '航班中断 · 结算后可重新接应'
        if (c.phase === 'safe') return '未满足贡献或在席条件'
        advance(1)
        if (c.wave >= 3 || c.leg >= 3) advance(2)
        if (c.phase === 'defend') return '第 ' + c.wave + ' 波 · 剩余 ' + c.threats + ' 艘'
        if (c.phase === 'ready') return '进场倒计时 ' + Math.ceil(c.ready / 5) + ' s'
        return '距侧港 ' + (46 * (1 - c.progress / 1000)).toFixed(1) + ' km'
      }
      if (course === 'silence' && q?.jammer) {
        if (!q.pending) {
          advance(3)
          return '星系干扰已生效'
        }
        advance(2)
        const left = Math.ceil(Math.max(0, q.pending - s.now()))
        return '预热剩余 ' + Math.floor(left / 60) + ' 分 ' + String(left % 60).padStart(2, '0') + ' 秒'
      }
      if (course === 'break' && q && !q.jammer) {
        advance(2)
        if (y?.list?.some((d) => d.id === home.light && d.warm) && !y.navigation?.jammer) advance(3)
      }
      if (course === 'approach') {
        const mark = s.scene.entities?.find((o) => o.id === 'yard-' + home.light.toString(16))
        if (mark && !mark.remote && Number.isFinite(mark.distance)) {
          if (s.self.action === 'align' || s.self.action === 'slip') advance(2)
          if (mark.distance <= 5 && s.self.action === 'idle') advance(3)
          return '距长风引导塔 ' + mark.distance.toFixed(2) + ' km'
        }
      }
      if (course === 'sweep') {
        const r = s.survey?.recon
        if (r?.sites?.some((o) => o.ref === home.hub && o.locked)) advance(1)
        if (r?.active?.ref === home.hub) advance(2)
        if (r?.records?.some((o) => o.ref === home.hub)) advance(3)
      }
      if (course === 'cast' && ['align', 'slip', 'spool', 'cross'].includes(s.self.action))
        return '运载舰正在前往投放位'
    }
    if (course === 'relay' && s.scene.sector.id === stops[1].sector) {
      if (s.scene.reception?.[id]) {
        advance(2)
        return '接收保护中 · ' + stops[1].system
      }
      advance(3)
      return '已抵达 ' + stops[1].system
    }
    return ''
  }
  let clear = false
  let awaitingBattle = course === 'armada'
  setInterval(() => {
    const scenic = !!document.querySelector('#sw-landing[open].da-hidden') ||
      ((course === 'tidal' || course === 'titan') && document.body.matches('.cinema.clean-view')) ||
      (course === 'armada' && document.body.classList.contains('cinema'))
    if (scenic !== clear) {
      clear = scenic
      report('yard-scenic', { clear })
    }
    if (!(authenticated && s.scene?.sector && s.self && s.brief && s.id === id && s.catalog)) return
    // On entry the temporary client first shows a demonstration hull.
    // Report once the live camera has drawn, including the fixed wide
    // shot. A returning pilot may already be in a map or at the helm.
    if (awaitingBattle && started) {
      const shot = document.querySelector('#world')?.dataset.armada
      if (s.tactical || !scenic || !s.scene.armada || (shot && shot !== 'bridge')) {
        awaitingBattle = false
        report('yard-in-view')
      }
    }
    if (!started) {
      if (course === 'armada' && !s.scene.armada && s.self.action !== 'slip' && !s.self.docked) return
      started = true
      if (course === 'armada') {
        if (s.scene.armada && !s.scene.armada.result) {
          selectFlag()
          watchBattle(true)
        }
      } else if (stage !== 3) openBrief()
      audio.startCourse(s)
    }
    if (course === 'armada' && scenic) reportCamera()
    const detail = status()
    const route = course === 'titan' ? siegeRoute : course === 'armada'
      ? resultAt && performance.now() - resultAt > 4990 ? (stage === 3 ? 15 : 16) : 0
      : landing
      ? flightRoute
      : watch
        ? assayRoute
        : course === 'slipway'
          ? (brief.reverse ? 1 : 0) + (brief.atPort ? 2 : 0)
          : course === 'furnace' && brief.returnLots
            ? 4
            : 0
    const state = stage + '-' + detail + '-' + route + '-' + (recovery?.label || '') + '-' + (recovery?.op || '') +
      (orders ? [orders.order, orders.danger, orders.target, orders.marked, orders.repeating, orders.wave,
        orders.focus, orders.enemyLock, orders.charging, orders.locked, orders.medics, orders.hostile].join('|') : '')
    if (previous === state) return
    previous = state
    report('yard-step', { stage, detail, route, recovery })
  }, 180)
})(__FLIGHT_OPTIONS__)
