import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
const field = process.argv.includes('--field'),
  small = process.argv.includes('--small'),
  relay = process.argv.includes('--relay')
const gpu = !process.argv.includes('--flat')
const type = relay ? 5349 : 5347
const fixture = await chartworld(relay ? 'relay-anchor' : field ? 'plot-field' : 'plot-contract')
fixture.pilotNames = ['舟远', '满江', '层帆']
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, ...(small ? [390, 844] : [1600, 1000]))
    const { p } = a
    const sheet = async () => (await a.peek()).pages.stead.survey.chart
    const shot = async (label) => {
      await p.waitForTimeout(210)
      const issues = await a.read(() =>
        [
          ...document.querySelectorAll(
            '.ct-window,.pl-choices,.pl-board,.pl-rail,.pl-clear,.pl-sheet,.pl-controls,.pl-numbers,.pl-transfer,.ct-veil',
          ),
        ]
          .filter((q) => q.clientWidth && q.scrollWidth > q.clientWidth + 3)
          .map((q) => [q.className, q.scrollWidth, q.clientWidth]),
      )
      await a.snapshot(label)
      assert.deepEqual(issues, [])
    }
    const waitSurvey = async (east, north, up, bearing) =>
      a.wait(
        ([east, north, up, bearing]) => {
          const chart = messages.workshop?.pages?.stead?.survey?.chart
          const q = chart?.course
          return q && q.east === east && q.north === north && q.up === up && q.bearing === bearing
        },
        [east, north, up, bearing],
      )
    const coordinates = async (e, n, u, d) => {
      await a.input('plot-east', e)
      await a.input('plot-north', n)
      await a.input('plot-up', u)
      if (!relay) await a.input('plot-bearing', d)
      await a.ct('plot-east').blur()
      await waitSurvey(Math.round(e * 1000), Math.round(n * 1000), Math.round(u * 1000), d)
    }
    try {
      await a.shortcut('stead', 'o')
      await a.hit('postTab', '部署')
      await a.pick('base:select', type)
      await a.pick('placeBody', 10)
      if (relay) await a.pick('relayBearing', 1347)
      await a.wait(
        (t) =>
          messages.workshop?.pages?.stead?.survey?.planet === 10 &&
          messages.workshop.pages.stead.survey.chart?.item === t &&
          document.querySelector('[data-cmd="plotEdit"]'),
        type,
      )
      const survey = await sheet()
      assert.equal(survey.gate, relay ? 100000 : 1000)
      await a.cmd('plotEdit').scrollIntoViewIfNeeded()
      await shot('register')
      await a.hit('plotEdit')
      await a.wait(
        () =>
          messages.workshop?.pages?.stead?.survey?.chart?.course &&
          document.querySelector('.pl-board canvas'),
      )
      if (gpu) await p.waitForSelector('.pl-board canvas[data-mounted=cast]')
      const begin = await sheet()
      assert(!begin.site, begin.site)
      if (relay) assert(begin.face?.[0])
      await shot('plot')
      if (!field && !relay && !small) {
        for (const width of [340, 390, 667, 775, 830, 960, 1280, 1600]) {
          await p.setViewportSize({ width, height: width < 720 ? 820 : 1000 })
          await shot('responsive-' + width)
        }
        const plot = p.locator('.pl-board canvas')
        const box = await plot.boundingBox()
        const { width: w, height: h } = box
        const [east, north, up] = [begin.course.east, begin.course.north, begin.course.up].map(
          (n) => n / 1000,
        )
        const scale = Math.min(w * 0.57, h * 0.76) / Math.hypot(east, north, up)
        const tx = w * 0.5 + (east * Math.cos(-0.44) + north * Math.sin(-0.44)) * 0.54 * scale
        const ty =
          h * 0.52 +
          ((east * Math.sin(-0.44) - north * Math.cos(-0.44)) * Math.sin(0.58) - up * Math.cos(0.58)) *
            0.54 *
            scale
        const radius = Math.min(125, Math.max(68, w * 0.164))
        const z = ty + (ty > radius * 0.65 + 38 ? -1 : 1) * (radius * 0.47 + 28)
        const drag = async (x, y, dx, dy) => {
          await p.mouse.move(box.x + x, box.y + y)
          await p.mouse.down()
          await p.mouse.move(box.x + x + dx, box.y + y + dy, { steps: 5 })
          await p.mouse.up()
        }
        await drag(tx, z, 0, -19)
        await a.wait(
          (old) => messages.workshop?.pages?.stead?.survey?.chart?.course?.up > old,
          begin.course.up,
        )
        await drag(tx, ty, 42, 12)
        await a.wait(
          (old) => messages.workshop?.pages?.stead?.survey?.chart?.course?.east > old,
          begin.course.east,
        )
        await drag(w - 32, h * 0.4, -80, 30)
        const stored = (await sheet()).course
        assert.notEqual(stored.north, begin.course.north)
        await shot('dragged')
        await a.hit('plotScale')
        await a.hit('plotView', '复位')
        await shot('scale')
        assert.deepEqual((await sheet()).course, stored)
        await a.hit('plotScale')
        await a.hit('plotView', '俯视')
        await shot('top')
        await a.hit('plotView', '侧视')
        await shot('side')
        await a.hit('plotView', '复位')
        await a.pick('plotRef', 0)
        await a.wait(() => messages.workshop?.pages?.stead?.survey?.chart?.course?.ref === 0)
        assert.equal((await sheet()).course.way, survey.seed)
        await a.pick('plotRef', begin.course.ref)
        await a.wait(() => messages.workshop?.pages?.stead?.survey?.chart?.course?.ref > 0)
        await a.hit('plotRotate', '↻')
        await a.wait(() => messages.workshop?.pages?.stead?.survey?.chart?.course?.bearing === 47)
        await a.hit('plotLevel')
        await a.wait(() => messages.workshop?.pages?.stead?.survey?.chart?.course?.up === 0)
        await a.input('plot-up', '1150.001')
        assert(await a.cmd('plotSave').isDisabled())
        await a.hit('plotSuggest')
        await a.wait(() => messages.workshop?.pages?.stead?.survey?.chart?.course?.up > 0)
      }
      if (!relay) {
        await coordinates(213.999, 0, 0, 36)
        const tooNear = await sheet()
        assert.equal(tooNear.nearest.gap, 199999)
        assert.match(tooNear.site, /200 km/)
        assert(await a.cmd('plotSave').isDisabled())
        await shot('conflict')
        await coordinates(214, 0, 0, 36)
        assert.equal((await sheet()).nearest.gap, 200000)
        await a.cmd('plotSave').evaluate((n) => {
          if (n.disabled) throw Error(n.title)
        })
      }
      await coordinates(574.061, 83.615, -67.42, relay ? 0 : 107)
      await shot('course')
      if (field) {
        await a.hit('plotFly')
        await a.wait(() => messages.self?.action === 'spool' || messages.self?.action === 'cross')
        await shot('sailing')
        await a.wait(() => messages.self.action === 'idle', null, 110000)
        console.log(
          'reached',
          await a.read(() => [
            messages.self.action,
            messages.scene.sector.orbit,
            messages.workshop?.request?.site,
            document.querySelector('.pl-transfer')?.textContent,
          ]),
        )
        await a.p.waitForTimeout(1300)
        console.log(
          'berth',
          await a.read(() => [
            messages.self.action,
            messages.scene.sector.orbit,
            messages.workshop?.pages?.stead?.survey?.chart?.range,
            messages.workshop?.pages?.stead?.survey?.checks?.[0]?.why,
            document.querySelector('.pl-transfer')?.textContent,
          ]),
        )

        await a.wait(
          () =>
            messages.self.action === 'idle' &&
            Math.abs(messages.workshop?.pages?.stead?.survey?.chart?.range - 62500) < 1200 &&
            !messages.workshop?.pages.stead.survey.checks[0].why,
          null,
          12000,
        )
        await a.hit('plotScale')
        await shot('on-site')
      }
      await a.hit('plotSave')
      assert((await a.cmd('plotEdit').textContent()).includes('调整'))
      await a.hit('plotEdit')
      await a.hit('plotSuggest')
      await a.hit('plotDone')
      await waitSurvey(574061, 83615, -67420, relay ? 0 : 107)
      await a.input('naming', relay ? '青屏越星桥' : '青屏北灯')
      const preview = await a.quote('yardDeploy')
      assert(
        preview.key &&
          preview.wait === 2700 &&
          preview.warning.includes('+574.061') &&
          preview.warning.includes('-67.420'),
        JSON.stringify(preview),
      )
      if (!relay) assert(preview.warning.includes('107°'))
      if (field) assert.equal(preview.bulk[type], -1)
      else assert(preview.charge > 0)
      await shot('quote')
      await a.sign('yardDeploy')
      await a.wait(
        (t) =>
          messages.workshop?.pages?.stead?.current?.item === t &&
          messages.workshop?.pages?.stead?.settings?.pad?.[0] === 574.061,
        type,
      )
      const yard = (await a.peek()).pages.stead
      assert.deepEqual(yard.settings.pad, [574.061, 83.615, -67.42])
      if (!relay) assert.equal(yard.settings.azimuth, 107)
      await shot('done')
      if (field) {
        await p.keyboard.press('Escape')
        await a.wait(() =>
          messages.scene.entities.some(
            (e) => e.variant === 5347 && e.face?.[0] === 10700 && Math.abs(e.x - 574.061) < 0.01,
          ),
        )
        await a.wait(() => messages.scene.entities.some((e) => e.variant === 5349))
        await shot('space')
        if (gpu && !small) {
          const id = await a.read(() => messages.scene.entities.find((e) => e.variant === 5347).id)
          await p
            .locator('#rows [data-select="' + id + '"]')
            .first()
            .click()
          await p.keyboard.press('v')
          await a.wait(() => document.querySelector('#world').dataset.casting === '5347', null, 18000)
          await p.mouse.move(660, 212)
          await p.waitForTimeout(1880)
          await shot('watch')
          await p.keyboard.press('Control+F9')
          await a.wait(() => document.body.classList.contains('clean-view'))
          await shot('exterior')
        }
      }
      assert.deepEqual(errors, [])
      console.log('PASS', type, field, small, gpu, begin.course.way, preview.charge, yard.settings.pad)
    } catch (e) {
      console.log(
        'UI',
        await a.read(() => [
          messages.self?.action,
          messages.workshop?.request,
          messages.workshop?.message,
          document.querySelector('.ct-signal')?.textContent,
          document.querySelector('.ct-window')?.innerText.slice(-350),
        ]),
      )
      console.log('errors', errors.slice(0, 5))
      await a.snapshot('failure')
      throw e
    }
  },
  { ...fixture, gpu, touch: small, serverBinary: process.env.SW_SYSTEM_SERVER },
)
