import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { angle } from '../web/parallax.js'
import { gateWay } from '../web/galaxy.js'
import { transit } from '../web/cloudpass.js'
const states = [
  { Sector: 0, Orbit: 0 },
  { Sector: 0, Orbit: 34 },
  { Sector: 16, Orbit: gateWay(16, 0) },
  { Sector: 3661, Orbit: gateWay(3661, 3693) },
  { Sector: 16, Orbit: 31 },
]
const targets = [16, 16, 0, 3693, 1421]
await game(
  async (pilot, errors) => {
    for (const [i, { Sector: id, Orbit: way }] of states.entries()) {
      const { p, wait, snapshot, click } = await pilot(1664, 975, i)
      const key = (k) => p.keyboard.press(k)
      const cloud = i === 4 ? 15 : 0
      const q = transit(id, way, undefined, targets[i], cloud)
      p.on('pageerror', (e) => console.log(e.stack))
      p.on('console', (m) => {
        if (m.type() === 'error') console.log(m.text().slice(0, 520))
      })
      const shot = async (label, w, h) => {
        if (w) await p.setViewportSize({ width: w, height: h })
        await p.mouse.move(2, 2)
        await p.waitForTimeout(label === 'finder' ? 1340 : 490)
        const m = await p.evaluate(() => {
          const modal = document.querySelector('#cloudCompare')
          const nodes = document.querySelectorAll(
            '#cloudCompare,.cf-strip, .cf-values>div,.cf-actions,.finder-info,.finder-title,#finder aside',
          )
          const clip = Array.from(nodes)
            .filter((n) => n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 2)
            .map((n) => [n.id, n.className, n.clientWidth, n.scrollWidth])
          const size = modal?.getBoundingClientRect()
          if (modal && parseFloat(getComputedStyle(modal.querySelector('select')).fontSize) < 11)
            clip.push('select')
          const v = Array.from(document.querySelectorAll('#cloudCompare figure canvas')).map(
            (c) => {
              const src = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
              let mean = 0,
                mx = 0,
                n = 0
              for (let j = 0; j < src.length; j += 124) {
                const v = src[j] + src[j + 1] + src[j + 2]
                mx = Math.max(mx, v)
                mean += v
                n++
              }
              return [c.width, c.height, Math.round(mean / n), mx]
            },
          )
          return {
            clip,
            stats: v,
            box: size
              ? [Math.round(size.width), Math.round(size.height), modal.scrollHeight]
              : null,
            gap: modal?.querySelector('[data-cf-gap]')?.textContent,
            range: modal?.querySelector('[data-cf-distance]')?.textContent,
            action: messages.self.action,
            mode: modal?.dataset.side,
            sky: document.querySelector('#finder [data-find-range]').textContent,
          }
        })
        console.log(i, label, JSON.stringify(m))
        await snapshot('north-' + i + '-' + label)
        assert.deepEqual(errors, [])
        assert.deepEqual(m.clip, [])
        assert.equal(m.action, 'idle')
        if (m.mode) {
          assert(m.box[2] <= m.box[1] + 3, 'clipped ' + label + ' ' + m.box)
          assert.equal(m.stats.length, 2)
          for (const [w, h, s, mx] of m.stats) assert(w > 106 && h > 110 && s > 4 && mx > 110)
          assert.deepEqual(m.stats[0].slice(0, 2), m.stats[1].slice(0, 2))
        }
        return m
      }
      const ready = (n) =>
        wait(
          (side) =>
            document.querySelector('#cloudCompare[open]')?.dataset.painted === '1' &&
            document.querySelector('#cloudCompare').dataset.side === side,
          n,
        )
      await key(',')
      await click('.finder-group [data-star="' + targets[i] + '"]')
      await click('[data-find=clouds]')
      if (i >= 3) await click('.finder-group [data-cloud="' + cloud + '"]')
      await wait((n) => document.querySelector('#finder')?.dataset.cloud === String(n), cloud)
      await shot('finder')
      await click('[data-find=proof]')
      if (i === 0) {
        await ready('near')
        const data = await shot('origin')
        assert.equal(data.gap, '1.29″')
        assert.equal(data.range, '11.55 AU')
        await key('ArrowRight')
      }
      await ready('far')
      const far = await shot('span')
      assert.equal(far.gap, angle(q.span.gap))
      if (i === 4) assert.equal(far.gap, '92.07°')
      assert.equal(far.range, q.span.ly.toFixed(6) + ' ly')
      if (i === 0) {
        for (const [w, h] of [
          [1280, 720],
          [914, 690],
          [844, 390],
          [390, 844],
          [320, 568],
        ]) {
          await shot('w' + w, w, h)
        }
        await p.setViewportSize({ width: 1550, height: 906 })
        await key('h')
        await wait(() => document.querySelector('#cloudCompare.cf-clear'))
        await key('h')
        await p.selectOption('#cloudCompare select', '1')
        await ready('far')
        const other = await shot('other')
        assert.equal(other.gap, angle(transit(0, 0, undefined, 1, 0).span.gap))
      }
      await key('Escape')
      await wait(
        () => !document.querySelector('#cloudCompare') && !document.querySelector('#finder').hidden,
      )
      if (i === 0) {
        await click('.finder-group [data-cloud="1"]')
        await key('ArrowLeft')
        await shot('alt')
        await p.setViewportSize({ width: 375, height: 760 })
        await shot('phone')
        await click('[data-find=suns]')
        assert.equal(await p.locator('#finder').getAttribute('data-target'), '1')
      }
      await click('[data-find=close]')
      await p.close()
    }
    console.log(
      'PASS paired cloud observations at equal field of view, manual port and gate to gate, alternate neighbours and small screens',
    )
  },
  { states },
)
