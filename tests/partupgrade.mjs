// The released 0.138 server really purchases two units. Re-open its signed
// checkpoint before buying a third on the inventory-based server.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { starter, pack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const previous = process.env.SW_BEFORE_PARTS
const standard = pack(starter({ catalog }))
const setup = starter({ catalog })
setup.slots[16] = setup.slots[17] = 17
const two = pack(setup)
setup.slots[18] = 17
const three = pack(setup)
const oldCopies = Array(77).fill(0)
oldCopies[17] = 1
const legacy = { devices: 1 << 17, equipment: { order: 2, ships: [two], copies: oldCopies } }
const states = [
  {
    Docked: true,
    Credits: previous ? 28500 : 21300,
    Career: previous ? { equipment: { ships: [standard], order: 1 } } : legacy,
  },
]
const mount = async ({ click, p, wait }, code, price) => {
  const act = (k) => click(`.outfit [data-do=ft${k}]:visible`)
  await act('Share')
  await p.locator('#ftPaste').fill(code)
  await act('Import')
  assert.equal(await p.locator('.ft-total b').innerText(), price)
  await act('Apply')
  await click('#checkAction [data-do=yes]')
  await wait((key) => messages.brief.career.equipment.ships[0] === key, code)
}
await game(
  async (pilot, errors, _, upgrade) => {
    if (previous) {
      const old = await pilot(1456, 926, 0)
      await old.p.keyboard.press('Alt+f')
      await mount(old, two, '7,200 CR')
      await old.snapshot('old')
      await old.p.close()
      const [archive] = await upgrade()
      assert.equal(archive.Credits, 21300)
      assert.equal(archive.Career.devices, 1 << 17)
      assert.equal(archive.Career.equipment.copies[17], 1)
      assert.equal(archive.Career.equipment.ships[0], two)
    }
    const a = await pilot(1456, 926, 0)
    const { p, wait, close, click, snapshot } = a
    const check = () =>
      p.evaluate(() => {
        const c = messages.brief.career,
          e = c.equipment
        return [
          messages.self.credits,
          c.devices,
          e.copies?.[17],
          e.ships[0],
          e.paid?.[0] || 0,
          messages.brief.parts?.[17] || 0,
        ]
      })
    assert.deepEqual(await check(), [21300, 1 << 17, 1, two, 0, 0])
    await p.keyboard.press('Alt+f')
    await mount(a, three, '3,600 CR')
    await wait(() => messages.self.credits === 17700)
    assert.deepEqual(await check(), [17700, 1 << 17, 1, three, 1 << 18, 0])
    await snapshot('third')
    await mount(a, standard, '0 CR')
    assert.deepEqual(await check(), [17700, 1 << 17, 1, standard, 0, 1])
    await close()
    await p.keyboard.press('b')
    await a.tab('parts')
    await click('.pm-part[data-id="17"]')
    await wait(() => messages.parts?.item === 17 && messages.parts.stock[17] === 1)
    const sell = '.pm-terminal [data-mode=sell]'
    await p.fill('#pm-count', '2')
    assert(await p.locator(sell).isDisabled())
    await p.fill('#pm-count', '1')
    await click(sell)
    await click('#checkAction [data-do=yes]')
    await wait(() => messages.self.credits === 19320 && !messages.brief.parts?.[17])
    await p.reload()
    await wait(() => messages.self?.docked && messages.brief?.career?.equipment)
    await p.keyboard.press('Alt+f')
    await mount(a, two, '0 CR')
    assert.deepEqual(await check(), [19320, 1 << 17, 1, two, 0, 0])
    await snapshot('legacy')
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      previous ? 'signed previous server' : 'legacy checkpoint',
      'perpetual rights, second copy, third physical, one resale only and reinstall after reload',
    )
  },
  { states, serverBinary: previous ? resolve(previous) : undefined, gpu: false },
)
