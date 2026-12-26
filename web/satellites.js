// The host globe is reconstructed from the flight terrain. Everything
// else stays in the survey's kilometre frame until we subtract the eye.
// The two nonstandard exercise watches rotate the light about the host,
// never the orbits or the geodetic grid.
import * as T from 'three'
import { fieldPrograms } from './fieldprograms.js'
import { celestialIndex } from './ephemerides.js'
import { unitPoint } from './geodesy.js'
import { worlds } from './regions.js'
import { parameters, surfaceLibrary, writeSphere } from './telescope.js'
import { ringLight, dustBands } from './ringlight.js'

const { max, min, hypot, sqrt } = Math
const fixed = (center) => new T.Vector3(center[0], center[2], center[1])

// A training watch may put this body into the penumbra of a different
// member of the system. Recompute the local cone in receiver radii. Use
// the same finite-photosphere shader as the optical survey.
export function penumbra(q, bodies, source) {
  let best,
    strength = -Infinity
  const ax = new T.Vector3(),
    v = new T.Vector3()
  for (const b of bodies) {
    if (q === b) continue
    ax.subVectors(b.offset, source.offset)
    const h = ax.length()
    if (h <= b.radius + source.radius) continue
    ax.multiplyScalar(1 / h)
    v.subVectors(q.offset, b.offset)
    const u = v.dot(ax)
    if (u <= 0) continue
    v.addScaledVector(ax, -u)
    const t = (source.radius + b.radius) / h
    const gap = b.radius + q.radius + t * u - v.length() * sqrt(1 - t * t)
    if (gap <= 0) continue
    const weight = gap / (b.radius + q.radius + t * u)
    if (weight <= strength) continue
    strength = weight
    best = {
      by: b.way,
      axis: ax.clone(),
      impact: v.clone().multiplyScalar(1 / q.radius),
      depth: u / q.radius,
      scale: q.radius / h,
      r: b.radius / q.radius,
      source: source.radius / h,
    }
  }
  return best
}
export function skyFamily(chart) {
  if (!Number.isInteger(chart.way) || !Number.isInteger(chart.sector) || !chart.sun) return
  const index = celestialIndex(chart.sector, chart.way)
  const current = index?.current
  if (!current || current.sun) return
  const origin = fixed(current.center)
  const light = {
    radius: index.all[0].r,
    offset: new T.Vector3(...unitPoint(chart.sun)).multiplyScalar(origin.length()),
  }
  const all = index.all
    .filter((b) => !b.sun)
    .map((b) => {
      const offset = fixed(b.center).sub(origin)
      const xyz = offset.clone().sub(light.offset)
      const dist = xyz.length()
      const q = {
        host: chart.sector,
        key: b.key,
        name: index.star.name + ' ' + b.code,
        code: b.code,
        kind: b.kind,
        way: b.host,
        type: b.moon ? 'moon' : 'planet',
        no: b.no,
        moon: b.moon,
        terrain: b.terrain,
        radius: b.r,
        offset,
        xyz: xyz.toArray(),
        tint: b.tint,
        light: xyz.normalize().negate().toArray(),
        here: b === current,
        fractured: b.broken,
        range: dist,
      }
      q.dust = dustBands(q, true)
      return q
    })
  const pictures = new Set()
  const bodies = all.filter((q) => !q.here)
  for (const q of bodies) {
    q.shadow = penumbra(q, all, light)
    // At worst 16x magnification, keep surface maps for all moons
    // in the local family and for resolved nearby planets.
    q.detailed = q.no === current.no || q.radius / max(1, q.offset.length() - current.r - 260) > 0.000048
    if (q.detailed) pictures.add(worlds[q.terrain].map)
  }
  return { id: chart.sector, light, bodies, all, origin, pictures, home: current }
}

export function skyDirection(body, eye) {
  const p = body.offset.clone().sub(eye)
  const distance = p.length()
  const radius = min(1, body.radius / max(0.000001, distance))
  const n = p.multiplyScalar(1 / max(0.000001, distance))
  return { n, distance, radius, phase: (1 - n.dot(new T.Vector3(...body.light))) * 0.5 }
}

