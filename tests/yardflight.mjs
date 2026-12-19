import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

for (const [stage, ship] of [
  ['sunforgeTitan', 206],
  ['sunforgePod', 214],
]) {
  const opts = await chartworld(stage)
  await game(
    async (pilot, errors) => {
      const { p, wait, snapshot, click } = await pilot(1540, 912, 0)
      await wait(() => messages.brief.citadels?.some((x) => x.name === '白鹿天垒'))
      const live = await p.evaluate(() => messages.brief.citadels.find((x) => x.name === '白鹿天垒'))
      const row = '#rows [data-select="yard-' + live.id.toString(16) + '"]'
      const modal = p.locator('dialog.loft')
      await p.locator(row).click({ button: 'right' })
      await wait(() => document.querySelector('#context [data-context=portScale]'))
      await snapshot('compare-menu-' + ship)
      await click('#context [data-context=portScale]')
      const ready = () =>
        wait(
          (code) => document.querySelector('dialog.loft')?.dataset.ready === code,
          's' + ship + ' c' + live.id,
        )
      await ready()
      assert.equal(await modal.getAttribute('data-berth'), 'yes')
      assert.match(await modal.locator('select').nth(1).locator('option:checked').innerText(), /白鹿天垒/)
      assert.equal(await modal.locator('.lf-permit strong').innerText(), '泊位匹配')
      await snapshot('compare-white-' + ship)
      await modal.locator('[data-bench=angled]').click()
      await wait(() => !document.querySelector('.loft').dataset.transition)
      await snapshot('compare-white-angle-' + ship)
      await p.keyboard.press('Escape')
      await wait(() => !document.querySelector('dialog.loft'))
      await click(row)
      await click('#commands [data-act=portScale]')
      await ready()
      await modal.locator('[data-bench=close]').click()
      await wait(() => !document.querySelector('dialog.loft'))
      assert.ok(await p.evaluate(() => !messages.self.docked && !messages.scene.inbound))
      assert.deepEqual(errors, [])
      console.log('PASS', stage, 'live right click, command strip, explicit White Deer mooring and escape')
    },
    { ...opts, gpu: true },
  )
}

const remote = await chartworld('sunforgeTitan')
Object.assign(remote.states[0], { Sector: 1, Orbit: 0, X: -7.76, Y: 9.36, Z: -6.25, Law: {} })
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1472, 900, 0)
    await wait(() => !messages.self.docked && messages.brief.citadels?.some((x) => x.name === '白鹿天垒'))
    const site = await p.evaluate(() => messages.brief.citadels.find((x) => x.name === '白鹿天垒'))
    const open = async (selector, button, name) => {
      await p.locator(selector).first().click({ button: 'right' })
      await p.locator(button).waitFor()
      await snapshot('remote-source-' + name)
      await click(button)
      await wait((code) => document.querySelector('dialog.loft')?.dataset.ready === code, 's206 c' + site.id)
      assert.equal(await p.locator('dialog.loft').getAttribute('data-berth'), 'yes')
      assert.equal(await p.locator('dialog.loft .lf-slot select').nth(1).inputValue(), 'c' + site.id)
      await snapshot('remote-scale-' + name)
      await click('dialog.loft [data-bench=close]')
      await wait(() => !document.querySelector('dialog.loft'))
      assert(
        await p.evaluate(
          () => !messages.self.docked && messages.self.action === 'idle' && !messages.scene.inbound,
        ),
      )
      console.log('PASS remote opening and no movement', name)
    }
    await open('#rows [data-hop="citadel-' + site.id + '"]', '#context [data-flyto=citadelScale]', 'overview')
    await click('[data-filter=system]')
    await click('[data-directory="1"]')
    await open('#rows [data-address="-' + site.id + '"]', '#context [data-flyto=citadelScale]', 'directory')
    await click('[data-filter=all]')
    await click('#sky-index')
    await click('[data-sk-tab=citadels]')
    await open(
      '[data-sk-row="' + Math.floor(site.port / 4096) + '"]',
      '#sky-menu [data-sky-op=citadelScale]',
      'sky',
    )
    await p.keyboard.press('Shift+o')
    await open(
      '.ct-ports [data-key="post-' + site.id + '"]',
      '.berth-menu:not([hidden]) [data-berth-op=citadelScale]',
      'chart',
    )
    assert(await p.locator('#dialog').isVisible())
    assert.deepEqual(errors, [])
  },
  { ...remote, gpu: true },
)
