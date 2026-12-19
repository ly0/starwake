// No fixture ever connects to a live server. Watch our own wire orders to
// confirm that playing, seeking or changing subjects cannot operate the helm.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const hand = process.argv.includes('--touch')
const gpu = !process.argv.includes('--flat')
const args = {
  gpu,
  touch: hand,
  states: [
    { X: 3, Y: 5, Z: 4, Career: { chapter: 3, owned: 254, active: 1 } },
    { X: 1, Y: 2, Z: 3, Law: { standing: -494 } },
    { X: 4, Y: 5, Z: 2, Law: { standing: -495 } },
  ],
  pilotNames: ['听潮', '清明', '朝雨'],
  prepare: async (p) =>
    p.addInitScript(() => {
      window.trainingOrders = []
      let refreshed = -1
      const send = WebSocket.prototype.send
      WebSocket.prototype.send = function (raw) {
        if (typeof raw === 'string') {
          const message = JSON.parse(raw)
          const { op, mode } = message
          // The data link polls once when a 20-minute bulletin expires.
          // Only exempt that empty query at the actual boundary. Keep every
          // flight command, other read and duplicate visible to watch().
          const epoch = Math.floor(Date.now() / 1200000)
          const last = window.messages?.brief?.time
          const rollover =
            op === 'brief' &&
            mode === '' &&
            Object.keys(message).length === 2 &&
            last > 0 &&
            Math.floor(last / 1200) === epoch - 1 &&
            refreshed !== epoch
          if (rollover) refreshed = epoch
          else if (op !== 'ping') trainingOrders.push(op)
        }
        return send.call(this, raw)
      }
    }),
}
// A disposed room must leave no material holding on to that WebGL renderer.
// Two renderers use the same hull cache. Closing one must not evict the other.
async function pairedRooms(p) {
  const stats = await p.evaluate(async () => {
    const { Material } = await import('/vendor/three.module.js')
    const { dutyScene } = await import('/dutyscene.js')
    const { prepareCase } = await import('/dutytape.js')
    const cases = await (await fetch('/media/duty.json')).json()
    const tape = prepareCase(cases.find((item) => item.key === 'patrol'))
    const rows = tape.frames.find((rows) => rows.length === 4)
    const view = { spin: 0.64, pitch: 0.22, zoom: 1, wide: false }
    const make = () => {
      const canvas = document.createElement('canvas')
      const stage = dutyScene(canvas, null, () => {})
      const attached = []
      function draw() {
        // Observe subscriptions only during this synchronous draw call.
        const proto = Material.prototype
        const add = proto.addEventListener
        const prior = Object.getOwnPropertyDescriptor(proto, 'addEventListener')
        proto.addEventListener = function (kind, fn) {
          if (kind === 'dispose') attached.push([this, fn])
          return add.call(this, kind, fn)
        }
        try {
          stage.draw(tape, rows, rows[0], view, 320, 200, 5000)
        } finally {
          if (prior) Object.defineProperty(proto, 'addEventListener', prior)
          else delete proto.addEventListener
        }
        return canvas.dataset.loaded === 'yes'
      }
      const count = () => attached.filter(([m, fn]) => m.hasEventListener('dispose', fn)).length
      return { draw, count, close: stage.release }
    }
    const a = make(),
      b = make()
    const until = performance.now() + 15000
    while (!(a.draw() && b.draw())) {
      if (performance.now() > until) throw Error('Missing inspection mesh')
      await new Promise(requestAnimationFrame)
    }
    const before = [a.count(), b.count()]
    a.close()
    const after = [a.count(), b.count()]
    const ready = b.draw()
    b.close()
    return { before, after, ready, left: b.count() }
  })
  assert.ok(stats.before.every((n) => n >= 4))
  assert.deepEqual(stats.after, [0, stats.before[1]])
  assert.equal(stats.ready, true)
  assert.equal(stats.left, 0)
  console.log('PASS paired 3D rooms unregister their materials independently', stats.before)
}

