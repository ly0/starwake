import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
const states = [
  {
    Docked: true,
    Career: { chapter: 3, owned: 254, accord: { version: 18, path: [2, 1, 1, 2, 2, 1, 3, 3, 3] } },
  },
  { Docked: true },
]
await game(
  async (pilot) => {
    const a = await pilot(1520, 893, 0),
      b = await pilot(1280, 812, 1)
    const pause = (n) => a.p.waitForTimeout(n)
    const pick = async (selector, n) => a.p.locator(selector).nth(n).click()
    const paint = (n) => pick('.paint-sample', n)
    const craft = (n) => pick('.paint-ship', n)
    const id = await a.p.evaluate(() => messages.self.id)
    const match = async (n, target = 0) => {
      for (const client of [a, b]) {
        await client.wait(
          ([id, n, target]) =>
            messages.scene?.entities.some(
              (e) => e.id === id && (e.livery || 0) === n && (e.class || 0) === target,
            ),
          [id, n, target],
          6000,
        )
      }
    }
    await a.open('ship')
    await a.tab('paint')
    await a.wait(() => document.querySelector('.paint-world canvas'))
    assert.equal(await a.p.locator('.paint-ship').count(), 8)
    assert.equal(await a.p.locator('.paint-sample').count(), 18)
    await paint(4)
    assert.equal(await a.p.locator('[data-do=enamel]').count(), 0)
    await paint(12)
    await pause(1500)
    await a.snapshot('inks-orbit')
    await a.action('enamel')
    await match(12)
    await a.wait(() => messages.brief.career.paints?.[0] === 12)
    await a.close()
    await pause(2800)
    await a.snapshot('inks-bay')
    await a.p.keyboard.press('d')
    await a.wait(() => !messages.self.docked)
    await match(12)
    await pause(2300)
    await a.p.keyboard.press('h')
    await a.snapshot('inks-flight')
    await a.p.keyboard.press('h')
    await b.click('#services [data-act=exterior]')
    await b.click('#rows [data-select="' + id + '"]')
    await b.p.keyboard.press('v')
    await b.wait(() => messages.scene?.entities.some((e) => e.livery === 12))
    await pause(1900)
    await b.snapshot('inks-observer')
    await a.p.keyboard.press('5')
    await a.wait(() => messages.self.docked)
    await a.open('ship')
    await a.tab('paint')
    for (let i = 0; i < 18; i++) {
      await paint(i)
      await pause(190)
      assert.equal(await a.p.locator('.paint-world [data-paint]').getAttribute('data-paint'), String(i))
      if (i === 1 || i === 2 || i === 6 || i === 7 || i === 10 || i === 15) await a.snapshot('inks-' + i)
    }
    const lighting = (i) => pick('.paint-top button', i)
    await lighting(2)
    for (let i = 1; i < 8; i++) {
      await craft(i)
      await pause(510)
      if (i === 1 || i === 4 || i === 7) await a.snapshot('inks-hull-' + i)
    }
    await paint(1)
    await lighting(1)
    await a.action('enamel')
    await a.wait(() => messages.brief.career.paints[7] === 1)
    await match(12)
    await pause(360)
    await a.snapshot('inks-ember')
    await a.tab('fleet')
    await a.p.locator('.fleet-yard .shelf-item').nth(7).click()
    await a.action('board')
    await match(1, 7)
    await a.tab('paint')
    await pause(500)
    await a.snapshot('inks-silver')
    await a.p.reload()
    await match(1, 7)
    await a.wait(() => messages.brief?.career.paints[0] === 12 && messages.brief.career.paints[7] === 1)
    console.log(
      'PASS paint: 18 finishes, 8 hulls, 3 light rigs, locked preview, S3 peers, dock, flight, observer, switch and reload',
    )
  },
  { states },
)
