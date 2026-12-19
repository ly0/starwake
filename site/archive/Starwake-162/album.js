const $ = (name) => document.querySelector(name)
const nav = $('nav'),
  list = $('aside'),
  viewer = $('dialog')
const groups = [...new Set(entries.map((e) => e.group))]
const index = (g) => entries.findIndex((e) => e.group === g)
const number = (n) => String(n).padStart(2, '0')
let selected = -1,
  chapter = -1,
  slide = 0,
  pointer
function reset() {
  viewer.classList.remove('large')
  $('#magnify').textContent = '放大'
  $('#stage').scrollTo(0, 0)
}
function inspect() {
  if (viewer.open) {
    viewer.close()
    return
  }
  $('#plate').src = $('#frame').src
  $('#plate').alt = $('#frame').alt
  viewer.showModal()
  reset()
}
function change(n) {
  const i = (n + entries.length) % entries.length
  const e = entries[i],
    g = groups.indexOf(e.group)
  if (chapter !== g) {
    chapter = g
    for (const [j, b] of [...nav.children].entries()) b.setAttribute('aria-pressed', j === g)
    list.replaceChildren()
    for (let j = index(e.group); j < entries.length && entries[j].group === e.group; j++) {
      const item = entries[j],
        btn = document.createElement('button')
      const pic = new Image()
      pic.loading = 'lazy'
      pic.alt = ''
      pic.src = item.file
      btn.dataset.index = j
      btn.title = item.title
      btn.setAttribute('aria-label', item.subject + '，' + item.title)
      btn.onclick = () => change(j)
      btn.append(pic)
      list.appendChild(btn)
    }
  }
  selected = i
  const thumb = list.querySelector('[data-index="' + i + '"]')
  for (const b of list.children) b.setAttribute('aria-current', b === thumb)
  list.scrollLeft = thumb.offsetLeft - (list.clientWidth - thumb.offsetWidth) / 2
  $('#frame').src = e.file
  $('#frame').alt = e.title
  $('#original').href = e.file
  $('#live').href = e.live
  $('#live').firstChild.textContent = e.live.includes('scale=1') ? '打开同尺对照 ' : '打开三维展厅 '
  $('#blender').hidden = !e.blend
  if (e.blend) $('#blender').href = e.blend + '.blend'
  else $('#blender').removeAttribute('href')
  $('h2').textContent = e.title
  $('#type').textContent =
    e.source === 'creation'
      ? 'BLENDER　/　建模审阅'
      : e.source === 'proof'
        ? 'CHROME　/　游戏实机'
        : 'CHROME　/　免登录展厅'
  $('#count').textContent = number(i + 1)
  $('#total').textContent = number(entries.length)
  $('.progress i').style.width = ((i + 1) * 100) / entries.length + '%'
  $('#subject').textContent = e.subject
  $('#note').textContent = e.note
  document.title = e.title + ' · 星潮舰港图册'
  if (viewer.open) {
    $('#plate').src = e.file
    $('#plate').alt = e.title
    reset()
  }
  history.replaceState(null, '', '#' + e.id)
  const next = new Image()
  next.src = entries[(i + 1) % entries.length].file
}
for (const g of groups) {
  const b = document.createElement('button'),
    count = document.createElement('span')
  b.textContent = g
  count.textContent = number(entries.filter((e) => e.group === g).length)
  b.append(count)
  b.onclick = () => change(index(g))
  nav.append(b)
}
for (const el of document.querySelectorAll('[data-turn]'))
  el.onclick = () => change(selected + Number(el.dataset.turn))
$('#close').onclick = () => viewer.close()
$('#enlarge').onclick = inspect
const stage = $('#stage'),
  plate = $('#plate')
function zoom(ev) {
  if (viewer.classList.contains('large')) return reset()
  const rect = plate.getBoundingClientRect()
  const px = ev ? Math.max(0, Math.min(1, (ev.clientX - rect.x) / rect.width)) : 0.5
  const py = ev ? Math.max(0, Math.min(1, (ev.clientY - rect.y) / rect.height)) : 0.5
  viewer.classList.add('large')
  $('#magnify').textContent = '全图'
  stage.scrollLeft = plate.offsetWidth * px - stage.clientWidth * 0.5
  stage.scrollTop = plate.offsetHeight * py - stage.clientHeight * 0.5
}
$('#magnify').onclick = () => zoom()
plate.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0) return
  pointer = { x: e.clientX, y: e.clientY, l: stage.scrollLeft, t: stage.scrollTop, id: e.pointerId }
  plate.setPointerCapture(e.pointerId)
})
plate.addEventListener('pointermove', (e) => {
  if (!pointer || pointer.id !== e.pointerId) return
  const dx = e.clientX - pointer.x,
    dy = e.clientY - pointer.y
  slide = Math.hypot(dx, dy)
  if (viewer.classList.contains('large')) stage.scrollTo(pointer.l - dx, pointer.t - dy)
})
plate.addEventListener('pointerup', (e) => {
  if (!pointer || pointer.id !== e.pointerId) return
  if (slide < 5) zoom(e)
  pointer = null
  slide = 0
})
plate.addEventListener('lostpointercapture', () => {
  pointer = null
  slide = 0
})
stage.addEventListener('click', (e) => {
  if (e.target === stage) viewer.close()
})
window.addEventListener('keydown', (ev) => {
  if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return
  const step = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -1, ArrowDown: 1 }[ev.key]
  if (step) {
    ev.preventDefault()
    if (['ArrowRight', 'ArrowLeft'].includes(ev.key)) change(selected + step)
    else change(index(groups[(chapter + groups.length + step) % groups.length]))
  }
  if (ev.code === 'KeyF' && !ev.repeat) inspect()
})
const route = () =>
  change(
    Math.max(
      0,
      entries.findIndex((e) => e.id === location.hash.slice(1)),
    ),
  )
window.addEventListener('hashchange', route)
route()
