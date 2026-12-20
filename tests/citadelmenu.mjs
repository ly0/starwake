import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'

const fixture = await chartworld('citadelmenu')
const right = (u, selector) => u.p.locator(selector).first().click({ button: 'right', timeout: 6500 })
const menu = '.berth-menu:not([hidden]) '
const edit = '[data-ct=newPostTitle]'
const save = '.title-editor [data-cmd=quote]'
const command = '#context:not([hidden]) [data-flyto=depart]'
const escape = (u) => u.p.keyboard.press('Escape')
const roster = async (u) => {
  await u.open('guild')
  await u.tab('premises')
}
const undock = async (u) => {
  await u.p.keyboard.press('d')
  await u.wait(() => !messages.self.docked && document.querySelector('#rows [data-hop^=citadel-]'))
}

await game(
  async (pilot, errors) => {
    const [owner, member] = await Promise.all([pilot(1440, 900, 0), pilot(1280, 720, 1)])
    const { p, wait, click, snapshot } = owner
    await wait(() => messages.brief.citadels?.some((x) => x.name === '鹭岛'))
    const cards = await p.evaluate(() => messages.brief.citadels)
    const port = cards.find((x) => x.name === '鹭岛')
    const small = cards.find((x) => x.name === '小港')
    assert(port.owner && port.size === 4 && small.size === 2 && small.id < port.id)
    const post = `.premise[data-site="${port.id}"]`
    const row = `#rows [data-hop="citadel-${port.id}"]`
    const select = `#rows [data-select="yard-${port.id.toString(16)}"]`
    const marker = `.marker[data-entity="yard-${port.id.toString(16)}"]`
    const title = '远帆 <南港> & "北岸"'
    try {
      await roster(member)
      assert.equal(await member.p.locator('[data-rename-berth]').count(), 0)
      await right(member, post + ' strong')
      assert.equal(await member.p.locator(menu + '[data-berth-op=citadelRename]').count(), 0)
      assert(await member.p.locator(menu + '[data-berth-op=citadelDock]').isDisabled())
      await escape(member)
      assert(await member.p.locator('#dialog').isVisible())
      await member.close()
      await undock(member)
      assert.equal(await member.p.locator('#rows [data-hop^=citadel-]').count(), 2)
      await right(member, row)
      assert.equal(await member.p.locator('#context [data-flyto=citadelRename]').count(), 0)
      assert.equal(await member.p.locator(command).innerText(), '折航并停靠')
      await escape(member)
      await roster(owner)
      await wait((id) => document.querySelector('[data-rename-berth="' + id + '"]'), port.id)
      await snapshot('name-shortcut')
      await click('[data-rename-berth="' + port.id + '"]')
      await wait(() => document.activeElement?.dataset.ct === 'newPostTitle')
      assert.equal(await p.locator(edit).inputValue(), port.name)
      await snapshot('name-open')
      await owner.close()
      await roster(owner)
      await right(owner, post)
      await click(menu + '[data-berth-op=citadelRename]')
      await wait(() => document.activeElement?.dataset.ct === 'newPostTitle')
      const input = p.locator(edit)
      assert.equal(await input.inputValue(), port.name)
      for (const value of ['  ', ' 鹭岛 ', '零\u200b宽', '鹿'.repeat(25)]) {
        await input.fill(value)
        assert(await p.locator(save).isDisabled())
      }
      await input.fill(title)
      await snapshot('new-title')
      await click(save)
      await wait(() => document.querySelector('.ct-confirm [data-cmd=abort]'))
      const terms = await p.locator('.ct-sheet').innerText()
      assert(terms.includes(port.name) && terms.includes(title))
      await click('.ct-confirm [data-cmd=abort]')
      assert.equal(await p.locator('.ct-posthead strong').innerText(), port.name)
      // First alter the port's public name and observe the other pilot's
      // updated overview without a page reload.
      await click(save)
      await click('.ct-confirm [data-cmd=commit]')
      await member.wait(
        ({ id, title }) =>
          messages.social.premises?.some((x) => x.id === id && x.name === title) &&
          messages.brief.citadels?.some((x) => x.id === id && x.name === title) &&
          document.querySelector('#rows [data-hop="citadel-' + id + '"] .name')?.textContent === title,
        { id: port.id, title },
      )
      await owner.close()
      await right(member, row)
      assert.equal(await member.p.locator('#context b').textContent(), title)
      assert.equal(await member.p.locator('#context [data-flyto=citadelRename]').count(), 0)
      await member.click(command)
      await member.wait(() => ['spool', 'cross'].includes(messages.self.action))
      await undock(owner)
      await right(owner, row)
      await snapshot('remote-berth')
      await escape(owner)
      await click('[data-filter=system]')
      await click('[data-directory="1"]')
      await right(owner, `#rows [data-address="-${port.id}"]`)
      assert.equal(await p.locator(command).getAttribute('data-site'), String(port.id))
      await escape(owner)
      await click('[data-filter=all]')
      await click('#sky-index')
      await click('[data-sk-tab=citadels]')
      await right(owner, `[data-sk-row="${Math.floor(port.port / 4096)}"]`)
      assert.equal(await p.locator('#sky-menu .sk-readout b').innerText(), title)
      assert(await p.locator('#sky-menu [data-sky-op=citadelDock]').isEnabled())
      await escape(owner)
      await p.keyboard.press('Shift+o')
      await right(owner, `.ct-ports [data-key="post-${port.id}"]`)
      assert(await p.locator(menu + '[data-berth-op=citadelDock]').isEnabled())
      await escape(owner)
      await owner.close()
      await roster(owner)
      await right(owner, post)
      await snapshot('corp-berth')
      await click(menu + '[data-berth-op=citadelDock]')
      const docked = (u) =>
        u.wait(
          ({ id, title }) =>
            messages.self?.citadel === id &&
            messages.self.docked &&
            messages.self.dockName === title &&
            document.querySelector('#services .sliphead strong')?.textContent === title,
          { id: port.id, title },
          95000,
        )
      await Promise.all([docked(member), docked(owner)])
      await right(owner, '#services .sliphead strong')
      assert(await p.locator(menu + '[data-berth-op=citadelRename]').isEnabled())
      await escape(owner)
      await wait(() => !messages.self.portClock?.hold)
      await p.keyboard.press('d')
      await wait(() => !messages.self.docked)
      await right(owner, select)
      assert.equal(await p.locator('#context [data-context=citadelDock]').innerText(), '停靠 · D')
      await escape(owner)
      await wait(() => !messages.self.portClock?.hold)
      await right(owner, marker)
      await snapshot('local-berth')
      await click('#context [data-context=citadelDock]')
      await docked(owner)
      await p.reload()
      await docked(owner)
      assert.deepEqual(errors, [])
      console.log('PASS right-click, two berths, two pilots, access, rename, local and remote docking')
    } catch (e) {
      await snapshot('owner-failure')
      await member.snapshot('member-failure')
      throw e
    }
  },
  { ...fixture, gpu: false },
)
