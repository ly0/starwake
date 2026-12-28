// Render a real log-depth scene through the same marine compositor as
// the terminal. A tiny bright lamp reveals offset duplicate images that
// can be hard to see on a light wall. No screenshot thresholds or clock.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'
import * as T from 'three'
import { chartworld } from './chartworld.mjs'
import { assembleTerminal } from '../web/foundry.js'

// Check the real fittings, in the port frame, before bay culling. A
// flare buried inside its own clamp disappears in the depth test.
async function checkObstructions() {
  const { chart } = await chartworld('cameraProof/terminal')
  const paint = new T.MeshStandardMaterial()
  const port = assembleTerminal(chart.terminal, paint)
  const points = port.marks.filter((m) => m.warning)
  const lens = new T.Color(0xff4122)
  const matches = new Set()
  const color = new T.Color(), inverse = new T.Matrix4(), local = new T.Vector3()
  let collars = 0, cables = 0
  assert.equal(points.length, 104)
  for (const mesh of [...port.cast, ...port.near]) {
    const plates = mesh.geometry.getAttribute('plate')
    for (let i = 0; i < mesh.count; i++) {
      if (plates.getX(i) !== 2) continue
      mesh.getColorAt(i, color)
      if (Math.abs(color.g / color.r - lens.g) > .0001 || Math.abs(color.b / color.r - lens.b) > .0001) continue
      mesh.getMatrixAt(i, inverse)
      inverse.invert()
      const atFace = points.filter(({ at }) => {
        local.copy(at).applyMatrix4(inverse)
        const x = Math.abs(local.x), z = Math.abs(local.z)
        if (Math.abs(local.y) > .001 || Math.min(x, z) > .001) return false
        return Math.max(x, z) > .51 && Math.max(x, z) < .56
      })
      assert.equal(atFace.length, 1)
      assert(!matches.has(atFace[0]))
      matches.add(atFace[0])
      if (Math.abs(local.copy(atFace[0].at).applyMatrix4(inverse).x) > .5) collars++
      else cables++
    }
  }
  assert.equal(collars, 64)
  assert.equal(cables, 40)
  port.dispose()
  paint.dispose()
}

await checkObstructions()

