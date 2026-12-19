// Departure, crossing and arrival are driven by the real simulation.
// Only the DOM and the decoded reports for the owner's socket are read.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { gateKey, gateDest, stars } from '../web/galaxy.js'
const phone = process.argv.includes('--phone'),
  spin = process.argv.includes('--spool')
const name = phone ? 'mobile' : spin ? 'early' : 'desktop'
const to = 35
const gate = gateKey(0, gateDest(stars[0], to))
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(phone ? 390 : 1740, phone ? 844 : 1010)
    p.on('pageerror', (e) => console.log('ERROR', e.stack.slice(0, 450)))
    const root = p.locator('#longwave')
    const shot = async (k, ms = 150) => {
      await p.mouse.move(4, 2)
      await p.waitForTimeout(ms)
      await snapshot('passes-' + name + '-' + k)
      assert.deepEqual(errors, [])
    }
    if (phone) await click('#overview [data-act=collapseList]')
    await p.locator(`#rows [data-hop="${gate}"]`).click({ button: 'right' })
    await click('#context [data-flyto=warp]')
    await wait(() => messages.self.action === 'spool')
    if (spin) await p.keyboard.press('Shift+d')
    else {
      await wait(() => messages.self.action === 'cross')
      await shot('controls')
      if (phone) await click('#passage [data-act=longwave]')
      else await click('#passage [data-act=longwave]')
    }
    await wait(() => document.querySelector('#longwave[open]')?.dataset.measures > 0)
    const rows = []
    let prev = 0
    while (true) {
      const r = await p.evaluate(() => ({
        sample: messages.echoes,
        way: messages.scene.sector.orbit,
        action: messages.self.action,
        state: document.querySelector('#longwave')?.dataset.flight,
        open: document.querySelector('#longwave').open,
      }))
      const d = r.sample
      if (!d?.ride && r.way !== to) throw Error(JSON.stringify(r))
      if (d?.ride && d.frame !== prev) {
        prev = d.frame
        const at = d.ride.fraction,
          state = +d.beacons.includes(0) + 2 * d.beacons.includes(to)
        assert.equal(d.system, 0)
        assert.equal(d.way, 0)
        assert.equal(d.ride.to, to)
        assert.deepEqual(d.crews, [])
        console.log(d.frame, at.toFixed(4), state, d.beacons.length, d.traffic.length)
        if (!rows.length || rows.at(-1).state !== state) await shot('mode' + state)
        rows.push({ at, state })
      }
      if (r.way === to) break
      if (!r.open || rows.length > 24) throw Error(JSON.stringify(r))
      await p.waitForTimeout(130)
    }
    await shot('landed', 570)
    assert.deepEqual([...new Set(rows.map((q) => q.state))], [1, 0, 2])
    assert.equal(await root.getAttribute('data-flight'), 'landed')
    const list = root.locator('[data-ride]')
    assert.ok((await list.count()) >= 5)
    assert.equal(await root.getAttribute('data-tab'), '3')
    await list.last().click()
    await shot('recall')
    assert.notEqual(await root.getAttribute('data-playback'), '')
    assert.equal(await root.getAttribute('data-state'), 'archive')
    const who = await root.getAttribute('data-frame')
    assert.equal(await root.getAttribute('data-angle'), '3600')
    assert.ok(!(await root.locator('[data-fix]').isVisible()))
    assert.ok(await root.locator('[data-wave=older]').isDisabled())
    await click('#longwave [data-wave=newer]')
    assert.ok(+(await root.getAttribute('data-frame')) > +who)
    await root.locator('[data-scrub]').press('End')
    assert.ok(await root.locator('[data-wave=newer]').isDisabled())
    await click('#longwave [data-wave=older]')
    await shot('scrub')
    await click('#longwave [data-wave=latest]')
    await click('#longwave [data-wave=backLive]')
    assert.ok(await root.locator('[data-fix]').isVisible())
    assert.ok(!(await root.locator('[data-scrub]').isVisible()))
    await click('#longwave [data-type="2"]')
    assert.match(await root.locator('.lw-list').innerText(), /两次取样的船位相距/)
    await click('#longwave [data-type="1"]')
    await root.locator('[data-fix]').selectOption('0')
    await click('#longwave [data-wave=fire]')
    await wait(
      (to) => messages.echoes.way === to && !messages.echoes.ride && !messages.echoes.problem,
      to,
    )
    await shot('home')
    assert.equal(await p.evaluate(() => messages.echoes.beacons.includes(0)), false)
    await p.keyboard.press('Escape')
    await p.keyboard.press('Shift+d')
    await click('#longwave [data-type="3"]')
    await shot('reopen')
    assert.ok((await list.count()) >= 5)
    await p.keyboard.press('Escape')
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      name,
      rows.length,
      'transit samples, three reception intervals, same-star handoff, replay and a new local observation',
    )
  },
  { touch: phone },
)
