import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { gateWay } from '../web/galaxy.js'
await game(
  async (pilot, errors) => {
    const u = await pilot(1430, 868, 0),
      { p, click, wait, close } = u
    const key = (k) => p.keyboard.press(k)
    const field = p.locator('#pan-query'),
      root = p.locator('#pan-search')
    const open = async (word, code) => {
      await key('Control+k')
      await field.waitFor({ timeout: 2400 })
      await field.fill(word)
      await wait((c) => document.querySelector('.pan-result[aria-selected=true]')?.dataset.code === c, code, 3500)
    }
    const state = async () =>
      p.evaluate(() => [
        messages.scene.sector.id,
        messages.self.action,
        messages.self.credits,
        messages.self.class,
        messages.self.docked,
      ])
    const original = await state()
    await p.evaluate(() => {
      const send = WebSocket.prototype.send
      window.orders = []
      WebSocket.prototype.send = function (packet) {
        const { op } = JSON.parse(packet)
        if (!['brief', 'ping', 'roster'].includes(op)) orders.push(op)
        return send.call(this, packet)
      }
    })
    // Query keys must not leak to the cockpit, even if the pilot had a
    // movement selector held when the modal captured focus.
    await p.keyboard.down('q')
    await key('Meta+k')
    await field.waitFor({ timeout: 2000 })
    await p.keyboard.up('q')
    for (const k of [
      'Alt+x',
      'Alt+u',
      'Alt+k',
      'Alt+a',
      'Alt+b',
      'Alt+o',
      'Alt+r',
      'Control+Space',
      'Shift+Space',
      'F3',
      'q',
      'w',
      's',
      'e',
      'd',
      '1',
      '3',
      '5',
      'Space',
    ])
      await key(k)
    assert.ok(await root.isVisible())
    assert.ok(!(await p.locator('#rescue').isVisible()))
    assert.equal(await p.getAttribute('#air-call', 'aria-pressed'), 'false')
    assert.ok(!(await p.locator('#light-desk').isVisible()))
    assert.ok(!(await p.locator('#drive-console').isVisible()))
    assert.equal(await p.locator('dialog[open]').count(), 1)
    await key('Escape')
    assert.deepEqual(await state(), original)
    assert.deepEqual(await p.evaluate(() => orders), [])
    const draft = p.locator('#say input')
    await draft.fill('未发送')
    await key('Control+k')
    assert.ok(!(await root.isVisible()))
    assert.equal(await draft.inputValue(), '未发送')
    await click('#pan-launch')
    await field.waitFor()
    await key('Escape')
    assert.equal(await draft.inputValue(), '未发送')
    await p.locator('#pan-launch').focus()
    await open('星门:白鹿径', 'w0-' + gateWay(0, 1))
    await click('[data-action-index="2"]')
    await wait(
      (j) =>
        document.querySelector('.orbital-row.chosen')?.dataset.way === String(j) &&
        document.querySelector('.local-label')?.innerText.includes('白鹿径'),
      gateWay(1, 0),
    )
    await open('雨燕', 'hull1')
    await key('Enter')
    await wait(() => document.querySelector('#dialog').dataset.tab === 'fleet')
    await click('#dialog [data-do=back]')
    await wait((j) => document.querySelector('.orbital-row.chosen')?.dataset.way === String(j), gateWay(1, 0))
    await close()
    await open('界面与声音', 'p-settings-preferences')
    await key('Enter')
    await click('[data-do=resetWindows]')
    assert.ok(await p.locator('#checkAction').isVisible())
    await key('Control+k')
    assert.ok(!(await root.isVisible()))
    assert.ok(await p.locator('#checkAction').isVisible())
    await click('#checkAction [data-do=no]')
    await close()
    await open('总览方案', 'v-watch')
    await key('Enter')
    await p.locator('#watch-editor[open]').waitFor({ timeout: 2100 })
    await key('Escape')
    await open('舰标图例', 'v-recognition')
    await key('Enter')
    await p.locator('#fleet-guide[open] canvas[data-loaded]').waitFor({timeout:4800})
    await key('Escape')
    await open('总览分享与备份', 'v-overviewShare')
    await key('Enter')
    await p.locator('#overview-share[open]').waitFor({timeout:2800})
    await key('Escape')
    await open('航速控制', 'v-throttle')
    await key('Enter')
    await p.locator('#drive-console').waitFor({ timeout: 2200 })
    await key('Escape')
    await open('#0064', 's64')
    await click('[data-action-index="2"]')
    await p.locator('#lens-desk[open]').waitFor()
    assert.match(await p.locator('#lens-desk [data-bh=list] b').innerText(), /烬海/)
    await key('Escape')
    await key('Control+k')
    await field.waitFor({ timeout: 2200 })
    assert.equal(await p.locator('.pan-result').first().getAttribute('data-code'), 's64')
    await key('Escape')
    assert.deepEqual(await state(), original)
    assert.deepEqual(await p.evaluate(() => orders), [])
    assert.deepEqual(errors, [])
    console.log(
      'PASS held helm key, editor drafts, prompt isolation, reciprocal gate, back stack, overview, throttle, lens desk, no commands',
    )
  },
  { states: [{ Sector: 0, Orbit: 0 }] },
)
