import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
const shot = async (a, label, pause = 200) => {
  await a.p.mouse.move(2, 4)
  await a.p.waitForTimeout(pause)
  await a.snapshot(label)
}
const fire = async (a, mode) => a.click('[data-bp="' + mode + '"]')
const board = async (a) => {
  await a.click('#services [data-act="gunPost"]')
  await a.wait(
    () =>
      messages.self?.defenseDeck?.session &&
      document.querySelector('.bp-bay [data-item], .arc-face, .phase-console, .rip-card') &&
      document.querySelector('#world').dataset.watchPost,
  )
}
const report = async (u) =>
  u.read(() => ({
    dialog: document.querySelector('#dialog[open]')?.innerText.slice(-400),
    screen: document.querySelector('#gunpost')?.innerText.slice(0, 960),
    seat: messages.self.defenseDeck,
    notice: messages.notice,
    current: messages.scene?.hazards,
    canvas: document.querySelector('#world')?.dataset,
    name: messages.scene?.entities?.map((e) => [e.name, e.kind, e.rimM]).slice(-9),
  }))
async function scenario(name, run) {
  if (process.env.SW_WALL_CASE && process.env.SW_WALL_CASE !== name) return
  const data = await chartworld(name)
  await game(
    async (pilot, errors) => {
      const [a, b] = await Promise.all([charter(pilot, 0, 1600, 1000), charter(pilot, 1, 1366, 900)])
      for (const u of [a, b])
        u.p.on('console', (msg) => {
          if (/THREE.WebGLProgram|VALIDATE_STATUS|shader error/i.test(msg.text()))
            errors.push(msg.text().slice(-720))
        })
      try {
        await run(a, b, data)
        assert.deepEqual(errors, [])
        console.log('PASS', name)
      } catch (e) {
        for (const [i, u] of [a, b].entries()) {
          await u.snapshot('issue-' + name + i)
          console.error(i, JSON.stringify(await report(u)), errors.slice(-2))
        }
        throw e
      }
    },
    { ...data, serverBinary: process.env.SW_SYSTEM_SERVER, pilotNames: ['北屿', '聆潮'] },
  )
}
const release = async (a) => {
  await fire(a, 'release')
  await a.wait(() => !messages.self.defenseDeck?.session && document.querySelector('#gunpost').hidden)
}
async function fit(a, label) {
  const overflow = await a.read(() =>
    [
      ...document.querySelectorAll(
        '#gunpost .bp-bank,#gunpost .bp-rate,#gunpost .bp-left,#gunpost .bp-top,#gunpost .bp-right,#gunpost .bp-buttons,#gunpost .bp-bottom,#gunpost .bp-fire,#gunpost .bp-list,#gunpost h3,#gunpost .bp-facts,#gunpost .bp-bay,#gunpost .bp-clip',
      ),
    ]
      .filter((n) => n.offsetWidth && n.scrollWidth > n.clientWidth + 2)
      .map((n) => [n.className, n.scrollWidth, n.clientWidth]),
  )
  assert.deepEqual(overflow, [], label)
}

export { board, scenario, shot, fire, release, fit }
