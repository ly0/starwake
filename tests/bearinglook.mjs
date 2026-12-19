import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars, gateWay } from '../web/galaxy.js'
import { fieldAt, angle } from '../web/parallax.js'
import { sightPair } from '../web/gatebearing.js'
const hand = process.argv.includes('--hand')
const edge = process.argv.includes('--edge')
const runs = edge
  ? [
      [0, 5, 80, 'covered'],
      [4, 5, 228, 'beyond'],
      [453, 5, 709, 'tight'],
      [606, 12, 222, 'opposite'],
      [2465, 12, 2545, 'high'],
      [0, 34, 16, 'onsite'],
    ]
  : [[0, 0, 16, 'port']]
const states = runs.map(([Sector, Orbit]) => ({ Sector, Orbit }))
await game(
  async (pilot, errors) => {
    for (const [j, [id, way, goal, suffix]] of runs.entries()) {
      const w = hand ? 360 : 1560,
        h = hand ? 740 : 900
      const { p, wait, click, snapshot } = await pilot(w, h, j)
      const key = (k) => p.keyboard.press(k)
      const observe = async (state, name = '') => {
        if (!state) await wait(() => document.querySelector('#finder')?.dataset.target)
        else await wait((k) => document.querySelector('#finder').dataset.ray === k, state)
        await p.mouse.move(2, 6)
        await p.waitForTimeout(state ? 1460 : 900)
        const m = await p.evaluate(() => {
          const g = (q) => document.querySelector(q)
          const f = g('#finder')
          const r = g('#finder aside')
          const b = g('.sky-chosen')
          const here = b.getBoundingClientRect()
          const issue = []
          for (const q of [
            r,
            ...r.querySelectorAll('.finder-info,.finder-title,.sight-pair,button,.finder-legend'),
          ]) {
            if (!q.offsetWidth) continue
            if (q.clientWidth + 2 < q.scrollWidth)
              issue.push([q.textContent, q.clientWidth, q.scrollWidth])
          }
          const active = g('.sight-pair [aria-pressed=true]')?.dataset.find
          const marker = (item) => {
            const q = item.getBoundingClientRect()
            return [q.x + 14, q.y + 14]
          }
          const a = g('.sky-arc')
          let lit = 0,
            ink = 0
          if (a) {
            const bytes = a.getContext('2d').getImageData(0, 0, a.width, a.height).data
            for (let i = 3; i < bytes.length; i += 4) if (bytes[i] > 40) lit++
            const x = Math.round(here.x + 14),
              y = Math.round(here.y + 14)
            if (!b.hidden && x >= 0 && y >= 0 && x < a.width && y < a.height) {
              for (let offset = -4; offset <= 4; offset++) {
                const line = (a.width * (offset + y) + x) * 4
                for (let pos = -4; pos <= 4; pos++) ink += bytes[line + pos * 4 + 3] || 0
              }
            }
          }
          return {
            issue,
            hit: marker(b),
            active,
            hidden: b.hidden,
            inside: r.clientHeight < r.scrollHeight - 3,
            status: g('[data-sky-status]').textContent,
            range: g('[data-find-range]').textContent,
            gap: g('[data-separation]')?.textContent,
            blocked: b.classList.contains('covered'),
            text: b.innerText,
            site: f.dataset.target,
            labels: g('.finder-legend').innerText,
            x: messages.scene.sector.id,
            y: messages.scene.sector.orbit || 0,
            a: messages.self.action,
            count: f.querySelectorAll('.sky-chosen').length,
            lit,
            ink,
          }
        })
        console.log(suffix, state, name, JSON.stringify(m))
        await snapshot('bearing-' + (hand ? 'phone-' : '') + suffix + '-' + (name || state))
        assert.deepEqual([m.x, m.y, m.a], [id, way, 'idle'])
        assert.deepEqual(m.issue, [])
        assert.equal(m.count, 1)
        if (state) {
          assert.equal(m.active, state === 'star' ? 'sunRay' : 'doorRay')
          assert.equal(m.hidden, false)
          assert.equal(m.ink, 0)
          assert(Math.abs(m.hit[0] - w * (hand ? 0.505 : 0.463)) < w * 0.045)
        }
        return m
      }
      const at = async (k) => {
        await click('.finder-group [data-star="' + k + '"]')
        await wait((i) => document.querySelector('#finder')?.dataset.target === String(i), k)
      }
      await key(',')
      await at(goal)
      if (way === gateWay(id, goal)) {
        await observe(null, 'local')
        assert.equal(await p.locator('.sight-pair').count(), 0)
        assert.match(await p.locator('.finder-legend').innerText(), /本地/)
        await key('Escape')
        await p.close()
        continue
      }
      const b = sightPair(fieldAt(id, way), goal)
      const first = await observe('star')
      assert.match(first.range, /ly/)
      if (suffix === 'port' || suffix === 'opposite' || suffix === 'tight')
        assert.equal(first.gap, angle(b.angle))
      if (edge) await click('.sight-pair [data-find=doorRay]')
      else await key('ArrowDown')
      const second = await observe('gate')
      assert.equal(second.gap, first.gap)
      assert.equal(second.blocked, !!b.door.blocker)
      assert.equal(second.status, b.door.blocker ? '天体遮挡' : '')
      assert.equal(second.range, b.door.label)
      assert(second.text.includes(stars[goal].name + '门'))
      if (suffix === 'port') {
        assert(second.lit > 100)
        await key('/')
        await wait(() => document.querySelector('#observatory').open)
        assert.equal(await p.locator('#observatory').getAttribute('data-object'), 'w34')
        await p.waitForTimeout(1330)
        await snapshot('bearing-' + (hand ? 'phone-' : '') + 'scope')
        await key('Escape')
        await wait(() => !document.querySelector('#observatory').open)
        await key('ArrowUp')
        const back = await observe('star', 'restore')
        assert.equal(first.range, back.range)
        await at(64)
        const turn = await observe('star', 'reverse')
        assert.equal(turn.gap, '166.75°')
        await click('[data-find=doorRay]')
        const opposite = await observe('gate', 'reverse-door')
        assert.equal(opposite.range, '18.22 AU')
        await key('ArrowRight')
        await wait(() => document.querySelector('#finder')?.dataset.target === '16')
        await observe('gate', 'cycle')
        await click('[data-find=clouds]')
        assert.equal(await p.locator('.sky-arc').count(), 0)
        await click('[data-find=suns]')
        assert.equal(await p.locator('.sky-arc').count(), 1)
        await observe('star', 'clouds')
      }
      await key('Escape')
      assert.equal(await p.locator('#finder').isVisible(), false)
      assert.deepEqual(errors, [])
      await p.close()
    }
    console.log(
      'PASS calibrated sky bearings, correct occlusion, star/door separation, no movement',
      hand,
      edge,
    )
  },
  { states },
)
