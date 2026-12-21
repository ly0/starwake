import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const sizes = [
  [1920, 1080],
  [2560, 1080],
  [1440, 900],
  [1280, 720],
  [1024, 600],
  [920, 540],
  [900, 480],
  [880, 462],
  [844, 390],
  [820, 520],
  [768, 1024],
  [736, 414],
  [680, 336],
  [660, 480],
  [650, 500],
  [620, 460],
  [612, 380],
  [568, 320],
  [540, 324],
  [512, 820],
  [450, 840],
  [410, 748],
  [390, 844],
  [360, 640],
  [320, 568],
  [320, 460],
  [320, 420],
  [520, 360],
  [1024, 536],
  [2560, 1440],
]
const note = '岚港电子测绘队'
await game(
  async (pilot, errors, companion) => {
    const { p, wait, tab, click, snapshot } = await pilot(1440, 900, 0)
    const mate = await companion(1)
    await p.keyboard.press('f')
    await p.fill('#fleetName', note)
    await p.locator('#fleetName').press('Enter')
    await wait(() => messages.fleet?.code)
    await tab('wing')
    mate.send('fleet', { text: note })
    await wait(() => messages.fleet.members.length === 2)
    const problems = []
    async function measure(stage) {
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(78)
        const data = await p.evaluate(() => {
          const el = (x) => document.querySelector(x)
          const rect = (x) => el(x)?.getBoundingClientRect()
          const footer = rect('.wing-foot'),
            area = rect('#content'),
            core = rect('.wing-floor')
          const clipped = [
            ...el('#content').querySelectorAll(
              '.wing-room,.wing-foot,.wing-track,.wing-tabs,.wing-name,.wing-member,.wing-ports,.wing-port,.wing-note,.wing-site,.wing-measures,.wing-status,.wing-choice,.wing-cover,.wing-people,button',
            ),
          ]
            .filter((e) => e.scrollWidth > e.clientWidth + 3)
            .map((e) => e.className)
          const below = Math.round(footer.bottom - area.bottom)
          const buttons = [...el('.wing-foot').querySelectorAll('button')].map((e) => {
            const r = e.getBoundingClientRect()
            return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          })
          return { clipped, below, buttons, ht: Math.round(core.height) }
        })
        const problem = data.clipped.length || data.below > 1 || !data.buttons.every(Boolean) || data.ht < 67
        if (problem) problems.push([stage, width, height, data])
        if (problem || [320, 390, 568, 844, 1024, 1920].includes(width))
          await snapshot('wingfit-' + stage + '-' + width + '-' + height)
        assert.deepEqual(errors, [])
      }
    }
    const undock = p.locator('[data-do=wingUndock]')
    await wait(() => messages.self.change?.left && document.querySelector('[data-do=wingUndock]')?.disabled)
    assert.match(await undock.getAttribute('title'), /加入舰队/)
    await undock.click({ timeout: 17500 })
    await wait(() => !messages.self.docked)
    await p.locator('.wing-port').filter({ hasText: '长夜之冠' }).first().click()
    await measure('planning')
    await click('[data-mode=offer]')
    await wait(() => messages.fleet.wing)
    const ref = await p.evaluate(() => messages.fleet.wing.ref)
    mate.send('wing', { origin: 1, mode: 'join', note, ref, value: 35 })
    await wait(() => messages.fleet.wing?.members.length === 2)
    await measure('ready')
    await click('[data-mode=leave]')
    await wait(() => !messages.fleet.wing)
    await p.locator('.wing-tabs button').nth(1).click()
    await p.locator('.wing-port').filter({ hasText: '月面精炼所' }).first().click()
    await click('[data-mode=offer]')
    await wait(() => messages.fleet.wing?.to === 18)
    await p.setViewportSize({ width: 390, height: 844 })
    await measure('moon')
    if (problems.length) console.log(JSON.stringify(problems))
    assert.equal(problems.length, 0)
    console.log('PASS', sizes.length * 3, 'departure layouts, gate, moon and busy port')
  },
  { gpu: false, states: [{ Docked: true }, { X: -6, Y: 4 }] },
)
