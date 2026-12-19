// The server runs in real time. No edits to the ship, lag or phase
// after login. Record all boundary changes, including sub-tick passes.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateKey } from '../web/galaxy.js'
const compact = process.argv.includes('--small')
const reduced = process.argv.includes('--reduced')
const states = [
  { Sector: 0, Orbit: 12 },
  { Sector: 0, Orbit: 0 },
]
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(
      ...(compact ? [390, 844] : [1550, 886]),
      compact ? 1 : 0,
    )
    const label = reduced ? 'quiet' : compact ? 'moon' : 'ring'
    const watch = compact ? 18 : 12
    const to = compact ? 18 : 34
    const select = compact ? 'o18-port' : gateKey(0, 16)
    if (reduced) await p.emulateMedia({ reducedMotion: 'reduce' })
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(-500))
    })
    await p.evaluate(() => {
      const canvas = document.getElementById('world')
      window.screenPasses = []
      new MutationObserver(() =>
        window.screenPasses.push({
          time: Math.round(performance.now()),
          mark: canvas.dataset.passBody || '',
          action: messages.self.action,
        }),
      ).observe(canvas, { attributes: true, attributeFilter: ['data-pass-body'] })
    })
    await p.waitForTimeout(720)
    if (await p.locator('#overview.collapsed').count()) await click('[data-act=collapseList]')
    await click('#rows [data-hop="' + select + '"]')
    await click('#subject .dc-chip')
    await click('#drive-check [data-dc=commit]')
    await wait(() => messages.self.action === 'spool')
    await p.mouse.move(5, 5)
    await p.keyboard.press('h')
    await snapshot('pass-' + label + '-start')
    await wait(() => messages.self.action === 'cross')
    if (!reduced) {
      const key = '0/' + watch + '/in'
      await wait((k) => window.screenPasses.some((e) => e.mark === k), key)
      await snapshot('pass-' + label + '-enter')
      if (!compact) {
        await p.waitForTimeout(115)
        await snapshot('pass-' + label + '-core')
      }
    }
    await wait(
      (k) => messages.self.action === 'idle' && messages.scene.sector.orbit === k,
      to,
      27000,
    )
    await p.waitForTimeout(500)
    await snapshot('pass-' + label + '-end')
    const seq = await p.evaluate(() => window.screenPasses)
    console.log(label, seq)
    const edge = '0/' + watch + '/edge'
    assert.deepEqual(
      seq.map((q) => q.mark),
      reduced ? [] : [edge, '0/' + watch + '/in', edge, ''],
    )
    if (!reduced) assert.equal(seq[1].action, 'cross')
    assert.deepEqual(errors, [])
    console.log('PASS physical transit on a live fold, surface release and approach', label)
  },
  { states, touch: compact },
)
