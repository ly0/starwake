import { referenceHost } from './referencehost.mjs'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { stars } from '../web/galaxy.js'

const phone = process.argv.includes('--phone'),
  flat = process.argv.includes('--flat')
const old = process.argv.includes('--legacy')
const all = [
  [0, 0, 0, 0, 0],
  [0, 18, -1, 5, 2],
  [0, 35, -7.8, 10.4, -8],
  [1707, 20, 1, 5, 2],
  [0, 34, -7.8, 10.4, 8],
]
const states = all.map(([Sector, Orbit, X, Y, Z]) => ({ Sector, Orbit, X, Y, Z }))
const tag = phone ? 'phone' : flat ? 'flat' : old ? 'legacy' : 'desk'
const cmd = (op) => '#inclination [data-lift="' + op + '"]'
const pilotState = async (p) =>
  p.evaluate(() => {
    const { entities, sector } = messages.scene
    const me = entities.find((o) => o.id === messages.self.id)
    const hub = entities.find((o) => o.kind === 'station' || o.kind === 'gate')
    const pt = (o) => [o.x, o.y, o.z || 0]
    return {
      id: sector.id,
      i: sector.orbit || 0,
      hub: pt(hub),
      me: pt(me),
      act: messages.self.action,
    }
  })
const norm = (v) => Math.hypot(...v)
function data({ id, i, me, hub }) {
  const a = stars[id],
    w = a.ways[i],
    b = w[2] ? a.bodies[referenceHost(a, w) - 5] : [0, 0, 0, 0]
  const body = [w[0] - b[0], b[1] - w[1], w[6] - b[2]]
  const p = me.map((x, j) => x - hub[j])
  const radius = norm(body),
    actual = norm(p.map((x, j) => x + body[j]))
  return {
    alt: actual - b[3],
    ref: radius - b[3],
    shift: actual - radius,
    range: norm(p),
    p,
    up: body.map((x) => x / radius),
  }
}
function near(a, b, t = 0.015) {
  assert(Math.abs(a - b) < t, [a, b, t].join(' '))
}
await game(
  async (pilot, errors) => {
    for (let index = 0; index < states.length; index++) {
      const { Sector: id, Orbit: i } = states[index]
      const { p, click, wait, snapshot } = await pilot(...(phone ? [390, 844] : [1720, 980]), index)
      const key = (k) => p.keyboard.press(k)
      const shot = async (name) => {
        await p.mouse.move(1, 1)
        await p.waitForTimeout(520)
        await snapshot('nadir-' + tag + '-' + id + '-' + i + '-' + name)
      }
      const leg = (k) => p.locator('[data-leg="' + k + '"]').first()
      const panel = p.locator('#inclination')
      const snap = await pilotState(p)
      assert.deepEqual([snap.id, snap.i], [id, i])
      const original = data(snap)
      const press = async (op) => {
        if (op === 'PageUp' || op === 'PageDown') await key(op)
        else await click(cmd(op))
      }
      const move = async (op, shift) => {
        const prior = (await pilotState(p)).me
        await press(op)
        await wait(
          (old) => {
            const me = messages.scene.entities.find((q) => q.id === messages.self.id)
            return (
              messages.self.action === 'idle' &&
              Math.hypot(me.x - old[0], me.y - old[1], (me.z || 0) - old[2]) > 0.02
            )
          },
          prior,
          32000,
        )
        await p.waitForTimeout(320)
        if (phone && !(await panel.locator('canvas').isVisible())) await press('size')
        const st = await pilotState(p)
        assert.deepEqual([st.id, st.i], [id, i])
        assert.deepEqual(st.hub, snap.hub)
        const actual = data(st)
        if (shift != null) near(actual.shift, shift, 0.026)
        await verify(actual)
        return actual
      }
      async function verify(actual) {
        const values = await panel.locator('[data-leg]').allTextContents()
        assert(!/^[+-]0\.00$/.test(values[1]))
        const [run, z, range] = values.map(Number)
        near(z, actual.shift)
        near(range, actual.range)
        const along = actual.p.reduce((sum, x, j) => sum + x * actual.up[j], 0)
        near(run, norm(actual.p.map((x, j) => x - along * actual.up[j])))
        const aria = await panel.locator('canvas').getAttribute('aria-label')
        assert(aria.includes(i === 35 ? '距中心' : i === 34 ? '距云顶' : '离地'))
        if (i !== 35)
          assert(aria.includes(Math.round(actual.ref).toLocaleString('en-US').slice(0, -1)))
        else assert(aria.includes('AU'))
      }
      await click('[data-act=elevation]')
      assert.equal(await panel.getAttribute('data-frame'), 'grid')
      await press('radial')
      assert.equal(await panel.getAttribute('data-frame'), 'radius')
      assert.deepEqual(await pilotState(p), snap)
      await verify(original)
      await shot('start')
      const w = stars[id].ways[i]
      assert.equal(await p.locator(cmd('subpoint')).isVisible(), !!w[2])
      if (w[2]) {
        const keyName = 'b' + referenceHost(stars[id], w)
        await press('subpoint')
        await wait(
          ([way, body]) => {
            const scope = document.querySelector('#observatory')
            return (
              scope.open &&
              scope.dataset.object === body &&
              scope.dataset.observer === 'ship' &&
              scope.querySelector('.gt-open')?.dataset.subfocus === way &&
              !scope.hasAttribute('data-focusing') &&
              scope.querySelector('[data-surface-arc]') != null
            )
          },
          [String(i), keyName],
        )
        near(
          Number(await p.locator('#observatory [data-subheight]').getAttribute('data-subheight')),
          original.ref,
          0.001,
        )
        const projected = norm(original.p.map((d, k) => d + original.ref * original.up[k]))
        near(
          Number(await p.locator('#observatory [data-subrange]').getAttribute('data-subrange')),
          projected,
          0.001,
        )
        await shot('subpoint')
        await key('Escape')
        assert.equal(await p.locator('#observatory').isVisible(), false)
        assert.deepEqual(await pilotState(p), snap)
        assert.equal(await panel.getAttribute('data-frame'), 'radius')
      }
      console.log(tag, id, i, await panel.locator('canvas').getAttribute('aria-label'))
      if (!flat) {
        await press('body')
        const w = stars[id].ways[i]
        const key = w[2] ? 'b' + referenceHost(stars[id], w) : 'sun'
        await wait((k) => document.querySelector('#world').dataset.nadir === k, key, 5000)
        await p.waitForTimeout(1150)
        await shot('look')
        assert.deepEqual(await pilotState(p), snap)
        if (phone) await press('size')
        if (i === 18 || i === 35) {
          await press('body')
          await wait(() => !document.querySelector('#world').dataset.nadir)
        }
      } else assert.equal(await p.locator(cmd('body')).isVisible(), false)
      if (i === 0 || (i === 34 && !phone)) {
        const rise = await move(phone ? 'up' : 'PageUp', original.shift + 5)
        await shot('rise')
        near(rise.alt - original.alt, 5, 0.02)
        const same = await move('level', 0)
        near(same.alt, same.ref, 0.018)
        await shot('same')
      }
      if (i === 34 && !flat) {
        for (const [op, sign] of [
          ['above', 1],
          ['below', -1],
        ]) {
          const end = await move(op, sign * 8)
          await wait(
            () =>
              !document.querySelector('#world').dataset.nadir &&
              document.querySelector('#world').dataset.sectionView,
          )
          near(end.range, 8)
          for (const [j, v] of end.p.entries()) near(v, original.up[j] * 8 * sign)
          await p.waitForTimeout(1320)
          await shot(op)
        }
      }
      await press('radial')
      if (!flat) await wait(() => !document.querySelector('#world').dataset.nadir)
      assert.equal(await panel.getAttribute('data-frame'), 'grid')
      const here = await pilotState(p)
      near(Number(await leg('z').innerText()), here.me[2] - here.hub[2])
      await press('close')
      assert.equal(await panel.isVisible(), false)
      assert.equal(await p.evaluate(() => localStorage.swSkyScale === 'true'), false)
      await p.close()
    }
    assert.deepEqual(errors, [])
    console.log('PASS true radial flight, same altitude, ±8 km, control frame restoration', tag)
  },
  { gpu: !flat, touch: phone, serverBinary: old ? resolve('../starwake') : undefined, states },
)
