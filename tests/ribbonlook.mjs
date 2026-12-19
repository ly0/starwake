import { game } from './harness.mjs'
import { stars } from '../web/galaxy.js'
import { sightPair } from '../web/gatebearing.js'
import { fieldAt } from '../web/parallax.js'
import assert from 'node:assert/strict'
const edge = process.argv.includes('--edge')
const phone = process.argv.includes('--phone')
const runs = edge
  ? [
      [0, 5, 80],
      [453, 5, 709],
      [606, 12, 222],
      [4, 5, 228],
      [2465, 12, 2545],
    ]
  : [[0, 0, 16]]
const states = runs.map(([Sector, Orbit]) => ({ Sector, Orbit }))
await game(
  async (pilot, errors) => {
    for (const [i, [id, way, dest]] of runs.entries()) {
      const { p, click, wait, snapshot } = await pilot(phone ? 360 : 1668, phone ? 756 : 938, i)
      const key = (k) => p.keyboard.press(k)
      const el = (q) => p.locator('#starArc ' + q)
      const op = (s) => click('#starArc [data-rb=' + s + ']')
      const show = async (name, to = dest) => {
        await wait((n) => document.querySelector('#starArc')?.dataset.system === String(n), to)
        await p.mouse.move(2, 2)
        await p.waitForTimeout(1020)
        const data = await p.locator('#starArc').evaluate((e) => {
          const issues = []
          const b = e.getBoundingClientRect()
          for (const q of [
            e,
            ...e.querySelectorAll(
              'header, header *, .rb-images, footer, footer *, .rb-cursor,.rb-cursor *',
            ),
          ]) {
            if (!q.clientWidth || q.tagName === 'SELECT' || q.tagName === 'svg') continue
            const r = q.getBoundingClientRect()
            if (
              q.scrollWidth > q.clientWidth + 1 ||
              q.scrollHeight > q.clientHeight + 1 ||
              r.x < b.x - 1 ||
              r.right > b.right + 1 ||
              r.y < b.y - 1 ||
              r.bottom > b.bottom + 1
            )
              issues.push([
                q.tagName,
                q.className,
                q.clientWidth,
                q.scrollWidth,
                q.clientHeight,
                q.scrollHeight,
              ])
          }
          const c = e.querySelector('.rb-images')
          return { issues, ...e.dataset, frame: [c.clientWidth, c.clientHeight] }
        })
        console.log(id, way, to, name, JSON.stringify(data))
        await snapshot('ribbon-' + (phone ? 'phone-' : '') + id + '-' + way + '-' + name)
        assert.equal(data.live, 'sky')
        assert.deepEqual(data.issues, [])
        const pair = sightPair(fieldAt(id, way), to)
        assert(Math.abs(pair.angle - Number(data.angle)) < 2e-4)
        assert.equal(data.block, pair.door.blocker?.key || '')
        const frame = await el('.rb-images').boundingBox()
        await p.mouse.move(frame.x + frame.width * 0.5, frame.y + frame.height * 0.5)
        await wait(() =>
          document.querySelector('#starArc [data-reading]')?.textContent.includes('°'),
        )
      }
      async function tapMark(t) {
        const f = await el('.rb-images').boundingBox()
        const column = (await p.locator('#starArc').getAttribute('data-axis')) === 'column'
        await p.mouse.click(f.x + f.width * (column ? 0.5 : t), f.y + f.height * (column ? t : 0.5))
      }
      await key(',')
      await click('.finder-group [data-star="' + dest + '"]')
      await click('[data-find=horizon]')
      await show('fit')
      await op('wide')
      await show('wide')
      if (!edge) {
        await el('select').selectOption('64')
        await op('fit')
        await show('deep', 64)
        await op('next')
        await show('return')
        await key('h')
        await showUnmarked()
        await key('h')
        await wait(
          () => document.querySelector('[data-rb=tags]')?.getAttribute('aria-pressed') === 'true',
        )
        await tapMark(0.824)
        await wait(() => document.querySelector('#finder')?.dataset.ray === 'gate')
        await click('[data-find=horizon]')
        await key('ArrowLeft')
        await show('cycle', 64)
        await key('ArrowUp')
        assert.equal(await p.locator('#finder').getAttribute('data-target'), '64')
        assert.equal(await p.locator('#finder').getAttribute('data-ray'), 'star')
        await click('[data-find=horizon]')
        await wait(() => document.querySelector('#starArc')?.dataset.live === 'sky')
        await p.evaluate(() =>
          document
            .querySelector('.rb-images canvas')
            .getContext('webgl2')
            .getExtension('WEBGL_lose_context')
            .loseContext(),
        )
        await wait(() => document.querySelector('#starArc')?.dataset.live === 'outline')
        await snapshot('ribbon-' + (phone ? 'phone-' : '') + 'outline')
        await key('Escape')
      } else if (id === 453) {
        await tapMark(0.5)
        await wait(
          () => document.querySelector('[data-rb=fit]')?.getAttribute('aria-pressed') === 'true',
        )
        await tapMark(0.176)
        await wait(() => !document.querySelector('#starArc'))
      } else await key('Escape')
      async function showUnmarked() {
        await wait(
          () => document.querySelector('[data-rb=tags]')?.getAttribute('aria-pressed') === 'false',
        )
        await snapshot('ribbon-' + (phone ? 'phone-' : '') + 'clean')
      }
      assert(await p.locator('#finder').isVisible())
      assert.equal(await p.locator('#starArc').count(), 0)
      assert.deepEqual(
        await p.evaluate(() => [
          messages.scene.sector.id,
          messages.scene.sector.orbit || 0,
          messages.self.action,
        ]),
        [id, way, 'idle'],
      )
      assert.deepEqual(errors, [])
      await p.close()
    }
    console.log(
      'PASS spherical horizon, fit and wide, occlusion, resize, keyboard, handedness, stable flight',
    )
  },
  { states },
)
