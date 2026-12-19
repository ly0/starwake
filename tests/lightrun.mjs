// Exercise the real station volume. No time scaling, simulated scene
// packets, client position changes or course/score overrides.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const flat = process.argv.includes('--flat'),
  touch = process.argv.includes('--touch')
const course = flat ? 1 : touch ? 2 : 0
const cut = [30, 56, 48][course],
  tag = ['light-track', 'light-harbour', 'light-surge'][course]
await game(
  async (pilot, errors, companion) => {
    const { p, wait, click, snapshot } = await pilot(touch ? 390 : 1536, touch ? 844 : 920, 0)
    const peer = await companion(1)
    const op = (name) => (touch ? p.tap('[data-lamp="' + name + '"]') : click('[data-lamp="' + name + '"]'))
    const key = (k) => p.keyboard.press(k)
    const at = (n) => wait((v) => messages.self.lightRun?.steps >= v, n)
    const read = () => p.evaluate(() => messages.self)
    const desk = p.locator('#light-desk')
    if (flat) await key('Alt+u')
    else if (touch) {
      await p.tap('#drive-tab')
      await p.tap('[data-lights]')
    } else {
      await key('Alt+a')
      await click('[data-lights]')
    }
    await op('course' + course)
    const start = await read()
    assert.ok(!start.speed && !start.docked)
    const before = await p.evaluate(() => [messages.self.credits, messages.self.energy])
    assert.equal(before[0], 28500)
    if (course === 2) assert.match(await desk.innerText(), /消耗 30 能量/)
    await snapshot(tag + '-brief')
    await op('go')
    await at(3)
    const early = await read()
    const r = early.lightRun
    assert.equal(r.stage, 'power')
    assert.equal(r.index, course)
    assert.equal(early.action, 'cruise')
    assert.ok(early.speed > 0 && early.speed < 1500)
    assert.equal(r.cost, course === 2 ? 30 : 0)
    if (course === 2) {
      assert.ok(early.energy < before[1] - 10)
      assert.equal(early.boostTicks + r.steps, 30)
    }
    const k = await p.evaluate(() => document.body.classList.contains('tactical'))
    assert.equal(k, flat)
    assert.equal(await p.locator('.lc-camera').isVisible(), !flat)
    if (touch) {
      await p.touchscreen.tap(188, 402)
      await op('lens-flank')
      await op('quiet')
      assert.ok((await desk.getAttribute('class')).includes('lc-quiet'))
      await op('quiet')
    } else {
      await p.mouse.dblclick(947, 382)
      for (const combo of ['w', 'q', 's', 'e', 'Control+k', 'Meta+k', 'Alt+a', 'Tab', 'Shift+Tab'])
        await key(combo)
      assert.deepEqual(
        await p.evaluate(() => [
          !!document.activeElement.closest('#light-desk'),
          !!document.querySelector('dialog:modal'),
        ]),
        [true, false],
      )
      if (!flat) {
        await key('h')
        await key('Escape')
        assert.ok(await desk.isVisible())
        await op('lens-track')
      }
    }
    await at(12)
    await snapshot(tag + '-run')
    const middle = await read()
    assert.equal(middle.action, 'cruise')
    assert.ok(middle.speed > early.speed)
    assert.deepEqual(middle.lightRun.axis, r.axis)
    assert.equal(peer.self.lightRun, undefined)
    assert.equal(peer.brief?.career?.lightsBook, undefined)
    if (course === 1) {
      await at(22)
      await op('trim45')
      await wait(() => messages.self.helm?.percent === 45)
      await at(39)
      assert.ok((await read()).speed < middle.speed)
    }
    if (course === 2) {
      await at(31)
      const off = await read()
      assert.ok(!off.boostTicks && off.speed > 1800)
      await op('lens-track')
    }
    await at(cut)
    if (course === 0) await key('Control+Space')
    else await op('cut')
    await wait(() => messages.self.lightRun?.stage === 'glide')
    const idle = await read()
    assert.equal(idle.action, 'idle')
    assert.ok(idle.speed > 0 && idle.speed < idle.lightRun.cutSpeed)
    assert.ok(await p.locator('[data-lamp=trim45]').isDisabled())
    await snapshot(tag + '-coast')
    await at(cut + 12)
    const tail = await read()
    assert.ok(tail.speed < idle.speed && tail.speed > 0)
    assert.ok(tail.lightRun.at > idle.lightRun.at)
    await wait(() => messages.self.lightRun?.stage === 'finish', null, 25000)
    const final = await read(),
      a = final.lightRun
    assert.equal(final.speed, 0)
    assert.equal(a.index, course)
    assert.equal(a.start, r.start)
    assert.ok(a.medal >= 1 && a.better && a.reward > 0, JSON.stringify(a))
    assert.ok(Math.abs(a.at - 1000 * a.target) <= 1100000)
    assert.equal(final.credits, before[0] + a.reward)
    for (const [i, gate] of a.gates.entries()) {
      if (!gate.mark) continue
      const v = a.through[i]
      assert.ok(v >= gate.min && (!gate.max || v <= gate.max))
    }
    await wait((i) => messages.brief?.career?.lightsBook?.[i]?.steps > 0, course)
    await snapshot(tag + '-result')
    await op('trace')
    const text = (key) => p.locator('[data-dial="' + key + '"]').innerText()
    assert.equal(await text('state'), '实际断推')
    assert.equal(await text('at'), (a.cut / 5).toFixed(1) + ' s')
    assert.ok((await text('offset')).includes(Math.abs(a.at / 1000 - a.target).toFixed(2)))
    await snapshot(tag + '-graph')
    await op('trace-before')
    assert.equal(await text('at'), ((a.cut - 5) / 5).toFixed(1) + ' s')
    assert.match(await text('mode'), /预计停点/)
    const offset = parseFloat((await text('offset')).replace('−', '-'))
    const drift = course === 1 ? 810 : 1800
    assert.ok(Math.abs(offset - (a.at / 1000 - a.target - drift)) < 0.28, [offset, drift, a.at, a.target])
    await snapshot(tag + '-early')
    await op('trace-near')
    const bb = await p.locator('.lc-log canvas').boundingBox()
    if (touch) await p.touchscreen.tap(bb.x + bb.width * 0.28, bb.y + bb.height * 0.35)
    else await p.mouse.click(bb.x + bb.width * 0.28, bb.y + bb.height * 0.35)
    assert.ok(Math.abs(parseFloat(await text('at')) - a.steps * 0.2 * 0.28) < 0.88)
    await key('Home')
    assert.equal(await text('at'), '0.0 s')
    await key('ArrowRight')
    assert.equal(await text('at'), '0.2 s')
    await key('End')
    assert.equal(await text('speed'), '0 m/s')
    if (touch) await op('return')
    else await key('Escape')
    assert.ok(await p.locator('.lc-debrief').isVisible())
    await op('back')
    assert.match(await p.locator('.lc-record').innerText(), /最佳/)
    await op('exit')
    await wait(() => !messages.self.lightRun)
    assert.ok(await desk.isHidden())
    const book = await p.evaluate(() => messages.brief.career.lightsBook)
    assert.equal(book[course].mm, a.at - 1000 * a.target)
    assert.ok(!peer.self.lightRun)
    await p.close()
    const other = await pilot(1260, 778, 0)
    await other.wait(() => messages.brief.career.lightsBook)
    assert.deepEqual(await other.p.evaluate(() => messages.brief.career.lightsBook), book)
    assert.deepEqual(await other.p.evaluate(() => [messages.self.credits, !!messages.self.lightRun]), [
      final.credits,
      false,
    ])
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      tag,
      JSON.stringify({
        target: a.target,
        cost: a.cost,
        at: a.at,
        cut: a.cut,
        steps: a.steps,
        through: a.through,
        reward: a.reward,
        medal: a.medal,
        mm: book[course].mm,
      }),
    )
  },
  { gpu: !flat, touch, states: [{}, { Docked: false }] },
)
