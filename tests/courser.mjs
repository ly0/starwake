// The observation camera uses chart coordinates and the flight profile
// only. Use an isolated pilot and verify every transition with server data.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateKey, stars } from '../web/galaxy.js'
import { leg } from '../web/astrometry.js'
import { timeAt } from '../web/foldspeed.js'
import { courseFrame, flightSegment } from '../web/course.js'
const suites = [
  [0, 0, 34, 'dawn'],
  [0, 0, 18, 'moon'],
  [2296, 1, 6, 'rise'],
  [0, 0, 35, 'deep'],
  [0, 0, 1, 'limb'],
  [16, 28, 0, 'river'],
  [1971, 3, 17, 'pole'],
  [0, 0, 20, 'ice'],
]
const list = suites.filter(
  (q) => !process.env.SW_LENSES || process.env.SW_LENSES.split(',').includes(q[3]),
)
const gpu = !process.env.SW_PAPER
await game(
  async (pilot) => {
    for (const [index, [id, from, to, name]] of list.entries()) {
      const { p, wait, click, snapshot } = await pilot(1720, 1000, index)
      p.on('pageerror', (e) => console.error(e.stack?.slice(0, 360)))
      const key = (k) => p.keyboard.press(k)
      const prefix = 'course-' + (gpu ? '' : 'flat-') + name + '-'
      const a = stars[id]
      const chord = courseFrame(a, from, to)
      const act = (k) => click('.courser [data-ahead="' + k + '"]')
      const monitor = p.locator('dialog.courser')
      async function inspect(tag) {
        await p.mouse.move(2, 3)
        await wait(() => {
          const c = document.querySelector('.cs-chart canvas')
          return (
            c &&
            c.clientWidth === +c.dataset.chartWidth &&
            c.clientHeight === +c.dataset.chartHeight
          )
        })
        await p.waitForTimeout(220)
        const read = await p.evaluate(() => {
          const q = document.querySelector('.courser')
          const needle = q.querySelector('.cs-chart input').getBoundingClientRect()
          const chart = q.querySelector('.cs-chart canvas').getBoundingClientRect()
          const pad = chart.width < 510 ? Math.max(22, Math.min(46, chart.width * 0.12)) : 80
          const drift =
            Math.abs(needle.left + 8 - chart.left - pad) +
            Math.abs(needle.right - 8 - chart.right + pad)
          if (drift > 1) throw Error('ruler offset ' + drift)
          const boxes = Array.from(
            q.querySelectorAll(
              '.cs-title,.cs-head,.cs-field,.cs-sight,.cs-optics,.cs-numbers,.cs-pad,.cs-note,.cs-chart',
            ),
          ).filter((c) => c.clientWidth > 0 && c.scrollWidth > c.clientWidth + 2)
          const seen = (variable) =>
            q.querySelector('[data-scale-read="' + variable + '"]').innerText
          return [
            q.dataset.source,
            q.dataset.sky,
            +q.dataset.fraction,
            seen('elapsed'),
            seen('distance'),
            seen('fo'),
            boxes.map((x) => [x.className, x.scrollWidth, x.clientWidth]),
          ]
        })
        console.log(tag, ...read)
        await snapshot(prefix + tag)
        if (!process.env.SW_BROWSE_COURSE) assert.deepEqual(read.at(-1), [])
        return read
      }
      async function point(t) {
        await p.locator('.cs-chart input').evaluate((e, v) => {
          e.value = String(Math.round(100000 * v))
          e.dispatchEvent(new Event('input', { bubbles: true }))
        }, t)
        await wait(
          (t) => Math.abs(+document.querySelector('.courser').dataset.fraction - t) < 0.00001,
          t,
        )
      }
      const hold = async (t) =>
        wait((t) => Math.abs(+document.querySelector('.courser').dataset.fraction - t) < 0.00001, t)
      const option = async (op) => {
        const target = a.links[a.gates.indexOf(to)]
        const tab = target != null ? 0 : a.ways[to][5] ? 1 : to < 5 ? 3 : 2
        if (!(await p.locator('[data-directory]').count())) await key(';')
        await click('[data-directory="' + tab + '"]')
        const row = p.locator('#rows [data-address="' + (target ?? to) + '"]')
        await row.click({ button: 'right' })
        await click('#context [data-flyto="' + op + '"]')
      }
      const idle = async () =>
        assert.deepEqual(
          await p.evaluate(() => [
            messages.scene.sector.id,
            messages.scene.sector.orbit || 0,
            messages.self.action,
          ]),
          [id, from, 'idle'],
        )
      if (name === 'dawn') {
        await p.locator('#rows [data-hop="' + gateKey(0, 16) + '"]').click({ button: 'right' })
        await click('#context [data-flyto=course]')
      } else await option('course')
      await wait(() => document.querySelector('dialog.courser')?.dataset.sky)
      assert.equal(await monitor.getAttribute('data-source'), 'preview')
      await hold(0)
      const start = await inspect('start')
      assert.equal(start[1], gpu ? 'model' : 'symbol')
      if (name === 'dawn') {
        await key('h')
        await p.locator('.cs-pin').waitFor({ state: 'hidden' })
        await key('h')
        await p.locator('.cs-pin').waitFor({ state: 'visible' })
        await act('depart')
        const before = await inspect('back')
        await act('fix')
        await point(0.27)
        const later = await inspect('away')
        assert.equal(before[5].split('　')[0], later[5].split('　')[0])
        await key('ArrowLeft')
        await hold(0.26)
        await act('fit')
        await act('arrive')
        await act('play')
        await wait(() => +document.querySelector('dialog.courser').dataset.fraction > 0.3)
        await key('Space')
        const t = await monitor.getAttribute('data-fraction')
        await p.waitForTimeout(270)
        assert.equal(await monitor.getAttribute('data-fraction'), t)
        await p.selectOption('.cs-sight select', '4')
        await act('closeby')
        await hold(chord.range([0, 0, 0]).fraction)
        await inspect('sun')
        await act('arrive')
      }
      await point(0.5)
      const center = await inspect('middle')
      const v = leg(id,from,to,0,undefined,await p.evaluate(() => messages.brief.stats?.drive))
      const duration = v.time - 2.6
      const halfDistance = timeAt(v.au,duration,v.rate,.5,v.inbound)
      assert.equal(center[3], halfDistance.toFixed(2) + ' s')
      await act('end')
      await hold(1)
      await inspect('end')
      if (name === 'dawn') {
        await act('wide')
        await inspect('one')
        await act('fit')
        for (const [width, height] of [
          [1452, 887],
          [1080, 730],
          [960, 827],
          [867, 640],
          [720, 550],
          [640, 360],
          [430, 850],
          [375, 700],
          [320, 640],
        ]) {
          await p.setViewportSize({ width, height })
          await inspect('small' + width)
        }
        await p.setViewportSize({ width: 1720, height: 1000 })
      }
      const part = flightSegment(chord, 'approach')
      await act('enter')
      await hold(part.first)
      await inspect('approach')
      if (name === 'moon') {
        await p.locator('.cs-chart input').evaluate((e) => {
          e.value = '10000'
          e.dispatchEvent(new Event('input', { bubbles: true }))
        })
        await hold(part.station(0.1))
        await inspect('passage')
        await act('start')
      }
      await act('play')
      await p.waitForTimeout(460)
      await act('play')
      const progress = Number(await monitor.getAttribute('data-fraction'))
      assert.ok(progress > part.first && progress < part.last)
      await act('end')
      await hold(1)
      await inspect('final')
      await act('closeby')
      const near = await inspect('near')
      if (name === 'moon') assert.equal(near[1], 'bridged')
      if (name === 'dawn') assert.match(near[4], /126,845/)
      await act('leave')
      await hold(0)
      await inspect('depart')
      await act('entire')
      await hold(0)
      await idle()
      await key('Escape')
      await monitor.waitFor({ state: 'detached' })
      await idle()
      if (name === 'dawn' && gpu && !process.env.SW_PREVIEW_ONLY) {
        assert.ok(await p.locator('#rows [data-hop="' + gateKey(0, 16) + '"]').count())
        const warp = async () => {
          await p.locator('#rows [data-hop="' + gateKey(0, 16) + '"]').click({ button: 'right' })
          await click('#context [data-flyto=warp]')
          await wait(() => messages.self.action === 'spool')
        }
        await warp()
        await key('Control+Space')
        await wait(() => messages.self.action === 'idle')
        await click('[data-channel=log]')
        assert.equal(await p.locator('#messages [data-replay]').count(), 0)
        await warp()
        await wait(() => messages.self.action === 'cross')
        await click('#passage [data-act=scopeCourse]')
        await wait(() => document.querySelector('.courser')?.dataset.source === 'live')
        await inspect('live')
        await point(0.95)
        assert.equal(await monitor.getAttribute('data-source'), 'free')
        await act('live')
        await wait(() => document.querySelector('.courser')?.dataset.source === 'live')
        await wait(() => messages.scene.sector.orbit === 34, null, duration*1000 + 5000)
        await wait(() => document.querySelector('.courser')?.dataset.source === 'log')
        await hold(1)
        await inspect('arrive')
        await key('Escape')
        await monitor.waitFor({ state: 'detached' })
        await p.waitForTimeout(260)
        await snapshot(prefix + 'book')
        await click('#messages [data-replay]')
        await hold(0)
        await inspect('record')
        await act('chart')
        await wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('11.55'))
        await p.waitForTimeout(620)
        await snapshot(prefix + 'location')
        await key('Escape')
        await key('Alt+j')
        await hold(0)
        await act('close')
        assert.ok(await p.evaluate(() => messages.scene.sector.orbit === 34))
      }
      await p.close()
    }
  },
  { gpu, states: list.map(([Sector, Orbit]) => ({ Sector, Orbit })) },
)
console.log(
  'PASS flight sight, profile-based seeking, camera lock, chart connection and no accidental helm input',
)
