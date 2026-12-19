'use strict'
const $ = (key) => document.getElementById(key)
const { vessels, plates } = registry
const video = $('reel')
const base = 'http://127.0.0.1:8791/showroom.html'
const digits = (n) => String(n).padStart(2, '0')
const time = (n) => Math.floor(n / 60) + ':' + digits(n % 60)
const number = (n) => Math.round(n).toLocaleString('en-US')
const make = (tag, text = '') => Object.assign(document.createElement(tag), { textContent: text })
const href = (v, view = 'tour') => '#' + v.code + '/5334/ship/' + v.sun + '/0/' + view
const mate = $('mate')
let pos = -1,
  close = null,
  requested = null
for (const v of plates) mate.add(new Option(v.name + ' · ' + v.family, v.code))
mate.selectedIndex = 11
for (let i = 0; i <= 18; i += 2) {
  const tick = make('span', i === 18 ? '18 km' : String(i))
  tick.style.left = (100 * i) / 18 + '%'
  document.querySelector('.axis').append(tick)
}
function updateScale() {
  const a = plates[pos],
    b = plates[mate.selectedIndex]
  for (const [id, v] of [
    ['primary', a],
    ['secondary', b],
  ]) {
    const row = $(id)
    row.querySelector('.read').replaceChildren(make('strong', v.name), make('span', number(v.length) + ' m'))
    row.style.setProperty('--length', (100 * v.length) / 18000 + '%')
    const img = row.querySelector('img')
    if (img.getAttribute('src') !== v.chart) img.src = v.chart
    img.alt = v.name + '俯视图'
  }
  const diff = a.length - b.length
  $('ratio').textContent =
    diff === 0
      ? '两舰全长相同'
      : a.name +
        '的全长是' +
        b.name +
        '的 ' +
        (a.length / b.length).toFixed(2) +
        ' 倍，' +
        (diff > 0 ? '长' : '短') +
        ' ' +
        number(Math.abs(diff)) +
        ' 米。'
}
mate.onchange = updateScale
let tube = 0
let home = false
const cutLength = 8
const related = ['leave', 'arrive']
function selectTube(index, inbound) {
  const ship = vessels[pos]
  tube = index
  home = inbound
  const stop = ship.tubes[index]
  const name = ship.name + '　' + stop.name
  const picture = $('aperture')
  picture.src = 'locks/' + ship.code + '-' + (index + 1) + '-' + (inbound ? 'return' : 'launch') + '.jpg'
  picture.alt = name + ' 发射管 · ' + (home ? '回收信号' : '发射信号')
  $('tubeName').textContent = name
  $('walk').href = base + href(ship, stop.id)
  const [, , , dx, dy, dz] = stop.axis
  const pitch = (Math.asin(dy) * 180) / Math.PI
  $('elevation').textContent =
    '舰艏夹角 ' +
    ((Math.atan2(Math.abs(dz), dx) * 180) / Math.PI).toFixed(1) +
    '°　' +
    (pitch >= 0 ? '仰角 ' : '俯角 ') +
    Math.abs(pitch).toFixed(1) +
    '°'
  $('diagram').dataset.signal = inbound ? 'amber' : 'cyan'
  ;[...$('diagram').querySelectorAll('button')].forEach((btn, j) =>
    btn.setAttribute('aria-pressed', String(index === j)),
  )
  related.forEach((id, i) => $(id).setAttribute('aria-pressed', String(inbound === Boolean(i))))
}
function showDeck(v) {
  const root = $('diagram')
  const plan = make('img')
  plan.alt = v.name + '俯视图，舰艏向右'
  plan.src = plates[pos].chart
  root.replaceChildren(plan)
  for (const [i, slot] of v.tubes.entries()) {
    const btn = make('button', digits(i + 1))
    btn.type = 'button'
    btn.title = slot.name + ' 发射管'
    btn.setAttribute('aria-label', btn.title)
    // The plate spans 12.5 units. Both the ship and the measured tube
    // centres share the same origin and the same ten-unit length.
    const [x, , z, dx, , dz] = slot.axis
    btn.style.left = 50 + 8 * x + '%'
    btn.style.top = 50 + 10 * z + '%'
    btn.style.setProperty('--angle', Math.atan2(dz, dx) + 'rad')
    btn.onclick = () => selectTube(i, home)
    const marker = make('i')
    marker.style.cssText = btn.style.cssText
    root.append(btn, marker)
  }
  $('berthInfo').textContent =
    v.tubes.length === 5
      ? '超级航母只可停回具备权限的 XL 城塞。'
      : '可停靠普通空间站、L 或 XL 城塞、XL 工程坞。出发前请核对权限。'
  selectTube(v.tubes.length > 4 ? 4 : 0, home)
}
$('leave').onclick = () => selectTube(tube, false)
$('arrive').onclick = () => selectTube(tube, true)