async function measure() {
  const T = await import('three')
  const { dockMist } = await import('./yardmist.js')
  const { shadePrint, glassPrint } = await import('./yardshade.js')
  const { yardLight } = await import('./docklight.js')
  const renderer = new T.WebGLRenderer({ logarithmicDepthBuffer: true, stencil: true })
  renderer.autoClear = false
  const gl = renderer.getContext()
  const camera = new T.PerspectiveCamera(48, 1, .33, 460000)
  const root = new T.Object3D()
  // Out of range of the sea fog, contact occlusion and apron lights.
  root.position.x = 30000
  root.updateMatrix()
  const key = new T.Vector3(0, 1, 0)
  const depthTexture = new T.DepthTexture(4, 4)
  depthTexture.compareFunction = T.LessEqualCompare
  const shadow = new T.WebGLRenderTarget(4, 4, { depthTexture })
  renderer.setRenderTarget(shadow)
  renderer.clear()
  renderer.setRenderTarget(null)
  const field = new T.Data3DTexture(new Uint8Array(32), 2, 2, 2)
  field.needsUpdate = true
  const shade = {
    hillView: { value: new T.Matrix4() },
    hillDay: { value: 0 },
    hillDepth: { value: depthTexture },
  }
  const load = { millSun: { value: 0 }, millLoad: { value: 1 }, millFire: { value: 0 } }
  const flux = { value: field }
  const mist = dockMist(renderer, shade, field, .9, flux)
  if (!mist) throw Error('No 24-bit stencil surface')
  const pos = new T.Vector4()
  const source = new T.ShaderMaterial({
    uniforms: {
      pos: { value: pos },
      logFar: { value: Math.log2(camera.far + 1) },
      tone: { value: new T.Vector3() },
    },
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
      uniform float logFar;
      uniform vec3 tone;
      uniform vec4 pos;
      void main(){
        vec2 d=abs(gl_FragCoord.xy-pos.xy);
        bool bulb=max(d.x,d.y)<pos.z;
        gl_FragColor=vec4(bulb?tone:vec3(.043),1.);
        gl_FragDepth=log2(1.+(bulb?pos.w:220.))/logFar;
      }
    `,
  })
  const geometry = new T.PlaneGeometry(2, 2)
  const sheet = new T.Mesh(geometry, source)
  sheet.frustumCulled = false
  const memory = new Set()
  function run(w, h, offset = 0, depth = 220, color = [1, 1, 1], radius = 1) {
    renderer.setSize(w, h, false)
    const x = Math.floor(w / 2) + offset, y = Math.floor(h / 2)
    pos.set(x, y, radius, depth)
    source.uniforms.tone.value.set(...color)
    renderer.clear()
    renderer.render(sheet, camera)
    if (!mist.opaque(1, true)) throw Error('No depth capture')
    mist.draw(camera, root, 0, key, load, 1)
    if (renderer.getRenderTarget()) throw Error('Lost main view')
    const row = new Uint8Array(w * 4)
    gl.readPixels(0, y, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, row)
    if (gl.getError()) throw Error('GL failure')
    memory.add(renderer.info.memory.textures)
    const pixel = (i) => Array.from(row.subarray((x + i) * 4, (x + i) * 4 + 3))
    const wings = (s) => Array.from({ length: 32 }, (_, j) => pixel(s > 0 ? radius + j : -radius - j - 1)[0])
    return { left: wings(-1), right: wings(1), core: pixel(0), skirt: pixel(radius + 2) }
  }
  const phases = Array.from({ length: 16 }, (_, x) => run(256, 144, x))
  const odd = run(391, 749, 11)
  const broad = run(1512, 842, -4, 45, [1, 1, 1], 9)
  const amber = run(384, 214, 0, 120, [1, .69, .2], 6)
  const cockpit = run(256, 144, 0, 3)
  const dark = run(256, 144, 0, 220, [.37, .37, .37])
  const sky = run(256, 144, 0, 453000)
  const saved = renderer.info.memory.textures
  mist.dispose()
  if (saved !== renderer.info.memory.textures + 9) throw Error('Unreleased terminal textures')

  // A shaded pane looking into an empty structure field sees the sky.
  // A wall blocks it. Only the lit wall should return red work light.
  const wall = new T.Data3DTexture(new Uint8Array(32).fill(255), 2, 2, 2)
  wall.needsUpdate = true
  const red = new T.Data3DTexture(Uint8Array.from({ length: 32 }, (_, i) => i % 4 ? 0 : 204), 2, 2, 2)
  red.needsUpdate = true
  const pane = new T.ShaderMaterial({
    uniforms: { portMask: { value: field }, yardFlux: flux },
    vertexShader: source.vertexShader,
    fragmentShader: shadePrint + yardLight + glassPrint + `
      void main(){
        vec3 n=vec3(1.,0.,0.);
        vec3 c=portMirror(vec3(0.,1300.,-3260.),n,n,vec3(.04,.3,.81));
        gl_FragColor=vec4(c,1.);
      }
    `,
  })
  sheet.material = pane
  function reflection(mask, lamps) {
    pane.uniforms.portMask.value = mask
    flux.value = lamps
    renderer.clear()
    renderer.render(sheet, camera)
    const color = new Uint8Array(4)
    gl.readPixels(37, 28, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, color)
    if (gl.getError()) throw Error('Reflection failure')
    return [...color]
  }
  const clear = reflection(field, field), metal = reflection(wall, field), lit = reflection(wall, red)
  for (const item of [field, red, wall, shadow, source, pane, geometry, renderer]) item.dispose()
  return { phases, odd, broad, amber, cockpit, dark, sky, clear, metal, lit, memory: [...memory] }
}

await game(
  async (pilot, errors) => {
    const { p: live } = await pilot(990, 680, 0)
    const p = await surfaceKit(live, errors)
    const result = await p.evaluate(measure)
    await p.close()
    const { phases, odd, broad, amber, cockpit, dark, sky, clear, metal, lit, memory } = result
    const peaks = phases.map((r) => r.right[0])
    const drift = Math.max(...peaks) - Math.min(...peaks)
    console.log('Optics', { drift, wing: phases[0].right.slice(0, 11), clear, metal, lit, memory })
    assert(drift <= 5)
    assert.deepEqual(errors, [])
    assert.equal(memory.length, 1)
    for (const lamp of [...phases, odd, broad]) {
      assert(Math.min(...lamp.core) > 246)
      for (const wing of [lamp.left, lamp.right]) {
        assert(wing[0] > wing[12] + 4)
        for (let i = 1; i < wing.length; i++) assert(wing[i] <= wing[i - 1] + 1)
      }
    }
    assert(amber.skirt[0] > amber.skirt[1] && amber.skirt[1] > amber.skirt[2])
    for (const mask of [cockpit, dark, sky]) {
      assert.equal(new Set([...mask.left, ...mask.right]).size, 1)
    }
    assert(clear[2] > 180 && metal[2] < 32 && lit[0] > 150 && lit[2] === metal[2])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
console.log('PASS obstruction lights, lamp spread, moving point sources, depth rejection, reflections, resize and disposal')
