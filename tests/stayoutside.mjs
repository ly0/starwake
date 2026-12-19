// Two real clients choose different berths in the same system. Cancel only
// the post-warp command, observe the residual velocity and request docking
// again. Server traffic and appearance are never mocked.
import assert from 'node:assert/strict'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

const fixture = await chartworld('citadelmenu')
const change = '#banner [data-act=stayOutside]'
const timeline = '#passage .warp-timeline'
const small = process.argv.includes('--small')

async function fly(u, kind) {
  const { p, click, wait, snapshot } = u
  const berth = kind === 'citadel'
  await wait(() => messages.self.docked && messages.brief.citadels?.some((x) => x.name === '鹭岛'))
  const id = await p.evaluate(() => messages.brief.citadels.find((x) => x.name === '鹭岛').id)
  await p.keyboard.press('d')
  await wait(() => !messages.self.docked && !!document.querySelector('#rows [data-hop^=citadel-]'))
  if (small) await click('#overview [data-act=collapseList]')
  if (berth) {
    await p.locator(`#rows [data-hop="citadel-${id}"]`).click({ button: 'right' })
    await click('#context:not([hidden]) [data-flyto=depart]')
  } else {
    await click('#tabs [data-filter=system]')
    await click('#directory-tabs [data-directory="1"]')
    await click('#rows [data-address="5"]')
    await click('#commands [data-flyto=depart]')
  }
  await wait(() => messages.self.action === 'spool')
  assert.equal(await p.locator(change).count(), 0)
  await wait(() => messages.self.action === 'cross' && messages.self.inbound?.dock)
  const start = await p.evaluate(() => messages.self.inbound)
  assert.equal(start.kind, kind)
  assert.ok(start.order > 0 && Number.isSafeInteger(start.order))
  await p.locator(change).waitFor({ state: 'visible' })
  assert.equal(await p.locator('#speed-unit').innerText(), '秒后退出')
  if (berth) {
    assert.equal(await p.locator('#passage .flight-end').innerText(), '鹭岛')
    assert.match(await p.locator('#near-route').getAttribute('aria-label'), /鹭岛/)
  }
  const check = async (stage) => {
    const metrics = await p.evaluate(() => {
      const list = [
        '#banner',
        '#passage .approach-points',
        '#passage .warp-timeline',
        '#passage .warp-notes',
        '#speed-unit',
      ]
      return list.flatMap((q) => {
        const el = document.querySelector(q),
          box = el.getBoundingClientRect()
        return el.scrollWidth - el.clientWidth > 2 || box.x < 0 || box.right > innerWidth + 1
          ? [[q, el.scrollWidth, el.clientWidth, box.x, box.right]]
          : []
      })
    })
    assert.deepEqual(metrics, [])
    await snapshot(kind + '-' + stage)
  }
  await check('enroute')
  await p.locator(change).focus()
  await p.waitForTimeout(750)
  assert.equal(await p.evaluate(() => document.activeElement?.dataset.act), 'stayOutside')
  await wait(
    () => document.querySelector('.warp-timeline')?.dataset.step === 'fall',
    null,
    start.ticks * 200,
  )
  const action = !berth ? /退出后接近泊位/ : start.edgeOutside ? /距停靠圈不足 1 m/ : start.gap <= 1000 ? /圈内可直接入港/ : /退出后接近约/
  assert.match(await p.locator(timeline).innerText(), action)
  const before = await p.evaluate(() => messages.self.phase)
  if (small) await p.keyboard.press(berth ? 'Enter' : 'Space')
  else {
    await p.locator(change).hover()
    await p.mouse.down()
    await p.waitForTimeout(650)
    await p.mouse.up()
  }
  await wait(
    () =>
      messages.self.inbound?.dock === false && !document.querySelector('#banner [data-act=stayOutside]'),
  )
  const actual = await p.evaluate(() => messages.self)
  const expected = { ...start, dock: false }
  delete expected.order
  assert.deepEqual(actual.inbound, expected)
  assert.ok(actual.phase >= before)
  assert.match(await p.locator(timeline).innerText(), /退出后留在站外/)
  assert.match(await p.locator('#banner').innerText(), /仅折航/)
  await check('outside')
  await wait(() => messages.self.action !== 'cross', null, start.ticks * 200 + 4000)
  const arrive = await p.evaluate(() => messages.self)
  assert.equal(arrive.action, 'idle')
  assert.ok(arrive.speed > 0 && arrive.speed <= start.exit)
  assert.equal(await p.locator(change).count(), 0)
  assert.equal(await p.locator('#speed-unit').innerText(), 'm/s')
  await p.waitForTimeout(1500)
  const later = await p.evaluate(() => messages.self)
  assert.ok(!later.docked && later.action === 'idle' && later.speed < arrive.speed)
  await snapshot(kind + '-glide')
  // Capture this pilot's next receipt as it arrives. The wire field is
  // transient and may expire while Chrome transitions to the hangar.
  await p.evaluate(() => {
    const id = messages.self.id
    window.testOnSnapshot = (message) => {
      const ship = message.owner || message
      if (ship.id === id && ship.docked && ship.dockEntry) window.berthReceipt = ship.dockEntry
    }
  })
  await p.keyboard.press('d')
  await wait(() => messages.self.action === 'dock' || messages.self.docked)
  await wait(() => messages.self.docked, null, 55000)
  const end = await p.evaluate(() => [messages.self.citadel || 0, messages.scene.sector.orbit])
  assert.equal(end[0], berth ? id : 0)
  const q = await p.evaluate(() => window.berthReceipt)
  assert(q && !q.automatic && !!q.citadel === berth && q.ticks >= 1)
  assert.equal(await p.locator('#services .dock-memo').count(), 1)
  if (!berth) assert.equal(end[1], 5)
  console.log('PASS', kind, 'exit', start.exit, 'coast', arrive.speed, later.speed, 'confirmed berth', end)
}
await game(
  async (pilot, errors) => {
    const size = small ? [390, 844] : [1430, 900]
    const pilots = await Promise.all([pilot(...size, 0), pilot(...size, 1)])
    await Promise.all([fly(pilots[0], 'citadel'), fly(pilots[1], 'station')])
    assert.deepEqual(errors, [])
  },
  { ...fixture, gpu: !small },
)
