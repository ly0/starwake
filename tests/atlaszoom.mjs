import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const flat = process.argv.includes('--flat')
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1824, 1072, 0)
    p.on('pageerror', (e) => console.log(e.stack))
    const sky = p.locator('.route-sky')
    const display = async (tag, stage, way = 34, id = 0) => {
      await wait(
        ([stage, way, id]) => {
          const s = document.querySelector('.route-sky')?.dataset
          return (
            s?.atlasSpan &&
            s.atlasPhase === stage &&
            s.atlasWay === String(way) &&
            s.atlasId === String(id)
          )
        },
        [stage, way, id],
        5100,
      )
      await p.mouse.move(31, 45)
      await p.waitForTimeout(280)
      const d = await sky.evaluate((n) => ({
        ...n.dataset,
        current: n.querySelector('.solar-name').innerText,
        meter: n.querySelector('.galactic-scale').innerText,
      }))
      console.log(
        tag,
        stage,
        way,
        +d.atlasSpan,
        d.atlasModel,
        d.atlasDisc,
        d.meter,
        d.current.replaceAll('\n', ' '),
      )
      assert.ok(Number.isFinite(+d.atlasSpan) && +d.atlasSpan > 0)
      await snapshot((flat ? 'basic-' : '') + 'dive-' + tag)
      return d
    }
    const scope = (name) => click('#planner [data-nav=scope][data-id="' + name + '"]')
    const tool = (name) => click('.atlas-navigation [data-solar="' + name + '"]')
    const site = async (i) => {
      await tool('list')
      await click('[data-solar-choose="' + i + '"]')
    }
    await p.keyboard.press('m')
    await wait(() => document.querySelector('.chart-address')?.innerText.includes('448 星座'))
    await scope('group')
    await p.waitForTimeout(610)
    await scope('detail')
    const first = await display('system', 'disc')
    assert.match(first.current, /11\.55 AU/)
    await tool('pair')
    await display('distance', 'chord')
    const readings = sky.locator('.atlas-range')
    assert.match(await readings.innerText(), /11\.55 AU/)
    await tool('side')
    await display('side', 'chord')
    assert.match(await readings.innerText(), /投影 11\.55 AU/)
    await click('.route-sky [data-nav=orient]')
    await tool('1')
    await display('family', 'family')
    await tool('in')
    await display('orbit', 'local')
    await tool('in')
    await display('site', 'site')
    await tool('in')
    const m = await display('model', 'model')
    assert.equal(m.atlasModel, flat ? 'plate' : 'mesh')
    await click('.route-sky [data-nav=orient]')
    await display('tilt', 'model')
    await tool('0')
    await display('disc', 'disc')
    await tool('list')
    await snapshot('dive-list')
    await click('[data-solar-choose="18"]')
    await display('moon', 'disc', 18)
    await tool('pair')
    await display('moon-pair', 'chord', 18)
    assert.match(await readings.innerText(), /179,311 km/)
    await tool('2')
    await display('moon-local', 'local', 18)
    await tool('4')
    await display('moon-model', 'model', 18)
    await site(0)
    await display('home-model', 'model', 0)
    await tool('0')
    await display('home', 'disc', 0)
    await tool('up')
    await wait(() => !document.querySelector('.route-sky.atlas-depth'))
    await p.waitForTimeout(600)
    await snapshot('dive-group')
    assert.deepEqual(errors, [])
    console.log('PASS continuous star, family, high orbit and installation')
  },
  { states: [{ Sector: 0, Orbit: 0, Docked: true }], gpu: !flat },
)
