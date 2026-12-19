import { shipArt, shipModel } from './shipkeys.js'
import { lightStage } from './showlight.js'
import { description } from './loftframe.js'
import { forgeStops } from './forgecamera.js'
import { harborPlates } from './portcast.js'
import { practiceHref, academyHref, courseFit, metre } from './millcourse.js'

const $ = (id) => document.getElementById(id)
const seats = Array.from(document.querySelectorAll('[data-seat]'))
const tools = Array.from($('tools').querySelectorAll('button'))
const choose = (b, yes) => b.setAttribute('aria-pressed', String(yes))
const mode = location.hash.slice(1).split('/')
let miner = mode[1] === 'miner',
  feed = mode[2],
  ship,
  roster,
  stage,
  ticket = 0,
  chart,
  catalog,
  detail = false
const canvas = $('preview'),
  status = $('status')
function selectTask() {
  const spec = courseFit(chart, ship.id)
  const source = spec.feeds.find((x) => x.key === feed) || spec.feeds[0]
  feed = source.key
  for (const button of seats) choose(button, miner === (button.dataset.seat === 'miner'))
  $('craft').textContent = ship.name + ' · ' + ship.code
  $('cycle').textContent = spec.core.stats.cycleMS / 1000 + ' s'
  $('reach').textContent = metre(spec.reach)
  const menu = $('feeds')
  if (menu.dataset.hull !== ship.code) {
    menu.dataset.hull = ship.code
    menu.replaceChildren(
      ...spec.feeds.map((item) => {
        const b = document.createElement('button')
        b.dataset.feed = item.key
        b.textContent = item.label
        b.onclick = () => {
          feed = item.key
          selectTask()
        }
        return b
      }),
    )
  }
  for (const b of menu.children) choose(b, b.dataset.feed === feed)
  $('loadout').textContent =
    '星砂矿 · 钛辉石 · ' +
    (source.feed === 2 ? catalog.goods[2] : chart.articles.find((a) => a.id === source.feed)).name
  $('objective').textContent = miner
    ? '由队友驾驶' + ship.name + '。确认服务距离，使用对方的压缩机处理本舰三种原料。'
    : '启用工业核心，启动矿石和' + source.label + '压缩机。处理本舰货单，等待两艘驳船结算。'
  $('start').href = practiceHref(ship.code, miner, feed)
  $('start').removeAttribute('aria-disabled')
  $('exhibit').href = './showroom.html#' + ship.code + '/5334/ship/0/0/tour'
  history.replaceState(null, '', academyHref(ship.code, miner, feed))
}
function stroke(u, target) {
  const b = $('open')
  b.style.setProperty('--level', Math.round(u * 100) + '%')
  choose(b, target)
  const text = target ? '收拢集能翼' : '展开集能翼'
  const el = b.querySelector('span')
  if (el.textContent !== text) el.textContent = text
}
function focusView(close) {
  detail = close
  stage.home(close ? 'core' : 'home')
  choose($('detail'), close)
  $('detail').textContent = close ? '查看全舰' : '近看炉心'
}
async function pick(next) {
  const key = ++ticket
  ship = next
  $('hangar').removeAttribute('data-ready')
  $('name').textContent = ship.name
  $('code').textContent = ship.code
  $('family').textContent = ship.family
  $('length').textContent = ship.length.toLocaleString('en-US') + ' m'
  $('position').textContent = '0' + (roster.indexOf(ship) + 1) + ' / 06'
  document.title = ship.name + ' · 熔潮工场 · 星潮飞行学院'
  for (const b of $('ships').children) choose(b, b.dataset.code === ship.code)
  selectTask()
  for (const b of tools) b.disabled = true
  status.hidden = false
  status.textContent = '正在调入 ' + ship.code
  $('still').hidden = true
  canvas.style.opacity = 0
  try {
    stage ??= lightStage(canvas, catalog, () => {}, stroke)
    const loaded = await stage.select(description('s' + shipModel(ship.id), 1, catalog), 'home')
    if (key !== ticket || !loaded) return
    focusView(false)
    stage.testSiege(true, true)
    status.hidden = true
    canvas.style.opacity = 1
    for (const b of tools) b.disabled = false
  } catch {
    if (key !== ticket) return
    $('still').src = shipArt(ship.id)
    $('still').hidden = false
    status.textContent = '已切换到舰船照片。驾驶舱需要 WebGL 2。'
  }
  $('hangar').dataset.ready = ship.code
}
async function begin() {
  const [shipData, inventory] = await Promise.all([
    fetch('./catalog.json').then((r) => r.json()),
    harborPlates(),
  ])
  catalog = shipData
  chart = inventory
  roster = catalog.hulls.map((h, id) => ({ ...h, id })).filter((h) => forgeStops(h.code))
  if (roster.length !== 6) throw Error('机库资料需要更新')
  for (const h of roster) {
    const b = document.createElement('button')
    b.dataset.code = h.code
    const name = document.createElement('b'),
      ref = document.createElement('small'),
      photo = document.createElement('img')
    name.textContent = h.name
    ref.textContent = h.code
    photo.alt = ''
    photo.src = shipArt(h.id)
    b.append(photo, name, ref)
    b.onclick = () => pick(h)
    $('ships').appendChild(b)
  }
  for (const b of seats)
    b.onclick = () => {
      miner = b.dataset.seat === 'miner'
      selectTask()
    }
  $('open').onclick = () => stage.testSiege()
  $('detail').onclick = () => focusView(!detail)
  $('reset').onclick = () => {
    focusView(false)
    stage.testSiege(true, true)
  }
  document.addEventListener('keydown', (e) => {
    if (!ship || e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.isComposing) return
    if (e.code === 'KeyG') $('open').click()
    if (e.code === 'KeyR') $('reset').click()
    if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
      e.preventDefault()
      const i = (roster.indexOf(ship) + (e.code === 'ArrowRight' ? 1 : 5)) % 6
      $('ships').children[i].click()
    }
  })
  await pick(roster.find((h) => h.code === mode[0]) || roster[2])
}
begin().catch(() => {
  status.hidden = false
  status.textContent = '无法读取机库。请确认本地试玩服已启动，然后刷新。'
})
