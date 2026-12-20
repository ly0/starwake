// Appended to the temporary training client only. Observes ordinary
// acknowledgments and simulation frames. Never submits a game command.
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
  function openBrief() {
    if (document.querySelector('#checkAction [data-do=yes]') || document.querySelector('.ct-veil'))
      return
    const open = (yardTab, focusPost, extra) =>
      panel.open('industry', { tab: 'estates', yardTab, focusPost, ...extra }, true)
    if (course === 'watch' || course === 'arc') {
      if (!s.self.defenseDeck?.session) {
        panel.close()
        const btn = document.querySelector('#services [data-act=gunPost]')
        btn?.scrollIntoView({ block: 'nearest' })
        btn?.focus({ preventScroll: true })
      }
      return
    }
    if (course === 'sweep')
      return charter.access(panel, 'survey', { signalPane: 'intel', intelID: home.hub })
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
    const tower =
      course === 'approach' || (course === 'break' && stage >= 2) ? home.light : home.arrays[0]
    open('radio', tower)
  }
  addEventListener('message', (e) => {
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
  const receive = panel.message
  panel.message = (m) => {
    receive(m)
    if (m.type !== 'workshop' || !authenticated || s.id !== id) return
    const y = m.pages?.stead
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
    const q = s.scene.navigation,
      y = s.workshop?.pages?.stead
    if (s.scene.sector.id === home.sector) {
      if (course === 'arc') {
        const v = s.self.defenseDeck
        if (!v?.session) return '归潮堡 · 接管驻港火控'
        const ships = v.contacts?.filter((t) => t.capital) || []
        const wave = s.scene.hazards?.find((h) => h.shape === 'fortArc' && h.sender === v.host)
        if (wave) {
          advance(2)
          return (
            '距放电 ' + (wave.fuseMS / 1000).toFixed(2) + ' 秒 · 预计 ' + (wave.arc?.length || 0) + ' 艘'
          )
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
  setInterval(() => {
    if (!(authenticated && s.scene?.sector && s.self && s.brief && s.id === id && s.catalog)) return
    if (!started) {
      started = true
      if (stage !== 3) openBrief()
    }
    const detail = status()
    const state = stage + '-' + detail
    if (previous === state) return
    previous = state
    report('yard-step', { stage, detail })
  }, 180)
})(__FLIGHT_OPTIONS__)
