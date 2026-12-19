import { game } from './harness.mjs'
import { bench } from './pressdesk.mjs'
import assert from 'node:assert/strict'
import { starter, pack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const gpu = !process.argv.includes('--flat'),
  touch = process.argv.includes('--touch')
const f = starter({ catalog })
const original = pack(f)
const states = [
  {
    Credits: 67500,
    Docked: true,
    Career: {
      ranks: catalog.skills.map((_, i) => (i === 13 || i === 3 ? 2 : 0)),
      equipment: { order: 1, ships: [original] },
    },
  },
]
await game(
  async (pilot) => {
    const p1 = await pilot(...(touch ? [373, 812] : [1524, 920]), 0)
    const { p, wait, snapshot } = p1
    const { act, select, open } = bench(p1, touch)
    const check = async (slot) => {
      await p.locator('.pb-fitcheck[data-seat="' + slot + '"]').waitFor()
      const area = p.locator('.pb-fitcheck')
      const text = await area.innerText()
      for (const key of ['CPU 余量', '栅格余量', '静态质量', '推进质量', '对齐时间'])
        assert.ok(text.includes(key))
      return text
    }
    await open()
    await act('checkfit')
    assert.match(await check(8), /1,700 t/)
    await act('variant', 80)
    assert.match(await check(8), /喷注调校 IV/)
    await act('seat', 9)
    await act('variant', 81)
    assert.ok(!(await check(9)).includes('喷注调校 IV'))
    await snapshot('press-fit')
    await select(83)
    await act('seat', 17)
    assert.match(await check(17), /1,560 t/)
    await act('variant', 86)
    assert.match(await check(17), /1,595 t/)
    await act('variant', 87)
    const verdict = await check(17)
    assert.match(verdict, /1,515 t/)
    assert.match(verdict, /符合装舰/)
    await snapshot('press-mass')
    await act('trial')
    await p.locator('.outfit.simulation').waitFor()
    f.slots[17] = 87
    assert.equal(await p.locator('.outfit').getAttribute('data-code'), pack(f))
    assert.deepEqual(
      await p.evaluate(() => [messages.brief.career.equipment.ships[0], messages.self.credits]),
      [original, 67500],
    )
    await p1.close()
    await open()
    await select(47)
    await act('checkfit')
    assert.match(await check(24), /校准余量/)
    console.log(
      'PASS read-only ship preview, slot persistence across variants, rank II and IV, 1,515/1,560/1,595 t, calibration and matching simulator draft',
    )
  },
  { gpu, touch, states },
)
