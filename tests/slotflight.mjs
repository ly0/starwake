import assert from 'node:assert/strict'
import { game } from './harness.mjs'

// No live pilots. The two permissive targets have server-owned temporary
// suspect flags in the disposable checkpoints. The third is neutral.
const marked = { suspect: Math.floor(Date.now() / 1000) + 360 }
await game(
  async (pilot, errors, companion) => {
    const one = await pilot(1518, 892, 0)
    const { p, wait, click, action, close, snapshot } = one
    const a = await companion(1),
      b = await companion(2),
      civilian = await companion(3)
    const left = a.self.id,
      right = b.self.id
    const press = (k) => p.keyboard.press(k)
    const seat = (i) => p.locator('.ft-socket[data-pos="' + i + '"]')
    const live = (i) => p.locator('#modules [data-flight="' + i + '"]')
    const select = (id) => click('#rows .player[data-select="' + id + '"]')
    const row = async (i, op) => {
      await live(i).click({ button: 'right' })
      await click('.fc-menu [data-circuit="' + op + '"]')
    }
    const state = () =>
      p.evaluate(() => [
        messages.self.sensors,
        messages.self.rack,
        messages.notice?.text,
        document.querySelector('#toasts').innerText,
      ])
    try {
      await press('Alt+f')
      await seat(1).click({ button: 'right' })
      await click('.ft-pop [data-do="ftRemove"]')
      for (const id of [21, 23, 19, 25]) await click('.ft-products [data-do=ftAdd][data-id="' + id + '"]')
      await snapshot('six-modules')
      await action('ftApply')
      await click('#checkAction [data-do=yes]')
      await wait(() => messages.brief.career.equipment?.ships?.[0] && messages.brief.stats.equipment?.mwd)
      assert.equal(await p.evaluate(() => messages.brief.stats.equipment.miners), 0)
      await close()
      await press('5')
      await wait(() => !messages.self.docked)
      await row(0, 'group')
      await wait(() => messages.brief.stats.equipment?.group === 2)
      assert.equal(await live(1).count(), 0)
      await row(0, 'split')
      await wait(() => messages.brief.stats.equipment.group === 1)
      await p.keyboard.down('Shift')
      try {
        await live(1).dragTo(live(0))
      } finally {
        await p.keyboard.up('Shift')
      }
      await wait(() => messages.brief.stats.equipment.group === 2)
      await snapshot('grouped')
      await live(2).hover()
      const meter = p.locator('#rack-meter[data-slot="2"] .rm-ammo')
      await meter.waitFor({ timeout: 3000 })
      assert.match(await meter.innerText(), /8 \/ 8/)
      await snapshot('rounds')
      await select(civilian.self.id)
      await press('F3')
      await wait(() => document.querySelector('#safety-settings').open)
      await press('Escape')
      await wait(() => !document.querySelector('#safety-settings').open)
      assert.ok(await p.evaluate(() => !document.activeElement?.closest('#safety-settings')))
      assert.ok(!(await p.evaluate(() => messages.self.sensors?.runs?.some(Boolean))))
      await press('Shift+F1')
      await wait(() => messages.self.rack?.switches?.hot === 3)
      await select(left)
      await press('F1')
      await wait((id) => messages.self.sensors?.runs?.[1] === id, left)
      assert.equal(await p.evaluate(() => messages.self.fire || ''), '')
      assert.ok(await p.evaluate(() => messages.self.sensors.tracks.some((t) => t.left > 0)))
      await select(right)
      await press('F3')
      await wait((id) => messages.self.sensors?.runs?.[2] === id, right)
      await snapshot('separate-locks')
      await wait(() => messages.self.rack?.side?.[0][2] === 7)
      const runs = await p.evaluate(() => messages.self.sensors.runs)
      assert.deepEqual(runs.slice(0, 3), [left, left, right])
      assert.ok(a.self.shield < 100 || a.self.hull < 100)
      // The third gun's live magazine and the paired guns' persistent
      // wear are separate updates. Require wear on both linked guns.
      await wait(() => {
        const wear = messages.brief.career.equipment.wear?.[0]
        return wear?.[0] > 0 && wear[1] > 0
      }, null, 2000)
      await snapshot('mixed-flight')
      // The second key of a linked pair must also stop the pair, without
      // changing the unrelated third slot even if that target is selected.
      await press('F2')
      await wait(
        (id) =>
          !messages.self.sensors.runs[0] &&
          !messages.self.sensors.runs[1] &&
          messages.self.sensors.runs[2] === id,
        right,
      )
      await press('F3')
      await wait(() => !messages.self.sensors?.runs?.some(Boolean))
      await wait(() => !messages.self.rack?.switches?.cycles?.[2])
      await press('Control+r')
      await wait(() => messages.self.rack.side?.[0]?.[2] > 255)
      await live(2).hover()
      await meter.locator('.rm-mount.loading').waitFor({ timeout: 3000 })
      assert.match(await meter.locator('.rm-mount').innerText(), /[\d.]+ s/)
      await snapshot('refill')
      await wait(() => messages.self.rack.side?.[0]?.[2] === 8)
      await wait(() => document.querySelector('#rack-meter .rm-ammo')?.innerText.includes('8 / 8'))
      await select(right)
      await live(27).click()
      await wait((id) => messages.self.sensors?.runs?.[8] === id, right)
      await live(27).click()
      await wait(() => !messages.self.sensors?.runs?.[8])
      await press('Alt+F1')
      await wait(() => messages.self.rack?.switches?.drive === 32)
      await press('Alt+F2')
      await wait(() => messages.notice?.text.includes('推进器已启动'))
      assert.equal(await p.evaluate(() => messages.brief.stats.drive.cost), 30)
      assert.ok(!a.self.sensors?.runs && !b.self.sensors?.runs)
      assert.ok(!errors.length)
      console.log(
        'PASS three contacts, protection, separate locks, linked pair and third slot, heat, reload, drone bay, dual drive',
      )
    } catch (e) {
      console.log(JSON.stringify(await state()), errors)
      throw e
    }
  },
  {
    gpu: !!process.env.SW_GPU,
    states: [
      { Docked: true, Credits: 200000, Career: { ranks: Array(21).fill(3) } },
      { Law: marked, X: 2 },
      { Law: marked, X: 3 },
      { X: 4 },
    ],
    pilotNames: ['蓝屿', '秋线', '迁星', '晴岛'],
  },
)