const jump = (index, detail) => {
  const target = index * cutLength + (detail ? cutLength / 2 : 0)
  if (video.readyState === 0) requested = target
  else video.currentTime = target
  select(index, detail)
  play()
}
const buttons = vessels.map((v, i) => {
  const button = make('button')
  button.type = 'button'
  const photo = make('img')
  photo.src = v.shot
  photo.alt = ''
  const desc = make('span')
  desc.append(make('strong', v.name), make('small', v.code))
  button.append(photo, desc, make('time', time(i * cutLength)))
  button.setAttribute('aria-label', '播放第' + (i + 1) + '段，' + v.name + '，' + v.code)
  button.addEventListener('click', () => jump(i, false))
  $('list').append(button)
  return button
})
function select(i, detail) {
  if (i !== pos) {
    pos = i
    const v = vessels[pos]
    buttons.forEach((b, n) => {
      if (n === pos) b.ariaCurrent = 'step'
      else b.removeAttribute('aria-current')
    })
    $('maker').textContent = [v.code, v.makers, v.role].join('　/　')
    $('title').textContent = v.name
    $('line').textContent = v.legend
    for (const term of ['length', 'beam', 'height'])
      $(term).replaceChildren(number(v[term]), make('small', ' m'))
    $('jets').replaceChildren(String(v.drives), make('small', ' 台'))
    $('tour').href = base + href(v)
    $('blend').href = v.blend
    $('berth').href = base + '?scale=1' + href(v, 'bow')
    $('angles').replaceChildren(
      ...v.views.map(([name, code]) => {
        const a = make('a', name + ' ↗')
        a.href = base + href(v, code)
        a.target = '_blank'
        a.rel = 'noreferrer noopener'
        return a
      }),
    )
    $('ordinal').textContent = digits(pos + 1) + ' / ' + vessels.length
    showDeck(v)
    updateScale()
    const nav = $('list'),
      current = buttons[pos]
    if (nav.scrollHeight > nav.clientHeight && nav.scrollWidth <= nav.clientWidth + 1) {
      const container = nav.getBoundingClientRect(),
        a = current.getBoundingClientRect()
      if (a.top < container.top || a.bottom > container.bottom)
        nav.scrollTop += a.top - container.top - (nav.clientHeight - a.height) / 2
    }
  }
  if (detail !== close) {
    close = detail
    $('wide').setAttribute('aria-pressed', String(!close))
    $('macro').setAttribute('aria-pressed', String(close))
  }
}
function advance() {
  if (!Number.isFinite(video.currentTime) || requested !== null) return
  const t = Math.min(vessels.length * cutLength - 0.0001, video.currentTime)
  select(Math.floor(t / cutLength), t % cutLength >= cutLength / 2)
}
function play() {
  video.play().catch((e) => {
    if (e.name !== 'AbortError' && e.name !== 'NotAllowedError') $('damaged').hidden = false
  })
}
$('wide').onclick = () => jump(pos, false)
$('macro').onclick = () => jump(pos, true)
video.addEventListener('loadedmetadata', () => {
  if (requested !== null) {
    video.currentTime = requested
    requested = null
  }
})
for (const event of ['timeupdate', 'seeking', 'seeked', 'pause', 'ended'])
  video.addEventListener(event, advance)
video.addEventListener('error', () => {
  $('damaged').hidden = false
})
document.addEventListener('keydown', (e) => {
  if (
    e.repeat ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.shiftKey ||
    e.target.closest('select,input,textarea,[contenteditable]')
  )
    return
  if (e.target.closest('video')) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    jump((vessels.length + pos + (e.key === 'ArrowLeft' ? -1 : 1)) % vessels.length, false)
  } else if (/^[1-9]$/.test(e.key)) {
    e.preventDefault()
    jump(Number(e.key) - 1, false)
  } else if (e.code === 'Space' && !e.target.closest('video,a,button')) {
    e.preventDefault()
    if (video.paused) play()
    else video.pause()
  }
})
$('previous').onclick = () => jump((pos + vessels.length - 1) % vessels.length, false)
$('next').onclick = () => jump((pos + 1) % vessels.length, false)
select(0, false)