await game(async (pilot, errors, companion) => {
  const { p, wait, click, snapshot, close } = await pilot(...(hand ? [390, 844] : [1540, 910]), 0)
  const tap = (q) => (hand ? p.locator(q).first().tap() : click(q))
  const room = p.locator('#duty-room')
  const btn = (op) => '#duty-room [data-dt="' + op + '"]'
  const source = (key) => '#duty-room [data-case="' + key + '"]'
  const select = (key) => tap(source(key))
  const at = (ms) => wait((n) => Number(document.querySelector('.dt-range input')?.value) === n, ms)
  const jump = async (i) => tap('.dt-events [data-jump="' + i + '"]')
  const ready = async (code, mode = gpu ? 'follow' : 'flat') => {
    await wait(
      ({ code, mode }) => {
        const d = document.querySelector('#duty-room')
        return (
          d.open &&
          d.dataset.case === code &&
          d.dataset.view === mode &&
          !!d.querySelector('[data-jump][aria-pressed=true]') &&
          (mode === 'flat' || d.querySelector('.dt-world')?.dataset.loaded === 'yes')
        )
      },
      { code, mode },
      25000,
    )
    await p.evaluate(() => document.fonts.ready)
    await p.waitForTimeout(150)
  }
  const watch = () =>
    p.evaluate(() => [
      messages.scene.sector.id,
      messages.scene.sector.orbit || 0,
      messages.self.action,
      !!messages.self.fire,
      messages.self.sensors?.link || '',
      messages.self.safety || 0,
      document.querySelector('#subject b')?.textContent,
      window.trainingOrders.slice(),
    ])
  const key = (q) => p.keyboard.press(q)
  let before
  p.on('pageerror', (e) => console.error(e.stack))
  p.on('console', (m) => {
    if (m.type() === 'warning' && /WebGL|^Using /.test(m.text())) console.log(m.text().slice(0, 160))
  })
  try {
    await tap('#security')
    await p.locator('.jr-open').waitFor()
    before = await watch()
    await tap('[data-duty-open]')
    await ready('patrol')
    assert.equal(await room.locator('[data-case=local]').isDisabled(), true)
    assert.equal(await room.locator('.dt-list button').count(), 4)
    assert.equal(await room.locator('.dt-list [data-pick="0"] b').innerText(), '受保护')
    assert.equal(await room.locator('.dt-list [data-pick="1"] b').innerText(), '可交战')
    assert.match(await room.locator('.dt-couple').innerText(), /归澜/)
    await snapshot('patrol')
    await tap(btn('wide'))
    await ready('patrol', gpu ? 'wide' : 'flat')
    await snapshot('links')
    await tap('.dt-couple button')
    await wait(() => document.querySelector('.dt-subject b')?.textContent === '归澜')
    await ready('patrol')
    await snapshot('protected')
    await tap('.dt-list [data-pick="3"]')
    await wait(() => document.querySelector('.dt-couple strong')?.textContent === '雪岫')
    await select('crime')
    await ready('crime')
    await snapshot('police')
    await jump(1)
    await at(4600)
    assert.match(await room.locator('.dt-list').innerText(), /已锁定本舰/)
    await jump(2)
    await at(7000)
    assert.match(await room.locator('.dt-list').innerText(), /刑事 · 正在攻击本舰/)
    assert.equal(await room.locator('.dt-list [data-pick="0"] b').innerText(), '可交战')
    await snapshot('criminal')
    await jump(4)
    await at(13000)
    assert.match(await room.locator('.dt-lesson').innerText(), /6\.0 秒/)
    await key('ArrowLeft')
    await at(12800)
    await key('Shift+ArrowRight')
    await at(13800)
    await jump(5)
    await at(15000)
    assert.equal(await room.locator('.dt-list button').count(), 3)
    assert.match(await room.locator('.dt-lesson').innerText(), /转为现场值守.*刑事标记/)
    assert.match(await room.locator('.dt-list').innerText(), /长衡 · 值守/)
    assert.match(await room.locator('.dt-list').innerText(), /当前没有追缉目标/)
    assert.doesNotMatch(await room.locator('.dt-list').innerText(), /追踪/)
    const escape = room.locator('.dt-list button').filter({ hasText: '归澜' })
    assert.match(await escape.innerText(), /太空舱/)
    assert.equal(await escape.locator('img').getAttribute('src'), 'media/hulls/214.webp')
    await snapshot('post')
    await tap(btn('restart'))
    await at(0)
    await tap(btn('rate'))
    assert.equal(await p.locator(btn('rate')).innerText(), '2×')
    await p.locator(btn('toggle')).focus()
    await key('Space')
    await wait(() => Number(document.querySelector('.dt-range input').value) > 500)
    await key('Space')
    assert.equal(await room.getAttribute('data-running'), 'false')
    await select('sentry')
    await ready('sentry')
    await snapshot('sentry')
    await select('expire')
    await ready('expire')
    assert.equal(await room.locator('.dt-list [data-pick="0"] b').innerText(), '可交战')
    await jump(1)
    await at(8000)
    assert.equal(await room.locator('.dt-list [data-pick="0"] b').innerText(), '受保护')
    await key('F1')
    await key('F2')
    await key('d')
    await key('l')
    await key('Escape')
    await wait(() => !document.querySelector('#duty-room').open && document.querySelector('#dialog').open)
    assert.deepEqual(await watch(), before)
    await close()
    const guests = await Promise.all([1, 2].map((i) => companion(i)))
    await wait(() => messages.scene.entities.filter((c) => c.flag === 'marshal').length === 2)
    await tap('#security')
    await tap('[data-duty-open]')
    await ready('patrol')
    await select('local')
    await ready('local')
    assert.match(await room.locator('.dt-list').innerText(), /清明/)
    assert.match(await room.locator('.dt-list').innerText(), /朝雨/)
    assert.match(await room.locator('.dt-list').innerText(), /可交战/)
    assert.equal(await room.locator('.dt-list button').count(), 4)
    await snapshot('local')
    await select('crime')
    await ready('crime')
    if (!gpu) {
      for (const [width, height] of [
        [390, 844],
        [320, 568],
        [568, 320],
        [640, 430],
        [844, 390],
        [860, 540],
        [900, 620],
        [1280, 720],
        [1536, 910],
      ]) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(120)
        const blocked = await p.evaluate(() => {
          const root = document.querySelector('#duty-room')
          const overflow = [
            root,
            ...root.querySelectorAll('button,.dt-main,.dt-events,.dt-lesson,.dt-tools,.dt-field'),
          ]
            .filter((n) => n.checkVisibility() && n.scrollWidth > n.clientWidth + 2)
            .map((n) => n.id || n.className || n.innerText)
          return { overflow, off: root.getBoundingClientRect().right > innerWidth + 1 }
        })
        assert.deepEqual(blocked, { overflow: [], off: false }, JSON.stringify([width, height, blocked]))
        if ([320, 568, 844].includes(width)) await snapshot('layout-' + width)
      }
    }
    await tap(btn('quit'))
    await wait(() => !document.querySelector('#duty-room').open)
    await close()
    if (gpu && !hand) await pairedRooms(p)
    assert.deepEqual(errors, [])
    console.log(
      'PASS four case timelines, local snapshot, camera, input isolation, permissions and events',
      gpu,
      hand,
    )
  } catch (e) {
    console.error(
      errors,
      await p.evaluate(() => [
        document.querySelector('#duty-room')?.dataset.case,
        document.querySelector('#duty-room')?.dataset.view,
        document.querySelector('.dt-world')?.dataset.loaded,
        document.querySelector('.dt-range input')?.value,
        window.trainingOrders.slice(-5),
      ]),
    )
    await snapshot('failure')
    throw e
  }
}, args)
