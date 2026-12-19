import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { yardAxes } from '../web/yardaxes.js'
import { shipModel } from '../web/shipkeys.js'
import assert from 'node:assert/strict'

await game(
  async (pilot, errors) => {
    const u = await charter(pilot)
    const { p, wait, snapshot } = u
    const loft = p.locator('dialog.loft')
    const selection = (i) => loft.locator('.lf-slot select').nth(i)
    const press = (op) => loft.locator('[data-bench="' + op + '"]').click()
    const ready = (codes) =>
      wait((x) => document.querySelector('dialog.loft')?.dataset.ready === x, codes, 18000)
    const choose = async (a, b, rating) => {
      if ((await selection(0).inputValue()) !== a) await selection(0).selectOption(a)
      if ((await selection(1).inputValue()) !== b) await selection(1).selectOption(b)
      await ready(a + ' ' + b)
      assert.equal(await loft.getAttribute('data-berth'), rating)
    }
    await u.open('ship')
    await u.tab('dockGuide')
    await p.locator('[data-dockship]').selectOption('189')
    await p
      .locator('.dg-cell')
      .nth(8 * 9 + 3)
      .click()
    await wait(() => document.querySelector('.dg-compare')?.dataset.port === '5334')
    await snapshot('yard-open')
    await p.locator('.dg-compare').click()
    await ready('s203 y5334')
    const ratio = yardAxes[5334].span / catalog.hulls[189].length
    assert.ok((await loft.locator('.lf-info').innerText()).includes(ratio.toFixed(2) + ' 倍舰长'))
    assert.match(await loft.locator('.lf-info').innerText(), /150,000 m/)
    await snapshot('yard-super')
    const scale = await loft.getAttribute('data-px-km')
    assert.ok(Number(await loft.getAttribute('data-detail-gain')) > 1)
    await press('marks')
    await wait(() => !document.querySelector('dialog.loft')?.dataset.detailGain)
    assert.equal(await loft.getAttribute('data-px-km'), scale)
    await snapshot('yard-nogrid')
    await press('marks')
    await wait(() => document.querySelector('dialog.loft')?.dataset.detailGain)
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [990, 692],
      [768, 1024],
      [667, 375],
      [390, 844],
      [320, 568],
      [1440, 900],
    ]) {
      await p.setViewportSize({ width, height })
      await wait(() => {
        const d = document.querySelector('dialog.loft'),
          view = d.querySelector('.lf-glass')
        return d.dataset.bounds === view.clientWidth + 'x' + view.clientHeight
      })
      await p.waitForTimeout(150)
      await snapshot('yard-' + width)
      const blocked = await loft.evaluate((d) => {
        const all = []
        for (const el of d.querySelectorAll(
          'button,select,.lf-slot small,.lf-extent,.lf-permit > *,.lf-info > *',
        )) {
          if (!el.offsetWidth) continue
          const r = el.getBoundingClientRect()
          if (
            r.x < -1 ||
            r.right > innerWidth + 1 ||
            r.y < -1 ||
            r.bottom > innerHeight + 1 ||
            (el.matches('button,select') &&
              !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
          )
            all.push([el.dataset.bench || el.tagName, r.x, r.y, r.width, r.height])
        }
        if (d.scrollWidth > innerWidth + 1 || d.scrollHeight > innerHeight + 1)
          all.push([d.scrollWidth, d.scrollHeight])
        return all
      })
      assert.deepEqual(blocked, [], JSON.stringify({ width, height, blocked }))
    }
    await choose('s203', 'y5343', 'out')
    await snapshot('yard-launch')
    await choose('s203', 'y5345', 'no')
    await choose('s166', 'y5345', 'yes')
    await snapshot('yard-miner')
    for (let i = 5332; i <= 5345; i++) {
      const permits = [5333, 5334, 5335, 5336, 5337, 5338, 5339, 5340, 5343].includes(i)
      await choose('s' + shipModel(175), 'y' + i, permits ? 'yes' : i === 5342 ? 'out' : 'no')
      await snapshot('yard-' + i)
    }
    await choose('y5342', 'y5334', null)
    await snapshot('yard-both')
    await choose('s203', 'y5334', 'yes')
    await press('angled')
    await p.waitForTimeout(580)
    await snapshot('yard-angle')
    await press('solo1')
    await ready('y5334')
    await snapshot('yard-solo')
    await press('solo0')
    await ready('s203 y5334')
    await press('close')
    await wait(
      () => !document.querySelector('dialog.loft') && document.querySelector('dialog[open] .dg-compare'),
    )
    assert.equal(await p.locator('[data-dockship]').inputValue(), '189')
    await p
      .locator('.dg-cell')
      .nth(8 * 9)
      .click()
    await wait(() => document.querySelector('.dg-compare')?.dataset.port === '0')
    await p.locator('.dg-compare').click()
    await ready('s203 p0')
    assert.equal(await loft.getAttribute('data-berth'), 'no')
    await snapshot('yard-med')
    await press('yard')
    await ready('s203 y5334')
    await press('close')
    const { checks, vertices } = await p.evaluate(measureMounted)
    const worst = Math.max(...checks.map((v) => v[2]))
    console.log('Calibrated WebGL', checks.length, vertices, 'projected vertices, max mm', worst)
    assert.equal(checks.length, 75)
    assert.deepEqual(checks.filter((v) => !(v[2] < 16)), [])
    assert.deepEqual(errors, [])
    console.log('PASS 14 corporation models, scale, eligibility, one-way launch and guide navigation')
  },
  { ...(await chartworld('keelShop')), gpu: true },
)