// Bounds are tangents to a unit sphere in the XZ and YZ planes, not
// a radius added to a projected centre. A near planet can fill the
// image even when its centre lies outside the view.
function windowSpan(d, forward, r, scale, shift, length) {
  const a = forward * forward - r * r
  if (a < 1e-10) return [0, length]
  const width = r * sqrt(max(0, d * d + a))
  const origin = d * forward
  const lo = length * (0.5 + 0.5 * (((origin - width) * scale) / a - shift))
  const hi = length * (0.5 + 0.5 * (((origin + width) * scale) / a - shift))
  return [max(0, Math.floor(lo - 4)), min(length, Math.ceil(hi + 4))]
}
export function skyView(family, uniforms, cam, w, h) {
  const frame = uniforms.globalFrame.value
  const eye = new T.Vector3(cam.position.x, uniforms.worldR.value + uniforms.heightEye.value, cam.position.z)
    .applyMatrix3(frame)
    .multiplyScalar(0.001)
  const vertical = eye.clone().normalize()
  const dip = sqrt(max(0, 1 - ((0.001 * uniforms.worldR.value) / eye.length()) ** 2))
  const view = new T.Matrix3().setFromMatrix4(cam.matrixWorldInverse).multiply(frame.clone().transpose())
  const m = cam.projectionMatrix.elements
  const focal = (h * m[5]) / 2
  const visible = []
  for (const q of family.bodies) {
    const { n, distance, radius, phase } = skyDirection(q, eye)
    const rim = radius * (q.dust ? 2.23 : 1.32)
    if (n.dot(vertical) + rim + dip < -4 / focal) continue
    const local = n.clone().applyMatrix3(view)
    const forward = -local.z
    if (forward <= -rim) continue
    const size = (radius * focal) / max(0.012, forward)
    // Do not pay for light fainter than a single channel step. The
    // point-spread tail approaches zero before a quad is retired.
    if (size < 0.019) continue
    const [l, r] = windowSpan(local.x, forward, rim, m[0], m[8], w)
    const [b, t] = windowSpan(local.y, forward, rim, m[5], m[9], h)
    if (l >= r || b >= t) continue
    visible.push({ q, n, phase, distance, radius, size, l, b, r, t })
  }
  return visible.sort((a, b) => b.distance - a.distance)
}

const vertex = `
varying vec2 xy;
uniform vec2 film;
uniform vec4 bounds,plateBox;
void main(){
 vec2 pixel=mix(bounds.xy,bounds.zw,position.xy*.5+.5);
 xy=pixel*(2./film)-1.;
 gl_Position=vec4((pixel-plateBox.xy)*(2./plateBox.zw)-1.,0.,1.);
}
`
const fragment =
  surfaceLibrary +
  ringLight +
  `
uniform mat3 cosmicRay;
uniform float apparent,illuminated,detailed;
void main(){
 vec3 ray=normalize(cosmicRay*vec3(xy,-1.));
 float cosine=dot(ray,center);
 if(cosine<=.0&&dust<=0.)discard;
 vec3 contact=cross(ray,cross(ray,center))/radius;
 float r=length(contact);
 float depth=1.-r*r;
 if(r>(dust>0.?2.23:1.36)+3./apparent)discard;
 vec3 n=normalize(contact-ray*sqrt(max(0.,depth)));
 vec4 disc=vec4(0.);
 if(cosine>.0){
   if(r<=1.32+aa&&apparent>.6){
     if(detailed>.5)disc=planetAt(r,n,ray,depth/(1.+r));
     else {
       float beam=.099+1.18*pow(max(.0,dot(n,toSun)),.58)*shadowLight(n);
       disc=vec4(ink*beam,smoothstep(-aa,aa,1.-r));
     }
   }
   if(apparent<2.){
     // Preserve angular area as a far planet becomes smaller than a pixel.
     float k=apparent*apparent;
     float width=.773+.526*k;
     float profile=exp(-r*r*k/width)*min(1.,k/width);
     float a=acos(clamp(2.*illuminated-1.,-1.,1.));
     float phase=(sin(a)+(PI-a)*cos(a))/PI;
     float mixPSF=1.-smoothstep(.6,2.,apparent);
     float alpha=mix(disc.a,profile,mixPSF);
     vec3 flux=mix(disc.a*disc.rgb,profile*ink*(.09+1.29*phase*shadowLight(vec3(0.))),mixPSF);
     disc=vec4(flux/max(.00001,alpha),alpha);
   }
 }
 if(dust>0.){
   vec3 pole=vec3(sin(tilt),cos(tilt),0.);
   if(depth>0.)disc.rgb*=shadeFromRings(n,pole);
   disc=overRings(disc,ray,contact,pole,cosine,depth);
 }
 if(disc.a<.0001)discard;
 // Keep cool detail in the snow near the bright limb. Store
 // premultiplied radiance for the sky and stellar occultation passes.
 vec3 rgb=max(vec3(0.),disc.rgb*boost);
 rgb=rgb/(.91+.215*rgb);
 gl_FragColor=vec4(rgb*disc.a,disc.a);
}
`

