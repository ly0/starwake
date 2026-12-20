import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'

const mode = process.argv[2] || 'map'
const fixture = await chartworld('precinct-' + (mode === 'works' ? 'map' : mode))
fixture.pilotNames = ['听澜', '遥山', '溪桥']
const field = mode === 'delivery'
const small = process.argv.includes('--small')
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, ...(small ? [390, 844] : [1680, 1010]))
    const { p, click, wait, read } = a
    const shot = async (label) => {
      await p.waitForTimeout(270)
      await a.snapshot(mode + '-' + label)
    }
    const sheet = async () => (await a.peek()).pages.stead.survey.chart
    try {
      await wait(() => messages.brief?.citadels?.some((x) => x.name === '浮云船坞'))
      const [left, right] = await read(() =>
        ['海岬前港', '浮云船坞'].map((name) => messages.brief.citadels.find((x) => x.name === name)),
      )
      assert.equal(left.port, right.port)
      assert.notEqual(left.id, right.id)
      assert.deepEqual(left.pad, [-1100, 292, 0])
      assert.deepEqual(right.pad, [1100, 340, 0])
      const land = async (x) =>
        wait(
          (q) =>
            messages.self?.docked &&
            messages.self.citadel === q.id &&
            messages.self.dockName === q.name &&
            document.querySelector('#services .sliphead strong')?.textContent === q.name,
          x,
          120000,
        )
      if (mode === 'transfer') {
        await land(left)
        const visitor = await charter(pilot, 1, 1300, 890)
        await visitor.wait((key) => messages.self?.citadel === key, right.id)
        const audience = async (n) => {
          for (const client of [a, visitor]) {
            await client.wait(
              (count) =>
                messages.scene.entities.filter((e) => e.kind === 'player' && e.docked).length ===
                  count &&
                document
                  .querySelector('#services [data-act=directory] small')
                  ?.textContent.includes(count + ' 人停靠'),
              n,
            )
          }
        }
        await audience(1)
        const ticket = async (hull, method, at, there) => {
          if (await p.locator('#dialog[open]').count()) await a.close()
          await click('#services [data-tab=fleet][data-item="' + hull + '"]')
          await click('.fitcard [data-do=passage]')
          await p.waitForSelector('#port-ticket[open]')
          const text = await p.innerText('#port-ticket')
          console.log('route', text.split('\n').slice(0, 18).join(' '))
          assert(text.indexOf(at.name) >= 0 && text.indexOf(at.name) < text.indexOf(there.name))
          assert.equal(await p.getAttribute('#port-ticket .passage-time', 'data-ticks'), '29')
          assert(await p.locator('#port-ticket').evaluate((x) => x.scrollWidth <= x.clientWidth + 1))
          await shot(method)
          await click('#port-ticket [data-arrive=' + method + ']')
          await wait(() => messages.self.shuttle?.total === 29)
          await shot('riding-' + method)
          await land(there)
          await audience(there.id === right.id ? 2 : 1)
          await shot('arrival-' + method)
        }
        await ticket(3, 'board', left, right)
        assert.equal(await read(() => messages.self.class), 3)
        await ticket(0, 'pod', right, left)
        assert.equal(await read(() => messages.self.class), 214)
      } else if (mode === 'ports') {
        const row = '#rows [data-select="yard-' + right.id.toString(16) + '"]'
        await p.locator(row).click({ button: 'right' })
        const btn = p.locator('#context [data-context=citadelDock]')
        await btn.waitFor()
        assert.equal(await btn.innerText(), '滑跃并停靠 · D')
        await shot('route')
        await btn.click()
        await wait(() => ['align', 'slip'].includes(messages.self.action))
        await wait(() => messages.self.action === 'slip', null, 40000)
        await shot('slip')
        await land(right)
        await shot('arrive')
        await p.reload()
        await land(right)
      } else {
        const kind = field ? 5333 : mode === 'works' ? 5343 : 5334
        await a.shortcut('stead', 'o')
        await a.hit('postTab', '部署')
        await a.pick('base:select', kind)
        await a.pick('placeBody', 10)
        await wait(
          (n) =>
            document.querySelector('[data-cmd=plotEdit]') &&
            messages.workshop?.pages?.stead?.survey?.planet === 10 &&
            messages.workshop.pages.stead.survey.chart?.item === n,
          kind,
        )
        await a.hit('plotEdit')
        await p.waitForSelector('.pl-board canvas[data-mounted=cast]')
        await wait(() => messages.workshop.pages.stead.survey.chart?.course)
        const first = await sheet()
        assert.equal(first.limit, 1000)
        assert(first.marks.some((x) => x.ref === right.id) && first.marks.some((x) => x.ref === left.id))
        if (first.course.way !== first.marks.find((x) => x.ref === right.id).way) {
          await a.pick('plotRef', right.id)
          await wait((id) => messages.workshop.pages.stead.survey.chart?.course?.ref === id, right.id)
        }
        const set = async (e, n, u, b) => {
          for (const [k, v] of Object.entries({ east: e, north: n, up: u, bearing: b }))
            await a.input('plot-' + k, v)
          await a.ct('plot-east').blur()
          await wait(
            ([e, n, u, b]) => {
              const q = messages.workshop.pages.stead.survey.chart?.course
              return (
                q && q.east === e * 1000 && q.north === n * 1000 && q.up === u * 1000 && q.bearing === b
              )
            },
            [e, n, u, b],
          )
        }
        await set(450, 300, 0, 83)
        const near = await sheet()
        assert(near.nearest.gap < 1000000 && near.site)
        assert(await a.cmd('plotSave').isDisabled())
        await shot('crowded')
        const north = field ? -1040 : -920,
          up = field ? 700 : 900
        await set(0, north, up, 107)
        const chart = await sheet()
        console.log('offset', chart.course, chart.nearest, chart.rim, chart.vessel, chart.site)
        assert(!chart.site && chart.nearest.gap >= 1000000 && chart.arrival)
        await shot('course')
        if (field) {
          await a.hit('plotFly')
          await wait(() => ['spool', 'cross', 'slip', 'align'].includes(messages.self.action))
          await shot('sailing')
          await wait(
            () =>
              messages.self.action === 'idle' &&
              Math.abs(messages.workshop.pages.stead.survey.chart.range - 62500) < 1200 &&
              !messages.workshop.pages.stead.survey.checks[0].why,
            null,
            120000,
          )
        }
        await a.hit('plotScale')
        await shot('size')
        await a.hit('plotSave')
        await a.input('naming', field ? '望山新埠' : mode === 'works' ? '星桥造船厂' : '千岛港城')
        const preview = await a.quote('yardDeploy')
        assert(
          preview.key && preview.warning.includes('107°') && preview.warning.includes(String(north)),
          JSON.stringify(preview),
        )
        if (field) assert.equal(preview.bulk[kind], -1)
        else assert(preview.charge > 0)
        await shot('sign')
        await a.sign('yardDeploy')
        await wait(
          (n) =>
            messages.workshop?.pages?.stead?.current?.item === n &&
            messages.workshop.pages.stead.settings?.pad?.[0] === 0,
          kind,
        )
        const yard = (await a.peek()).pages.stead
        assert.deepEqual(yard.settings.pad, [0, north, up])
        assert.equal(yard.settings.azimuth, 107)
        await shot('signed')
        if (field) {
          await p.keyboard.press('Escape')
          await wait(() =>
            messages.scene.entities.some(
              (e) =>
                e.variant === 5333 &&
                e.face?.[0] === 10700 &&
                Math.abs(e.x) < 0.01 &&
                Math.abs(e.y + 1040) < 0.01 &&
                Math.abs(e.z - 700) < 0.01,
            ),
          )
          const id = await read(() => messages.scene.entities.find((e) => e.variant === 5333).id)
          await p
            .locator('#rows [data-select="' + id + '"]')
            .first()
            .click()
          await p.keyboard.press('v')
          await wait(() => document.querySelector('#world').dataset.casting === '5333', null, 25000)
          await p.mouse.move(612, 191)
          await p.waitForTimeout(1800)
          await shot('watch')
          await p.keyboard.press('Control+F9')
          await wait(() => document.body.classList.contains('clean-view'))
          await shot('exterior')
        }
      }
      assert.deepEqual(errors, [])
      console.log('PASS', mode, small, left.id, right.id)
    } catch (err) {
      console.log(
        'UI',
        await read(() => [
          messages.self.action,
          messages.self.docked,
          messages.self.citadel,
          messages.scene.sector.orbit,
          messages.workshop?.message,
          document.querySelector('.ct-window')?.innerText.slice(-265),
          document.querySelector('#services')?.innerText.slice(-220),
        ]),
        errors.slice(0, 3),
      )
      await shot('fail')
      throw err
    }
  },
  { ...fixture, gpu: true, touch: small, serverBinary: process.env.SW_SYSTEM_SERVER },
)
