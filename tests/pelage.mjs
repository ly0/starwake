import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1024, 720, 0)
    const result = await p.evaluate(fibres)
    console.log('Coat markings', result)
    assert.equal(result.gl, 0)
    assert.equal(result.shared, true)
    assert.equal(result.coats.length, 2)
    for (const coat of result.coats) {
      assert.equal(coat.wrong, 0)
      assert.equal(coat.split, 0)
      assert.equal(coat.levels, 3)
      assert(coat.tail > 200 && coat.untouched > 10000)
      assert(coat.spread > 10 && coat.spread < 32 && coat.bias < 6)
      assert(coat.repeat < 0.11 && coat.along > coat.across + 0.12)
      assert(coat.individual > 10 && coat.drift === 0)
      assert(coat.far < 3)
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

// Expose the actual material's fibre intensity and region mask before
// lighting. Compile once for the vertices of each skin and once for a
// flat patch of the same flank at a known physical scale.
async function fibres() {
  const T = await import('three')
  const { tine, tineMesh } = await import('./tine.js')
  const { bristle, bristleMesh } = await import('./bristle.js')
  const models = await Promise.all([tineMesh(), bristleMesh()])
  const renderer = new T.WebGLRenderer()
  const gl = renderer.getContext()
  const w = 384,
    h = 256
  renderer.setSize(w, h, false)
  const camera = new T.Camera()
  const coats = []
  const maps = new Set()
  const draw = (node) => {
    node.frustumCulled = false
    renderer.render(node, camera)
    const bytes = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
    return bytes
  }
  try {
    for (const [id, model] of models.entries()) {
      const animal = (id ? bristle : tine)(model, {}, false)
      const s = {
        uniforms: {},
        vertexShader: '',
        fragmentShader: `
          void main(){
            vec4 diffuseColor=vec4(1.);
            #include <color_fragment>
            gl_FragColor=vec4(.693+fibre,pelt,0.,1.);
          }`,
      }
      animal.rig.material.onBeforeCompile(s, renderer)
      maps.add(s.uniforms.fibres.value)
      const px = { value: 12 * (id ? 20.12 : 15.54) }
      const material = new T.ShaderMaterial({
        uniforms: { ...s.uniforms, px },
        vertexShader: `
          attribute vec2 mantle;
          varying vec3 shell,bindSite,mantleNormal;
          varying vec4 finish;
          varying vec2 camber;
          uniform float px;
          void main(){
            shell=vec3(.4);
            finish=vec4(.28,0.,0.,1.);
            mantleNormal=vec3(1.,0.,0.);
            #ifdef VERTICES
              int x=gl_VertexID%${w}, y=gl_VertexID/${w};
              gl_Position=vec4((vec2(x,y)+.5)*2./vec2(${w},${h})-1.,0.,1.);
              gl_PointSize=1.;
              bindSite=position;
              camber=mantle;
            #else
              gl_Position=vec4(position.xy,0.,1.);
              bindSite=vec3(.64,${id ? '2.33' : '2.95'}+position.y*${h / 2}./px,position.x*${w / 2}./px);
              camber=vec2(${id ? '.46' : '.487'},0.);
            #endif
          }`,
        fragmentShader: s.fragmentShader,
      })
      const inspect = material.clone()
      inspect.uniforms = material.uniforms
      inspect.defines = { VERTICES: 1 }
      // One point per original vertex, independent of face order.
      const geometry = new T.BufferGeometry()
      const { skinIndex, position, mantle } = model.geometry.attributes
      geometry.setAttribute('position', position)
      geometry.setAttribute('mantle', mantle)
      if (position.count > w * h) throw Error('Enlarge the inspection target')
      const labels = draw(new T.Points(geometry, inspect))
      let wrong = 0,
        split = 0,
        tail = 0,
        untouched = 0
      const cover = (k) => labels[4 * k + 1] > 127
      for (let k = 0; k < position.count; k++) {
        const bone = model.joints[skinIndex.getX(k)][0]
        const body = Math.abs(mantle.getX(k) - (id ? 0.46 : 0.487)) < 0.00002
        // The tail root and some of the hard spines both join the
        // haunch. Only the tail root has the plain material tag.
        const brush = bone.startsWith('tail') || (id && mantle.getX(k) === 0 && bone === 'haunch')
        if (brush) tail++
        if (!body && !brush) untouched++
        if (cover(k) !== Boolean(body || brush)) wrong++
      }
      for (const level of model.levels) {
        const tri = level.index.array
        for (let i = 0; i < tri.length; i += 3) {
          const first = cover(tri[i])
          if (first !== cover(tri[i + 1]) || first !== cover(tri[i + 2])) split++
        }
      }

      const patch = new T.Mesh(new T.PlaneGeometry(2, 2), material)
      const read = (seed) => {
        s.uniforms.life.value.z = seed
        return draw(patch).filter((_, i) => i % 4 === 0)
      }
      const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length
      const deviation = (a, m) => Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length)
      const a = read(1.7),
        b = read(7.9),
        again = read(1.7)
      const center = mean(a)
      const spread = deviation(a, center)
      const correlation = (dx, dy) => {
        let sum = 0
        for (let y = 0; y < h - dy; y++) {
          for (let x = 0; x < w - dx; x++) {
            const i = y * w + x
            sum += (a[i] - center) * (a[i + dy * w + dx] - center)
          }
        }
        return sum / ((w - dx) * (h - dy) * spread * spread)
      }
      let repeat = 0
      for (let y = 8; y <= 60; y++) repeat = Math.max(repeat, Math.abs(correlation(0, y)))
      px.value = 5
      const far = read(1.7)
      coats.push({
        wrong, split, levels: model.levels.length, tail, untouched, spread,
        bias: Math.abs(center - (id ? 126 : 142)),
        along: correlation(1, 0), across: correlation(0, 1), repeat,
        individual: mean(a.map((v, i) => Math.abs(v - b[i]))),
        drift: a.filter((v, i) => v !== again[i]).length,
        far: deviation(far, mean(far)),
      })
      geometry.dispose()
      patch.geometry.dispose()
      animal.dispose()
      material.dispose()
      inspect.dispose()
    }
    return { coats, shared: maps.size === 1, gl: gl.getError() }
  } finally {
    renderer.dispose()
  }
}
