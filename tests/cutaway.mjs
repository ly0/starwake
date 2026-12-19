import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const touch = process.argv.includes('--touch')
const flat = process.argv.includes('--flat')
const tag = touch ? 'touch' : flat ? 'static' : '3d'
await game(
  async (pilot, errors) => {
    const { p, wait, open, tab, snapshot, close } = await pilot(touch ? 390 : 1552, touch ? 844 : 932, 0)
    const tap = (l) => (touch ? l.tap() : l.click())
    const click = (q) => tap(p.locator(q).first())
    const act = (cmd) => click('[data-dv="' + cmd + '"]')
    const photo = async (name) => {
      await p.mouse.move(2, 2)
      await p.waitForTimeout(110)
      await snapshot('drive-' + tag + '-' + name)
    }
    await p.evaluate(() => {
      window.fired = []
      const original = WebSocket.prototype.send
      WebSocket.prototype.send = function (str) {
        const { op } = JSON.parse(str)
        if (!['brief', 'ping', 'roster'].includes(op)) fired.push(op)
        return original.call(this, str)
      }
    })
    await open('ship')
    await p.locator('.paneTabs [data-tab=fitting]').click()
    await tap(p.locator('#content [data-changes]').filter({ hasText: '惯性调节鳍' }).first())
    const entry = async (n) => {
      await click('#content .inspect-drive')
      await wait((id) => document.querySelector('.cutaway')?.dataset.ready === String(id), n)
      assert.equal(await p.locator('.cutaway').getAttribute('data-render'), flat ? 'still' : '3d')
    }
    const change = async (n) => {
      await click('[data-unit="' + n + '"]')
      await wait((id) => document.querySelector('.cutaway')?.dataset.ready === String(id), n)
    }
    const page = async (role) => {
      if (touch) await act(role)
    }
    const numbers = (prop) => p.locator('[data-prop="' + prop + '"] span:not(:first-child)').allTextContents()
    const back = async () =>
      wait(() => !document.querySelector('.cutaway') && document.querySelector('#dialog').open)
    await entry(17)
    await photo('intro')
    assert.deepEqual(await numbers('launch'), ['2.6 s', '2.2 s'])
    assert.deepEqual(await numbers('agility'), ['1.500', '1.230'])
    if (!flat) {
      assert.equal(await p.locator('.model-holder canvas').count(), 0)
      assert.equal(await p.locator('canvas.dv-surface').count(), 1)
      const box = await p.locator('.dv-pane').boundingBox()
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2
      if (touch) await p.touchscreen.tap(x, y)
      else await p.mouse.click(x, y)
      await wait(() => document.querySelector('.cutaway').dataset.piece.length > 0)
      await act('reset')
      await act('rotate')
      await p.mouse.move(x, y)
      await p.mouse.down()
      await p.mouse.move(x + 55, y - 34, { steps: 7 })
      await p.mouse.up()
      await p.mouse.wheel(0, -130)
      await photo('orbit')
    }
    await act('apart')
    if (!flat) {
      await wait(() => !document.querySelector('.dv-tags').hidden)
      await p.waitForTimeout(840)
      assert.equal(await p.locator('.dv-tags [data-part-no]').count(), 5)
      await photo('gimbals')
      await click('.dv-tags [data-part-no="3"]')
      assert.equal(await p.locator('.cutaway').getAttribute('data-piece'), '横滚环')
      await act('solo')
      assert.equal(await p.locator('.cutaway').getAttribute('data-solo'), 'true')
      await act('motion')
      assert.equal(await p.locator('.cutaway').getAttribute('data-paused'), 'true')
      await photo('roll')
      await p.keyboard.press('p')
      assert.equal(await p.locator('.cutaway').getAttribute('data-paused'), 'false')
      await act('solo')
      await p.locator('.dv-split').focus()
      await p.keyboard.press('Home')
      assert.equal(await p.locator('.cutaway').getAttribute('data-apart'), '0')
      await p.keyboard.press('ArrowRight')
      assert.equal(await p.locator('.cutaway').getAttribute('data-apart'), '1')
      await act('apart')
    } else {
      await wait(() => document.querySelector('.dv-pane img').naturalWidth === 1280)
      assert.match(await p.locator('.dv-pane img').getAttribute('src'), /17-open.webp/)
      await photo('gimbals')
    }
    await p.keyboard.press('KeyI')
    await p.keyboard.press('Digit3')
    await p.keyboard.press('Control+k')
    await p.keyboard.press('Alt+a')
    assert.equal(await p.locator('dialog:modal').count(), 1)
    assert.equal(await p.locator('.cutaway:modal').count(), 1)
    await change(5)
    await page('stats')
    assert.deepEqual(await numbers('weight'), ['1,200', '1,584'])
    assert.deepEqual(await numbers('cruise'), ['1,800', '1,800'])
    assert.deepEqual(await numbers('launch'), ['2.6 s', '3.4 s'])
    await photo('plating')
    await change(19)
    if (touch) {
      await page('model')
      await wait(
        () => document.querySelector('.dv-pane').clientWidth > 200 && !document.querySelector('.dv-tags').hidden,
      )
      await photo('loaded')
      await page('stats')
    }
    await act('hot')
    assert.deepEqual(await numbers('cell'), ['30', '60'])
    assert.deepEqual(await numbers('weight'), ['1,700', '1,700'])
    await act('cold')
    const pair = await numbers('speed')
    assert.equal(pair[0], pair[1])
    await act('hot')
    const peak = await numbers('speed')
    assert.notEqual(peak[0], peak[1])
    await act('play')
    await wait(() => +document.querySelector('.dv-time').value >= 3)
    await act('play')
    await p.locator('.dv-time').focus()
    await p.keyboard.press('End')
    assert.equal(await p.locator('.dv-watch b').first().textContent(), '0 m/s')
    assert.match(await p.locator('.dv-time-note').innerText(), /已停船/)
    await p.keyboard.press('Home')
    assert.equal(await p.locator('.dv-watch b').nth(1).textContent(), '0 m')
    await p.locator('.dv-plot canvas').click()
    await photo('surge')
    await p.keyboard.press('Escape')
    await back()
    assert.equal(await p.locator('.inspect-drive').getAttribute('data-drive'), '17')
    if (!flat) assert.equal(await p.locator('.model-holder canvas').count(), 1)
    await entry(17)
    await change(20)
    await act('use')
    await back()
    assert.equal(await p.locator('.inspect-drive').getAttribute('data-drive'), '20')
    await tab('bluefit')
    const nav = async (text) => {
      if (touch) await tap(p.locator('.bf-mobile').getByText(text, { exact: true }))
    }
    await nav('设备与方案')
    await tap(p.locator('.bf-library .bf-segs').getByText('方案库', { exact: true }))
    await click('[data-code="SW1-00-HJ3000-01"]')
    await nav('舰船')
    await click('[data-do="bfSlot"][data-slot="1"]')
    await nav('舰船')
    await entry(18)
    await change(3)
    assert.deepEqual(await numbers('cruise'), ['1,989', '2,564'])
    assert.match(await p.locator('.dv-foot').innerText(), /插槽 03/)
    await change(19)
    assert.deepEqual(await numbers('power'), ['28', '52'])
    assert.match(await p.locator('.dv-rating').textContent(), /超过供电上限 4 MW/)
    await act('use')
    await back()
    await nav('舰船')
    const slots = p.locator('.bf-sockets b')
    assert.deepEqual(await slots.allTextContents(), ['惯性调节鳍', '脉冲增压器', '磁轨推进环'])
    await photo('fitted')
    await click('[data-do=bfPrev]')
    assert.deepEqual(await slots.allTextContents(), ['惯性调节鳍', '轻质动力骨架', '磁轨推进环'])
    await close()
    assert.equal(await p.evaluate(() => messages.self.credits), 28500)
    assert.deepEqual(await p.evaluate(() => fired), [])
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      tag,
      'inspection, part selection, power, boost, undo, both fitting entrances, no charge or flight orders',
      peak,
    )
  },
  { gpu: !flat, touch, states: [{ Docked: true }] },
)