// Inspect the mounted objects just after WebGL has submitted them. Raw packets
// alone do not reveal a mismatch between Blender's Z-up and the scene's Y-up.
async function measureMounted() {
  const [T, { description, face, poses }, { slipView }, { yardAxes }, catalog] = await Promise.all([
    import('/vendor/three.module.js'),
    import('/loftframe.js'),
    import('/loftview.js'),
    import('/yardaxes.js'),
    fetch('/catalog.json').then((r) => r.json()),
  ])
  const gl = new T.WebGLRenderer({ alpha: true, powerPreference: 'high-performance' })
  gl.autoClear = false
  const lab = slipView(gl, { catalog }, {})
  const render = gl.render.bind(gl)
  const point = new T.Vector3()
  const box = new T.Box3()
  let vertices = 0
  gl.render = (scene, camera) => {
    render(scene, camera)
    if (gl.getRenderTarget() !== null) return
    scene.traverseVisible((node) => {
      if (!node.isMesh || node.material.transparent) return
      const attr = node.geometry.attributes.position
      for (let i = 0; i < attr.count; i++) {
        box.expandByPoint(point.fromBufferAttribute(attr, i).applyMatrix4(node.matrixWorld))
      }
      vertices += attr.count
    })
  }
  try {
    lab.resize(360, 300)
    const checks = []
    for (const id of ['p0', ...Object.keys(yardAxes).map((n) => 'y' + n)]) {
      const unit = description(id, 1, catalog)
      if (!(await lab.select([unit]))) throw Error('Failed to load ' + id)
      const lane = { tx: 0, ty: 0, top: 0, base: 300 }
      for (const [name, [yaw, pitch]] of Object.entries(poses)) {
        box.makeEmpty()
        const before = vertices
        lab.draw([unit], { k: 260 / unit.span, lanes: [lane] }, yaw, pitch, 0, 0)
        if (vertices === before || box.isEmpty()) throw Error('Missing rigid mesh ' + id)
        const { x, y, w, h } = face(unit.coords, yaw, pitch)
        const deviation = Math.max(
          Math.abs(box.min.x - x + w / 2),
          Math.abs(box.max.x - x - w / 2),
          Math.abs(box.min.y - y + h / 2),
          Math.abs(box.max.y - y - h / 2),
        )
        checks.push([id, name, deviation * 1e6])
      }
    }
    const context = gl.getContext()
    if (context.isContextLost() || context.getError()) throw Error('Bad render context')
    return { checks, vertices }
  } finally {
    lab.dispose()
    gl.dispose()
    gl.forceContextLoss()
  }
}
