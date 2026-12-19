import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { holdKey, securityPattern, readLibrary } from '../web/watchplan.js'

const small = process.argv.includes('--touch')
const gpu = !process.argv.includes('--flat') && !small
const names = ['望舒', '归澜', '雪岫', '城南', '良夜']
const states = [
  { X: -3, Y: 3, Z: 0.4, Career: { active: 1, owned: 254, chapter: 3 } },
  { Docked: true, Law: { standing: -494 }, Safety: 1 },
  { Docked: true, Law: { standing: -495 }, Safety: 2 },
  { X: 3, Y: 3, Z: 3, Law: { suspect: Math.floor(Date.now() / 1000) + 600 } },
  { X: 5, Y: 4, Z: 3 },
]
await game(
  async (pilot, errors, companion) => {
    const { p, wait, snapshot, close } = await pilot(...(small ? [390, 844] : [1580, 930]), 0)
    const touch = async (q) => (small ? p.locator(q).first().tap() : p.locator(q).first().click())
    const [a, b, c, d] = await Promise.all([1, 2, 3, 4].map((i) => companion(i)))
    const row = (seat) => '#rows [data-select="' + seat.self.id + '"]'
    const read = (seat, key) => p.locator(row(seat) + ' [data-reading="' + key + '"]').textContent()
    const bar = p.locator('#threat-readout')
    const trail = '#threat-readout [data-related]'
    if (await p.locator('#overview.collapsed').isVisible()) await touch('#overview [data-act=collapseList]')
    await touch('#open-watch')
    await touch('#watch-patterns [data-pattern="4"]')
    assert.equal(await p.locator('#watch-name').inputValue(), '治安')
    if (small) await touch('#watch-pages [data-section="types"]')
    assert.equal(
      await p.locator('[data-pref=interest][data-value=police]').getAttribute('aria-pressed'),
      'true',
    )
    await snapshot('filters')
    await touch('#watch-pages [data-section="marks"]')
    assert.equal(
      await p.locator('[data-pref=shading][data-value=permit]').getAttribute('aria-pressed'),
      'true',
    )
    await touch('[data-pref=shading][data-value=identity]')
    await touch('[data-pref=shading][data-value=permit]')
    await snapshot('shading')
    await touch('#watch-editor [data-edit=commit]')
    await p.locator(row(c)).waitFor({ state: 'visible' })
    const plan = () => p.evaluate((key) => localStorage.getItem(key), holdKey).then(readLibrary)
    assert.deepEqual(await plan(), { active: 0, plans: [securityPattern] })
    assert.equal(await p.locator(row(d)).count(), 0)
    assert.equal(await read(c, 'permit'), '允许')
    assert.equal(await read(c, 'attention'), '—')
    assert.equal(await p.locator(row(c)).getAttribute('data-seal'), '嫌疑')
    await touch(row(c))
    await wait(() => document.querySelector('#threat-readout')?.dataset.rule === 'clear')
    await snapshot('suspect')
    a.send('undock')
    b.send('undock')
    await wait(() => document.querySelectorAll('#rows [data-seal="巡缉"]').length === 2)
    assert.equal(await read(a, 'permit'), '保护')
    assert.equal(await read(a, 'pursuit'), '被巡缉')
    assert.equal(await read(b, 'permit'), '允许')
    assert.equal(await read(b, 'pursuit'), '被巡缉')
    assert.equal(await p.locator(row(a)).getAttribute('data-seal'), null)
    assert.equal(await p.locator(row(b)).getAttribute('data-seal'), '通缉')
    assert(
      await p.evaluate(() =>
        messages.scene.entities.every((e) => !('law' in e || 'standing' in e || 'safety' in e)),
      ),
    )
    await touch(row(a))
    assert.match(await bar.innerText(), /受保护/)
    assert.match(await bar.innerText(), /巡缉舰/)
    assert.equal(await p.locator(row(a)).getAttribute('data-shading'), 'true')
    await snapshot('protected')
    await touch(trail)
    await wait(() => document.querySelector('#subject b')?.textContent.includes('巡缉舰'))
    assert.match(await bar.innerText(), /追踪 归澜/)
    assert.match(await p.locator('#subject small').innerText(), /折羽级/)
    assert.equal(await p.locator('#subject .watch-hull img').getAttribute('src'), 'media/hulls/20.webp')
    await snapshot('officer')
    await touch(trail)
    await wait(() => document.querySelector('#subject b')?.textContent.includes('归澜'))
    assert.match(await bar.innerText(), /受保护/)
    await touch(row(b))
    assert.match(await bar.innerText(), /可交战/)
    await snapshot('outlaw')
    assert(await p.evaluate(() => !messages.self.fire && !messages.self.law && !messages.self.sensors))
    await touch('#threat-readout [data-act=law]')
    await p.locator('.jr-census [data-count=marshal]').waitFor({ state: 'visible' })
    assert.equal(await p.locator('.jr-census [data-count=marshal] b').innerText(), '2')
    assert.equal(await p.locator('.jr-census [data-count=outlaw] b').innerText(), '1')
    assert.match(await p.locator('.jr-ship.on-grid').filter({ hasText: '折羽' }).innerText(), /巡缉 · 2/)
    await snapshot('compare')
    await close()
    await wait(() => !document.querySelector('#rows [data-seal="巡缉"]'), null, 35000)
    await wait(() => !document.querySelector('#threat-readout [data-related]'))
    assert.equal(await p.locator(row(a)).count(), 0)
    // The marshals leave after killing the two ships. Both capsules are
    // still on grid. Only the outlaw matches the security filter now.
    await wait(
      ([first, second]) =>
        [first, second].every((id) =>
          messages.scene.entities.some((e) => e.id === id && e.class === 214 && !e.docked),
        ),
      [a.self.id, b.self.id],
    )
    assert.equal(await p.locator(row(b)).count(), 1)
    assert.equal(await p.locator(row(b)).getAttribute('data-seal'), '通缉')
    assert.equal(await read(b, 'permit'), '允许')
    assert.equal(await read(c, 'permit'), '允许')
    assert.deepEqual(await plan(), { active: 0, plans: [securityPattern] })
    await snapshot('resolved')
    assert.equal(await bar.locator('[data-subject],[data-related]').count(), 0)
    await touch(row(c))
    await bar.waitFor({ state: 'visible' })
    assert.match(await bar.innerText(), /可交战/)
    assert.doesNotMatch(await bar.innerText(), /归澜|雪岫|追踪/)
    assert.deepEqual(errors, [])
    console.log(
      'PASS five pilots, private grade, separate flags, two simultaneous pursuers and lawful contact filtering',
      small,
      gpu,
    )
  },
  { gpu, touch: small, states, pilotNames: names },
)
