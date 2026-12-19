import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'

await game(
  async (pilot) => {
    const { p, wait, click, open, tab, close, action, dock, snapshot } = await pilot(1440, 888, 0)
    await dock()
    await open('ship')
    await p.locator('.paneTabs [data-tab=fitting]').click()
    await wait(() => document.querySelector('.model-holder canvas'))
    await p.locator('.yard .shelf-item').nth(2).click()
    await action('device')
    await wait(() => messages.brief.career.devices & 8)
    await action('install')
    await wait(() => messages.brief.career.installed[0][0] === 3)
    await p.locator('.bay').nth(1).click()
    await p.locator('.yard .shelf-item').nth(0).click()
    await action('device')
    await wait(() => messages.brief.career.devices & 2)
    await action('install')
    await wait(() => messages.self.capacity === 192 && messages.brief.career.installed[0][1] === 1)
    async function compare() {
      const diff = await p.evaluate(async () => {
        const { simulate } = await import('/workshop.js')
        const catalog = await (await fetch('/catalog.json')).json()
        const { self, brief } = messages,
          c = brief.career
        const expected = simulate({ catalog, self, brief }, c.active, c.installed[c.active])
        const actual = {
          ...brief.stats,
          speed: self.maxSpeed,
          hold: self.capacity,
          armor: self.maxHull,
          shield: self.maxShield,
          range: self.reach,
          regen: brief.stats.energy,
          power: brief.stats.output,
        }
        const differs = (k, v) => {
          if (k !== 'drive' && k !== 'receiver') return actual[k] !== v
          const keys = [...new Set([...Object.keys(v), ...Object.keys(actual[k] || {})])].sort()
          return JSON.stringify(v, keys) !== JSON.stringify(actual[k], keys)
        }
        return Object.entries(expected).filter(([key, v]) => key in actual && differs(key, v))
      })
      assert.deepEqual(diff, [])
    }
    await compare()
    await p.locator('.bay').nth(2).click()
    await p.locator('.yard .shelf-item').nth(5).click()
    assert.match(await p.locator('.draw').innerText(), /超出/)
    await p.locator('.yard .shelf-item').nth(4).click()
    await snapshot('check-fit')
    await tab('fleet')
    for (const id of [1, 2, 3, 4, 5, 6, 7, 0]) {
      await p.locator('.fleet-yard .shelf-item').nth(id).click()
      await wait(
        (n) => document.querySelector('.model-holder canvas')?.parentNode.dataset.model === String(n),
        id,
      )
      if (id === 7) {
        await p.waitForTimeout(600)
        await snapshot('check-fleet')
      }
    }
    await tab('core')
    await action('upgrade')
    await wait(() => messages.self.level === 2 && messages.brief.stats.damage === 22)
    await compare()
    await snapshot('check-core')
    await close()
    await open('skills')
    await click('.ed-row[data-i="0"]')
    await action('train')
    await wait(() => messages.brief.career.study?.length === 1)
    await action('train')
    await wait(() => messages.brief.career.study?.length === 2)
    await action('untrain')
    await click('#checkAction [data-do=yes]')
    await wait(() => messages.brief.career.study?.length === 1)
    await snapshot('check-study')
    await close()
    await open('industry')
    await p.fill('#batch', '12')
    await wait(() => document.querySelector('.title-block').textContent.includes('60'))
    await snapshot('check-industry')
    await close()
    console.log(
      'PASS real 3D workshop, 8 ships, equipment installation, power, core upgrade, live vs preview stats, training queue and batch calculator',
    )
  },
  { states: [{}] },
)
