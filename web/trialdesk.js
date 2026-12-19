import { shipModel } from './shipkeys.js'
import { lanes, laneMarkup } from './triallanes.js'
import { compareProfiles, scenarios, readout } from './drivebench.js'
import { plot } from './driveplot.js'
import { icon, escapeHTML as esc } from './icons.js'

// Isolate time controls from the helm and its keyboard bindings. The
// view holds two configuration snapshots, never mutable fitted slots.
export function trialDesk(s) {
  const root = document.querySelector('#trial-desk')
  const $ = (q) => root.querySelector(q)
  let profiles,
    plan,
    chart,
    mode = 'start',
    tick = 0,
    playing = false,
    rate = 1,
    job = 0,
    lastFrame = 0,
    held,
    opener,
    pair,
    showing = false,
    visited = false,
    ready,
    warmup = 0,
    launch = 0
  const px = (selector, value) => {
    const n = $(selector)
    if (n && n.textContent !== value) n.textContent = value
  }
  const number = (n) => Math.round(n).toLocaleString('en-US')
  function card(i) {
    const v = profiles[i],
      d = v.drive
    return `<article class="db-fit-${i}">
      <div class="db-craft"><img src="media/hulls/${shipModel(v.id)}.webp" alt="">
      <div><span>${i ? '试装' : '本舰'}　${esc(v.name)}</span><b>${esc(v.caption)}</b></div></div>
      <div class="db-summary" data-measure="${i}"><span></span><b></b></div>
      <div class="db-cells"><span>质量 <b>${(d.mass / 1000).toLocaleString('en-US')} t</b></span><span>惯性 <b>${d.inertia.toFixed(3)}</b></span><span>上限 <b>${number(d.cruise)} m/s</b></span></div>
   </article>`
  }
  function build() {
    root.innerHTML = `<header>${icon('boost', 20)} <h2 id="trial-title">动力试航</h2><span>模拟装配</span>
    <button data-lab="lanes" type="button" aria-pressed="false" title="并排查看动力试航">双舰试飞</button>
    <button type="button" title="返回装配 [Esc]" aria-label="返回装配" data-lab="close">${icon('close', 19)}</button></header>
    <div class="db-body">
    <div class="db-cards">${card(0)}${card(1)}</div>
    <div class="db-tabs" role="group" aria-label="选择试航动作">${Object.entries(scenarios)
      .map(([k, v]) => `<button type="button" data-mode="${k}">${v.title}</button>`)
      .join('')}</div>
    <div class="db-figure">
    <p class="db-explain"></p><div class="db-plot"></div>${laneMarkup}
    <div class="db-play">
      <button data-lab="play" type="button" title="空格播放或暂停"></button>
      <input aria-label="试航时刻" type="range" min="0" step="1" value="0">
      <output></output><button data-lab="rate" type="button" title="切换播放倍率">× ${rate}</button>
    </div></div>
    <table><thead><tr><th>配置</th><th>速度</th><th class="db-condition"></th><th class="db-offset"></th></tr></thead><tbody>
    ${[0, 1].map((i) => `<tr class="db-fit-${i}"><th>${i ? '试装' : '本舰'}</th><td></td><td></td><td></td></tr>`).join('')}</tbody></table>
    <p class="db-note">按当前技能模拟自由飞行，每步 0.2 秒。试航不会改变装配或实际航向。<span></span></p>
    </div>`
  }
  function timing() {
    const elapsed = (tick / 5).toFixed(1)
    root.dataset.frame = String(tick)
    const input = $('input')
    input.value = String(tick)
    input.setAttribute('aria-valuetext', elapsed + ' 秒')
    input.style.setProperty('--now', (100 * tick) / plan.ticks + '%')
    px('output', elapsed + ' s')
    px('[data-lab=play]', playing ? '暂停' : tick === plan.ticks ? '重播' : '播放')
    if (showing && !playing) pair.draw(tick / 5, false, rate)
    const cursor = showing ? null : $('.db-cursor')
    if (cursor) cursor.setAttribute('transform', 'translate(' + chart.pts[0][tick][0] + ' 0)')
    for (let i = 0; i < 2; i++) {
      if (!showing) {
        const a = chart.pts[i][tick]
        $('[data-trace="' + i + '"]').setAttribute('transform', 'translate(' + a[0] + ' ' + a[1] + ')')
      }
      const n = $('tr.db-fit-' + i)
      readout(plan.traces[i].points[tick], mode).forEach((v, j) => {
        if (n.cells[j + 1].textContent !== v) n.cells[j + 1].textContent = v
      })
    }
  }
  function resize() {
    if (!root.open || !plan) return
    if (showing) {
      pair.resize(s.saver)
      timing()
      return
    }
    const space = $('.db-plot')
    const w = Math.max(240, space.clientWidth),
      h = Math.max(120, space.clientHeight)
    chart = plot(plan, w, h)
    space.innerHTML = chart.html
    timing()
  }
  const observer = new ResizeObserver(resize)
  function select(m) {
    mode = m
    root.dataset.mode = m
    playing = false
    plan = compareProfiles(profiles[0].drive, profiles[1].drive, mode)
    $('input').max = String(plan.ticks)
    for (const el of root.querySelectorAll('[data-mode]'))
      el.setAttribute('aria-pressed', String(el.dataset.mode === mode))
    const corner = mode === 'corner'
    px('.db-condition', corner ? '距正北' : '状态')
    px('.db-offset', corner ? '向东偏移' : mode === 'reverse' ? '轴向位移' : '航程')
    px('.db-explain', plan.spec.description)
    for (let i = 0; i < 2; i++) {
      const q = '[data-measure="' + i + '"] '
      px(q + 'span', plan.spec.heading)
      px(q + 'b', plan.traces[i].metric)
    }
    tick = showing ? 0 : Math.round(Math.max(...plan.traces.map((t) => t.at.t)) * 5)
    if (visited) pair.setPlan(plan)
    if (showing) chart = null
    resize()
  }
  function toggle() {
    const resume = playing
    stop()
    showing = !showing
    const first = showing && !visited
    const area = $('.db-lanes')
    observer.disconnect()
    $('.db-plot').hidden = showing
    $('.db-explain').hidden = showing
    area.hidden = !showing
    root.classList.toggle('db-compare', showing)
    px('[data-lab=lanes]', showing ? '返回曲线' : '双舰试飞')
    $('[data-lab=lanes]').setAttribute('aria-pressed', String(showing))
    if (first) {
      pair ??= lanes()
      ready = pair.mount(area, profiles, s.catalog)
      pair.setPlan(plan)
      visited = true
      if (!resume) tick = 0
    }
    observer.observe($(showing ? '.db-deck' : '.db-plot'))
    resize()
    if (resume || (first && !matchMedia('(prefers-reduced-motion:reduce)').matches)) play()
  }
  function show(d, button) {
    if (root.open || !s.brief?.stats?.drive || !d?.trial) return
    const id = +d.trialHull,
      cur = s.brief.career.active
    profiles = [
      { id: cur, name: s.catalog.hulls[cur].name, caption: '当前配置', drive: s.brief.stats.drive },
      { id, name: s.catalog.hulls[id].name, caption: d.caption, drive: JSON.parse(d.trial) },
    ]
    opener = button || document.activeElement
    build()
    px('.db-note span', d.warning ? ' ' + d.warning : '')
    root.showModal()
    select(Object.hasOwn(scenarios, d.scenario) ? d.scenario : mode)
    observer.observe($('.db-plot'))
    $('[data-mode="' + mode + '"]').focus({ preventScroll: true })
    root.scrollTop = 0
    const prepare = () => {
      if (!root.open || !profiles) return
      pair ??= lanes()
      pair.prepare(profiles)
    }
    $('[data-lab=lanes]').addEventListener('pointerenter', prepare, { once: true })
    if (!s.saver) warmup = setTimeout(prepare, 230)
  }
  function stop() {
    launch++
    playing = false
    cancelAnimationFrame(job)
  }
  function close() {
    if (!root.open) return
    stop()
    observer.disconnect()
    held = null
    clearTimeout(warmup)
    ready = null
    showing = visited = false
    root.classList.remove('db-compare')
    pair?.close()
    root.close()
    root.replaceChildren()
    profiles = plan = chart = null
    if (opener?.isConnected) opener.focus({ preventScroll: true })
    opener = null
  }
  function update(v) {
    tick = Math.max(0, Math.min(plan.ticks, Math.round(v)))
    if (tick === plan.ticks) stop()
    timing()
  }
  function frame(now) {
    if (!playing || !root.open) return
    const steps = Math.floor(((now - lastFrame) * rate) / 200)
    if (steps > 0) {
      lastFrame += (steps * 200) / rate
      update(tick + steps)
    }
    if (playing && showing)
      pair.draw(Math.min(plan.end, tick / 5 + Math.max(0, now - lastFrame) * rate * 0.001), true, rate)
    if (playing) job = requestAnimationFrame(frame)
  }
  function play() {
    if (playing) stop()
    else {
      if (tick === plan.ticks) tick = 0
      playing = true
      const serial = ++launch
      const begin = () => {
        if (serial !== launch || !playing || !root.open) return
        lastFrame = performance.now()
        job = requestAnimationFrame(frame)
      }
      if (showing) ready.then(begin)
      else begin()
    }
    timing()
  }
  root.addEventListener('click', (ev) => {
    const el = ev.target.closest('button')
    if (!el || !root.open) return
    if (el.dataset.mode) {
      stop()
      select(el.dataset.mode)
      if (showing && !matchMedia('(prefers-reduced-motion:reduce)').matches) play()
      return
    }
    switch (el.dataset.lab) {
      case 'lanes':
        return toggle()
      case 'reset':
        return pair?.reset()
      case 'plus':
        return pair?.zoom(0.8)
      case 'minus':
        return pair?.zoom(1.25)
      case 'close':
        return close()
      case 'play':
        return play()
      case 'rate':
        rate = rate === 1 ? 2 : rate === 2 ? 5 : 1
        px('[data-lab=rate]', '× ' + rate)
        lastFrame = performance.now()
    }
  })
  root.addEventListener('input', (e) => {
    if (e.target.matches('input')) {
      stop()
      update(Number(e.target.value))
    }
  })
  function scrub(e) {
    if (held !== e.pointerId || !chart) return
    const b = $('.db-plot').getBoundingClientRect()
    update(chart.tickAt(e.clientX - b.x, e.clientY - b.y))
  }
  root.addEventListener('pointerdown', (e) => {
    const p = e.target.closest('.db-plot')
    if (!p || e.button !== 0 || !e.isPrimary) return
    e.preventDefault()
    stop()
    held = e.pointerId
    p.setPointerCapture(held)
    scrub(e)
  })
  root.addEventListener('pointermove', scrub)
  for (const key of ['pointerup', 'pointercancel', 'lostpointercapture'])
    root.addEventListener(key, (e) => {
      if (e.pointerId === held) held = null
    })
  root.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  root.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'Escape') {
      e.preventDefault()
      return close()
    }
    if (e.code === 'Space') {
      e.preventDefault()
      if (!e.repeat) play()
      return
    }
    const next = {
      ArrowRight: tick + (e.shiftKey ? 5 : 1),
      ArrowLeft: tick - (e.shiftKey ? 5 : 1),
      Home: 0,
      End: plan.ticks,
    }[e.code]
    if (next != null) {
      e.preventDefault()
      stop()
      update(next)
    }
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) {
      stop()
      timing()
    }
  })
  return { show, close, active: () => root.open }
}
