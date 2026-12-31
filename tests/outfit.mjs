// Exercise both a legacy captain who opts in and a brand-new recruit.
// All state transitions are invoked from the player UI, checked on the wire.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { readFileSync } from 'node:fs'
import { pack, starter } from '../web/fitdata.js'

const touch = process.env.SW_TOUCH === '1'
const catalog = JSON.parse(readFileSync(new URL('../internal/sim/catalog.json', import.meta.url)))
const start = starter({ catalog })
const width = touch ? 390 : 1440,
  height = touch ? 844 : 900
const plan = starter({ catalog })
plan.slots[2] = 23
plan.slots[9] = plan.slots[10] = 9
plan.slots[24] = 47
const code = pack(plan)
const title = '协作航行 <II>'

await game(
  async (pilot, errors) => {
    const { p, wait, snapshot, open, close } = await pilot(width, height, 0)
    const press = (k) => p.keyboard.press(k)
    const use = (l) => (touch ? l.tap() : l.click())
    const hit = (q) => use(p.locator(q).first())
    const act = (op) => hit('.outfit [data-do=ft' + op + ']:visible')
    const seat = (n) => p.locator('.ft-socket[data-pos="' + n + '"]')
    const record = () =>
      p.evaluate(() => [
        messages.brief.career.equipment?.ships?.[0] || '',
        messages.brief.career.equipment?.order || 0,
        messages.self.credits,
      ])
    const confirm = (y) => hit('#checkAction [data-do=' + (y ? 'yes' : 'no') + ']')
    const popup = async (n) => {
      if (touch) await seat(n).tap()
      else await seat(n).click({ button: 'right' })
      await p.locator('.ft-pop').waitFor()
    }
    const product = (n) => '.ft-products [data-do=ftAdd][data-id="' + n + '"]'
    const browser = async () => {
      if (touch) await hit('.ft-mobile [data-name=browser]')
    }
    const desk = async () => {
      if (touch) await hit('.ft-mobile [data-name=desk]')
    }
    const add = async (n) => {
      await browser()
      await hit(product(n))
    }
    const checkDisks = async (h) => {
      const rows = await p.locator('.ft-rack').evaluateAll((els) =>
        els.map((el) =>
          [...el.querySelectorAll('.ft-socket')].map((b) => {
            const { x, y, width, height } = b.getBoundingClientRect()
            return [
              x + width / 2,
              y + height / 2,
              width,
              height,
              document.elementFromPoint(x + width / 2, y + height / 2)?.closest('.ft-socket') === b,
            ]
          }),
        ),
      )
      assert.deepEqual(
        rows.map((a) => a.length),
        catalog.frames[h].slots,
      )
      const disks = rows.flat()
      for (const [i, [x, y, w, k, ok]] of disks.entries()) {
        assert.ok(ok && w >= 24 && k >= 24, 'inaccessible slot ' + i + ' ' + JSON.stringify(disks[i]))
        for (const [u, v, d] of disks.slice(i + 1))
          assert.ok(Math.hypot(x - u, y - v) + 1 >= (w + d) / 2, 'overlapping slot ' + i)
      }
    }
    const before = await record()
    await press('Alt+f')
    await seat(2).waitFor()
    assert.match(await p.locator('.ft-submit').innerText(), /启用槽位/)
    await checkDisks(0)
    await snapshot('outfit')
    await act('Hulls')
    await hit('[data-do=ftHull][data-index="7"]')
    await checkDisks(7)
    await snapshot('heavy')
    await act('Home')
    if (touch) {
      await seat(2).tap()
      await hit(product(23))
    } else {
      await seat(2).click()
      await p.locator('.ft-part[data-part="23"]').dragTo(seat(2))
      assert.ok(await seat(2).evaluate((el) => el.classList.contains('has')))
      await press('Control+z')
      assert.ok(await seat(2).evaluate((el) => el.classList.contains('vacant')))
      await press('Control+Shift+z')
    }
    await popup(2)
    await hit('.ft-pop [data-do=ftModel]')
    await act('Explode')
    await p.waitForTimeout(450)
    await snapshot('module')
    await act('Body')
    if (!touch) {
      const visual = p.locator('.outfit .model-holder[data-hardpoints]')
      await visual.waitFor()
      assert.equal((await visual.getAttribute('data-hardpoints')).split(',')[2], '23')
      assert.equal(await visual.getAttribute('data-aim-seat'), '2')
      assert.ok(Number(await visual.getAttribute('data-vessel-km')) > 0)
      await snapshot('turrets')
    }
    // A normal rack should have the same paired inspection as XL.
    // Trying a launcher, inspecting both decks and cycling to the pulse
    // pair must not buy, activate or fire the proposed fitting.
    if (process.env.SW_GPU === '1') {
      await desk()
      await hit('.ft-sight')
      await p.locator('.ft-gun-close [data-aim-seat="2"] canvas').waitFor()
      assert.match(await p.locator('.ft-callout').innerText(), /溯潮星核/)
      assert.match(await p.locator('.ft-subline').innerText(), /背部炮位.*在线/)
      assert.equal(await p.locator('.ft-tools[title="操作与补给"]').count(), 0)
      await hit('.ft-flank')
      await p.locator('.ft-gun-close [data-side="-1"] canvas').waitFor()
      assert.match(await p.locator('.ft-subline').innerText(), /腹部炮位/)
      await snapshot('field-belly')
      await hit('.ft-next-gun')
      await p.locator('.ft-gun-close [data-aim-seat="0"] canvas').waitFor()
      assert.match(await p.locator('.ft-callout').innerText(), /流光脉环/)
      await hit('.ft-flank')
      await p.locator('.ft-gun-close [data-side="1"] canvas').waitFor()
      await snapshot('field-back')
      const view = p.locator('.ft-lens[open]')
      await hit('.ft-enlarge')
      await view.locator('canvas').waitFor()
      await p.waitForTimeout(350)
      assert.match(await view.locator('small').innerText(), /试装.*舰背/)
      assert.match(await view.locator('strong').innerText(), /流光脉环/)
      assert.equal(await view.locator('canvas').evaluate((c) => c.width >= innerWidth), true)
      await hit('[data-lens="in"]')
      await p.waitForTimeout(270)
      await snapshot('field-wide')
      await hit('[data-lens="swap"]')
      assert.match(await view.locator('small').innerText(), /舰腹/)
      await hit('[data-lens="out"]')
      await hit('[data-lens="home"]')
      await p.waitForTimeout(250)
      await snapshot('field-wide-belly')
      if (touch) await hit('[data-lens="dismiss"]')
      else await press('Escape')
      await p.locator('.ft-gun-close [data-side="1"] canvas').waitFor()
      assert.equal(await view.count(), 0)
      await hit('.ft-sight')
      await p.locator('.ft-scene [data-optic="0"] canvas').waitFor()
      assert.deepEqual(await record(), before)
    }
    await browser()
    await hit('.ft-pills [data-index="-1"]')
    await p.locator('#ftFind').fill('超导')
    await hit(product(9))
    if (touch) {
      await popup(9)
      await hit('.ft-pop [data-do=ftDuplicate]')
    } else {
      await p.keyboard.down('Shift')
      try {
        await seat(9).dragTo(seat(10))
      } finally {
        await p.keyboard.up('Shift')
      }
    }
    await use(seat(24))
    await hit(product(47))
    await snapshot('proposed')
    assert.deepEqual(await record(), before)
    await act('Share')
    assert.equal(await p.locator('#ftCode').inputValue(), code)
    const list = await p.locator('#ftList').inputValue()
    assert.match(list, /超导线圈\n超导线圈/)
    await p.locator('#ftName').fill(title)
    await act('Save')
    await wait(
      ([code, title]) => messages.brief.career.designs?.some((v) => v.code === code && v.name === title),
      [code, title],
    )
    assert.deepEqual(await record(), before)
    await snapshot('share')
    await desk()
    await act('Home')
    await act('Share')
    await p.locator('#ftPaste').fill(list)
    await act('Import')
    await act('Apply')
    assert.match(await p.locator('#checkAction').innerText(), /超导线圈 ×2/)
    await confirm(false)
    assert.deepEqual(await record(), before)
    await act('Apply')
    await confirm(true)
    await wait((code) => messages.brief.career.equipment?.ships?.[0] === code, code)
    await wait(() => messages.self.rack?.side?.[0]?.[2] === 8)
    const after = await record()
    assert.equal(after[2], before[2] - 7800 - 7700 * 2 - 2900)
    await snapshot('fitted')
    await popup(24)
    await hit('.ft-pop [data-do=ftRemove]')
    await act('Apply')
    assert.match(await p.locator('#checkAction').innerText(), /永久摧毁/)
    await confirm(false)
    assert.deepEqual(await record(), after)
    await act('Apply')
    await confirm(true)
    const q = { ...plan, slots: plan.slots.slice() }
    q.slots[24] = 0
    await wait((code) => messages.brief.career.equipment?.ships?.[0] === code, pack(q))
    for (const mode of ['offline', 'online']) {
      await popup(9)
      await hit('.ft-pop [data-mode=' + mode + ']')
      q.slots[9] = 9 + (mode === 'offline' ? 128 : 0)
      await wait((code) => messages.brief.career.equipment?.ships?.[0] === code, pack(q))
    }
    await close()
    await p.reload()
    await wait(
      (code) => messages.self?.docked && messages.brief?.career?.equipment?.ships?.[0] === code,
      pack(q),
    )
    await open('ship')
    await browser()
    await hit('[data-do=ftPage][data-name=plans]')
    await hit('[data-do=ftUse][data-code="' + code + '"]')
    await act('Share')
    assert.equal(await p.locator('#ftCode').inputValue(), code)
    assert.equal(await p.locator('#ftName').inputValue(), title)
    assert.equal((await record())[2], after[2])
    await close()
    const recruit = await pilot(width, height)
    const r = recruit.p
    await recruit.wait((code) => messages.brief.career.equipment?.ships?.[0] === code, pack(start))
    await recruit.open('ship')
    assert.equal(await r.locator('.ft-socket.has').count(), 4)
    assert.equal(await r.locator('[data-tab=fitting]').count(), 0)
    assert.ok(await r.locator('.ft-submit').isDisabled())
    await recruit.snapshot('new-crew')
    await recruit.close()
    await r.keyboard.press('Alt+F1')
    await recruit.wait(() => messages.self.boost > 0)
    await recruit.dock()
    await recruit.open('ship')
    if (touch) await recruit.click('.ft-mobile [data-name=browser]')
    await recruit.click(product(23))
    await recruit.action('ftApply')
    await recruit.click('#checkAction [data-do=yes]')
    const change = starter({ catalog })
    change.slots[2] = 23
    await recruit.wait((code) => messages.brief.career.equipment?.ships?.[0] === code, pack(change))
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      touch ? 'touch' : 'desktop',
      'legacy opt-in, topology, copy, share, save, import, receipt, rig loss consent, power, reload, starter',
    )
  },
  {
    touch,
    gpu: process.env.SW_GPU === '1',
    states: [{ Docked: true, Credits: 200000, Career: { ranks: Array(21).fill(3) } }],
  },
)
