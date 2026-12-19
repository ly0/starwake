// One continuous flight with signed offsets in the private ledger,
// independent authority on the opposite screen and a second near gate.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { gateDest, stars } from '../web/galaxy.js'
import { coastFrame } from './coastframe.mjs'
import { arrivalPoint, servicePlan } from '../web/clearray.js'
import { finalApproach } from '../web/approachplan.js'
import { transmitted } from '../web/arrivalview.js'
import { leg } from '../web/astrometry.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const folder = process.env.SW_RADIALS
const guarded = process.argv.includes('--guarded')
const gateStart = { Sector: 0, Orbit: 34, X: -3.12, Y: 4.16 }
const pilotIds = ['u00000000000005e4', 'u00000000000005e5']
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080, 0)
    const away = () => p.mouse.move(8, 765)
    const rest = async (ms) => {
      await away()
      await p.waitForTimeout(folder ? ms : Math.min(ms, 290))
    }
    const still = async (name, ms = 1350) => {
      await rest(ms)
      if (!folder) await snapshot('radial-' + name)
    }
    const key = (k) => p.keyboard.press(k)
    const card = p.locator('#approach-plan')
    const side = (n) => click('[data-fp-side="' + n + '"]')
    let from = guarded ? 34 : 0,
      count = 0
    async function open(to) {
      await click('#tabs [data-filter=system]')
      const dest = gateDest(stars[0], to)
      await click('[data-directory="' + (dest == null ? 1 : 0) + '"]')
      await click('#rows [data-address="' + (dest ?? to) + '"]')
      await rest(850)
      await click('#subject [data-flyto=landing]')
      await card.waitFor()
      assert.equal(await card.getAttribute('data-lane'), '0')
      assert((await card.locator('.fp-leg').innerText()).includes(leg(0, from, to, 0).au.toFixed(2)))
    }
    async function preview(to, lane, km, name) {
      await side(lane)
      await click('#approach-plan [data-km="' + km + '"]')
      await still(name, 2260)
      const nominal = finalApproach(0, to, pilotIds[0], catalog, from, lane)
      const plan = servicePlan(nominal, km)
      if (guarded) {
        assert(plan.adjusted)
        assert.equal(await card.getAttribute('data-adjusted'), 'true')
        assert.match(await card.locator('.fp-side-label').innerText(), /避让/)
      }
      const v = await card.locator('.fp-lane').evaluate((e) => ({ ...e.dataset }))
      assert.equal(v.lane, String(lane))
      assert.equal(v.renderer, 'model')
      assert.equal(v.range, String(km))
      assert.equal(
        await card.locator('.fp-side-data [data-run]').innerText(),
        ((km+plan.rim) * plan.run).toFixed(2) + ' km',
      )
      assert.equal(
        await card.locator('.fp-side-data [data-height]').innerText(),
        (plan.dz > 0 ? '+' : '') + ((km+plan.rim) * plan.dz).toFixed(2) + ' km',
      )
      assert(Math.abs(+v.height - plan.dz * (km+plan.rim)) < 1e-5)
      assert(Math.abs(+v.run - plan.run * (km+plan.rim)) < 1e-5)
      assert.equal(await card.locator('.fp-sides [aria-pressed=true]').innerText(), plan.side)
      return nominal
    }

    const witness = await pilot(1160, 728, 1)
    const observed = async (page) =>
      page.evaluate((pilot) => {
        const { entities } = messages.scene
        const me = entities.find((e) => e.id === pilot)
        const anchor = entities.find((e) => e.kind === 'gate' || e.kind === 'station')
        const dx = me.x - anchor.x,
          dy = anchor.y - me.y,
          dz = me.z || 0
        return { x: me.x, y: me.y, dx, dy, dz, r: Math.hypot(dx, dy, dz), frame: messages.scene.frame }
      }, pilotIds[0])
    const log = p.locator('#messages [data-arrival-log]')
    async function fly(plan, km, label, compare = true) {
      const { lane, to } = plan
      const sky = await card.locator('.fp-prediction').getAttribute('data-target')
      await click('#approach-plan [data-begin]')
      await away()
      for (const action of ['spool', 'cross']) {
        await wait(
          ([k, a, b]) =>
            messages.self.action === k && messages.self.lane === a && messages.self.orbitKm === b,
          [action, lane, km],
        )
      }
      const coast = coastFrame(...await p.evaluate(() => [messages.scene, messages.brief.stats.drive]))
      await wait(() => messages.self.phase > 0.63)
      await still(label + '-braking', 300)
      await wait(
        (n) =>
          messages.scene.sector.id === 0 &&
          (messages.scene.sector.orbit || 0) === n &&
          messages.self.action === 'idle' &&
          !messages.self.lane &&
          !messages.self.orbitKm,
        to,
        25000,
      )
      const actual = await observed(p)
      console.log('land', from, to, plan.side, km, actual, sky)
      // The chart uses a 10 m grid, while the scene has finer coordinates. The
      // released hull keeps coasting toward the transponder, including
      // on a ray that had to be rotated to avoid the physical pier.
      const p0 = arrivalPoint(plan,km)
      const start = [p0.x-plan.hub.x,plan.hub.y-p0.y,p0.z||0]
      const radius = km + plan.rim
      const offsets = frame => start.map(x=>x*(1-coast(frame).km/radius))
      function verify(sample, publicFeed=false) {
        const offset = offsets(sample.frame)
        if (publicFeed) {
          // A witness sees world coordinates rounded to 10 m per axis.
          // Test against the actual network grid, not the pilot's own
          // higher precision and potentially different server frame.
          const hub=plan.hub
          const expected=[transmitted(hub.x+offset[0]),transmitted(hub.y-offset[1]),transmitted(offset[2])]
          assert.deepEqual([sample.x,sample.y,sample.dz||0],expected.map(n=>n||0))
          return
        }
        const diff = [sample.dx,sample.dy,sample.dz].map((x,i)=>x-offset[i])
        assert(Math.hypot(...diff)<.00002,JSON.stringify({sample,offset,diff}))
        assert(Math.abs(sample.r + coast(sample.frame).km - radius)<.00002)
      }
      verify(actual)
      if (to === (guarded ? 0 : 34)) {
        await witness.wait(
          ([id, frame]) => messages.scene.frame >= frame && messages.scene.entities.some(e=>e.id===id),
          [pilotIds[0], actual.frame],
        )
        verify(await observed(witness.p),true)
        assert.equal(await witness.p.evaluate(() => messages.self.lane), undefined)
      }
      from = to
      await p.waitForTimeout(1500)
      await still(label + '-landed', 1850)
      count++
      if (compare) {
        await click('[data-channel=log]')
        await rest(950)
        await log.nth(count - 1).click()
        const receipt = p.locator('.ob-receipt')
        await receipt.waitFor()
        const deviation = await receipt.locator('[data-arrival=error]').innerText()
        // Server telemetry freezes the exit frame. Coasting before the first
        // snapshot is a separate distance and must not enter the accuracy.
        assert.equal(deviation, '0 m')
        const shift = await receipt.locator('[data-arrival=shift]').innerText()
        const recorded = Array.from({length: actual.frame - coast().frame}, (_,i) =>
          Math.round(coast(coast().frame+i+1).km*1000)+' m')
        assert(recorded.includes(shift),JSON.stringify({shift,recorded}))
        assert.equal(await receipt.getAttribute('data-match'), 'true')
        assert((await receipt.innerText()).includes(plan.side))
        assert.equal(await p.locator('#observatory').getAttribute('data-object'), sky)
        await still(label + '-receipt', 2620)
        await key('Escape')
        await rest(860)
      }
    }
    const shot = async (mark) => {
      if (guarded) {
        await open(0)
        const plan = await preview(0, 4, 1, 'safe-landing')
        await fly(plan, 1, 'safe-landing')
        await key('d')
        await wait(() => messages.self.docked)
        assert.deepEqual(errors, [])
        return
      }
      mark('岚港与信风门相隔 11.55 AU')
      await rest(1500)
      await open(34)
      await rest(1450)
      await preview(34, 2, 10, 'above')
      await preview(34, 3, 10, 'below')
      await preview(34, 4, 10, 'opposite')
      mark('朝向岚港  ·  门心上方 570 m')
      const first = await preview(34, 1, 10, 'bearing')
      await fly(first, 10, 'in')
      mark('III-1  ·  选择卫星一侧的停靠信标')
      await open(18)
      await fly(await preview(18, 4, 10, 'moon'), 10, 'moon', false)
      mark('沿星际连线  ·  门心下方 4.25 km')
      await open(34)
      await fly(await preview(34, 4, 10, 'far'), 10, 'far')
      mark('正上方  ·  距岚港信标 1 km')
      await open(0)
      await fly(await preview(0, 2, 1, 'pole'), 1, 'pole', false)
      await key('d')
      await wait(() => messages.self.docked)
      await still('berth', 1960)
      assert.deepEqual(errors, [])
    }
    await key('h')
    await key('h')
    await p.bringToFront()
    await p.waitForTimeout(2200)
    if (folder) await record(p, resolve(folder), shot)
    else await shot(() => {})
    console.log(
      guarded
        ? 'PASS protected arrival, same radius, side change, independent pilot, receipt and docking'
        : 'PASS signed ascents, physically paired gate, independent pilot, lunar centre, optical report and vertical docking',
    )
  },
  {
    prepare: folder ? prepare : undefined,
    states: guarded ? [gateStart, {}] : [{}, gateStart],
    pilotIds,
  },
)
if (folder) {
  const tmp = resolve(folder, 'marks.mp4')
  encode(folder, tmp, true)
  chapters(folder, tmp, 'docs/radials.mp4', '星潮 · 信风门的两侧')
}
