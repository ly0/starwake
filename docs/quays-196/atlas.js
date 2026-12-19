/* global stations */
'use strict'
const node = (id) => document.getElementById(id)
const modes = { near: '全景', angle: '侧后方', ship: '驾驶视角', compare: '新旧对照' }
const tabs = Array.from(document.querySelectorAll('[data-mode]'))
const order = [5, 0, 2, 1, 3, 4, 7, 8, 17, 22, 9, 16, 20, 21, 6, 13, 14, 12, 11, 10, 23, 15, 18, 19, 24]
const shortName = (t) => t.split(' · ').at(-1)
const file = (k, i) => 'quays-196/' + k + i + '.webp'
let current = 5,
  mode = 'near',
  visible = order
function openSite(i, m, focus = false) {
  current = i
  mode = m
  const [design, system, title, note, span] = stations[i]
  const same = title.startsWith(system)
  const n = order.indexOf(i)
  node('name').textContent = shortName(title)
  const district = title.split(' · ')
  node('system').textContent =
    String(n + 1).padStart(2, '0') +
    ' / 25　·　' +
    (district.length === 1 ? system : same ? district[0] : system + '　' + district[0])
  node('span').textContent = span.toLocaleString('en-US') + ' m'
  node('design').textContent = design
  node('note').textContent = note
  const split = m === 'compare'
  node('image').classList.toggle('comparison', split)
  node('scene').hidden = split
  node('compare').hidden = !split
  if (split) {
    node('current').src = file('new', i)
    node('current').alt = design + '，0.196'
    node('past').src = file('old', i)
    node('past').alt = design + ' 所在站址的旧站体，0.195'
  } else {
    node('scene').src = file(m, i)
    node('scene').alt = title + ' · ' + modes[m] + '实机'
  }
  node('hint').textContent = split
    ? '拖动分隔线查看相同尺度、相同角度下的站体。左侧为 0.195，右侧为 0.196。'
    : '实机截图　·　用 ← → 换站，数字 1 至 4 切换视角。跨度包含站外结构。'
  for (const b of tabs) b.setAttribute('aria-pressed', String(b.dataset.mode === m))
  for (const b of node('index').children) b.setAttribute('aria-pressed', String(+b.value === i))
  const pick = node('index').querySelector('[aria-pressed=true]')
  if (pick && matchMedia('(min-width:961px)').matches) {
    const box = node('index')
    const y = pick.getBoundingClientRect().top - box.getBoundingClientRect().top
    if (y < 0 || y + pick.offsetHeight > box.clientHeight)
      box.scrollTop += y - (box.clientHeight - pick.offsetHeight) / 2
  } else if (focus) node('name').scrollIntoView({ block: 'start' })
  if (location.hash !== '#' + i + '/' + mode) history.replaceState(null, '', '#' + i + '/' + mode)
}
function list() {
  const term = node('q').value.toLowerCase().trim()
  visible = order.filter((i) => stations[i].slice(0, 4).join(' ').toLowerCase().includes(term))
  node('count').textContent = visible.length + ' / ' + order.length
  node('empty').hidden = visible.length > 0
  node('index').replaceChildren(
    ...visible.map((i) => {
      const [design, system, title] = stations[i]
      const b = document.createElement('button')
      b.value = String(i)
      b.setAttribute('aria-pressed', String(i === current))
      b.title = system + '　' + title
      const photo = new Image()
      photo.src = file('t', i)
      photo.alt = ''
      const text = document.createElement('span')
      text.textContent = design
      const small = document.createElement('small')
      small.textContent = system + ' · ' + shortName(title)
      text.append(small)
      b.append(photo, text)
      b.onclick = () => openSite(i, mode, true)
      return b
    }),
  )
}
function move(d) {
  const a = visible.length ? visible : order
  const i = a.indexOf(current)
  openSite(a[i < 0 ? (d < 0 ? a.length - 1 : 0) : (i + d + a.length) % a.length], mode)
}
node('q').oninput = list
node('q').onkeydown = (e) => {
  if (e.key === 'Enter' && visible.length) {
    node('q').blur()
    openSite(visible[0], mode, true)
  }
}
node('prev').onclick = () => move(-1)
node('next').onclick = () => move(1)
node('ratio').oninput = (e) => node('compare').style.setProperty('--portion', e.target.value + '%')
for (const b of tabs) b.onclick = () => openSite(current, b.dataset.mode)
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.target.tagName === 'INPUT') return
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault()
    move(e.key === 'ArrowRight' ? 1 : -1)
  }
  if (/^[1-4]$/.test(e.key)) tabs[Number(e.key) - 1].click()
})
function readLocation() {
  const [k, m] = location.hash.slice(1).split('/')
  const id = /^\d+$/.test(k) && stations[Number(k)] ? Number(k) : 5
  openSite(id, tabs.some((t) => t.dataset.mode === m) ? m : 'near')
}
list()
readLocation()
window.addEventListener('hashchange', readLocation)
