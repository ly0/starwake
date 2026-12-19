import { flightUrl } from './flightgroups.js'
import { hullTour, sweepDuration } from './titancamera.js'
import { serviceBay } from './stationgauge.js'
import { icon, escapeHTML as esc } from './icons.js'
const byId = (selector) => document.getElementById(selector)
const canvas = byId('model')
const space = byId('space')
const wait = byId('wait')
const fallback = byId('fallback')
const list = byId('entries')
const search = byId('search')
const filter = byId('family')
const coat = byId('coat')
const view = byId('view')
const light = byId('sun')
const browse = byId('browse')
const note = byId('note')
const mobile = matchMedia('(max-width: 1000px)')
const categories = [...document.querySelectorAll('[data-library]')]
const numeral = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })
const label = (el, text) => {
  el.innerHTML = icon(el.dataset.icon, 17) + esc(text)
}
for (const button of document.querySelectorAll('[data-icon]')) label(button, button.textContent)
byId('share').setAttribute('aria-label', '复制当前展台链接')
byId('retry').onclick = () => location.reload()
let reminder
function message(text) {
  clearTimeout(reminder)
  note.hidden = false
  note.textContent = text
  reminder = setTimeout(() => (note.hidden = true), 2600)
}
function warning(text) {
  wait.hidden = false
  wait.querySelector('span').textContent = text
  byId('retry').hidden = false
}
function drawer(open) {
  document.body.classList.toggle('browsing', open)
  browse.setAttribute('aria-expanded', String(open))
  if (open) {
    const current = list.querySelector('[aria-current=true]')
    current?.scrollIntoView({ block: 'center' })
  }
}
browse.onclick = () => drawer(true)
byId('hideList').onclick = byId('shade').onclick = () => drawer(false)
mobile.addEventListener('change', () => drawer(false))

