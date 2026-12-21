import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { holdKey, identityPattern } from '../web/watchplan.js'
const pilotIds = ['u00000000000000a1', 'u00000000000000a2']
await game(
  async (pilot, errors, companion) => {
    const peer = await companion(1)
    const { p, wait, click, snapshot, close } = await pilot(1536, 941, 0)
    const q = (selector) => p.locator(selector).first()
    const row = (id, head = '#rows') => head + ' [data-select="' + id + '"]'
    const mark = (id) => '#markers [data-entity="' + id + '"]'
    const main = row(pilotIds[1])
    const other = row(pilotIds[1], '#overview-1')
    const field = main + ' [data-reading=family]'
    const icon = mark(pilotIds[1]) + ' > .symbol'
    await wait((f) => document.querySelector(f)?.textContent === '护卫舰', field)
    await click('#overview-add')
    await click('#overview-menu [data-window-op=open-other]')
    await wait((q) => document.querySelector(q + '[data-model="0"]'), icon)
    await click(other)
    await p.evaluate(
      ([a, b, c]) => {
        window.originalPilotRows = [a, b, c].map((k) => document.querySelector(k))
      },
      [main, other, icon],
    )
    peer.send('eject', { origin: 1, item: 0, mode: 'space' })
    await wait((f) => document.querySelector(f)?.textContent === '太空舱', field)
    await wait((q) => document.querySelector(q + '[data-model="214"]'), icon)
    const vacant = await p.evaluate(() => messages.scene.entities.find((e) => e.kind === 'vacant')?.id)
    assert.match(vacant, /^vacant-/)
    for (const item of [main, other]) {
      assert.equal(await q(item + ' > i').getAttribute('data-model'), '214')
      assert.equal(await p.locator(item + ' > i > svg.hull-symbol').count(), 1)
      assert((await q(item).getAttribute('title')).includes('太空舱'))
    }
    assert(
      await p.evaluate(
        ([a, b, c]) => [a, b, c].every((k, i) => document.querySelector(k) === originalPilotRows[i]),
        [main, other, icon],
      ),
    )
    assert.equal(await q(row(vacant) + ' .hull-symbol path').getAttribute('fill'), 'none')
    assert.equal(await q(main + ' [data-reading=length]').innerText(), '4')
    assert.equal(await q(main + ' [data-reading=model]').innerText(), '归鸟')
    await snapshot('01-exchange')
    // Ejection preserves the pilot row, but a fresh hull must never
    // inherit a selection or a pending order from the previous hull.
    await wait((s) => !document.querySelector(s)?.classList.contains('active'), other)
    await click(other)
    await wait((s) => document.querySelector(s)?.classList.contains('active'), other)
    await click('#overview-add')
    await click('[data-window-op=identify]')
    await wait(() => document.querySelector('#fleet-guide canvas')?.dataset.loaded === '214,0')
    await p.keyboard.press('Escape')
    await p.locator('button.speed').click({ button: 'right' })
    await click('#context [data-context=eject]')
    await click('#capsule-confirm [data-accept]')
    await wait(() => messages.self.class === 214)
    await click('#overview-add')
    await click('[data-window-op=identify]')
    await wait(() => document.querySelector('#fleet-guide canvas')?.dataset.loaded.endsWith(',214'))
    await p.keyboard.press('Escape')
    await click(row('t1'))
    await p.keyboard.press('p')
    await wait(() => document.querySelector('.fieldguide .size-line.local b')?.innerText.trim() === '4 m')
    await snapshot('02-capsule-npc')
    await close()
    await wait(() => !messages.self.transfer && !messages.self.session)
    await wait(() => !document.querySelector('#life-support [data-empty]:disabled'), null, 18000)
    peer.send('boardEmpty', { target: vacant, origin: 1, item: 0, mode: 'space' })
    await wait((f) => document.querySelector(f)?.textContent === '护卫舰', field)
    await wait((q) => document.querySelector(q + '[data-model="0"]'), icon)
    assert.equal(await p.locator(row(vacant)).count(), 0)
    assert.equal(await q(other + ' > i').getAttribute('data-model'), '0')
    assert.deepEqual(errors, [])
    console.log(
      'PASS two pilots eject, same contact ID and DOM, occupied/vacant hulls, capsule reference, reboard updates both panes and marker',
    )
  },
  {
    states: [{}, { X: 4 }],
    pilotIds,
    async prepare(p) {
      await p.addInitScript(
        ([key, plan]) => {
          localStorage.setItem(key, JSON.stringify({ plans: [plan], active: 0 }))
        },
        [holdKey, identityPattern],
      )
    },
  },
)
