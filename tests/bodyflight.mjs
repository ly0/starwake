import { stars } from '../web/galaxy.js'
import { game } from './harness.mjs'
import { coastFrame } from './coastframe.mjs'
import assert from 'node:assert/strict'
const states = [10, 35, 34, 0, 18, 20].map((Orbit) => ({ Sector: 0, Orbit }))
await game(
  async (pilot, errors) => {
    const sites = [10, 35, 34, 0, 18, 20]
    for (const [j, way] of sites.entries()) {
      if (process.env.SW_BODIES && !process.env.SW_BODIES.split(',').includes(String(way))) continue
      const { p, wait, click, snapshot } = await pilot(1640, 956, j)
      const menu = p.locator('#body-menu')
      const key = (k) => p.keyboard.press(k)
      const check = async (tag) => {
        const rect = await menu.boundingBox(),
          { width, height } = p.viewportSize()
        assert(
          rect &&
            rect.x > 0 &&
            rect.y > 0 &&
            rect.x + rect.width < width &&
            rect.y + rect.height < height,
          JSON.stringify(rect),
        )
        assert(await menu.evaluate((n) => n.scrollWidth <= n.clientWidth + 1))
        await snapshot('surface-' + tag)
        console.log(tag, await menu.getAttribute('data-body'), rect)
      }
      const right = (x, y) => p.mouse.click(x, y, { button: 'right' })
      await wait((way) => (messages.scene.sector.orbit || 0) === way, way)
      await p.waitForTimeout(1730)
      await snapshot('before-surface-' + way)
      if (way === 35) {
        for (const [x, y] of [
          [960, 204],
          [1090, 173],
          [1135, 275],
        ]) {
          await right(x, y)
          assert(await menu.isHidden())
        }
        assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      } else if (way === 10 || way === 34) {
        if (way === 34) {
          // Rolling about the true receiver axis can put the local planet
          // behind the pilot. Look back at VI using the cockpit's sight.
          await key('Backslash')
          await wait(
            () =>
              document.querySelector('#skywatch').dataset.key === 'b10' &&
              !document.querySelector('.watch-mark').hidden,
          )
          await p.waitForTimeout(1100)
          await snapshot('surface-34-home')
          const mark = await p.locator('.watch-mark').boundingBox()
          await right(mark.x + 68, mark.y)
        } else await right(1160, 214)
        await menu.waitFor({ state: 'visible', timeout: 2500 })
        assert.equal(await menu.getAttribute('data-body'), 'b10')
        assert.equal(await menu.locator('[data-choice="35"]').count(), 0)
        assert.equal(await menu.locator('[data-choice="0"]').count(), 0)
        await click('[data-choice="34"]')
        await check(way + '-facility')
        if (way === 10) {
          assert.equal(await menu.locator('[data-limb=go]').innerText(), '只到门前')
          await click('[data-limb=go]')
          await wait(() => messages.self.action === 'cross')
          const glide = coastFrame(...await p.evaluate(() => [messages.scene, messages.brief.stats.drive]))
          await wait(() => messages.scene.sector.orbit === 34 && messages.self.action === 'idle')
          const info = await p.evaluate(() => {
            const list = messages.scene.entities,
              me = list.find((e) => e.id === messages.self.id),
              gate = list.filter((e) => e.kind === 'gate')
            return [
              gate.length,
              list.filter((e) => e.kind === 'station').length,
              testGap(me, gate[0]),
              messages.scene.frame,
              messages.self.speed,
            ]
          })
          assert.deepEqual(info.slice(0, 2), [1, 0])
          // Arrival at the published endpoint is followed by inertial flight.
          const drift = glide(info[3])
          assert.equal(info[4], drift.speed)
          assert(Math.abs(info[2] + drift.km - 7.8) < 0.01, JSON.stringify({info,drift}))
          console.log('PASS direct flight to high orbit gate via VI', info)
          await p.waitForTimeout(2050)
          await snapshot('surface-from-six')
        } else {
          assert.equal(await menu.locator('[data-limb=go]').innerText(), '查看目标')
          await click('[data-limb=go]')
          await p.waitForTimeout(1850)
          assert.equal(await p.evaluate(() => messages.self.action), 'idle')
          await snapshot('surface-focus')
        }
      } else {
        // The canvas, camera and touch projection resize on separate frames.
        // Under GPU contention an elapsed delay may contain no drawn frame.
        async function resizeForTouch(width, height) {
          await p.setViewportSize({ width, height })
          await wait(
            ([w, h]) =>
              innerWidth === w && innerHeight === h &&
              ['#world', '#effects'].every(key => {
                const canvas = document.querySelector(key)
                return canvas.width === w && canvas.height === h
              }),
            [width, height],
          )
          await p.evaluate(async () => {
            const start = performance.now()
            for (let i = 0; i < 8 || performance.now() - start < 460; i++)
              await new Promise(resolve => requestAnimationFrame(resolve))
          })
        }
        await resizeForTouch(390, 844)
        const client = await p.context().newCDPSession(p)
        await client.send('Emulation.setTouchEmulationEnabled', {
          enabled: true,
          maxTouchPoints: 1,
        })
        const touch = async (x, y) => {
          await client.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x, y }],
          })
          await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
          await p.waitForTimeout(200)
        }
        // Foreground traffic moves through the disc. Aim once through an
        // exposed patch, keeping the full contact area clear of brackets.
        // A ship marker under the finger must continue selecting that ship.
        const touchSurface = async (x, y) => {
          const at = await p.waitForFunction(([cx, cy]) => {
            const obstacles = [...document.querySelectorAll('#markers .symbol, #markers .lock')]
              .map(n => n.getBoundingClientRect()).filter(b => b.width && b.height)
            for (const [dx, dy] of [[0,0],[30,-16],[-9,33],[18,15],[12,45]]) {
              const x = cx + dx, y = cy + dy
              if (document.elementFromPoint(x, y)?.id !== 'world') continue
              if (obstacles.every(b => x < b.left - 16 || x > b.right + 16 || y < b.top - 16 || y > b.bottom + 16))
                return [x, y]
            }
          }, [x, y])
          const point = await at.jsonValue()
          await at.dispose()
          await touch(...point)
        }
        await snapshot('before-surface-' + way + '-compact')
        // The portrait framing puts the parent above the quay. The
        // former desktop crop at the right rim now falls in empty sky.
        if (!way) {
          await touch(52, 207)
          assert(await menu.isHidden(), 'empty sky selected a distant body')
          assert.equal(await p.evaluate(() => messages.self.action), 'idle')
        }
        // Centre the parent disk using the published observation
        // controls. Each berth now has an independent launch heading.
        await click('#planet-call')
        if(way>=13)await click('#planet-desk [data-sphere="'+(4+stars[0].ways[way][2])+'"]')
        await click('#planet-desk [data-sphere="'+(way||7)+'"]')
        await click('#planet-desk [data-globe=focus]')
        await p.waitForTimeout(1900)
        await snapshot('aim-'+way)
        await touchSurface(181, 321)
        await menu.waitFor({ state: 'visible', timeout: 2600 })
        assert.equal(await menu.getAttribute('data-body'), way ? 'b' + way : 'b7')
        if (!way) await click('[data-choice="18"]')
        await check(way + '-compact')
        await resizeForTouch(320, 654)
        assert(await menu.isHidden())
        await touchSurface(147, 250)
        await menu.waitFor({ state: 'visible', timeout: 1800 })
        assert.equal(await menu.getAttribute('data-body'), way ? 'b' + way : 'b7')
        await check(way + '-tiny')
        await key('Escape')
        assert(await menu.isHidden())
        assert.equal(await p.evaluate(() => messages.self.action), 'idle')
        await client.detach()
      }
      assert.deepEqual(errors, [])
      await p.close()
    }
    console.log('PASS sky actions close safely, high orbit and deep gates, two widths with touch')
  },
  { states },
)
