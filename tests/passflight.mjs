import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const small = process.argv.includes('--small')
const flat = process.argv.includes('--flat')
const tag = small ? 'phone' : flat ? 'tactical' : 'bridge'
const ids = ['u0000000000003040', 'u0000000000003041']
const ranks = Array(14).fill(0)
ranks[12] = 3
ranks[13] = 2
const career = { active: 0, devices: (1 << 19) | (1 << 17), installed: [[17, 19]], ranks }

await game(
  async (pilot, errors, companion) => {
    const seat = await companion(1)
    // The leader accelerates along a fully three-dimensional bearing. Wait
    // for a nearly steady course before judging an equal-velocity forecast.
    seat.send('cruise', { origin: 1, x: 0.48, y: -0.64, z: 0.6, value: 40, mode: 'along' })
    const { p, wait, snapshot } = await pilot(small ? 390 : 1560, small ? 844 : 950, 0)
    const press = (key) => p.keyboard.press(key)
    const choose = async (q) => (small ? p.locator(q).first().tap() : p.locator(q).first().click())
    const shot = (key) => snapshot('passing-' + tag + '-' + key)
    const opened = () => p.locator('#passing').isVisible()
    const row = '#rows [data-select="' + ids[1] + '"]'
    const btn = '#passing [data-pass=match]'
    const unroll = async () => {
      if (await p.locator('#overview.collapsed').count()) await choose('#overview [data-act=collapseList]')
    }
    await unroll()
    await choose(row)
    await wait(() => document.querySelector('#subject .meet-link'))
    if (!small && !flat) await press('Alt+r')
    else await choose('.meet-link')
    await wait(() => document.querySelector('#passing:not([hidden]) [data-pass=match]:not(:disabled)'))
    assert(await opened())
    assert.equal(await p.locator('#passing [data-pass=pair]').isDisabled(), flat)
    await choose('[data-path=matched]')
    await choose('[data-pass=closest]')
    await shot('nearest')
    if (!flat) {
      await choose('[data-pass=pair]')
      await wait(() => document.querySelector('#world').dataset.wing === 'true')
      if (small) await choose('#overview [data-act=collapseList]')
      await p.waitForTimeout(1040)
      await shot('camera')
      if (small) await unroll()
    }
    await choose('[data-pass=closest]')
    await p.locator('#pass-second').press('Home')
    await p.locator('#pass-second').press('ArrowRight')
    assert.equal(await p.locator('#pass-second').inputValue(), '0.1')
    await p.locator('#pass-second').press('End')
    await choose('[data-path=brake]')
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    await choose('[data-path=matched]')
    await wait(
      () => Number(document.querySelector('#passing [data-observed=drive]').textContent) >= 719,
      null,
      22000,
    )
    await wait(() => +document.querySelector('#passing [data-observed=change]').textContent <= 1)
    await shot('before')
    assert.equal(await p.evaluate(() => messages.self.speed), 0)
    await p.evaluate((id) => {
      window.passLog = []
      let previous
      function sample() {
        requestAnimationFrame(sample)
        const s = messages.scene,
          m = messages.self
        if (!s || s.frame === previous || !m.helm?.position) return
        const e = s.entities.find((e) => e.id === id)
        if (!e) return
        const current = document.querySelector('#passing [data-path=current]')
        const text = current?.lastElementChild.textContent
        const actual = Math.hypot(...m.helm.position.map((n, i) => n * 1e-6 - [e.x, e.y, e.z || 0][i]))
        const value = parseFloat(text) * (text.endsWith('km') ? 1 : 0.001)
        passLog.push({
          frame: s.frame,
          pct: m.target,
          mode: m.action,
          speed: m.speed,
          actual,
          value,
          expected: document.querySelector('#pass-then').textContent,
          status: document.querySelector('.pass-status').textContent,
          raw: text,
          hot: m.boostTicks || 0,
          axis: m.helm.command,
        })
        previous = s.frame
      }
      sample()
    }, ids[1])
    const before = await p.locator(btn + ' b').textContent()
    assert.equal(before, '并航 40%')
    await choose(btn)
    await wait(() => messages.self.action === 'cruise' && messages.self.target === '40')
    const control = await p.evaluate(() => ({ speed: messages.self.speed, command: messages.self.helm.command }))
    assert(control.speed < 360)
    const axis = control.command.map((n) => n / Math.hypot(...control.command))
    for (const [i, value] of [0.48, -0.64, 0.6].entries())
      assert(Math.abs(axis[i] - value) < 0.0004, JSON.stringify(axis))
    await p.waitForTimeout(804)
    await shot('accelerate')
    if (small) {
      await press('3')
      await wait(() => messages.self.boostTicks >= 16)
      await shot('boost')
    }
    const verify = async (label, mode) => {
      const frame = await p.evaluate(() => messages.scene.frame)
      await wait((f) => passLog.at(-1)?.frame >= f + 38, frame, 18500)
      const log = await p.evaluate(
        ([frame, mode]) => passLog.filter((e) => e.frame >= frame && e.mode === mode),
        [frame, mode],
      )
      const offsets = []
      for (const e of log) {
        const next = log.find((r) => r.frame === e.frame + 30)
        if (!next) continue
        assert.equal(e.expected, '6.0 s 后')
        assert(Number.isFinite(e.value), JSON.stringify(e))
        offsets.push(Math.abs(next.actual - e.value) * 1000)
      }
      const worst = Math.max(...offsets)
      console.log(tag, label, offsets.length, 'pairs at +30 ticks, peak difference', worst.toFixed(3), 'metres')
      assert(offsets.length >= 4, JSON.stringify(log.slice(-6)))
      // Pilot fix in mm, public target rounded to a 10 m grid at both
      // endpoints. Allow a small margin for leader speed settling.
      assert(worst < 36, JSON.stringify(offsets))
      return log
    }
    const cruise = await verify('match', 'cruise')
    assert(cruise.at(-1).speed > 650)
    if (small) {
      assert(cruise[0].hot > 0 && !cruise.at(-1).hot)
      assert(Math.max(...cruise.map((x) => x.speed)) > cruise.at(-1).speed)
    }
    await shot('cruise')
    await choose('[data-path=brake]')
    if (small) await choose('[data-pass=brake]')
    else if (flat) await p.locator('#pass-second').press('Space')
    else await p.locator('[data-path=matched]').press('Space')
    await wait(() => messages.self.action === 'idle' && messages.self.speed > 100)
    await shot('coast')
    const braking = await verify('coast', 'idle')
    assert(braking[0].speed >= braking.at(-1).speed)
    assert(braking.at(-1).speed < 80)
    for (let i = 1; i < braking.length; i++) assert(braking[i].speed <= braking[i - 1].speed)

    await choose('#pass-back')
    assert(!(await opened()))
    await choose('#rows [data-select=g1]')
    await choose('.meet-link')
    if (!flat) {
      await choose('[data-pass=pair]')
      await wait(() => document.querySelector('#world').dataset.wing === 'true')
      await wait(() => document.querySelector('.local-pair')?.innerText.includes('鹭巡'))
      await p.waitForTimeout(680)
    }
    await shot('npc')
    await press('Escape')
    assert(!(await opened()))
    await choose(row)
    await choose('.meet-link')
    assert(await opened())
    await seat.close()
    await wait(() => document.querySelector('#passing').hidden)
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      tag,
      '3D heading, manual order, six-second chart readings, two-ship and guard view, clearing on departure',
    )
  },
  {
    states: [
      { X: 10, Y: 35, Z: 13, Face: [9000, 0], ...(small ? { Career: career } : {}) },
      { X: 4, Y: 40, Z: 9 },
    ],
    pilotIds: ids,
    gpu: !flat,
    touch: small,
  },
)
