import { game } from './harness.mjs'
import { codeOf } from '../web/drawings.js'
import assert from 'node:assert/strict'
const touch = process.argv.includes('--touch'),
  flat = process.argv.includes('--flat')
const label = touch ? 'phone' : flat ? 'canvas' : 'dock'
const name = '离岸调度 <I>'
const code = codeOf({ hull: 0, core: 0, slots: [17, 18, 3, 0, 0, 0] })
assert.equal(code, 'SW1-00-HJ3000-01')
await game(
  async (pilot, errors) => {
    const { p, click, wait, tab, open, snapshot, close } = await pilot(touch ? 390 : 1580, touch ? 844 : 967, 0)
    const tap = (l) => (touch ? l.tap() : l.click())
    const one = (q) => tap(p.locator(q).first())
    const act = (op) => one('#content [data-do=bf' + op + ']')
    const inBox = (q, text) => tap(p.locator(q).getByText(text, { exact: true }).first())
    const zone = async (text) => {
      if (touch) await inBox('.bf-mobile', text)
    }
    const lib = async (text) => {
      await zone('设备与方案')
      await inBox('.bf-library .bf-segs', text)
    }
    const part = async (n) => {
      await zone('设备与方案')
      await one('.bf-piece[data-part="' + n + '"]')
    }
    const stamp = async () =>
      p
        .locator('.bf-stamp')
        .textContent()
        .then((s) => s.trim())
    const photo = async (name) => {
      await p.mouse.move(1, 1)
      await p.waitForTimeout(185)
      await snapshot('bluefit-' + label + '-' + name)
    }
    const free = async () => assert.equal(await p.evaluate(() => messages.self.credits), 28500)
    await wait(() => messages.self.docked)
    await p.evaluate(() => {
      const send = WebSocket.prototype.send
      window.orders = []
      WebSocket.prototype.send = function (packet) {
        const { op } = JSON.parse(packet)
        if (!['brief', 'ping', 'roster'].includes(op)) orders.push(op)
        return send.call(this, packet)
      }
    })
    await open('ship')
    await tab('bluefit')
    if (!flat) await wait(() => document.querySelector('.bf .model-holder canvas'))
    await photo('start')
    const base = await stamp()
    await lib('设备')
    await inBox('.bf-filters', '动力')
    if (touch) await part(18)
    else await p.locator('.bf-piece[data-part="18"]').dragTo(p.locator('[data-do=bfSlot]').first())
    await part(17)
    await part(3)
    assert.equal(await stamp(), codeOf({ hull: 0, core: 0, slots: [18, 17, 3, 0, 0, 0] }))
    await one('[data-do=bfSlot][data-slot="0"]')
    await part(17)
    assert.equal(await stamp(), code)
    await act('Prev')
    assert.notEqual(await stamp(), code)
    await act('Next')
    assert.equal(await stamp(), code)
    await photo('fast')
    await zone('性能对比')
    assert.equal(await p.locator('[data-stat=time] strong').innerText(), '2.0')
    assert.equal(await p.locator('[data-stat=speed] strong').innerText(), '2,564')
    assert.equal(await p.locator('[data-stat=brake] strong').innerText(), '3.36')
    await inBox('.bf-rows', '制动')
    await photo('coast')
    await inBox('.bf-rows', '增压')
    await photo('surge')
    await inBox('.bf-rows', '全舰')
    assert.equal(await p.locator('[data-stat=draw] strong').innerText(), '42')
    await act('Trial')
    await wait(() => document.querySelector('#trial-desk').open)
    await one('#trial-desk [data-mode=reverse]')
    assert.ok((await p.locator('#trial-desk').innerText()).includes(code))
    await photo('reverse')
    await one('#trial-desk [data-lab=close]')
    await wait(() => !document.querySelector('#trial-desk').open)
    await act('Apply')
    const bill = p.locator('#checkAction')
    await bill.waitFor()
    const text = await bill.innerText()
    for (const t of ['惯性调节鳍', '轻质动力骨架', '磁轨推进环', '13,600', '14,900'])
      assert.ok(text.includes(t), text)
    await photo('bill')
    await one('#checkAction [data-do=no]')
    await free()
    assert.deepEqual(await p.evaluate(() => orders), [])
    await act('Share')
    await p.locator('#bfName').fill(name)
    await act('Save')
    await wait(() => messages.brief.career.designs?.length === 1)
    assert.equal(await p.locator('.bf-caption').innerText(), name)
    assert.equal(await p.locator('.bf-caption i').count(), 0)
    assert.equal(await p.locator('#bfCode').inputValue(), code)
    await photo('saved')
    await act('Reset')
    assert.equal(await stamp(), base)
    await lib('保存 / 导入')
    await p.locator('#bfPaste').fill(code.slice(0, -1) + '0')
    assert.equal(await p.locator('[data-do=bfImport]').isDisabled(), true)
    await p.locator('#bfPaste').fill(code.toLowerCase())
    await act('Import')
    assert.equal(await stamp(), code)
    await act('Reset')
    await lib('方案库')
    await photo('library')
    await one('.bf-record [data-do=bfUse]')
    assert.equal(await stamp(), code)
    await free()
    await act('Apply')
    await one('#checkAction [data-do=yes]')
    await wait(() => messages.self.credits === 14900 && messages.brief.stats.draw === 42)
    await wait(() => document.querySelector('.bf-apply').innerText.includes('当前配置'))
    assert.deepEqual(await p.evaluate(() => orders), ['design', 'refit'])
    const read = () =>
      p.evaluate(() => {
        const c = messages.brief.career
        return {
          credits: messages.self.credits,
          slots: c.installed[0],
          book: c.designs[0],
          drive: messages.brief.stats.drive,
          ledger: c.journal.map((a) => a.delta),
        }
      })
    const record = await read()
    assert.deepEqual(record.slots, [17, 18, 3, 0, 0, 0])
    assert.deepEqual(record.book, { id: 1, name, code })
    assert.deepEqual(record.ledger, [-13600])
    assert.equal(record.drive.cruise, 2564)
    await photo('installed')
    await close()
    await p.reload()
    await wait(
      () =>
        window.messages?.brief?.career?.designs?.[0] &&
        messages.self?.docked &&
        document.querySelector('#services button'),
      null,
      15000,
    )
    assert.deepEqual(await read(), record)
    await open('ship')
    await tab('bluefit')
    assert.equal(await stamp(), code)
    await lib('方案库')
    await act('Drop')
    await one('#checkAction [data-do=no]')
    assert.deepEqual(await read(), record)
    await act('Drop')
    await one('#checkAction [data-do=yes]')
    await wait(() => !messages.brief.career.designs?.length)
    assert.equal(await stamp(), code)
    assert.equal(await p.evaluate(() => messages.self.credits), 14900)
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      label,
      'full preview, swap, undo, rollback, save, import, exactly one paid refit, reload, remove without unloading',
      record,
    )
  },
  { states: [{ Docked: true }], touch, gpu: !flat },
)
