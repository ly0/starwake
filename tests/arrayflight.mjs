import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
import { awaitingLaunch, signalTitle } from '../web/probefeed.js'

const pending = { ready: 120, feed: { launchMs: 100000, queued: 8, out: 0 } }
assert.equal(awaitingLaunch(pending, 99999), false)
assert.equal(signalTitle(pending, 99999), '待发　00:01')
assert.equal(awaitingLaunch(pending, 100000), true)
assert.equal(signalTitle(pending, 100000), '确认发射中')
assert.equal(pending.feed.out, 0)
const active = { ...pending, feed: { out: 8, moveMs: 101500, arriveMs: 103000 } }
assert.equal(awaitingLaunch(active, 100000), false)
assert.match(signalTitle(active, 100000), /^发射中/)
assert.match(signalTitle(active, 101500), /^探针转场/)
assert.match(signalTitle(active, 103000), /^分析中/)

await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0)
    const { p, wait, set, hit, shortcut, stable, read, ct, pick } = a
    // A scan may queue a full reload first. Wait for the server to
    // confirm deployment before clicking the command for active probes.
    async function recallDeployed() {
      const f = await read(() => messages.survey.feed)
      const due = f.queued ? Math.max(0, f.launchMs - f.timeMs) : 0
      if (f.queued) {
        assert.equal(f.queued, 8)
        assert.equal(f.out, 0)
        assert.ok(Number.isFinite(due) && due <= 12000, 'unexpected reload schedule ' + due)
      }
      await wait(() => {
        const f = messages.survey?.feed
        return f?.out === 8 && !f.queued && !!document.querySelector('.probe-rail[data-probe-out="8"]')
      }, null, due + 4000)
      await hit('signal', '收回')
    }
    await shortcut('survey', 'x')
    await wait(() => messages.survey?.powered && messages.survey?.array === 8)
    await set('微调探针')
    await set('放大阵列')
    await set('俯视')
    const plot = p.locator('#ct-sky')
    await plot.scrollIntoViewIfNeeded()
    const d = await plot.boundingBox()
    const center = [d.x + d.width / 2, d.y + d.height * 0.51],
      r = Math.min(d.width, d.height) / 2.7
    async function drag(x, y, a, b, key = '', button = 'left') {
      if (key) await p.keyboard.down(key)
      await p.mouse.move(center[0] + x, center[1] + y)
      await p.mouse.down({ button })
      await p.mouse.move(center[0] + x + a, center[1] + y + b, { steps: 7 })
      await p.mouse.up({ button })
      if (key) await p.keyboard.up(key)
    }
    await drag(0.56 * r, 0, 21, -16, 'Shift')
    const x = +(await ct('receiver0').inputValue()),
      y = +(await ct('receiver1').inputValue())
    assert(
      Math.abs(x - (560 + 21000 / r)) < 18 && Math.abs(y - 16000 / r) < 18,
      'vertex ' + x + ' ' + y + ' vs ' + r,
    )
    await pick('receiverSpan', 5)
    await pick('receiverIndex', 3)
    await ct('receiver2').press('ArrowLeft')
    await ct('receiver2').blur()
    assert.equal(await ct('receiver2').inputValue(), '549')
    await drag(0, 0, -16, 9)
    await drag(-130, 19, 31, 36)
    await drag(-144, 29, 40, 30, '', 'right')
    await stable('tune')
    await hit('signal', '开始分析')
    await wait(() => messages.survey?.ready > 0)
    const scan = await read(() => messages.survey)
    assert.equal(scan.geometry.length, 8)
    assert.deepEqual(scan.geometry[0], [x, y, 0, 5])
    assert.equal(scan.geometry[3][2], 549)
    assert.notDeepEqual(scan.origin, [0, 0, 0])
    for (const width of [1040, 768, 375, 320, 1440]) {
      await p.setViewportSize({ width, height: 816 })
      await stable('tune' + width)
    }
    await wait((t) => messages.survey.time >= t && !messages.survey.ready, scan.ready, 21000)
    await hit('resetArray')
    await wait(() => document.querySelector('[data-ct=receiver0]')?.value === '560')
    await hit('presetArray', '散布')
    assert.equal(await ct('receiver0').inputValue(), '896')
    await hit('signal', '开始分析')
    await wait(() => messages.survey?.ready > 0 && !messages.survey.focused)
    const spread = await read(() => messages.survey)
    assert.equal(spread.geometry[0][0], 896)
    assert.deepEqual(spread.origin, [0, 0, 0])
    await recallDeployed()
    await wait(() => !messages.survey?.expires && !messages.survey?.geometry)
    await pick('anchorAt', 8)
    await wait(() =>
      Array.from(document.querySelectorAll('.ct-probe .btn')).some((n) =>
        n.textContent.includes('开始分析　4 AU'),
      ),
    )
    await stable('edge')
    await hit('signal', '开始分析')
    await wait(() => messages.survey?.ready > 0)
    const edge = await read(() => messages.survey)
    assert.equal(edge.radius, 4000)
    assert(Math.abs(Math.hypot(...edge.origin) / 1000 - 36.884) < 0.005)
    assert(edge.focused)
    await recallDeployed()
    await wait(() => !messages.survey?.expires)
    assert.deepEqual(errors, [])
    console.log(
      'PASS custom probe formation, rotate, pan, edit one range, move one receiver, signed geometry and recall',
    )
  },
  await chartworld('hunt'),
)
