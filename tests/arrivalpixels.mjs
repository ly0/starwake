// Exercise the model and the actual occlusion clip independently of
// text and guide marks. Compare with the model alone at the same lens.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(async (pilot) => {
  const { p } = await pilot()
  const records = await p.evaluate(async () => {
    const { arrivalField } = await import('/arrivalview.js')
    const { finalApproach } = await import('/approachplan.js')
    const { sightline } = await import('/baseline.js')
    const { lens, offset } = await import('/parallax.js')
    const { drawSite } = await import('/relaylens.js')
    const catalog = await (await fetch('/catalog.json')).json()
    const paint = (site, v) => {
      const c = document.createElement('canvas')
      c.width = v.width
      c.height = v.height
      const ctx = c.getContext('2d')
      const label = drawSite(ctx, site, v, catalog, 1, false, false, () => {})
      if (label !== 'model' && label !== 'blocked') throw Error(label)
      return ctx.getImageData(0, 0, c.width, c.height).data
    }
    const r = []
    for (const [id, to, km] of [
      [841, 13, 17],
      [1974, 16, 16],
      [457, 9, 39],
    ]) {
      const plan = finalApproach(id, to, 'p1', catalog)
      const f = arrivalField(plan, km)
      const z = sightline(f, f.byKey.get('w0'), catalog)
      const v = lens(z.fit.yaw, z.fit.pitch, z.fit.cone, 1048, 792)
      const data = paint(z, v),
        whole = paint({ ...z, dark: null, masks: [] }, v)
      let total = 0,
        visible = 0,
        missed = 0,
        depth = 0
      for (let i = 0; i < data.length; i += 4) {
        if (whole[i + 3] < 142) continue
        total++
        const n = i / 4,
          x = n % v.width,
          y = Math.floor(n / v.width)
        const ray = v.unproject(x + 0.5, y + 0.5)
        const cover = Math.max(
          ...(z.dark ? [z.dark] : z.masks).map((m) => (m.half - offset(ray, m.n)) * v.focal),
        )
        if (data[i + 3] > 135) {
          visible++
          depth = Math.max(depth, cover)
        } else if (cover < -1) missed++
      }
      r.push({ id, model: z.m.design, covered: !!z.dark, total, visible, missed, depth })
    }
    return r
  })
  console.log(records)
  for (const row of records) {
    assert(row.total > 1000 && row.depth < 1 && row.missed < 4)
    if (row.covered) assert.equal(row.visible, 0)
    else assert(row.visible > 4 && row.visible < row.total - 4)
  }
  console.log('PASS exact installed model, fully occluded controls, no geometry through foreground')
})
