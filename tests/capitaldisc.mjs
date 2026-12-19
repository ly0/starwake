import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
const all = process.argv.slice(2)
for (const stage of all.length ? all : ['nearTitan', 'plotDuel', 'plotTorpedo']) {
  const seed = await chartworld('ship-system/' + stage)
  const id = seed.pilotIds[1]
  const prepare = async (p) => {
    await p.route('**/orbit.js', async (r) => {
      const f = await r.fetch(),
        src = await f.text()
      const tag = '    const nose = place({}, ship.localToWorld'
      assert(src.includes(tag))
      await r.fulfill({
        response: f,
        body: src.replace(
          tag,
          `
      if (dial?.ease === 1) {
        window.checkTrack ??=[]
        const c=dial.sample.contact
        window.checkTrack.push({length,ship:cam.position.distanceTo(ship.position),outer:dial.radius,
          pitch:dial.pitch,clearance:c?.range,rims:c?.rim,z:c?.z,locked:s.self.sensors?.tracks?.length||0,
          visible:ship.visible,own:dial.sample.ownRim,hull:s.self.class,shot:dial.sample.fire?.b.shot})
      }
      ` + tag,
        ),
      })
    })
  }
  await game(
    async (pilot, errors, companion) => {
      const peer = await companion(1)
      const { p, click, wait, snapshot } = await pilot(1600, 970, 0)
      const snap = (n) => snapshot(stage + '-' + n)
      p.on('console', (e) => {
        if (/THREE.WebGLProgram|VALIDATE_STATUS|shader error/i.test(e.text())) errors.push(e.text())
      })
      await p.waitForTimeout(1700)
      await snap('hull')
      await click('#rows [data-select="' + id + '"]')
      await click('#flight-grid')
      await wait(() => window.checkTrack?.at(-1)?.z > 0)
      await p.waitForTimeout(560)
      await snap('target')
      const trigger = await p.evaluate(() => checkTrack.at(-1))
      assert.equal(trigger.z, stage === 'nearTitan' ? 15 : 28)
      const report = await p.evaluate(() => messages.fireBands)
      assert.equal(report.target, id)
      assert(Math.abs(trigger.clearance - report.gap * 0.001) < 0.01)
      assert(trigger.rims > 3)
      const navigate = async (x, y, dx, dy) => {
        await p.mouse.move(x, y)
        await p.mouse.down()
        await p.mouse.move(x + dx, y + dy, { steps: 15 })
        await p.mouse.up()
        await p.waitForTimeout(610)
      }
      if (stage === 'nearTitan') {
        assert.equal(trigger.hull, 199)
        assert(Math.abs(trigger.length - 17.46) < 0.003)
        assert(trigger.rims > 15)
        await click('#range-console [data-dial-scale=near]')
        await p.waitForTimeout(870)
        await snap('near')
        await p.mouse.move(543, 486)
        for (let i = 0; i < 7; i++) await p.mouse.wheel(0, -540)
        await navigate(493, 492, 430, -190)
        await snap('horizon')
        await navigate(536, 494, -391, -210)
        await snap('low')
        await navigate(539, 289, 174, 453)
        await snap('high')
        const list = await p.evaluate(() => checkTrack)
        assert(Math.min(...list.map((d) => d.pitch)) < -1)
        assert(Math.max(...list.map((d) => d.pitch)) > 0.89)
        for (const v of list) {
          assert(v.visible && v.ship > v.own * 1.1 && v.outer > v.own)
          assert.equal(v.locked, 0)
        }
        console.log(
          'PASS',
          stage,
          'minimum camera standoff in km',
          Math.min(...list.map((d) => d.ship - d.own)),
          list.length,
          'frames',
        )
      } else {
        const shot = await p.evaluate(() => messages.fireBands.bands[0].shot)
        assert(Math.abs(shot.range - report.gap) < 0.01)
        await click('#range-console [data-fire-frame]')
        await navigate(761, 410, 141, 36)
        await snap('optimal')
        if (stage === 'plotDuel') {
          assert(shot.chance > 0.999)
          await p.selectOption('#range-console select', '1')
          await wait(() => checkTrack.at(-1)?.shot?.chance < 0.95)
          const second = await p.evaluate(() => checkTrack.at(-1).shot)
          assert(second.chance > 0 && second.chance < 0.95)
          await click('#range-console [data-fire-frame]')
          await p.waitForTimeout(845)
          await snap('falloff')
          console.log('PASS', stage, 'hit estimates', shot.chance, second.chance)
        } else {
          assert(shot.time > 0)
          console.log('PASS', stage, 'interception in seconds', shot.time)
        }
      }
      peer.close()
      assert.deepEqual(errors, [])
    },
    { ...seed, prepare, serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}
