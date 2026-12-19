// Visit every catalogue ID in a real dock. A change of size can select
// a different item on the same casting and must refresh its own bill.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { starter, pack } from '../web/fitdata.js'
import { cast } from '../web/fitmedia.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const gpu = !process.argv.includes('--flat')
const original = pack(starter({ catalog }))
const state = { Docked: true, Career: { equipment: { order: 1, ships: [original] } } }
const sent = []
const prepare = async (p) => {
  p.on('websocket', (socket) =>
    socket.on('framesent', ({ payload }) => {
      const { op } = JSON.parse(payload)
      if (
        [
          'parts',
          'partTrade',
          'equip',
          'fit',
          'outfit',
          'refit',
          'book',
          'study',
          'order',
          'training',
        ].includes(op)
      )
        sent.push(op)
    }),
  )
  if (gpu)
    await p.addInitScript(() => {
      // Count explicit WebGL allocations, not the JS heap. Cutting over to
      // new casts must release their depth targets and vertex buffers.
      const watched = new WeakMap()
      const proto = WebGL2RenderingContext.prototype
      window.glCounts = (canvas) => ({ ...watched.get(canvas) })
      for (const type of ['Texture', 'Buffer', 'Framebuffer', 'Renderbuffer', 'Program']) {
        for (const op of ['create', 'delete']) {
          const method = op + type
          const raw = proto[method]
          proto[method] = function (...args) {
            const result = raw.apply(this, args)
            const key = this.canvas
            if (!watched.has(key)) watched.set(key, {})
            const count = watched.get(key)
            count[type] = (count[type] || 0) + (op === 'create' ? Number(!!result) : -Number(!!args[0]))
            return result
          }
        }
      }
    })
}
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot, click } = await pilot(1468, 922, 0)
    const panel = '.mc-panel'
    const counts = []
    const pick = (id) => click(`.pm-part[data-id="${id}"]`)
    const use = (k) => click(panel + ' [data-key=' + k + ']')
    const all = new Set(),
      models = new Set()
    const set = async (id) => {
      await pick(id)
      await wait((n) => +document.querySelector('.mc-panel .chosen')?.dataset.part === n, id)
    }
    const audit = async (id, ref) => {
      const g = catalog.hardware[id],
        model = cast(id).model
      if (ref) {
        const sel = p.locator('.mc-identity:last-child b')
        await wait(
          ([n, owner]) => {
            const el = document.querySelector('.mc-ports')
            return el && el.dataset.pair === owner + ',' + n
          },
          [model, cast(ref).model],
        )
        assert.equal(await sel.innerText(), g.name)
        assert.equal(await p.locator('.mc-panel tr.reference').getAttribute('data-part'), String(ref))
        if (gpu) {
          await p.locator('.mc-ports[data-mounted] canvas').waitFor({ timeout: 6400 })
          const c = await p.locator('.mc-ports canvas').evaluate((canvas) => {
            const same = (window.twinSurface ??= canvas) === canvas
            return { same, count: window.glCounts(canvas) }
          })
          assert.equal(c.same, true)
          counts.push(c.count)
        } else {
          await wait(() =>
            Array.from(document.querySelectorAll('.mc-fallback img')).every((img) => img.naturalWidth),
          )
          const src = await p.locator('.mc-fallback img').last().getAttribute('src')
          assert.equal(src, cast(id).open)
        }
      } else {
        assert.equal(await p.locator('.mc-caption h3').innerText(), g.name)
        if (gpu) await p.locator('.mc-art [data-mounted] canvas').waitFor()
      }
      const cell = (k) =>
        p.locator(`.mc-panel tr.chosen td[data-col=${k}]`).evaluate((n) => n.firstChild.textContent)
      const demand = g.requires?.[1]
      assert.equal(await cell('rank'), demand ? ['', 'I', 'II', 'III', 'IV', 'V'][demand] : '—')
      assert.equal(await cell('skill'), demand ? catalog.skills[g.requires[0]].name : '—')
      assert.deepEqual(errors, [])
      all.add(id)
      models.add(model)
    }
    await p.keyboard.press('b')
    await click('.paneTabs [data-tab=parts]')
    await wait(() => messages.parts?.item && document.querySelector('.pm-hero'))
    for (let slot = 0; slot < 5; slot++) {
      const ids = catalog.hardware.map((g, i) => (i && g.position === slot ? i : 0)).filter(Boolean)
      const ref = ids[0]
      await pick(ref)
      await click('.pm-tabs [data-key=compare]')
      await click('[data-do=pmCompare][data-key=open]')
      await click('.mc-tabs [data-option=skills]')
      await audit(ref)
      if (ids.length === 1) {
        assert.equal(await p.locator('[data-key=pair]').isDisabled(), true)
        await snapshot('single')
      } else {
        await set(ids[1])
        await use('pair')
        await use('unfold')
        for (const id of ids.slice(1)) {
          if (id !== ids[1]) await set(id)
          await audit(id, ref)
          if ([16, 20, 44, 65, 91, 101, 110].includes(id)) await snapshot('item-' + id)
        }
        assert.equal(await p.locator('.mc-panel tbody tr').count(), ids.length)
        if (slot === 3) {
          await set(47)
          await use('pin')
          // The same workshop casting, three sizes, three independent rows.
          await set(57)
          await audit(57, 47)
          await set(67)
          await audit(67, 47)
          assert.equal(await p.locator('.mc-panel .mc-link-hint').innerText(), '共用外形 · 各自缩放')
          assert.equal(await p.locator('.mc-identity:first-child b').innerText(), catalog.hardware[47].name)
          await snapshot('shared-rig')
        }
      }
      console.log('PASS group', slot, 'items', ids.length)
      await use('exit')
      await p.locator('.pm-hero').waitFor()
    }
    if (gpu) {
      const peaks = Object.fromEntries(
        Object.keys(counts[0]).map((k) => [k, Math.max(...counts.map((n) => n[k]))]),
      )
      console.log('GL retained', { first: counts[0], last: counts.at(-1), peaks })
      assert.ok(peaks.Framebuffer < 28 && peaks.Texture < 64 && peaks.Buffer < 600)
    }
    assert.equal(all.size, catalog.hardware.length - 1)
    assert.equal(models.size, 104)
    assert.deepEqual(sent, [])
    assert.deepEqual(errors, [])
    console.log('PASS all hardware, casting, names, direct skill gate and use of a single dock canvas', {
      gpu,
      hardware: all.size,
      models: models.size,
    })
  },
  { states: [state], gpu, prepare },
)
