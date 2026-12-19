// Background sources below the resolution of the all-sky plate. Keep
// directions fixed on the six faces of an inertial cube. A deeper
// exposure adds fainter sources and retains the same bright ones.
// The catalogue of reachable systems is drawn separately in longlens.
import * as T from 'three'
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const saturate = (x) => Math.min(1, Math.max(0, x))
function mix(k) {
  k = Math.imul(k ^ (k >>> 16), 0x7feb352d)
  k = Math.imul(k ^ (k >>> 15), 0x846ca68b)
  return (k ^ (k >>> 16)) >>> 0
}
export function deepField({ f, r, u, tx, ty, zx, zy, focal }, plot) {
  if (focal < 1850) return
  const rx = tx * (1.01 + Math.abs(zx)),
    ry = ty * (1.01 + Math.abs(zy))
  const spread = Math.hypot(rx, ry)
  if (spread > 0.45) return
  const ray = [0, 0, 0]
  for (let axis = 0; axis < 3; axis++) {
    const sign = Math.sign(f[axis])
    const k = Math.abs(f[axis])
    if (k + spread < 0.57735026) continue
    const a = (axis + 1) % 3,
      b = (axis + 2) % 3
    // Project the four sensor corners on each candidate face. Clamp
    // to that face so there is no duplication across the edges.
    let left = 1,
      right = -1,
      bottom = 1,
      top = -1
    for (const dx of [-rx, rx])
      for (const dy of [-ry, ry]) {
        const div = sign * (f[axis] + dx * r[axis] + dy * u[axis])
        if (div < 0.01) {
          left = bottom = -1
          right = top = 1
          continue
        }
        const x = (f[a] + dx * r[a] + dy * u[a]) / div
        const y = (f[b] + dx * r[b] + dy * u[b]) / div
        left = Math.min(left, x)
        right = Math.max(right, x)
        bottom = Math.min(bottom, y)
        top = Math.max(top, y)
      }
    if (left >= right || top <= bottom) continue
    ray[axis] = sign
    for (let n = 48; n <= focal / 20; n *= 2) {
      const firstX = Math.floor(left * n),
        lastX = Math.ceil(right * n)
      const firstY = Math.floor(bottom * n),
        lastY = Math.ceil(top * n)
      const fade = saturate((focal / n - 20) / 23)
      if ((lastX - firstX) * (lastY - firstY) > 75000) continue
      const level = mix(n ^ (axis + 7 * sign))
      for (let j = firstY; j < lastY; j++) {
        const line = level ^ Math.imul(j, 0x41c64e6d)
        for (let i = firstX; i < lastX; i++) {
          const seed = mix(line ^ Math.imul(i, 0x9e3779b1))
          const density = 1 / (1 + (i * i + j * j) / (n * n)) ** 1.5
          if ((seed >>> 16) / 65536 > 0.45 * density) continue
          const s = mix(seed + 0x967a889b)
          ray[a] = (i + ((s & 65535) + 0.5) / 65536) / n
          ray[b] = (j + ((s >>> 16) + 0.5) / 65536) / n
          const z = dot(f, ray)
          if (z <= 0) continue
          const x = dot(r, ray) / (tx * z) - zx,
            y = dot(u, ray) / (ty * z) - zy
          if (Math.abs(x) > 1.01 || Math.abs(y) > 1.01) continue
          const light = (seed & 255) / 255
          const strength = (0.18 + 0.44 * light ** 2 + 0.73 * light ** 14) * fade
          plot(x, y, strength, ((seed >>> 8) & 255) / 255)
        }
      }
    }
  }
}
export function distantCores(scene, linearOutput) {
  const max = 4096
  const elements = new Float32Array(max * 4)
  const buffer = new T.BufferAttribute(elements, 4).setUsage(T.DynamicDrawUsage)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('source', buffer)
  const ratio = { value: 1 }
  const material = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    blendEquation: T.AddEquation,
    uniforms: { linearOutput, ratio },
    vertexShader: `
       varying vec3 energy;
       uniform float ratio;
       attribute vec4 source;
       void main(){
         float power=source.z;
         gl_Position=vec4(source.xy,1.,1.);
         gl_PointSize=(4.6+14.*power)*ratio;
         energy=power*mix(vec3(.59,.78,1.),vec3(1.,.83,.62),source.w);
       }`,
    fragmentShader: `
       varying vec3 energy;
       uniform float linearOutput;
       void main(){
          vec2 v=2.*gl_PointCoord-1.;
          float r=dot(v,v);
          vec3 light=energy*(exp(-r*41.)+.16*exp(-r*5.2)+.096*exp(-abs(v.y)*23.-v.x*v.x*3.));
          if(linearOutput>.5)light=sRGBTransferEOTF(vec4(light,1.)).rgb+.032*light;
          gl_FragColor=vec4(light,0.);
       }`,
  })
  const sky = new T.Points(geometry, material)
  sky.frustumCulled = false
  sky.visible = false
  sky.renderOrder = -998
  scene.add(sky)
  let last = null
  function sync(mode, basis, z, dpr) {
    const focal = mode.longExposure
    if (!(focal >= 1850)) {
      sky.visible = false
      return
    }
    sky.visible = true
    ratio.value = dpr
    const el = basis.elements
    if (
      last &&
      last.focal === focal &&
      last.zx === z[8] &&
      last.zy === z[9] &&
      last.sx === z[0] &&
      last.sy === z[5] &&
      last.el.every((x, i) => Math.abs(x - el[i]) * focal < 0.03)
    )
      return
    last = { el: el.slice(), focal, zx: z[8], zy: z[9], sx: z[0], sy: z[5] }
    let i = 0
    deepField(
      {
        f: el.slice(6, 9),
        r: el.slice(0, 3),
        u: el.slice(3, 6),
        tx: 1 / z[0],
        ty: 1 / z[5],
        zx: z[8],
        zy: z[9],
        focal,
      },
      (x, y, energy, tint) => {
        if (i >= max) return
        buffer.setXYZW(i++, x, y, energy, tint)
      },
    )
    geometry.setDrawRange(0, i)
    buffer.needsUpdate = true
  }
  return {
    sync,
    clear: () => {
      sky.visible = false
    },
  }
}
