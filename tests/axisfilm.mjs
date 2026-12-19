// One pilot from the departure harbour to the nearest receiving port.
// Two pilots wait at the distant ends of the interstellar chord.
import { strict as assert } from 'node:assert'
import { writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { checkGateCoast, watchGateArrivals } from './shoreframes.mjs'
import { prepare } from './capture.mjs'
import { rolling, assemble } from './crosstake.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'
import { linkAxis } from '../web/gateaxis.js'
import { leg } from '../web/astrometry.js'

const film = process.env.SW_PAIR_FILM
// One static editorial caption for the two observers. Camera images
// and timing come solely from the game. No game HUD is fabricated.
async function legend(p, span, inner, outer) {
  const art = await p.evaluate(
    ({ span, inner, outer }) => {
      const c = document.createElement('canvas')
      c.width = 1920
      c.height = 1080
      const g = c.getContext('2d')
      const dark = (y, dy) => {
        const grad = g.createLinearGradient(0, y, 0, y + dy)
        grad.addColorStop(0, 'rgba(4,9,14,.88)')
        grad.addColorStop(1, 'rgba(4,9,14,0)')
        g.fillStyle = grad
        g.fillRect(0, y, 1920, dy)
      }
      dark(0, 187)
      dark(1080, -148)
      g.fillStyle = 'rgba(6,12,19,.97)'
      g.fillRect(958, 0, 4, 1080)
      g.fillStyle = 'rgba(166,209,227,.28)'
      g.fillRect(959, 0, 1, 1080)
      g.textBaseline = 'middle'
      for (const i of [0, 1]) {
        const x = 54 + i * 960,
          tint = i ? '#97e6ff' : '#fbd39e'
        g.fillStyle = tint
        g.fillRect(x, 55, 4, 54)
        g.font = '600 27px "PingFang SC",sans-serif'
        g.fillStyle = '#eff7fd'
        g.fillText(i ? '长夜之冠    /    接收门' : '曙光星系    /    发射门', x + 21, 68)
        g.font = '18px "PingFang SC",sans-serif'
        g.fillStyle = tint
        g.fillText(i ? '门外接收点     12.00 km' : '过门距离     2.50 km', x + 21, 101)
        g.font = '19px "PingFang SC",sans-serif'
        g.fillStyle = '#dbe6f2'
        g.fillText(
          i ? '距凝霜冰库    ' + outer + ' AU' : '距岚港    ' + inner + ' AU',
          x + 21,
          1019,
        )
      }
      g.fillStyle = '#c8dae6'
      g.textAlign = 'right'
      g.font = '19px "PingFang SC",sans-serif'
      g.fillText('两端同步实录      /      ' + span + ' 光年', 1864, 1019)
      return c.toDataURL().split(',')[1]
    },
    { span, inner, outer },
  )
  mkdirSync(film, { recursive: true })
  writeFileSync(resolve(film, 'paired-legend.png'), Buffer.from(art, 'base64'))
}
const near = 0,
  far = 224
const outbound = gateWay(near, far),
  inbound = gateWay(far, near)
const key = gateKey(near, far)
const inner = leg(near, 0, outbound).au.toFixed(2)
const outer = leg(far, inbound, 22).au.toFixed(2)
const span = linkAxis(near, outbound).ly.toFixed(6)
const pilotIds = ['u0000000000000661', 'u0000000000000662', 'u0000000000000663']
const states = [
  { Sector: near, X: 0, Y: 0 },
  { Sector: near, Orbit: outbound, X: -2.86, Y: 3.816 },
  { Sector: far, Orbit: inbound, X: -3.17, Y: 4.12 },
]
const outside = async (u) => u.p.mouse.move(54, 828)
const press = (u, k) => u.p.keyboard.press(k)
const witness = async (q) => {
  await press(q, 'h')
  await press(q, 'Alt+g')
  const row = q.p.locator('.gw-event[data-kind="pilot"]')
  await row.first().waitFor()
  assert.equal(await row.count(), 1)
  const event = +(await row.getAttribute('data-frame'))
  const text = await row.innerText()
  return { event, text }
}
await game(
  async (pilot, errors) => {
    const [ship, a, b] = await Promise.all(states.map((_, i) => pilot(1920, 1080, i)))
    const { p, wait, click, snapshot } = ship
    const push = (k) => press(ship, k)
    const shot = async (tag, ms, min = 350) => {
      await outside(ship)
      await p.waitForTimeout(film ? ms : Math.min(ms, min))
      assert.deepEqual(errors, [])
      if (!film) await snapshot('span-' + tag)
    }
    const landed = (id, way) =>
      wait(
        ([x, y]) =>
          messages.scene.sector.id === x &&
          (messages.scene.sector.orbit || 0) === y &&
          messages.self.action === 'idle',
        [id, way],
        36000,
      )
    const location = () =>
      p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.scene.entities.filter((e) => e.kind === 'gate').length,
        messages.scene.entities.filter((e) => e.kind === 'station').length,
      ])
    for (const q of [a, b]) {
      await press(q, 'h')
      await outside(q)
      await q.wait(() => !!document.querySelector('#world').dataset.axisLight)
    }
    await push('h')
    await outside(ship)
    await p.waitForTimeout(1330)
    const fly = async (mark) => {
      assert.deepEqual(await location(), [near, 0, 0, 1])
      mark('曙光 III · 岚港', 0)
      await shot('start', 2280)
      await push('h')
      await click('#rows [data-hop="' + key + '"]')
      await shot('target', 2950)
      assert((await p.locator('#subject').innerText()).includes(inner + ' AU'))
      mark('长夜之冠门 · ' + inner + ' AU', 0)
      await click('#commands [data-flyto=warp]')
      await outside(ship)
      await wait(() => messages.self.action === 'cross')
      await shot('mid', 3350, 1120)
      await push('h')
      await wait(() => messages.self.action === 'cross' && messages.self.phase > 0.65)
      mark('从距门缘 7.8 公里处开始滑行', 0)
      await landed(near, outbound)
      await shot('before', 3230, 1400)
      assert.deepEqual(await location(), [near, outbound, 1, 0])
      await push('h')
      await click('#rows [data-select="' + key + '"]')
      await shot('gate', 2080)
      const first = await checkGateCoast(p, near, key, 7.8)
      const at = await p.evaluate(() => {
        const { self, scene, brief } = messages
        const gap = window.testGap(scene.entities.find(e => e.id === self.id), scene.entities.find(e => e.kind === 'gate'))
        const { mass, inertia } = brief.stats.drive
        return { text:document.querySelector('#subject').innerText, gap, speed:self.speed, tau:mass * inertia / 1e6 }
      })
      assert(at.speed < first.speed && at.gap < first.distance)
      assert(Math.abs(at.gap + (first.drop.exit - at.speed) * at.tau / 1000 - 7.8) < .009)
      const reading = at.text.match(/距门缘 (\d+\.\d{2}) km/)
      assert(reading && Math.abs(+reading[1] - at.gap) <= .0051, JSON.stringify(at))
      await push('d')
      await wait(() => messages.self.action === 'jump')
      // Both halves of this interval use the same wall clock.
      mark('曙光与长夜之冠 · 门间 ' + span + ' 光年', 1, 2)
      await landed(far, inbound)
      await shot('far', 1670, 1280)
      assert.deepEqual(await location(), [far, inbound, 1, 0])
      mark('接收门外 · 12 公里', 0)
      await click('#rows [data-select="' + gateKey(far, near) + '"]')
      await shot('exit', 2820)
      const place = await p.locator('#subject').innerText()
      assert.match(place, /距门缘 12\.00 km/)
      assert(place.includes(outer + ' AU'))
      await click('#subject .local-route')
      await wait(() => document.querySelector('#dialog[open] .orbit-target'))
      mark('最近港口 · ' + outer + ' AU', 0)
      await shot('course', 3470)
      const card = await p.locator('.orbit-target').innerText()
      assert.match(card, /凝霜冰库/)
      await click('.orbit-target [data-do=setOrbit]')
      await outside(ship)
      await wait(() => messages.self.action === 'cross')
      await shot('return', 2530, 800)
      await push('h')
      await wait(() => messages.self.action === 'cross' && messages.self.phase > 0.65)
      mark('长夜之冠 IV 的第一颗卫星', 0)
      await landed(far, 22)
      await shot('ice', 4260, 1360)
      assert.deepEqual(await location(), [far, 22, 0, 1])
      await push('h')
      await click('#rows [data-select].station')
      await shot('port', 2420)
      mark('凝霜冰库 · 停靠', 0)
      await ship.dock()
      await shot('docked', 3450)
      assert(await p.evaluate(() => messages.self.docked))
    }
    if (film) {
      await legend(p, span, inner, outer)
      await rolling(film, [p, a.p, b.p], fly)
    } else await fly((label) => console.log(label))
    const [out, into] = await Promise.all([witness(a), witness(b)])
    console.log({ out, into })
    assert.equal(out.event, into.event)
    assert.match(out.text, /离开/)
    assert.match(into.text, /抵达/)
    assert.deepEqual(errors, [])
    console.log('PASS harbour to moonport, one transfer, three clients', [inner, span, outer])
  },
  {
    states, pilotIds,
    prepare: async (page) => {
      await watchGateArrivals(page)
      if (film) await prepare(page)
    },
  },
)
if (film) assemble(film, 'docs/along-the-axis.mp4', '星潮 · 岚港到凝霜冰库')
