import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
// Pass an archived, pre-formation server executable to also test an
// in-place client upgrade. Each run still has a private temp directory.
const old = process.argv.includes('--legacy')
const earlier = process.argv.includes('--pre-rescue')
const previous = process.argv.includes('--pre-berths')
const preWatch = process.argv.includes('--pre-watch')
const flag = ['--legacy', '--pre-berths', '--pre-rescue', '--pre-watch'].find((option) =>
  process.argv.includes(option),
)
const serverBinary = flag ? resolve(process.argv[process.argv.indexOf(flag) + 1]) : undefined
await game(
  async (pilot, errors) => {
    const u = await pilot()
    const p = u.p
    const visible = (q) => p.locator(q).first().isVisible()
    await p.waitForTimeout(440)
    assert.equal(await p.evaluate(() => window.testGateCenter), !old)
    assert.equal(await visible('#call-launch'), !old)
    assert.equal(await visible('#call-rescue'), !serverBinary || preWatch)
    if (old || previous || earlier) {
      await p.keyboard.press('Alt+k')
      assert(!(await visible('#rescue')))
    }
    await p.keyboard.press('Alt+p')
    await p.waitForTimeout(220)
    assert.equal(await visible('#launch-window'), !old)
    if (!old) await p.keyboard.press('Escape')
    await p.keyboard.press('f')
    await p.fill('#fleetName', '第一港')
    await p.locator('#fleetName').press('Enter')
    await u.wait(() => messages.fleet?.members.length === 1)
    await p.waitForTimeout(380)
    assert.equal(await visible('.paneTabs [data-tab=wing]'), !old)
    assert.equal(await visible('#content [data-tab=wing]'), !old)
    assert.ok(await visible('.paneTabs [data-tab=meeting]'))
    await u.snapshot('portversion-' + (old ? 'old' : 'new'))
    if (!old) {
      await u.tab('wing')
      await p.locator('.wing-port').first().waitFor({ state: 'visible' })
    }
    await u.tab('meeting')
    await u.wait(() => document.querySelector('#dialog').dataset.tab === 'meeting')
    await u.close()
    await u.open('scan')
    await u.tab('signals')
    await p.locator('.fieldguide .shelf-item').first().waitFor({ state: 'visible' })
    const library = p.locator('.fieldguide .shelf-item')
    const roster = ['门阙', '鹭巡', '泊潮', '赤刃', '裂颌', '离弦', '覆日', '琥珀灯', '礁鲸']
    if (!old) roster.push('雁灯')
    if (!serverBinary || preWatch) roster.push('鲸灯')
    if (!serverBinary) roster.push('白汀', '折羽', '长衡')
    roster.push('匿针', '砾甲', '弦桥', '重纺')
    assert.equal(await library.count(), roster.length)
    assert.deepEqual((await library.locator('.identity b').allTextContents()).sort(), roster.sort())
    await u.close()
    await u.open('map')
    const query = p.locator('.route-find input')
    await query.fill('朝雾洲 邻港')
    assert.equal(await p.locator('.route-results [data-route-id="256"]').count(), old || previous ? 0 : 1)
    await query.fill('药师 邻港')
    await query.press('Enter')
    await u.wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('母体遮挡视线'))
    await u.close()
    await p.keyboard.press('Shift+h')
    await u.wait(() => document.querySelector('#flightStrip [data-label=main]').textContent === '11.55 AU')
    assert.deepEqual(errors, [])
    console.log('PASS', flag || 'current', 'port, control visibility, fleet, meeting, station / gate range')
  },
  { serverBinary },
)