async function start() {
  const [
    catalog,
    { lightStage },
    { description },
    { openLoft },
    { yardAxes },
    { modelBerth },
    { shipModel, shipArt },
    { capsuleHull },
    { harborName, harborLabel },
    { stars, portList },
  ] = await Promise.all([
    fetch('/catalog.json').then((response) => response.json()),
    import('./showlight.js'),
    import('./loftframe.js'),
    import('./loft.js'),
    import('./yardaxes.js'),
    import('./yardmeasure.js'),
    import('./shipkeys.js'),
    import('./capspec.js'),
    import('./berthspec.js'),
    import('./galaxy.js'),
  ])
  const query = location.hash.slice(1).split('/')
  const scaleRequest = new URLSearchParams(location.search).get('scale')
  const startInScale = ['1', 'cut', 'face'].includes(scaleRequest)
  const route = byId('tourRail'),
    tour = byId('tour'),
    gauge = byId('tourGauge'),
    clock = byId('tourClock')
  clock.max = String(sweepDuration)
  // A close shot reaches behind both HUD rows. Keep the whole WebGL
  // image, including its edges, inside the stage when the controls wrap.
  const stage = byId('floor')
  function fitStage() {
    stage.style.setProperty('--stage', stage.clientHeight + 'px')
    stage.style.setProperty('--top', -space.offsetTop + 'px')
  }
  const frameObserver = new ResizeObserver(fitStage)
  for (const box of [stage, space, stage.querySelector('.rail')]) frameObserver.observe(box)
  fitStage()
  const lamp = byId('tubeTest')
  let testMode = 1
  function lightControls() {
    lamp.hidden = !/^tube[1-5]$/.test(view.value)
    lamp.dataset.mode = String(testMode)
    lamp.textContent = '试灯 · ' + (testMode === 1 ? '发射' : testMode === -1 ? '回收' : '常亮')
  }
  lamp.onclick = () => {
    testMode = testMode === 1 ? -1 : testMode === -1 ? 0 : 1
    renderer.testLights(testMode)
    lightControls()
  }
  const siege = byId('siegeTest')
  let landingState = query[6]
  let manualSiege = ''
  function showStroke(u, target) {
    if (siege.hidden) return
    const reading = Math.round(u * 100)
    const state = target ? 'true' : 'false'
    if (siege.dataset.progress === String(reading) && siege.getAttribute('aria-pressed') === state) return
    siege.dataset.progress = String(reading)
    siege.style.setProperty('--stroke', reading + '%')
    const medical = siege.classList.contains('medical')
    const industrial = siege.classList.contains('industrial')
    const device = industrial ? '工业核心' : medical ? '分诊阵列' : '会战机构'
    const action = (target ? '收拢' : '展开') + (industrial ? '集能翼' : medical ? '阵列' : '热翼')
    siege.setAttribute('aria-pressed', state)
    siege.title = device + '演示 [G] · 已展开 ' + reading + '% · 仅供预览'
    siege.setAttribute('aria-label', action + '，演示' + device)
    if (byId('siegeAction').textContent !== action) byId('siegeAction').textContent = action
  }
  siege.onclick = () => {
    if (comparing || !renderer || route.hidden || siege.hidden) return
    const target = renderer.testSiege()
    if (typeof target !== 'boolean') return
    manualSiege = target ? 'open' : 'folded'
    writeLink()
  }
  let initial = query[5]
  function tourReport(data) {
    gauge.hidden = !data
    const action = data ? (data.running ? '暂停' : '继续') : '巡览'
    if (tour.dataset.state !== action) {
      tour.dataset.state = action
      tour.setAttribute('aria-pressed', String(!!data?.running))
      byId('tourMark').innerHTML = icon(data?.running ? 'pause' : 'play', 15)
      byId('tourAction').textContent = action
      tour.title = (action === '巡览' ? '开始' : action) + '舰体巡览 [T]'
      tour.setAttribute('aria-label', action === '巡览' ? '开始舰体巡览' : action + '巡览')
    }
    if (!data) return
    const stamp = Math.floor(data.time)
    if (byId('tourName').textContent !== data.name) byId('tourName').textContent = data.name
    if (clock.dataset.seconds !== String(stamp)) {
      clock.dataset.seconds = String(stamp)
      byId('tourTime').textContent = Math.floor(stamp / 60) + ':' + String(stamp % 60).padStart(2, '0')
    }
    clock.value = String(data.time)
    clock.style.setProperty('--progress', (data.time * 100) / sweepDuration + '%')
    const reading = data.name + '，第 ' + stamp + ' 秒'
    if (clock.getAttribute('aria-valuetext') !== reading) clock.setAttribute('aria-valuetext', reading)
  }
  const ships = catalog.hulls.concat(capsuleHull).map((hull, id) => ({
    id,
    code: hull.code,
    name: hull.name,
    group: hull.group || '创始',
    label: hull.family,
    photo: shipArt(id),
    line: hull.role,
    model: 's' + shipModel(id),
    hull,
  }))
  // Preserve the original NPC link. Longer links pin a specific
  // orbit, so two hospitals with the same name never share a verdict.
  function npcSite(tag) {
    const point = /^NPC-(\d{1,4})-(\d{1,2})$/.exec(tag || '')
    const valid = point && stars[+point[1]] && portList(+point[1]).includes(+point[2])
    const id = valid ? +point[1] : 1
    const orbit = valid ? +point[2] : 0
    const model = 'p' + orbit
    const building = description(model, id, catalog)
    return {
      code: 'NPC', model, id, orbit,
      route: id === 1 && orbit === 0 ? 'NPC' : 'NPC-' + id + '-' + orbit,
      group: '空间站',
      name: building.name.split(' · ').pop(),
      label: '普通空间站',
      line: stars[id].name,
    }
  }
  const ports = [
    npcSite(query[1]),
    ...Object.values(yardAxes).map((row) => ({
      code: String(row.variant),
      name: row.name,
      group: harborName(row),
      label: harborLabel(row),
      photo: 'art/mill/' + row.variant + '.webp',
      line: '标准设施',
      model: 'y' + row.variant,
    })),
  ]
  const sets = { ship: ships, port: ports }
  let group = 'ship',
    visible = [],
    renderer,
    spin = false,
    drive = false,
    sun = 0,
    changing = 0,
    comparing = false,
    idler
  try {
    renderer = lightStage(canvas, catalog, tourReport, showStroke)
  } catch {
    warning('WebGL 2 不可用，已切换为舰型图')
  }
  const game = {
    catalog,
    scene: { sector: { id: ports[0].id, orbit: ports[0].orbit } },
    brief: { career: { paints: [] }, citadels: [] },
    self: {},
  }
  const chosen = {
    ship: ships.find((s) => s.code === query[0]) || ships.find((s) => s.code === 'SC-74'),
    port: ports.find((p) => p.code === query[1] || p.route && p.route === query[1]) ||
      (query[1]?.startsWith('NPC-') ? ports[0] : ports.find((p) => p.code === '5334')),
  }
  const filterByGroup = { ship: { text: '', family: '' }, port: { text: '', family: '' } }
  const meta = (e) => (e.code === 'NPC' ? e.line : e.hull ? e.code : '标准模型')
  const pic = (e) =>
    '<span class="mini">' +
    (e.photo ? `<img src="${esc(e.photo)}" loading="lazy" decoding="async" alt="">` : icon('station', 39)) +
    '</span>'
  const card = (e) =>
    `${pic(e)}<span class="entry-data"><strong>${esc(e.name)}</strong><small>${esc(e.label)} · ${esc(e.hull ? e.code : e.code === 'NPC' ? e.line : e.code)}</small></span>`
  const press = (button, on) => button.setAttribute('aria-pressed', String(on))
  const config = () =>
    location.pathname +
    ['#' + chosen.ship.code, chosen.port.route || chosen.port.code, group, sun, Number(coat.value), view.value].join('/') +
    (!siege.hidden && manualSiege && view.value !== 'tour' ? '/' + manualSiege : '')
  const writeLink = () => history.replaceState(null, '', config())
  const article = (e) => description(e.model, game.scene.sector.id, catalog)
  const total = (key) => sets[key].length
  const nameOf = () => (group === 'ship' ? '舰船' : '港口')
  const units = (name, n, suffix = '') =>
    `<div><dt>${esc(name)}</dt><dd><b>${numeral(n)}</b> ${esc(suffix)}</dd></div>`
  const stats = (entry, plate) => {
    if (plate.site) {
      const site = plate.site
      const dimensions = site.yard
        ? units('外缘半径', site.e.rimM, 'm') + units('信号半径', site.signatureM, 'm')
        : units('坞口内径', serviceBay.bore, 'm') + units('泊位净深', serviceBay.depth, 'm')
      const size = site.yard ? plate.label : site.design
      return dimensions + `<div><dt>设施类型</dt><dd>${esc(size)}</dd></div>`
    }
    const h = entry.hull
    const bay = h.fighterBay
      ? ['舰载机舱', h.fighterBay]
      : h.miningHold
        ? ['矿物舱', h.miningHold]
        : h.hangar
          ? ['维护舱', h.hangar]
          : ['普通货舱', h.hold || 0]
    return units('基础航速', h.speed, 'm/s') + units('护盾', h.shield || 0, 'HP') + units(bay[0], bay[1], 'm³')
  }
  const idle = () => {
    clearTimeout(idler)
    document.body.classList.remove('idle')
    if (document.body.classList.contains('panorama'))
      idler = setTimeout(() => document.body.classList.add('idle'), 2200)
  }
  for (const e of ['pointermove', 'pointerdown', 'keydown']) window.addEventListener(e, idle, { passive: true })
  for (const category of categories) {
    const key = category.dataset.library
    category.querySelector('span').textContent = total(key)
    category.onclick = () => tab(key)
  }
  for (const [idx, c] of catalog.paints.entries()) coat.add(new Option(c.name, String(idx)))
  if (catalog.paints[Number(query[4])]) coat.value = String(Number(query[4]))
  if (!renderer)
    for (const name of ['spin', 'drive', 'sun', 'coat', 'view', 'reset', 'full', 'compare'])
      byId(name).disabled = true
  function panel() {
    const h = chosen.ship,
      p = chosen.port
    const fleet = byId('compareFleet')
    const comparison = flightUrl(h.hull)
    fleet.href = comparison || 'flightline.html#KF'
    fleet.title = comparison ? '对照' + h.hull.family + '的舰型' : '打开舰型辨识'
    game.self.class = h.id
    const [tone, verdict, reason] = modelBerth(article(h), article(p).site, game)
    byId('verdict').textContent = verdict
    byId('verdict').parentElement.dataset.tone = tone
    byId('reason').textContent = reason
    for (const [button, e] of [
      [byId('pickShip'), h],
      [byId('pickPort'), p],
    ]) {
      press(button, e === chosen[group])
      button.innerHTML = `${pic(e)}<span><small>${esc(e.hull ? e.code : e.label)}</small><strong>${esc(e.name)}</strong></span>`
    }
  }
  async function preview() {
    const token = ++changing
    const e = chosen[group],
      plate = article(e)
    document.title = e.name + ' · 星潮舰港展厅'
    byId('name').textContent = e.name
    byId('kind').textContent = e.label
    byId('number').textContent = e.hull ? meta(e) : e.code === 'NPC' ? e.line : '标准模型'
    byId('metres').textContent = numeral(Math.round(plate.span * 1000))
    byId('dimension').textContent = e.hull ? '舰体全长' : '最大跨度'
    byId('numbers').innerHTML = stats(e, plate)
    byId('drive').hidden = coat.hidden = !e.hull
    for (const [k, text] of Object.entries({
      bow: '舰艏',
      stern: '舰艉',
      side: '右舷',
      port: '左舷',
      keel: '舰底',
    })) {
      const option = view.querySelector('[value="' + k + '"]')
      option.dataset.general ??= option.textContent
      option.textContent = e.hull ? text : option.dataset.general
    }
    const chosenView = initial ?? view.value
    initial = null
    for (const item of view.querySelectorAll('optgroup')) item.remove()
    const path = hullTour(plate.part)
    siege.classList.toggle('medical', !!path?.medical)
    siege.classList.toggle('industrial', !!path?.industrial)
    siege.hidden = !renderer || !path?.siege
    manualSiege = path?.siege && ['open', 'folded'].includes(landingState) && chosenView !== 'tour' ? landingState : ''
    landingState = undefined
    delete siege.dataset.progress
    stage.classList.toggle('sweep', !!path && !!renderer)
    route.hidden = true
    if (path && renderer) {
      const extra = document.createElement('optgroup')
      extra.label = '沿舰巡览'
      extra.append(new Option('巡览', 'tour'), ...path.points.map((x) => new Option(x.name, x.id)))
      view.append(extra)
      if (path.locks.length) {
        const tubes = document.createElement('optgroup')
        tubes.label = '发射管与引导灯'
        tubes.append(...path.locks.map((x) => new Option(x.name, x.id)))
        view.append(tubes)
      }
    }
    view.value = [...view.options].some((o) => o.value === chosenView) ? chosenView : 'home'
    lightControls()
    if (view.value === 'tour') stopSpin()
    panel()
    writeLink()
    delete space.dataset.ready
    wait.hidden = false
    wait.querySelector('span').textContent = '正在载入 ' + e.name
    byId('retry').hidden = true
    fallback.hidden = true
    try {
      if (!renderer) throw Error('WebGL 2 不可用')
      renderer.engines(!!e.hull && drive)
      if (!(await renderer.select(plate, view.value)) || token !== changing) return
      if (manualSiege) renderer.testSiege(manualSiege === 'open', true)
      route.hidden = !path
      wait.hidden = true
      space.dataset.ready = e.code
      space.dataset.model = e.model
    } catch (error) {
      if (token !== changing) return
      if (e.photo) {
        fallback.src = e.photo
        fallback.alt = e.name + ' · 静态图'
        fallback.hidden = false
      }
      warning(!renderer ? '请在 Chrome 启用图形加速' : '三维模型暂不可用')
    }
  }
  function tab(key) {
    group = key
    const previous = filterByGroup[key]
    search.value = previous.text
    filter.replaceChildren(new Option('全部类别', ''))
    const groups = new Set(sets[group].map((q) => q.group))
    for (const g of groups) filter.add(new Option(g, g))
    filter.value = previous.family
    for (const item of categories) press(item, item.dataset.library === group)
    sync(true)
    preview()
  }
  function sync(center = false) {
    filterByGroup[group] = { text: search.value, family: filter.value }
    const tokens = search.value.trim().toLowerCase().split(/\s+/)
    visible = sets[group].filter((e) => {
      if (filter.value && e.group !== filter.value) return false
      const text = [e.name, e.label, e.code, e.line, e.group].join(' ').toLowerCase()
      return tokens.every((q) => text.includes(q))
    })
    list.innerHTML =
      visible
        .map(
          (e, i) =>
            `<button type="button" data-pick="${i}" aria-current="${chosen[group] === e}">${card(e)}</button>`,
        )
        .join('') ||
      '<div class="empty">未找到匹配的' + nameOf() + '<button type="button" data-clear>清除筛选</button></div>'
    byId('tally').textContent = visible.length + ' / ' + total(group) + ' 款'
    if (center) list.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'center' })
    else list.scrollTop = 0
    for (const step of document.querySelectorAll('[data-step]')) step.disabled = !visible.length
  }
  function pick(i, keep = false) {
    const e = visible[i]
    if (!e) return
    const target = list.querySelector('[data-pick="' + i + '"]')
    list.querySelector('[aria-current=true]')?.setAttribute('aria-current', 'false')
    target.setAttribute('aria-current', 'true')
    if (!keep) drawer(false)
    target.scrollIntoView({ block: 'nearest' })
    chosen[group] = e
    preview()
  }
  list.onclick = (e) => {
    const button = e.target.closest('button')
    if (!button) return
    if (button.hasAttribute('data-clear')) {
      filter.value = search.value = ''
      sync(true)
      search.focus()
    } else pick(Number(button.dataset.pick))
  }
  search.oninput = filter.onchange = () => sync(!search.value.trim())
  function step(delta) {
    if (!visible.length) return
    const i = visible.indexOf(chosen[group])
    pick(i < 0 ? (delta > 0 ? 0 : visible.length - 1) : (i + visible.length + delta) % visible.length, true)
  }
  for (const button of document.querySelectorAll('[data-step]'))
    button.onclick = () => step(Number(button.dataset.step))
  byId('pickShip').onclick = () => {
    tab('ship')
    if (mobile.matches) drawer(true)
  }
  byId('pickPort').onclick = () => {
    tab('port')
    if (mobile.matches) drawer(true)
  }
  byId('spin').onclick = () => {
    spin = !spin
    press(byId('spin'), spin)
    renderer.spin(spin)
  }
  byId('drive').onclick = () => {
    drive = !drive
    press(byId('drive'), drive)
    renderer.engines(drive)
  }
  function stopSpin() {
    spin = false
    renderer.spin(false)
    press(byId('spin'), false)
  }
  tour.onclick = () => {
    if (comparing || !renderer || route.hidden) return
    if (view.value !== 'tour') {
      frame('tour')
      renderer.play(true)
      return
    }
    stopSpin()
    renderer.play(tour.getAttribute('aria-pressed') !== 'true')
  }
  clock.oninput = () => {
    if (comparing || !renderer || route.hidden) return
    stopSpin()
    renderer.seek(Number(clock.value))
  }
  function frame(preset) {
    if (!renderer || comparing) return
    stopSpin()
    view.value = preset
    manualSiege = ''
    lightControls()
    renderer.home(preset)
    if (!siege.hidden && !['home','tour','lookout','core','bays','engine'].includes(preset) &&
        siege.getAttribute('aria-pressed') === 'true') manualSiege = 'open'
    writeLink()
  }
  byId('reset').onclick = () => frame('home')
  canvas.addEventListener('dblclick', () => frame('home'))
  view.onchange = () => frame(view.value)
  function theme(i) {
    sun = i
    renderer?.setSun(sun)
    label(light, ['晨光', '暮照', '极夜'][sun])
    light.setAttribute('aria-label', ['晨光', '暮照', '极夜'][sun] + '，点击切换照明')
    byId('sky').dataset.sky = sun
    writeLink()
  }
  light.onclick = () => theme((sun + 1) % 3)
  coat.onchange = () => {
    renderer?.livery(Number(coat.value))
    writeLink()
  }
  function full() {
    const enlarged = document.body.classList.toggle('panorama')
    press(byId('full'), enlarged)
    byId('full').setAttribute('aria-label', enlarged ? '退出全景' : '切换全景')
    drawer(false)
    canvas.focus({ preventScroll: true })
    idle()
  }
  byId('full').onclick = full
  function compare(section = false) {
    if (comparing || !renderer) return
    drawer(false)
    comparing = true
    renderer.lend()
    const release = () => {
      comparing = false
      space.prepend(canvas)
      renderer.recover()
    }
    try {
      openLoft(
        renderer,
        game,
        { id: shipModel(chosen.ship.id), fit: 0, paint: Number(coat.value), compare: chosen.port.model, section },
        release,
      )
    } catch {
      release()
      message('暂时无法对照，请刷新页面')
    }
  }
  byId('compare').onclick = () => compare()
  byId('share').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.origin + config())
      message('已复制展台链接，链接不含驾驶员身份')
    } catch {
      message('请用 ⌘ L 选中地址栏后复制链接')
    }
  }
  window.addEventListener('keydown', (e) => {
    if (comparing || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
    const code = e.code
    if (code === 'Escape' && document.body.classList.contains('browsing')) {
      drawer(false)
      browse.focus()
      return
    }
    if (code === 'Escape' && document.body.classList.contains('panorama')) return full()
    if (e.target.matches('input,select') || e.isComposing) return
    if (['ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp'].includes(code)) {
      e.preventDefault()
      return step(code === 'ArrowDown' || code === 'ArrowRight' ? 1 : -1)
    }
    if (code === 'KeyT' && !route.hidden) {
      e.preventDefault()
      if (!e.repeat) tour.click()
      return
    }
    if (code === 'KeyG' && renderer && !route.hidden && !siege.hidden) {
      e.preventDefault()
      if (!e.repeat) siege.click()
      return
    }
    if (code === 'KeyG' && renderer && !route.hidden && !lamp.hidden) {
      e.preventDefault()
      if (!e.repeat) lamp.click()
      return
    }
    if (code === 'KeyV' && renderer) {
      e.preventDefault()
      if (!e.repeat) frame(view.options[(view.selectedIndex + 1) % view.length].value)
      return
    }
    if (code === 'Slash') {
      e.preventDefault()
      if (mobile.matches) drawer(true)
      search.focus()
      return
    }
    if (code === 'Space' && e.target.closest('button,a')) return
    const op = { Space: 'spin', KeyF: 'full', Digit0: 'reset', KeyL: 'sun', KeyC: 'compare', KeyE: 'drive' }[
      code
    ]
    if (op && !byId(op).hidden) {
      e.preventDefault()
      if (!e.repeat) byId(op).click()
    }
  })
  canvas.addEventListener('webglcontextlost', () => warning('显卡渲染已暂停'))
  canvas.addEventListener('webglcontextrestored', () => preview())
  // Pasting a second exhibit link into a tab changes only the fragment.
  // No navigation takes place, so apply the same data checks as first load.
  window.addEventListener('hashchange', () => {
    if (comparing) return location.reload()
    const parts = location.hash.slice(1).split('/')
    chosen.ship = ships.find(item => item.code === parts[0]) || chosen.ship
    if (parts[1] === 'NPC' || parts[1]?.startsWith('NPC-')) {
      const port = npcSite(parts[1])
      game.scene.sector = { id: port.id, orbit: port.orbit }
      ports[0] = chosen.port = port
    } else chosen.port = ports.find(item => item.code === parts[1]) || chosen.port
    const key = parts[2] === 'port' ? 'port' : 'ship'
    filterByGroup[key] = { text: '', family: '' }
    initial = parts[5] || 'home'
    landingState = parts[6]
    coat.value = catalog.paints[Number(parts[4])] ? String(Number(parts[4])) : '0'
    stopSpin()
    theme(/^[012]$/.test(parts[3]) ? Number(parts[3]) : 0)
    renderer?.livery(Number(coat.value))
    tab(key)
  })
  theme(/^[012]$/.test(query[3]) ? Number(query[3]) : 0)
  renderer?.livery(Number(coat.value))
  renderer?.home(view.value)
  tab(query[2] === 'port' ? 'port' : 'ship')
  if (startInScale && renderer) compare(scaleRequest === 'face' ? 'axis' : scaleRequest === 'cut')
}
start().catch((err) => {
  warning('模型目录暂时无法读取')
  console.error(err)
})
