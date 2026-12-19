import { shipArt, shipModel } from './shipkeys.js'
import { lightStage } from './showlight.js'
import { description } from './loftframe.js'
import { aidStops } from './aidcamera.js'

const el = (id) => document.getElementById(id)
const launch = el('start'),
  button = el('open'),
  reset = el('reset')
const canvas = el('preview'),
  status = el('status')
let renderer,
  selected,
  generation = 0,
  challenge = false,
  roster

function selectMode(on) {
  challenge = on
  for (const b of document.querySelectorAll('[data-mode]'))
    b.setAttribute('aria-pressed', String(Boolean(+b.dataset.mode) === on))
  el('objective').textContent = on
    ? '启动分诊后开始计时。两舰会同时求援，按广播分配设备，完成 8 次有效支援。'
    : '学习锁定与远程维修。按提示依次为友舰补充护盾、修复装甲、传送电容和修复结构。'
  if (!selected) return
  const code = selected.code
  const suffix = on ? '&timed=1' : ''
  launch.href = '/?practice=' + code + suffix
  launch.removeAttribute('aria-disabled')
  el('exhibit').href = './showroom.html#' + code + '/5334/ship/0/0/tour'
  history.replaceState(null, '', '#' + code + (on ? '/timed' : ''))
}
function stroke(u, target) {
  button.style.setProperty('--level', Math.round(u * 100) + '%')
  button.setAttribute('aria-pressed', String(target))
  const title = target ? '收拢阵列' : '展开阵列'
  if (button.lastElementChild.textContent !== title) button.lastElementChild.textContent = title
}
function interactive(enabled) {
  button.disabled = reset.disabled = !enabled
}
async function select(ship, catalog) {
  const ticket = ++generation
  selected = ship
  selectMode(challenge)
  interactive(false)
  el('code').textContent = ship.code
  el('name').textContent = ship.name
  el('length').textContent = ship.length.toLocaleString('en-US') + ' m'
  document.title = ship.name + ' · 潮线救援 · 星潮飞行学院'
  el('position').textContent = '0' + (roster.indexOf(ship) + 1) + ' / 06'
  for (const b of el('ships').children) b.setAttribute('aria-pressed', String(ship.code === b.dataset.code))
  status.hidden = false
  el('still').hidden = true
  status.textContent = '正在调入 ' + ship.code
  canvas.style.opacity = '0'
  try {
    renderer ??= lightStage(canvas, catalog, () => {}, stroke)
    const showing = await renderer.select(description('s' + shipModel(ship.id), 1, catalog), 'home')
    if (!showing || ticket !== generation) return
    renderer.testSiege(true, true)
    canvas.style.opacity = '1'
    status.hidden = true
    interactive(true)
  } catch {
    if (ticket !== generation) return
    status.textContent = '当前显示舰船照片，进入驾驶舱需要 WebGL 2'
    el('still').src = shipArt(ship.id)
    el('still').hidden = false
  }
  el('hangar').dataset.ready = ship.code
}
async function start() {
  const catalog = await (await fetch('./catalog.json')).json()
  roster = catalog.hulls.map((h, id) => ({ ...h, id })).filter((h) => aidStops(h.code))
  if (roster.length !== 6) throw Error('机库资料需要更新')
  const [code, mode] = location.hash.slice(1).split('/')
  selectMode(mode === 'timed')
  const choice = roster.find((h) => h.code === code) || roster[0]
  for (const ship of roster) {
    const b = document.createElement('button')
    b.type = 'button'
    b.dataset.code = ship.code
    const art = document.createElement('img')
    art.alt = ''
    art.src = shipArt(ship.id)
    const text = document.createElement('span')
    text.textContent = ship.name
    const ref = document.createElement('small')
    ref.textContent = ship.code
    b.append(art, text, ref)
    b.onclick = () => select(ship, catalog)
    el('ships').appendChild(b)
  }
  for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => selectMode(!!+b.dataset.mode)
  button.onclick = () => renderer?.testSiege()
  reset.onclick = () => {
    renderer?.home('home')
    renderer?.testSiege(true, true)
  }
  document.addEventListener('keydown', (e) => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return
    if (e.code === 'KeyG') button.click()
    if (e.code === 'KeyR') reset.click()
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault()
      el('ships').children[(roster.indexOf(selected) + (e.code === 'ArrowRight' ? 1 : 5)) % 6].click()
    }
  })
  await select(choice, catalog)
}
start().catch(() => {
  status.textContent = '无法打开演练机库，请检查试玩服后刷新'
  status.hidden = false
})
