import assert from 'node:assert/strict'
import { printHit, placement, avoidNotices } from '../web/hitstrip.js'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

const zone = { left: 525, right: 840, top: 92, bottom: 178, width: 315, height: 86 }
assert.equal(avoidNotices(500, 126, 294, 920, [zone]), 185)
assert.equal(avoidNotices(11, 126, 294, 920, [zone]), 126)
assert.equal(avoidNotices(500, 126, 294, 920, []), 126)
assert.equal(avoidNotices(500, 126, 294, 250, [zone]), null)
const row = { fire: { group: 3 }, effect: 'pulse', hp: [15, 29, 0], name: '<img src=bad>', way: 1 }
assert.match(printHit(row), /F1·F2[\s\S]*&lt;img src=bad&gt;[\s\S]*装甲[\s\S]*−44/)
assert.match(printHit({ ...row, way: -1 }), /来袭/)
assert.doesNotMatch(printHit({ ...row, way: -1 }), /F1|F2|<img/)
for (const [effect, word] of [
  ['immune', '免疫'],
  ['miss', '未命中'],
  ['limit', '防护阻断'],
])
  assert.match(printHit({ ...row, effect, hp: [0, 0, 0] }), new RegExp(word))
for (const [way, word] of [
  [0, '自修'],
  [1, '远修'],
  [-1, '受援'],
])
  assert.match(
    printHit({ ...row, effect: 'link', way, fire: null }),
    new RegExp(word + '[\\s\\S]*\\+44'),
  )
assert.deepEqual(placement({ mode: 'custom', x: -1, y: 2, incoming: 'true' }), {
  mode: 'custom',
  x: 0,
  y: 1,
  incoming: false,
})
assert.equal(placement({ mode: 'custom', x: 0, y: NaN }).mode, 'auto')
assert.equal(placement({ mode: 'other' }).mode, 'auto')

const compact = process.argv.includes('--compact')
const field = await chartworld('operation-3')
const edit = '#hit-editor'
const active = '#hit-editor[open]'
const bar = '#hit-strip'
const prefs = () =>
  JSON.parse(
    localStorage[Object.keys(localStorage).find((k) => k.startsWith('sw.hitstrip.1.'))] || 'null',
  )
