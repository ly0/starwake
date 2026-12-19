import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const cases = [
  [403, 19, 33, 12],
  [841, 13, 0, 17],
  [1974, 16, 0, 16],
  [457, 9, 0, 39],
  [1571, 12, 18, 18],
]
const pilotIds = [
  'u00000000000005e4',
  'u00000000000006f9',
  'u0000000000000a6f',
  'u00000000000010c5',
  'u00000000000013ec',
]
const states = cases.map(([Sector]) => ({ Sector }))
if (!process.env.SW_OUTLINE)
  await game(
    async (pilot) => {
      for (const [index, [id, way, mark, km]] of cases.entries()) {
        const { p, click, wait, snapshot } = await pilot(1840, 1030, index)
        const key = (k) => p.keyboard.press(k)
        await p.locator('#rows [data-hop="o' + way + '-port"]').click({ button: 'right' })
        await click('#context [data-flyto=landing]')
        const plan = p.locator('#approach-plan')
        const pane = plan.locator('.fp-prediction')
        const note = async (name, delay = 430) => {
          await p.mouse.move(1, 1)
          await p.waitForTimeout(delay)
          const record = await pane.evaluate((el) => ({
            ...el.dataset,
            art: el.querySelector('.fp-screen').dataset.rendered,
            description: el.querySelector('.fp-contrast').innerText,
          }))
          console.log(
            id,
            name,
            record.km,
            record.mode,
            record.code,
            record.body,
            record.art,
            record.description.replaceAll('\n', ' '),
          )
          await snapshot('outlook-' + id + '-' + name)
          const wider = await plan.evaluate((el) =>
            [
              el,
              ...el.querySelectorAll(
                '.fp-exposure,.fp-bars,.fp-windows,.fp-screen,.fp-aim,.fp-contrast,.fp-heading,.fp-prediction',
              ),
            ]
              .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1)
              .map((e) => [e.className, e.scrollWidth, e.clientWidth]),
          )
          assert.deepEqual(wider, [])
          return record
        }
        const choose = async (n) => {
          if ((await pane.getAttribute('data-target')) !== 'w' + mark)
            await pane.locator('select').selectOption('w' + mark)
          await click('.fp-bars [data-stop="' + n + '"]')
          await wait((v) => document.querySelector('.fp-prediction').dataset.km === v, String(n))
        }
        const zoom = () => click('[data-sky-mode=detail]')
        await choose(km)
        const shot = await note('shadow', 1340)
        assert.equal(shot.code, 'hidden')
        if (id === 403) {
          assert.equal(shot.mode, 'rim')
          assert.equal(shot.target, 'w33')
          assert(Math.abs(+shot.clearance + 0.10290875) < 0.00001)
          await click('[data-fp-origin]')
          assert.equal((await note('anchor')).code, 'clear')
          assert.equal(await plan.getAttribute('data-range'), '12')
          await click('[data-fp-origin]')
          await click('[data-fp-clear]')
          const clear = await note('clear')
          assert.equal(clear.km, '11')
          assert.equal(clear.code, 'clear')
          assert(Math.abs(+clear.clearance - 0.24151586) < 0.00001)
          await zoom()
          await wait(() => document.querySelector('.fp-screen').dataset.rendered === 'model')
          await note('model', 880)
          await choose(40)
          assert.equal((await note('deep')).mode, 'rim')
          await click('[data-sky-mode=sky]')
          await note('wide')
          await click('[data-fp-toggle]')
          assert(await pane.isHidden())
          assert.deepEqual(
            await p.evaluate(() => [
              messages.scene.sector.id,
              messages.scene.sector.orbit || 0,
              messages.self.action,
            ]),
            [403, 0, 'idle'],
          )
          for (const [width, height] of [
            [1036, 542],
            [983, 516],
            [756, 790],
            [431, 780],
            [368, 701],
            [320, 581],
          ]) {
            await p.setViewportSize({ width, height })
            await p.waitForTimeout(320)
            if (!(await pane.isVisible())) await click('[data-fp-toggle]')
            await choose(12)
            await click('[data-sky-mode=rim]')
            await note(width)
            await click('[data-fp-clear]')
            assert.equal(await plan.getAttribute('data-range'), '11')
          }
        } else if (id === 1974 || id === 841) {
          assert.equal(shot.body, 'partial')
          await zoom()
          const result = await note('sliver', 1620)
          assert.equal(result.art, 'model')
          if (process.env.SW_TEST_ARTIFACTS)
            await plan
              .locator('.fp-screen')
              .screenshot({ path: process.env.SW_TEST_ARTIFACTS + '/outlook-' + id + '-zoom.jpg' })
        } else if (id === 457) {
          assert.equal(shot.body, 'hidden')
          assert(await pane.locator('[data-sky-mode=detail]').isDisabled())
        } else {
          await click('[data-fp-clear]')
          assert.equal((await note('opposite')).km, '19')
        }
        await key('Escape')
        await plan.waitFor({ state: 'hidden' })
        assert.equal(await p.evaluate(() => messages.self.action), 'idle')
        await p.close()
      }
      console.log(
        'PASS matching foreground, two opposed lanes, anchor view, clear stop shortcut, structure visibility and narrow layout',
      )
    },
    { states, pilotIds },
  )