// A single cropped, unmipped image. The physical pixel origins stay
// integral, so changing the bounding box does not resample the edge.
export const transit = `
uniform sampler2D satellitePlate;
uniform vec4 satelliteBox;
vec4 transitLight(){
 vec2 p=gl_FragCoord.xy-satelliteBox.xy;
 if(any(lessThan(p,vec2(0.)))||any(greaterThanEqual(p,satelliteBox.zw)))return vec4(0.);
 return texture2D(satellitePlate,p/satelliteBox.zw);
}
`
export function satelliteLayer(family, u, assets) {
  const map = u.satellitePlate,
    box = u.satelliteBox.value
  const shape = new T.PlaneGeometry(2, 2)
  const plate = new T.WebGLRenderTarget(2, 2, {
    depthBuffer: false,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    generateMipmaps: false,
  })
  plate.texture.name = 'Light of the planetary system'
  const v = Object.fromEntries(Object.entries(parameters()).map(([k, value]) => [k, { value }]))
  const size = new T.Vector2()
  const source = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      ...v,
      film: { value: size },
      cosmicRay: { value: new T.Matrix3() },
      bounds: { value: new T.Vector4() },
      plateBox: u.satelliteBox,
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    premultipliedAlpha: true,
  })
  const common = source.uniforms
  for (const key of ['apparent', 'illuminated', 'detailed']) common[key] = { value: 0 }
  const brush = new T.Mesh(shape, source)
  const camera = new T.Camera()
  brush.frustumCulled = false
  const clear = new T.Color()
  const texture = (name) => assets.picture(name) || assets.ground
  // Ring and weather samplers reside in shared caches. Clone only the
  // texture descriptors when this camera first needs one. Disposal in a
  // yard must not disturb the optical telescope on a second renderer.
  const borrowed = new Map()
  function privateTexture(tex) {
    if (!tex) return null
    if (!borrowed.has(tex)) {
      const copy = tex.clone()
      copy.needsUpdate = true
      borrowed.set(tex, copy)
    }
    return borrowed.get(tex)
  }
  function observe(gl, cam) {
    gl.getDrawingBufferSize(size)
    aureoles(family, u, cam)
    const views = skyView(family, u, cam, size.x, size.y)
    if (!views.length) {
      box.set(0, 0, 0, 0)
      return
    }
    let l = size.x,
      b = size.y,
      r = 0,
      t = 0
    for (const s of views) {
      l = min(l, s.l)
      b = min(b, s.b)
      r = max(r, s.r)
      t = max(t, s.t)
    }
    const extent = (n, k) => min(k, 2 ** Math.ceil(Math.log2(max(64, n))))
    const width = max(plate.width, extent(r - l, size.x)),
      height = max(plate.height, extent(t - b, size.y))
    if (width !== plate.width || height !== plate.height) plate.setSize(width, height)
    map.value = plate.texture
    box.set(l, b, width, height)
    common.cosmicRay.value.multiplyMatrices(u.globalFrame.value, u.lookRay.value)
    const old = gl.getRenderTarget(),
      face = gl.getActiveCubeFace(),
      mip = gl.getActiveMipmapLevel()
    const alpha = gl.getClearAlpha(),
      auto = gl.autoClear
    gl.getClearColor(clear)
    try {
      gl.autoClear = false
      gl.setRenderTarget(plate)
      gl.setClearColor(0, 0)
      gl.clear(true, false, false)
      for (const s of views) {
        const q = s.q
        common.bounds.value.set(s.l, s.b, s.r, s.t)
        common.illuminated.value = s.phase
        common.apparent.value = s.size
        common.detailed.value = +q.detailed
        q.half = Math.asin(s.radius)
        writeSphere(v, family, q, s.n.toArray(), texture, s.size, 1)
        v.dust.value = q.dust
        v.strata.value = privateTexture(v.strata.value)
        v.weather.value = privateTexture(v.weather.value)
        const shadow = q.shadow
        if (shadow) {
          v.shadowAxis.value.set(...shadow.axis.toArray(), shadow.depth)
          v.shadowMiss.value.set(...shadow.impact.toArray(), shadow.r)
          v.shadowScale.value.set(shadow.scale, shadow.source)
        } else v.shadowAxis.value.w = 0
        source.uniformsNeedUpdate = true
        gl.render(brush, camera)
      }
    } finally {
      gl.setRenderTarget(old, face, mip)
      gl.setClearColor(clear, alpha)
      gl.autoClear = auto
    }
  }
  return {
    family,
    observe,
    prepare(gl) {
      // The linear plate and the display use different program keys.
      // Queue the actual pass and restore the caller before waiting.
      const old = gl.getRenderTarget(),
        face = gl.getActiveCubeFace(),
        mip = gl.getActiveMipmapLevel()
      try {
        gl.setRenderTarget(plate)
        return fieldPrograms(gl, brush, camera)
      } finally {
        gl.setRenderTarget(old, face, mip)
      }
    },
    dispose() {
      box.set(0, 0, 0, 0)
      map.value = null
      shape.dispose()
      source.dispose()
      plate.dispose()
      for (const item of borrowed.values()) item.dispose()
      borrowed.clear()
    },
  }
}

