// Classic entry point keeps the two static plates usable under file://.
;(() => {
  const $ = (key) => document.getElementById(key)
  const all = window.portDesigns
  const canvas = $('view')
  const paired = $('divider')
  const modes = [...document.querySelectorAll('[data-mode]')]
  const current = new Map()
  const filters = new Map()
  const enabled = location.protocol !== 'file:' || !!window.orbitalFiles
  const digits = (n) => String(n).padStart(2, '0')
  const press = (button, v) => button.setAttribute('aria-pressed', String(v))
  const words = (key, value) => {
    const input = $(key)
    if (input.textContent !== value) input.textContent = value
  }
  const button = (label, task) => {
    const b = document.createElement('button')
    b.textContent = label
    b.addEventListener('click', task)
    return b
  }
  const source = (item, era) =>
    window.orbitalViews?.[era + item.id] || 'ramparts-197/' + era + item.id + '.webp'
  const rows = new Map()
  let filter = '全部',
    selection,
    mode = 'orbit',
    face = 0,
    lost = false
  let installed = 0,
    renderer,
    loading,
    sequence = 0,
    abort
  let active = false
  function status({ zoom, yaw, pitch, auto, paused, lightIndex, pixelsPerKm }) {
    words('distance', zoom.toFixed(2) + '×')
    const degree = (n) => Math.round((n * 180) / Math.PI)
    words('angle', (((degree(yaw) % 360) + 360) % 360) + '°  /  ' + degree(pitch) + '°')
    press($('turn'), auto)
    press($('hold'), paused)
    words('hold', paused ? '播放' : '暂停')
    words('sun', ['换光', '侧光', '逆光'][lightIndex])
    const bar = $('scale')
    const target = Math.min(101, canvas.clientWidth * 0.18) / pixelsPerKm
    const d = 10 ** Math.floor(Math.log10(target))
    const value = [5, 2, 1].find((k) => k * d <= target) * d
    const caption = value < 1 ? Math.round(value * 1000) + ' m' : value + ' km'
    if (bar.firstElementChild.textContent !== caption) bar.firstElementChild.textContent = caption
    bar.lastElementChild.style.width = (value * pixelsPerKm).toFixed(1) + 'px'
  }
  function display(live) {
    active = live
    canvas.hidden = !live
    $('shots').hidden = live
    paired.hidden = mode !== 'split'
    $('bearing').hidden = $('scale').hidden = $('run').hidden = !live
    $('hatches').hidden = $('focus').hidden = !live || mode !== 'ports'
    $('turn').hidden = mode === 'ports'
    renderer?.show(live)
    if (live) {
      renderer.home(mode === 'ports' ? face : -1)
      words('hint', mode === 'ports' ? '选择编号查看接驳廊' : '拖动环视　滚轮缩放　← → 切换型号')
    } else {
      words('hint', mode === 'split' ? '拖动分隔线查看同机位的新旧模型' : '')
    }
  }
  function unavailable(message) {
    if (mode === 'split') return
    display(false)
    words('notice', message + '，当前显示实机截图')
  }
  async function showcase(switchTo, index) {
    const serial = ++sequence
    abort?.abort()
    mode = switchTo
    face = Math.max(0, Math.min(selection.ports - 1, index))
    if (mode !== 'ports') face = 0
    const id = selection.id
    const path = '#' + id + '/' + mode + (mode === 'ports' ? '/' + (face + 1) : '')
    if (location.hash !== path) history.replaceState(null, '', path)
    $('stage').dataset.activeMode = mode
    $('stage').dataset.port = mode === 'ports' ? face + 1 : 0
    for (const b of modes) press(b, b.dataset.mode === mode)
    for (const [j, b] of current) press(b, face === j)
    words('notice', '')
    if (mode === 'split') {
      $('legacy').src = source(selection, 'old')
      display(false)
      return
    }
    if (!enabled || lost) {
      unavailable(!enabled ? '请在在线手册打开 3D 视图' : '图形上下文已中断')
      return
    }
    if (installed === id) {
      display(true)
      return
    }
    display(false)
    abort = new AbortController()
    const { signal } = abort
    words('notice', '载入 3D 模型…')
    try {
      if (!loading) {
        loading = import('./exhibit.js')
          .then(async (module) => {
            renderer = await module.dockView(canvas, status)
            return module
          })
          .catch((e) => {
            loading = undefined
            throw e
          })
      }
      const mod = await loading
      if (serial !== sequence) return
      const art = await mod.assembly(id, signal)
      if (serial !== sequence) return
      renderer.install(art, selection)
      installed = id
      words('notice', '')
      display(true)
    } catch (error) {
      if (serial !== sequence || signal.aborted) return
      unavailable(error.message || '模型载入失败')
    }
  }
  function highlight() {
    for (const [id, b] of rows) press(b, id === selection.id)
    const b = rows.get(selection.id)
    const grid = $('list')
    if (b.hidden) return
    const r = b.getBoundingClientRect()
    const box = grid.getBoundingClientRect()
    if (r.top < box.top || r.bottom > box.bottom || r.left < box.left || r.right > box.right) {
      b.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }
  function updateFilter(value) {
    filter = value
    for (const item of all) rows.get(item.id).hidden = filter !== '全部' && item.type !== filter
    for (const [k, b] of filters) press(b, k === filter)
  }
  function choose(item, which = mode, index = 0) {
    selection = item
    if (filter !== '全部' && filter !== item.type) updateFilter('全部')
    highlight()
    words('title', item.name)
    words('number', 'SW / ' + item.id)
    words('kind', item.size + ' ' + item.type)
    words('caption', item.text)
    words('span', item.span.toLocaleString('en-US') + ' m')
    words('gates', digits(item.ports))
    $('link').href = 'http://127.0.0.1:8791/showroom.html#XT-74/' + item.id + '/port/0/0/home'
    $('model').src = source(item, 'new')
    $('model').alt = '新版' + item.name + '全景'
    $('legacy').alt = '旧版' + item.name + '全景'
    current.clear()
    for (let j = 0; j < item.ports; j++) {
      const b = button(digits(j + 1), () => showcase('ports', j))
      b.setAttribute('aria-label', '作业口 ' + (j + 1))
      current.set(j, b)
    }
    $('hatches').replaceChildren(...current.values())
    document.title = item.name + ' · 远港巡检 · 星潮'
    showcase(which, index)
  }
  function readHash() {
    const [raw, option, id] = location.hash.slice(1).split('/')
    choose(
      all.find((r) => r.id === Number(raw)) || all[2],
      modes.some((b) => b.dataset.mode === option) ? option : 'orbit',
      Math.floor(Number(id) || 1) - 1,
    )
  }
  function step(delta) {
    const options = all.filter((item) => !rows.get(item.id).hidden)
    const i = options.indexOf(selection)
    choose(options[(i + delta + options.length) % options.length])
  }
  for (const family of ['全部', '城塞', '工程坞', '精炼厂']) {
    const b = button(family, () => {
      updateFilter(family)
      if (rows.get(selection.id).hidden) choose(all.find((item) => item.type === filter))
      else highlight()
    })
    filters.set(family, b)
    $('filters').append(b)
  }
  for (const item of all) {
    const b = button('', () => choose(item))
    b.value = item.id
    const img = new Image()
    img.alt = ''
    img.src = source(item, 'new')
    const title = document.createElement('b')
    title.textContent = item.name
    const subtitle = document.createElement('small')
    subtitle.textContent = item.type + ' / ' + item.size
    title.append(subtitle)
    const label = document.createElement('i')
    label.textContent = digits(rows.size + 1)
    b.append(img, title, label)
    rows.set(item.id, b)
    $('list').append(b)
  }
  updateFilter('全部')
  for (const b of modes) b.addEventListener('click', () => showcase(b.dataset.mode, 0))
  for (const b of $('run').children) b.addEventListener('click', () => renderer?.action(b.id))
  $('prev').onclick = () => step(-1)
  $('next').onclick = () => step(1)
  $('ratio').oninput = (e) => $('shots').style.setProperty('--pos', e.target.value + '%')
  window.addEventListener('hashchange', readHash)
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    lost = true
    ++sequence
    abort?.abort()
    unavailable('显卡暂停渲染')
  })
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false
    showcase(mode, face)
  })
  window.addEventListener('keydown', (e) => {
    if (
      e.defaultPrevented ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      (e.target.matches('input') && !['Escape', '1', '2', '3'].includes(e.key))
    )
      return
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') step(e.key === 'ArrowRight' ? 1 : -1)
    else if (e.key === ' ' && !e.target.matches('button') && active) renderer.action('hold')
    else if (e.key === 'Escape' || e.key === '1') showcase('orbit', 0)
    else if (e.key === '2') showcase('ports', 0)
    else if (e.key === '3') showcase('split', 0)
    else if ((e.key === '+' || e.key === '-') && active) renderer.action(e.key === '+' ? 'in' : 'out')
    else return
    e.preventDefault()
  })
  readHash()
})()
