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
mate.selectedIndex = 8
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
const jump = (index, detail) => {
  const target = index * 9 + (detail ? 4.5 : 0)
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
  button.append(photo, desc, make('time', time(i * 9)))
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
    updateScale()
  }
  if (detail !== close) {
    close = detail
    $('wide').setAttribute('aria-pressed', String(!close))
    $('macro').setAttribute('aria-pressed', String(close))
  }
}
function advance() {
  if (!Number.isFinite(video.currentTime) || requested !== null) return
  const t = Math.min(71.9999, video.currentTime)
  select(Math.floor(t / 9), t % 9 >= 4.5)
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
  if (/^[1-8]$/.test(e.key)) {
    e.preventDefault()
    jump(Number(e.key) - 1, false)
  } else if (e.code === 'Space' && !e.target.closest('video,a,button')) {
    e.preventDefault()
    if (video.paused) play()
    else video.pause()
  }
})
select(0, false)
