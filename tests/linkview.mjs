// Exercise the actual full render path from each side, including camera
// damping, a manual turn, the two-sided projection and a high-latitude pair.
import assert from 'node:assert/strict'
import { gateWay, stars, gateKey } from '../web/galaxy.js'
import { linkAxis, formatAxis } from '../web/gateaxis.js'
import { finalApproach } from '../web/approachplan.js'
import { game } from './harness.mjs'
const steep = stars
  .flatMap((a) => a.gates.map((i) => linkAxis(a.id, i)))
  .reduce((a, b) => (a.altitude > b.altitude ? a : b))
const samples = [
  [0, 16],
  [16, 0],
  [0, 224],
  [0, 1],
  [steep.id, steep.dest],
]
const states = samples.map(([Sector, to]) => {
  const Orbit = gateWay(Sector, to)
  const { x, y } = finalApproach(Sector, Orbit, 'p1', {}).point(7.8)
  return { Sector, Orbit, X: x, Y: y }
})
await game(
  async (pilot) => {
    for (const [k, { Sector: id, Orbit: way }] of states.entries()) {
      const { p, wait, snapshot, click } = await pilot(1760, 990, k)
      const { dest, back, ly } = linkAxis(id, way)
      const row = '#rows [data-select="' + gateKey(id, dest) + '"]'
      const tag = 'axis-' + id + '-' + dest
      await wait((w) => messages.scene?.sector.orbit === w, way)
      const take = async (name) => {
        await p.mouse.move(3, 1)
        await p.waitForTimeout(680)
        await snapshot(tag + '-' + name)
      }
      await take('entry')
      await click(row)
      await wait(() => document.querySelector('#world').dataset.projection)
      const title = await p.locator('.arrival-card').getAttribute('title')
      assert(title.includes(ly.toFixed(6)) && title.includes(formatAxis(linkAxis(id, way))), title)
      await p.keyboard.press('Alt+g')
      await click('.gw-axis')
      const align = () =>
        wait(() => document.querySelector('.gw-axis-info output')?.textContent === '已对准')
      await align()
      const panel = p.locator('.gw-axis')
      const text = await panel.innerText()
      assert(text.includes(formatAxis(linkAxis(id, way))) && text.includes(ly.toFixed(5)), text)
      const check = () =>
        panel.evaluate((n) => [n, ...n.children].every((q) => q.scrollWidth <= q.clientWidth + 1))
      assert(await check(), text)
      assert.equal(await p.locator('#world').getAttribute('data-receiver'), dest + '/' + back)
      await take('open')
      if (k === 0 || k === 3) {
        await p.mouse.move(860, 450)
        await p.mouse.down()
        await p.mouse.move(705, 520, { steps: 10 })
        await p.mouse.up()
        await wait(() =>
          document.querySelector('.gw-axis-info output').textContent.includes('偏差'),
        )
        await take('off')
        await click('.gw-axis')
        await align()
        for (const [width, height] of [
          [390, 845],
          [320, 568],
          [768, 1024],
          [844, 390],
          [916, 708],
          [1280, 720],
          [1440, 900],
        ]) {
          await p.setViewportSize({ width, height })
          await take('small' + width)
          assert(await check())
          const bars = await p.evaluate(() => {
            const q = document.querySelector('#gateWatch')
            const r = q.getBoundingClientRect()
            const marker = document.querySelector('.marker.showing-projection')
            const v = marker?.getBoundingClientRect()
            const side = document.querySelector('#overview').getBoundingClientRect()
            const max = innerWidth >= 900 ? side.left : innerWidth
            const gap = (v?.left || 0) + (v?.width || 0) * 0.5
            return {
              left: gap - r.right,
              right: max - gap,
              bottom: r.bottom,
              height: innerHeight,
              marker: !!marker,
              blocked: q.scrollWidth > q.clientWidth + 1,
              wrap: Array.from(q.querySelectorAll('.gw-angles button')).some(
                (b) => b.scrollWidth > b.clientWidth + 1,
              ),
            }
          })
          console.log(width, bars)
          if (height > width) assert(bars.bottom < height * 0.42)
          if (width > height) assert(Math.min(bars.left, bars.right) > width * 0.118)
          assert(!bars.blocked && !bars.wrap && bars.marker)
        }
      }
      console.log(id, way, dest, back, text.replaceAll('\n', ' '))
      await p.close()
    }
    console.log(
      'PASS installed gate normals, forward sight, deflection, reacquisition and opposite endpoints',
    )
  },
  { states },
)
