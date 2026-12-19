import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
const catalog = JSON.parse(await readFile('internal/sim/enrollment.json', 'utf8'))
const art = process.env.SW_TEST_ARTIFACTS
let c = 0
async function choose(p, idx) {
  const shot = async (key) => {
    if (art) await p.screenshot({ path: join(art, key + '.jpg'), quality: 94 })
  }
  await p.waitForSelector('.og-next')
  await p.waitForFunction(
    () =>
      document.querySelectorAll('.og-faces img').length === 4 &&
      Array.from(document.querySelectorAll('.og-faces img')).every((a) => a.complete && a.naturalWidth > 300),
  )
  await p.locator('[data-faction="' + idx + '"]').click()
  await shot('origin' + idx)
  await p.locator('.og-next').click()
  await p.locator('[data-blood="' + ((idx + 1) % 3) + '"]').click()
  await p.locator('[data-school="' + ((idx + 2) % 3) + '"]').click()
  await p.locator('[name=callsign]').fill('星湾试航' + idx)
  await shot('school' + idx)
  await p.locator('.og-enter').click()
}
await game(
  async (pilot, errors) => {
    for (const width of [1440, 970, 390, 320]) {
      const i = c
      const { p, click, tab, wait, snapshot } = await pilot(width, 873)
      await wait(() => messages.self?.docked && messages.brief?.career?.registry)
      const reg = await p.evaluate(() => messages.brief.career.registry)
      const x = catalog.cultures[i]
      assert.equal(reg.culture, i + 1)
      assert.equal(reg.home, x.home)
      assert.equal(reg.lineage, ((i + 1) % 3) + 1)
      assert.equal(reg.campus, x.ports[(i + 2) % 3])
      assert.equal(reg.seen, 0)
      assert(catalog.landings.includes(reg.landing))
      await click('#pilot')
      await tab('origins')
      await wait(() => document.querySelector('.ct-document') && messages.workshop?.pages?.academic?.registry)
      assert.match(await p.locator('.ct-document').textContent(), new RegExp(x.name))
      await snapshot('registry' + i)
      await p.reload()
      await wait(() => window.messages?.brief?.career?.registry)
      const after = await p.evaluate(() => messages.brief.career.registry)
      assert.deepEqual(after, reg)
      if (!i) {
        await p.goto(new URL('/?enroll=1', p.url()).href)
        await choose(p, 3)
        await wait(() => window.messages?.brief?.career?.registry?.culture === 4)
        await wait(
          () =>
            messages.self?.docked &&
            document.querySelector('#dossier button') &&
            !document.querySelector('#origins'),
        )
        await click('#pilot')
        await wait(
          () => document.querySelector('#dialog[open]') || document.querySelector('#dialog .paneTabs'),
        )
        await tab('records')
        await snapshot('roster')
        console.log('roster', await p.locator('button[data-charter]').allTextContents())
        await p.locator('button[data-charter]').filter({ hasText: '星湾试航0' }).click()
        await wait(() => window.messages?.brief?.career?.registry?.culture === 1)
        assert.deepEqual(await p.evaluate(() => messages.brief.career.registry), reg)
      }
      await p.close()
      console.log('origin', i, width, 'home, campus, landing, reputation, restart')
    }
    assert.deepEqual(errors, [])
    console.log('PASS four backgrounds and multiple local pilots with independent choices')
  },
  { enroll: async (p) => choose(p, c++) },
)
