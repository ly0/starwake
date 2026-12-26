import * as T from 'three'
import { relativeLights as luminous } from './starlight.js'
import { hammerXY } from './hammer.js'
import { KM_UNIT } from './astrometry.js'
import { stars, starTints, lyPerUnit } from './galaxy.js'

// One light for each distant primary at its actual position. A local km
// baseline matters at arcsecond precision. Remove it in double precision
// before projecting to NDC, then let the GPU apply a compact optical PSF.
const tint = starTints.map((hex) => new T.Color(hex).convertLinearToSRGB())

export function fieldStars() {
  const count = stars.length
  const geometry = new T.BufferGeometry()
  const coords = new T.BufferAttribute(new Float32Array(3 * count), 3).setUsage(T.DynamicDrawUsage)
  const lights = new T.BufferAttribute(new Float32Array(4 * count), 4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', coords)
  geometry.setAttribute('light', lights)
  const mat = new T.ShaderMaterial({
    uniforms: { ratio: { value: 1 } },
    vertexShader: `
      attribute vec4 light;
      uniform float ratio;
      varying vec4 flux;
      void main(){
        gl_Position=vec4(position,1.);
        flux=light;
        gl_PointSize=ratio*(4.+6.*light.a);
      }`,
    fragmentShader: `
      varying vec4 flux;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r=length(p);
        float core=exp(-r*r*64.)*.96;
        float scatter=.18*exp(-r*r*5.)*(1.-smoothstep(.7,1.,r));
        vec3 col=flux.rgb*(core+scatter)+vec3(1.,.96,.88)*.47*core;
        gl_FragColor=vec4(col*flux.a,1.);
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: T.AdditiveBlending,
  })
  const points = new T.Points(geometry, mat)
  points.frustumCulled = false
  function draw(gl, camera, field, lens, ratio) {
    const home = stars[field.id],
      { r, u, f, width, height, focal } = lens
    const [x, y, z] = field.origin
    const dx = (2 * focal) / width,
      dy = (2 * focal) / height
    let total = 0
    for (const a of stars) {
      if (a === home) continue
      // A resolved primary has an actual photosphere. Do not draw the
      // catalogue point on top of it or through an intervening planet.
      const sun = field.suns?.get(a.id)
      if (sun && (sun.shadow?.full || Math.tan(sun.half) * focal * ratio >= 0.27)) continue
      const ex = a.x - home.x - x / KM_UNIT,
        ey = a.z - home.z - y / KM_UNIT,
        ez = a.y - home.y - z / KM_UNIT
      const depth = ex * f[0] + ey * f[1] + ez * f[2]
      if (!lens.spherical && depth <= 0) continue
      const vx = ex * r[0] + ey * r[1] + ez * r[2],
        vy = ex * u[0] + ey * u[1] + ez * u[2]
      const gap = Math.hypot(ex, ey, ez)
      const projected = lens.hammer ? hammerXY(vx / gap, vy / gap, depth / gap) : null
      const left = projected
        ? projected.x * dx
        : lens.spherical
          ? Math.atan2(vx, depth) * dx
          : (vx * dx) / depth
      const up = projected
        ? projected.y * dy
        : lens.spherical
          ? Math.atan2(vy, Math.hypot(vx, depth)) * dy
          : (vy * dy) / depth
      if (Math.abs(left) > 1 || Math.abs(up) > 1) continue
      const t = tint[a.star],
        d = gap * lyPerUnit
      const magnitude = home.links.includes(a.id)
        ? 1.58
        : Math.min(1.18, luminous[a.star] * (0.142 + 0.88 / (1 + d * d * 0.036)))
      coords.setXYZ(total, left, up, 0)
      lights.setXYZW(total, t.r, t.g, t.b, magnitude)
      total++
    }
    if (total) {
      coords.needsUpdate = lights.needsUpdate = true
      geometry.setDrawRange(0, total)
      mat.uniforms.ratio.value = ratio
      gl.render(points, camera)
    }
  }
  return {
    draw,
    close() {
      geometry.dispose()
      mat.dispose()
    },
  }
}