// Four bright bodies are sufficient to describe the wide scatter lobe.
// Select them by apparent flux on the whole sky, so looking away does
// not switch off an out-of-frame source at a screen boundary.
export const satelliteAir = `
 uniform vec4 companionLight[4],brightLimb[4];
 vec3 throughHaze(vec3 ray,float path){
  vec3 col=vec3(0.);
  for(int j=0;j<4;j++){
    vec4 lamp=companionLight[j];
    vec4 sunward=brightLimb[j];
    if(sunward.w<=0.||dot(ray,lamp.xyz)<.57)continue;
    vec3 across=ray-lamp.xyz*dot(ray,lamp.xyz);
    float d=length(across);
    float extent=clamp(lamp.w,.0003,.106);
    float k=max(0.,d-lamp.w)/(.0039+extent*.63);
    if(k>=24.)continue;
    float limb=.761+.62*dot(across/max(.00001,d),sunward.xyz);
    float haze=(.73*exp(-1.48*k)+.27*exp(-.274*k))*(1.-smoothstep(19.,24.,k));
    col+=vec3(.77,.89,1.)*limb*sunward.w*haze;
  }
  return col*path*exp(-path*.52);
 }
`
export function skyLamps() {
  const slots = () => ({ value: Array.from({ length: 4 }, () => new T.Vector4()) })
  return { companionLight: slots(), brightLimb: slots() }
}
function aureoles(family, uniforms, cam) {
  if (!uniforms.companionLight) return
  const axes = uniforms.companionLight.value,
    limbs = uniforms.brightLimb.value
  for (const p of limbs) p.w = 0
  if (uniforms.heightEye.value > 120000 || uniforms.groundAir.value <= 0.0) return
  const frame = uniforms.globalFrame.value
  const eye = new T.Vector3(cam.position.x, uniforms.worldR.value + uniforms.heightEye.value, cam.position.z)
    .applyMatrix3(frame)
    .multiplyScalar(0.001)
  const row = []
  for (const q of family.bodies) {
    if (!q.detailed) continue
    const { n, phase, radius } = skyDirection(q, eye)
    const shadow = q.shadow
    let transmission = 1
    if (shadow) {
      const umbra = shadow.r - shadow.depth * (shadow.source - shadow.scale * shadow.r)
      const difference = shadow.impact.length() - umbra
      transmission = T.MathUtils.smoothstep(difference, -1, 1)
    }
    const angle = Math.acos(max(-1, min(1, 2 * phase - 1)))
    const factor = (Math.sin(angle) + (Math.PI - angle) * Math.cos(angle)) / Math.PI
    const energy = transmission * factor * min(1.45, (radius / 0.014) ** 1.55)
    if (energy > 0.0001) row.push({ n, radius, energy, q })
  }
  row.sort((a, b) => b.energy - a.energy)
  for (let j = 0; j < min(row.length, 4); j++) {
    const { n, radius, q, energy } = row[j]
    const s = new T.Vector3(...q.light)
    s.addScaledVector(n, -n.dot(s))
    axes[j].set(...n.toArray(), radius)
    limbs[j].set(...s.toArray(), 0.244 * energy)
  }
}