// WebGL may be unavailable when a pilot only has software rendering.
// In this case the paths, measured text and flight controls still work.
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1190, 800, 0)
    await p.locator('#rows [data-hop=o19-port]').click({ button: 'right' })
    await click('#context [data-flyto=landing]')
    await wait(() => document.querySelector('.fp-screen em')?.innerText === '轮廓预览')
    const pane = p.locator('.fp-prediction')
    const kinds = await pane
      .locator('select')
      .evaluate((select) =>
        Array.from(select.querySelectorAll('optgroup')).map((g) => [
          g.label,
          g.querySelector('option').value,
        ]),
      )
    const expected = new Set(['星门', '空间站', '行星', '卫星', '邻星', '本地主星'])
    for (const [label, value] of kinds) {
      expected.delete(label)
      await pane.locator('select').selectOption(value)
      await click('[data-sky-mode=sky]')
      assert.equal(await pane.getAttribute('data-target'), value)
      await p.waitForTimeout(130)
      assert(+(await pane.getAttribute('data-distance')) > 0)
      if (await pane.locator('[data-sky-mode=detail]').isEnabled()) {
        await click('[data-sky-mode=detail]')
        await p.waitForTimeout(150)
      }
    }
    assert.equal(expected.size, 0)
    await pane.locator('select').selectOption('w33')
    await click('[data-stop="12"]')
    assert.equal(await pane.getAttribute('data-code'), 'hidden')
    await click('[data-fp-clear]')
    await click('[data-sky-mode=detail]')
    await p.waitForTimeout(350)
    await snapshot('outlook-outline')
    for (const [width, height] of [
      [993, 514],
      [540, 575],
      [431, 741],
      [431, 676],
      [375, 657],
      [320, 636],
      [320, 570],
      [320, 489],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(279)
      if (!(await pane.isVisible())) await click('[data-fp-toggle]')
      await p.waitForTimeout(120)
      const dims = await p.locator('#approach-plan').evaluate((el) => {
        const button = el.querySelector('[data-begin]').getBoundingClientRect()
        const bar = el.querySelector('.fp-slide').getBoundingClientRect()
        const footer = el.querySelector('.fp-actions').getBoundingClientRect()
        return [el.clientHeight, el.scrollHeight, button.bottom, bar.bottom, footer.top]
      })
      console.log('flight-controls', width, height, dims)
      assert(dims[2] <= height)
      if (height >= 570) assert(dims[3] <= dims[4])
      await snapshot('outlook-controls-' + width + '-' + height)
    }
    assert.equal(await pane.getAttribute('data-km'), '11')
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    await p.keyboard.press('Escape')
    console.log(
      'PASS software fallback and sky, rim, zoom, changing object families, clear stop and distance controls',
    )
  },
  { gpu: false, states: states.slice(0, 1), pilotIds: pilotIds.slice(0, 1) },
)
