import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { field, resolution, width } from '../web/poolflow.js'
import { jets } from '../web/cascadejets.js'
import { stats } from '../tools/ship/plunge.mjs'

assert.equal(jets.length, 28)
assert.equal(resolution, 128)
assert.equal(width, 112)
const packed = Buffer.from(field, 'base64')
assert.equal(packed.length, 4 * resolution ** 2)
assert(stats.wet > 11000 && stats.wet < 15000 && stats.faces > 80)
assert(stats.iter > 50 && stats.iter < 900)
assert(stats.returns > 70 && stats.peak[0] > 1 && stats.peak[1] > 1)
assert(stats.mix[0] > 500 && stats.mix[1] > 500)
const groups = [0, 0, 0, 0]
let fast = 0,
  slow = 0,
  landward = 0,
  wake = 0,
  side = 0
for (let i = 0; i < packed.length; i += 4) {
  const u = packed[i] - 128,
    v = packed[i + 1] - 128
  const tx = ((i / 4) % resolution) - 63.5,
    tz = Math.floor(i / (4 * resolution)) - 63.5
  const speed = Math.hypot(u, v)
  if (speed > 7) groups[Number(u > 0) + 2 * Number(v > 0)]++
  if (speed > 38) fast++
  if (speed < 7) slow++
  if (tz < -23 && v < -3 && Math.abs(tx) < 7) landward++
  if (tz > 18 && packed[i + 3] > packed[i + 2] + 4) wake++
  if (Math.abs(tx) > 21 && packed[i + 2] > 20) side++
}
console.log({ groups, fast, slow, landward, wake, side })
assert(groups.every((n) => n > 300))
assert(fast > 90 && slow > 1800)
assert(landward > 15 && wake > 90 && side > 90)
await game(
  async (pilot, errors) => {
    const { p } = await pilot(912, 704, 0)
    const sample = await p.evaluate(render)
    console.log(sample)
    assert(sample.ranges.every((v) => v > 0))
    assert(sample.wrap < 1 && sample.end < 1)
    assert(sample.spread > 32000 && sample.solid > 2000 && sample.dry === 0)
    assert(sample.flowing > sample.short * 2 && sample.flowing > 30000)
    const separation = await p.evaluate(surface)
    console.log(separation)
    assert.equal(separation.samples, 12 * 256 * 256)
    assert.equal(separation.submerged, 0)
    assert(separation.trough > 0 && separation.trough < 0.174)
    assert(Math.abs(separation.follow - 0.84) < 0.012)
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
async function render() {
  const T = await import('three')
  const { currents, samplePool, poolFragment, backtrace } = await import('./plunge.js')
  const gl = new T.WebGLRenderer()
  const width = 512,
    target = new T.WebGLRenderTarget(width, width)
  const pool = currents()
  const geom = new T.PlaneGeometry(2, 2)
  const mat = new T.ShaderMaterial({
    defines: { BASIN: 1 },
    uniforms: { pool: { value: pool }, age: { value: 0 } },
    vertexShader: 'void main(){gl_Position=vec4(position,1.);}',
    fragmentShader: `
      uniform float age;
      ${samplePool}
      vec2 cells(vec3 st){
        vec3 v=6.28318530718*st;
        return vec2(.5)+.168*sin(v.xy*11.+2.*sin(v.yz*4.))+.097*cos(v.zx*21.+v.yz*6.);
      }
      ${backtrace}
      void main(){
        vec2 point=(gl_FragCoord.xy/512.-.5)*104.;
        vec4 detail=vec4(point,0.,0.);
        float alpha=1.-smoothstep(37.,51.,length(point));
        vec3 foam=vec3(.82,.93,.99),light=vec3(1.),color=vec3(0.);
        float sun=1.,sky=1.;
        ${poolFragment}
        gl_FragColor=vec4(color,alpha);
      }
    `,
  })
  try {
    const m = new T.Mesh(geom, mat),
      scene = new T.Scene(),
      cam = new T.Camera()
    m.frustumCulled = false
    scene.add(m)
    gl.setRenderTarget(target)
    function draw(time) {
      mat.uniforms.age.value = time
      gl.render(scene, cam)
      const pixels = new Uint8Array(width * width * 4)
      gl.readRenderTargetPixels(target, 0, 0, width, width, pixels)
      return pixels
    }
    const base = draw(0),
      end = draw(128),
      left = draw(127.999),
      right = draw(0.001),
      later = draw(0.9)
    let wrap = 0,
      short = 0,
      flowing = 0,
      spread = 0,
      solid = 0,
      dry = 0,
      limit = 0
    const ranges = [0, 0, 0, 0]
    for (let i = 3; i < base.length; i += 4) {
      const x = ((((i - 3) / 4) % width) + 0.5) / width - 0.5,
        z = (Math.floor(i / 4 / width) + 0.5) / width - 0.5
      if (base[i] > 0 && (z < -0.37 || Math.hypot(x, z) > 0.493)) dry++
      if (base[i] > 5 && base[i] < 243) spread++
      if (base[i] >= 210) solid++
      if (base[i] > 70) ranges[Number(x > 0) + 2 * Number(z > 0)]++
      limit += Math.abs(base[i] - end[i])
      wrap += Math.abs(left[i] - right[i])
      if (Math.abs(right[i] - base[i]) > 3) short++
      if (Math.abs(later[i] - base[i]) > 3) flowing++
    }
    return { ranges, wrap: wrap / width ** 2, end: limit / width ** 2, short, flowing, spread, solid, dry }
  } finally {
    pool.dispose()
    mat.dispose()
    geom.dispose()
    target.dispose()
    gl.dispose()
  }
}

// Project the real basin mesh over two diagonals of a 4 m water grid,
// then rotate and crossfade the lake's tangent frame under the camera.
// A fixed foam mesh leaves blue holes as the crest passes through it.
async function surface() {
  const T = await import('three')
  const { swellVertex } = await import('./underfoot.js')
  const { currents, samplePool, poolVertex } = await import('./plunge.js')
  const { pourGeometry } = await import('./outfall.js')
  const pool = currents()
  const geo = pourGeometry('BASIN')
  const uniforms = {
    pool: { value: pool },
    age: { value: 0 },
    lakeMatrix: { value: new T.Matrix4() },
    seaPhase: { value: new T.Vector2() },
    priorSeaPhase: { value: new T.Vector2() },
    seaCenter: { value: new T.Vector2(24, 46) },
    formerWeight: { value: 0 },
    stoneAxes: { value: new T.Matrix3() },
    formerAxes: { value: new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationY(1.49)) },
  }
  const shared = `
    uniform mat4 lakeMatrix;
    uniform mat3 stoneAxes,formerAxes;
    const float worldR=3000000.;
    uniform float age,formerWeight;
    uniform vec2 seaPhase,priorSeaPhase,seaCenter;
    varying vec2 mark;
    varying float level;
    ${swellVertex}
  `
  const mat = new T.ShaderMaterial({
    uniforms,
    defines: { BASIN: 1 },
    vertexShader: `
      ${shared}
      ${samplePool}
      float turn(float t,float cycles){return 6.28318530718*t*(cycles/128.);}
      void main(){
        float extent=56.574,alpha=1.;
        vec3 point;
        vec4 detail;
        ${poolVertex}
        mark=post;
        level=point.y;
        gl_Position=vec4(position.xy/52.,0.,1.);
      }
    `,
    fragmentShader: `
      ${shared}
      float h(vec2 idx){
        vec2 ground=idx*4.-seaCenter;
        return mix(wavePost(seaPhase,stoneAxes,ground,seaCenter),wavePost(priorSeaPhase,formerAxes,ground,seaCenter),formerWeight);
      }
      void main(){
        vec2 v=(mark+seaCenter)/4.;
        vec2 k=floor(v),w=fract(v);
        vec2 c=vec2(1.,0.);
        float floorLevel=h(k),a=h(k+c),b=h(k+c.yx),ceiling=h(k+1.);
        float da=w.x+w.y<=1.?floorLevel*(1.-w.x-w.y)+a*w.x+b*w.y:ceiling*(w.x+w.y-1.)+a*(1.-w.y)+b*(1.-w.x);
        float db=min(w.x,w.y)*ceiling+(1.-max(w.x,w.y))*floorLevel+abs(w.x-w.y)*(w.x>w.y?a:b);
        float gap=level-max(da,db);
        gl_FragColor=vec4(gap,gap<=0.?1.:0.,(level+1.)*.43,1.);
      }
    `,
  })
  const scene = new T.Scene(),
    mesh = new T.Mesh(geo, mat),
    gl = new T.WebGLRenderer(),
    cam = new T.Camera()
  mesh.frustumCulled = false
  scene.add(mesh)
  const target = new T.WebGLRenderTarget(256, 256)
  const pixels = new Uint8Array(256 * 256 * 4)
  let samples = 0,
    submerged = 0,
    trough = 1
  gl.setRenderTarget(target)
  try {
    for (let i = 0; i < 12; i++) {
      const t = i * 0.857
      uniforms.age.value = t
      uniforms.formerWeight.value = (i % 4) / 3
      uniforms.seaPhase.value.set(t * 1.43, t)
      uniforms.priorSeaPhase.value.set(0.22 + t * 1.43, 3 + t)
      mesh.rotation.y = i * 0.849
      gl.render(scene, cam)
      gl.readRenderTargetPixels(target, 0, 0, 256, 256, pixels)
      for (let j = 0; j < pixels.length; j += 4) {
        if (!pixels[j + 3]) continue
        samples++
        submerged += Number(pixels[j + 1] > 0)
        trough = Math.min(trough, pixels[j] / 255)
      }
    }
    // Hold the grid and spray clock fixed. Centre the wave origin on
    // the sampled texel and invert the two phases simultaneously.
    mesh.rotation.y = 0
    uniforms.age.value = 0
    uniforms.formerWeight.value = 0
    uniforms.seaCenter.value.set(52 / 256, 56.574 + 52 / 256)
    function level(phase) {
      uniforms.seaPhase.value.set(phase, phase)
      gl.render(scene, cam)
      gl.readRenderTargetPixels(target, 128, 128, 1, 1, pixels)
      return pixels[2] / (0.43 * 255) - 1
    }
    return { samples, submerged, trough, follow: level(Math.PI / 2) - level(-Math.PI / 2) }
  } finally {
    gl.dispose()
    target.dispose()
    geo.dispose()
    mat.dispose()
    pool.dispose()
  }
}
