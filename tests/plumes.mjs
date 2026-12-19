// Exercise the production plume shader in a headless WebGL2 context.
// A unit nozzle in profile, 24 pixels per diameter, filmic boost off.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(async (pilot) => {
  const { p } = await pilot(960, 815)
  const data = await p.evaluate(async (volume) => {
    const T = await import('three')
    const plumes = volume ? (await import('/iondrive.js')).ionDrive : (await import('/ship.js')).plumes
    const width = 480,
      height = 96
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-18, 2, 2, -2, 0.1, 40)
    const r = new T.WebGLRenderer({ alpha: false, antialias: false })
    r.setSize(width, height)
    const target = new T.WebGLRenderTarget(width, height)
    r.setRenderTarget(target)
    const jet = plumes([[0, 0, 0, 0.5]], 0x47c6ff)
    scene.add(jet)
    function measure(power, phase = 0, behind = false) {
      camera.position.set(behind ? -10 : 0, 0, behind ? 0 : 10)
      camera.lookAt(0, 0, 0)
      jet.material.uniforms.power.value = power
      jet.material.uniforms.stream.value = phase
      r.render(scene, camera)
      const pixels = new Uint8Array(width * height * 4)
      r.readRenderTargetPixels(target, 0, 0, width, height, pixels)
      let a = width,
        b = 0,
        energy = 0,
        active = 0
      const sums = []
      for (let x = 0; x < width; x++) {
        let sum = 0
        for (let y = 0; y < height; y++) {
          const i = 4 * (x + y * width)
          const value = pixels[i] + pixels[i + 1] + pixels[i + 2]
          if (value > 21) {
            a = Math.min(a, x)
            b = Math.max(b, x)
            active++
          }
          sum += value
        }
        sums.push(sum)
        energy += sum
      }
      return { width: b - a + 1, energy, active, sums }
    }
    const line = [0, 0.25, 0.5, 0.75, 1].map((power) => measure(power))
    const sample = measure(1, Math.PI)
    const change = sample.sums.reduce((v, s, i) => v + Math.abs(s - line[4].sums[i]), 0)
    const back = [measure(0, 0, true), measure(1, 0, true)]
    let along
    if (volume) {
      // A telephoto camera can cross the exhaust's back cap. Test both
      // sides, including from inside the burning column.
      // The even-sized side view has no pixel on its optical axis.
      // Use an odd-sized target for centreline irradiance, otherwise
      // the sample drifts off axis as the lens moves away.
      const axis = new T.WebGLRenderTarget(101, 101)
      r.setRenderTarget(axis)
      const eye = new T.PerspectiveCamera(28, 1, 0.01, 60)
      const pixel = new Uint8Array(4)
      const read = (x, z = 0) => {
        eye.position.set(-x, 0, z)
        eye.lookAt(0, 0, 0)
        r.render(scene, eye)
        r.readRenderTargetPixels(axis, 50, 50, 1, 1, pixel)
        return pixel[0] + pixel[1] + pixel[2]
      }
      along = [1, 3, 5, 6, 7, 8, 9, 10, 12, 16, 20].map((x) => read(x))
      r.setRenderTarget(target)
      axis.dispose()
      const beam = measure(1, 2 * Math.PI)
      const seam = beam.sums.reduce((v, s, i) => v + Math.abs(s - line[4].sums[i]), 0)
      jet.material.uniforms.overdrive.value = 1
      const boost = measure(1)
      if (seam > line[4].energy * 0.001 || boost.width <= line[4].width || boost.energy <= line[4].energy)
        throw Error('exhaust seam or boost')
    }
    const err = r.getContext().getError()
    jet.geometry.dispose()
    jet.material.dispose()
    target.dispose()
    r.dispose()
    return {
      line: line.map(({ sums, ...m }) => m),
      back: back.map(({ sums, ...m }) => m),
      change,
      along,
      err,
    }
  }, process.argv.includes('--volume'))
  console.log(data)
  assert.equal(data.err, 0)
  if (data.along) {
    assert(data.along.every((x) => x > 30 && x < 730))
    assert(Math.abs(data.along.at(-2) - data.along.at(-1)) < 10)
  }
  for (let i = 1; i < data.line.length; i++) {
    const low = data.line[i - 1],
      high = data.line[i]
    assert.ok(high.width > low.width && high.energy > low.energy && low.active > 0)
  }
  assert.ok(data.back[0].active > 0 && data.back[1].energy > data.back[0].energy)
  assert.ok(data.line[4].width > data.line[0].width * 6)
  assert.ok(data.change > 0 && data.change < data.line[4].energy * 0.1)
})
console.log('PASS idle nozzle, forward thrust and rear halo')