const spot = (p) => p.locator(edit).boundingBox()
async function editor(p, click) {
  await p.keyboard.press('Shift+k')
  await click('#battle [data-war=mini]')
  await click('#battle [data-war=feed]')
  const modal = p.locator(active)
  await modal.waitFor({ state: 'visible' })
  assert(await modal.evaluate((el) => el.matches(':modal')))
  for (const [width, height] of [
    [320, 540],
    [390, 820],
    [1000, 620],
    [1366, 768],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForFunction(
      () => {
        const box = document.querySelector('#hit-editor'),
          r = box.getBoundingClientRect()
        return (
          r.left >= 0 &&
          r.top >= 0 &&
          r.right <= innerWidth &&
          r.bottom <= innerHeight &&
          [...box.querySelectorAll('button')].every((b) => b.getBoundingClientRect().right <= r.right)
        )
      },
      null,
      { timeout: 2300 },
    )
  }
  await p.setViewportSize(compact ? { width: 1230, height: 704 } : { width: 1760, height: 1020 })
  await p.waitForTimeout(180)
  const prev = await spot(p)
  await p.keyboard.press('ArrowRight')
  assert.equal((await spot(p)).x - prev.x, 10)
  await p.keyboard.press('Shift+ArrowLeft')
  assert.equal((await spot(p)).x - prev.x, 9)
  await p.keyboard.press('Control')
  await p.keyboard.press('F1')
  await p.keyboard.press('1')
  await p.keyboard.press('q')
  await p.keyboard.press('Escape')
  assert.equal(await p.locator(active).count(), 0)
  assert.equal(await p.evaluate(prefs), null)
  assert.equal(await p.locator('#modules .primed,#locks [data-contact]').count(), 0)
  await click('#battle [data-war=close]')
}
async function drag(p, dx, dy) {
  const r = await spot(p)
  await p.mouse.move(r.x + 66, r.y + 18)
  await p.mouse.down()
  await p.mouse.move(dx + 66, dy + 18, { steps: 8 })
  await p.mouse.up()
  const t = await spot(p)
  assert(Math.abs(t.x - dx) < 2 && Math.abs(t.y - dy) < 2, JSON.stringify(t))
}
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(compact ? 1230 : 1760, compact ? 704 : 1020, 0)
    const setup = () => p.locator('#battle-open').click({ button: 'right' })
    try {
      if (compact) await p.emulateMedia({ reducedMotion: 'reduce' })
      await wait(() => document.querySelector('#incident .op-pins button.is-active'))
      const id = await p.evaluate(
        () =>
          messages.scene.rift.objective.marks
            .filter((m) => m.role === 'node')
            .map((m) => m.id)
            .sort()[0],
      )
      const lock = '#rows [data-select="' + id + '"]'
      await click(lock)
      const orders = []
      await p.evaluate(() => {
        const send = WebSocket.prototype.send
        window.shipOrders = []
        WebSocket.prototype.send = function (m) {
          try {
            const a = JSON.parse(m)
            if (a.op !== 'ping' && !(a.op === 'operations' && a.mode === 'status'))
              window.shipOrders.push([a.op, a.mode])
          } catch {}
          return send.call(this, m)
        }
      })
      await editor(p, click)
      orders.push(...(await p.evaluate(() => window.shipOrders)))
      console.log('Editor commands', orders)
      assert.deepEqual(orders, [])
      await setup()
      await drag(p, compact ? 410 : 618, 108)
      await click('#hit-editor [data-incoming]')
      await snapshot('adjust')
      await click('#hit-editor [data-save]')
      const saved = await p.evaluate(prefs)
      assert(saved.incoming && saved.mode === 'custom')
      await setup()
      await click('#hit-editor [data-mode=space]')
      await p.keyboard.press('Escape')
      assert.deepEqual(await p.evaluate(prefs), saved)
      await p.locator('#modules [data-flight="0"]').click({ button: 'right' })
      await click('.fc-menu [data-circuit=split]')
      await wait(() => messages.brief.stats.equipment.group === 1)
      await p.evaluate((id) => {
        window.replies = []
        window.testOnSnapshot = (m) => {
          if (m.type !== 'battle') return
          for (const r of m.rows) {
            if (r.peer !== id || r.way !== 1) continue
            setTimeout(() => {
              const el = [...document.querySelectorAll('#hit-strip [data-flow=out]')].at(-1)
              const b = el?.getBoundingClientRect()
              window.replies.push({
                damage: r.hp.reduce((a, b) => a + b, 0),
                value: el?.querySelector('strong').textContent,
                slot: el?.querySelector('bdi').textContent,
                x: el?.parentElement.getBoundingClientRect().x,
                y: b?.y,
                blocked: b ? !!document.elementFromPoint(b.x + 15, b.y + 8).closest('#hit-strip') : true,
              })
            }, 125)
          }
        }
      }, id)
      await p.keyboard.press('F1')
      await click(lock)
      await wait(() => window.replies.length >= 1, null, 13000)
      const reply = await p.evaluate(() => window.replies[0])
      console.log('Private hit', reply)
      assert.equal(reply.value, '−' + reply.damage)
      assert.equal(reply.slot, 'F1')
      assert.equal(reply.blocked, false)
      assert.equal(reply.x, compact ? 410 : 618)
      assert(reply.y >= 0 && reply.y < p.viewportSize().height)
      assert(
        await p.evaluate(() => {
          const a = document.querySelector('#toasts').getBoundingClientRect()
          const b = document.querySelector('#hit-strip').getBoundingClientRect()
          return !a.height || a.bottom <= b.y || a.y >= b.bottom || a.x >= b.right || a.right <= b.x
        }),
      )
      await wait(() => document.querySelector('#hit-strip [data-flow=into]'), null, 4600)
      await snapshot('custom')
      assert.equal(
        await p.locator('#hit-strip [data-flow=into] bdi:first-child').first().textContent(),
        '来袭',
      )
      await setup()
      await click('#hit-editor [data-mode=space]')
      await click('#hit-editor [data-save]')
      assert(await p.locator(bar).isHidden())
      await setup()
      await click('#hit-editor [data-mode=auto]')
      await click('#hit-editor [data-incoming]')
      await click('#hit-editor [data-save]')
      if (!compact) {
        await wait(() => document.querySelector('#hit-strip [data-flow=out]'))
        const box = await p.locator(bar).boundingBox()
        const fire = await p.locator('#underfire').boundingBox()
        const comm = await p.locator('#radio').boundingBox()
        assert(box.y + box.height < comm.y && (!fire || box.y > fire.y + fire.height))
        await snapshot('auto')
        const handle = await p.locator('#radio .tabs .grow').first().boundingBox()
        const x = handle.x + handle.width / 2
        const y = handle.y + handle.height / 2
        await p.mouse.move(x, y)
        await p.mouse.down()
        await p.mouse.move(x + 138, y - 45, { steps: 8 })
        await p.mouse.up()
        await wait(
          (before) => {
            const a = document.querySelector('#radio').getBoundingClientRect()
            const b = document.querySelector('#hit-strip').getBoundingClientRect()
            return a.x > before + 95 && Math.abs(a.x - b.x) <= 1 && Math.abs(a.top - b.bottom - 12) <= 1
          },
          comm.x,
          2700,
        )
        await snapshot('moved')
      }
      await p.setViewportSize({ width: 1050, height: 690 })
      await p.locator(bar).waitFor({ state: 'hidden', timeout: 2000 })
      await p.keyboard.press('F1')
      await setup()
      await drag(p, 400, 80)
      await click('#hit-editor [data-save]')
      await p.locator(bar).waitFor({ state: 'hidden', timeout: 5500 })
      await p.reload()
      await wait(() => document.querySelector('#incident .op-pins button.is-active'))
      await setup()
      const after = await spot(p)
      assert.equal(after.x, 400)
      assert.equal(after.y, 80)
      assert.deepEqual(errors, [])
      console.log(
        'PASS live receipt, editor, slot, pointer, resize, cancel, expiration and reload',
        compact,
      )
    } catch (e) {
      console.error(
        'screen',
        await p.evaluate(() =>
          ['#hit-strip', '#battle', '#hit-editor'].map((q) => {
            const el = document.querySelector(q)
            return [q, el?.getBoundingClientRect(), el?.innerText.slice(0, 112)]
          }),
        ),
      )
      await snapshot('failed')
      throw e
    }
  },
  { ...field, gpu: !compact, pilotNames: ['临潮'], serverBinary: process.env.SW_SYSTEM_SERVER },
)
