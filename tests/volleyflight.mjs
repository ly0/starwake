import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const field = await chartworld('operation-3')
const quiet = process.argv.includes('--reduced')
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(quiet ? 1230 : 1720, quiet ? 704 : 1012, 0)
    try {
      if (quiet) await p.emulateMedia({ reducedMotion: 'reduce' })
      await wait(() => document.querySelector('#incident .op-pins button.is-active'))
      const one = await p.evaluate(
        () =>
          messages.scene.rift.objective.marks
            .filter((m) => m.role === 'node')
            .map((m) => m.id)
            .sort()[0],
      )
      await p.locator('#modules [data-flight="0"]').click({ button: 'right' })
      await click('.fc-menu [data-circuit=split]')
      await wait(() => messages.brief.stats.equipment.group === 1)
      await p.evaluate((id) => {
        window.shots = []
        window.testOnSnapshot = (m) => {
          if (m.type !== 'battle') return
          const hits = m.rows.filter((r) => r.peer === id && r.way === 1)
          if (!hits.length) return
          const value = hits.reduce((sum, r) => sum + r.hp.reduce((a, b) => a + b, 0), 0)
          setTimeout(() => {
            const badge = document.querySelector(
              '#locks [data-locked="' + id + '"] .sight-hit:not([hidden])',
            )
            window.shots.push({
              value,
              label: badge?.textContent,
              alpha: badge ? Number(getComputedStyle(badge).opacity) : 0,
              running: badge?.getAnimations().length,
            })
          }, 310)
        }
      }, one)
      await p.locator('#rows [data-select="' + one + '"]').click()
      await p.keyboard.press('F1')
      await wait(() => document.querySelector('#modules .primed'))
      assert.equal(await p.locator('#locks [data-contact]').count(), 0)
      await p.locator('#rows [data-select="' + one + '"]').click()
      await wait(() => window.shots.length >= 3, null, 18000)
      const first = await p.evaluate(() => window.shots.slice(0, 3))
      console.log(first)
      for (const hit of first) {
        assert(hit.value > 0)
        assert.equal(hit.label, '−' + hit.value)
        assert(hit.alpha > 0.84)
        assert.equal(hit.running, quiet ? 0 : 1)
      }
      await snapshot('third-volley')
      await p.keyboard.press('F1')
      await wait(() => !document.querySelector('#locks .sight-hit:not([hidden])'), null, 2500)

      await p.keyboard.press('Shift+k')
      await p.locator('#battle input[type=search]').fill('F1')
      const rows = p.locator('#battle .war-out[data-hit]')
      assert.equal(await rows.count(), 3)
      const amounts = await rows.locator('strong').allTextContents()
      assert.deepEqual(amounts, first.map((hit) => String(hit.value)).reverse())
      await rows.first().click()
      await wait(() => document.querySelector('#battle .war-facts')?.innerText.includes('F1'))
      await snapshot('journal')
      await p.locator('#battle [data-war=close]').click()

      // Reuse the loaded component but keep stress samples outside the live
      // game's DOM and socket. Include overlap, a miss and a healing volley.
      const pane = await p.context().browser().newPage()
      await pane.setViewportSize({ width: quiet ? 924 : 1520, height: quiet ? 664 : 920 })
      if (quiet) await pane.emulateMedia({ reducedMotion: 'reduce' })
      await pane.route('**/__hit-duration', (r) =>
        r.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><link href="/lockscope.css" rel="stylesheet"><style>body{background:#071622;--sight-size:clamp(66px,9.8vh,94px)}#locks [data-contact]{position:relative;width:96px;height:112px}</style><div id="locks"><div data-contact="test"><output class="sight-hit" hidden></output></div></div>',
        }),
      )
      await pane.goto(new URL('/__hit-duration', p.url()).href)
      const samples = await pane.evaluate(async () => {
        const { reportHit } = await import('/lockscope.js')
        const { volleys } = await import('/volley.js')
        const panel = document.querySelector('#locks [data-contact]'),
          hit = panel.firstElementChild
        const pause = (ms) => new Promise((r) => setTimeout(r, ms))
        const seen = []
        for (let i = 0; i < 4; i++) {
          reportHit(panel, volleys([{ way: 1, effect: 'pulse', hp: [15 + i, 0, 0] }])[0])
          await pause(320)
          seen.push([hit.textContent, +getComputedStyle(hit).opacity])
          await pause(335)
        }
        const mixed = [
          { way: 1, effect: 'pulse', hp: [5, 2, 10] },
          { way: 1, effect: 'link', hp: [17, 0, 0] },
          { way: 1, effect: 'miss', hp: [0, 0, 0] },
        ]
        reportHit(panel, volleys(mixed)[0], true)
        await pause(120)
        const b = hit.getBoundingClientRect(),
          control = panel.getBoundingClientRect()
        return {
          seen,
          right: b.right <= control.right,
          bottom: b.bottom - control.top,
          labels: [...hit.children].map((x) => x.textContent),
          active: hit.getAnimations().length,
        }
      })
      console.log(samples)
      assert.deepEqual(samples.seen, [
        ['−15', 1],
        ['−16', 1],
        ['−17', 1],
        ['−18', 1],
      ])
      assert.deepEqual(samples.labels, ['−17', '+17', '未命中'])
      assert(samples.right)
      assert(samples.bottom <= Math.max(66, (quiet ? 664 : 920) * 0.098) - 22)
      assert.equal(samples.active, 0)
      await pane.locator('.sight-hit').waitFor({ state: 'hidden', timeout: 1600 })
      await pane.close()
      assert.deepEqual(errors, [])
      console.log('PASS sustained fire, mixed and expiry', quiet)
    } catch (e) {
      console.error(await p.evaluate(() => [window.shots, messages.self.sensors?.fire]))
      await snapshot('volley-failed')
      throw e
    }
  },
  { ...field, gpu: !quiet, pilotNames: ['临潮'], serverBinary: process.env.SW_SYSTEM_SERVER },
)
