// A cap rests on one real triangle of the selected blossom. Pin it to all
// three corners so it can follow the same bending and hoof displacement.
import * as T from 'three'
import { jitter } from './crust.js'

export function dewSites(shape, seed) {
  const vertices = shape.attributes.position
  const points = []
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  // Store just the strip dimensions while the flower is dry. Leave space
  // at the stalk, at the tips and alongside each cut edge of a flat petal.
  for (const { start, columns, rows, kind } of shape.userData.dew || []) {
    const bell = kind === 'bell'
    const margin = bell ? 0 : 2
    for (let i = bell ? 2 : 5; i < rows; i++)
      for (let j = margin; j < columns - margin; j++) {
        const index = start + i * columns + j
        const right = index + (j === columns - 1 ? 1 - columns : 1)
        offer(index, right, index + (bell ? -columns : columns), kind)
      }
  }
  return points
  function offer(index, right, up, kind) {
    let h = (seed | 0) + 71 * index + 10007
    const rand = () => 0.5 + 0.5 * jitter(++h)
    if (rand() > (kind === 'leaf' ? 0.049 : 0.055)) return
    a.fromBufferAttribute(vertices, index)
    b.fromBufferAttribute(vertices, right)
    c.fromBufferAttribute(vertices, up)
    const centre = a.clone().multiplyScalar(0.5).addScaledVector(b, 0.25).addScaledVector(c, 0.25)
    const normal = b.clone().sub(a).cross(c.sub(a)).normalize()
    // Fewer large drops hang from the lower side of a flared rim.
    const sky = Math.min(1, Math.max(0, 0.65 + 0.66 * normal.y))
    if (rand() > 0.39 + 0.61 * sky) return
    const radius = (0.00062 + 0.0022 * rand() ** 2.4) * (0.77 + 0.23 * sky)
    if (points.some((q) => q.centre.distanceToSquared(centre) < (1.38 * (radius + q.radius)) ** 2)) return
    points.push({
      centre,
      normal,
      kind,
      vertex: index,
      right,
      up,
      radius,
      phase: rand(),
      threshold: rand(),
    })
  }
}

// Use a single small dome for all the drops. The three attributes are
// local positions of actual leaf or petal vertices, before the wind.
export function beadGeometry(shape, seed) {
  const g = new T.InstancedBufferGeometry()
  const points = dewSites(shape, seed)
  const poles = [0, 0, 1],
    index = []
  const sides = 14,
    rings = 5
  for (let j = 1; j <= rings; j++) {
    const theta = (1.68 * j) / rings
    const r = Math.sin(theta),
      z = Math.cos(theta)
    const start = poles.length / 3
    for (let k = 0; k < sides; k++) {
      const a = (k * 2 * Math.PI) / sides
      poles.push(r * Math.cos(a), r * Math.sin(a), z)
      const x = start + k,
        y = start + ((k + 1) % sides)
      if (j === 1) index.push(0, x, y)
      else index.push(x - sides, x, y, y, y - sides, x - sides)
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(poles, 3))
  g.setIndex(index)
  const v = shape.attributes.position
  for (const [attr, key] of [
    ['pin', 'vertex'],
    ['sidePoint', 'right'],
    ['endPoint', 'up'],
  ]) {
    const rows = new T.InstancedBufferAttribute(new Float32Array(points.length * 3), 3)
    let i = 0
    for (const p of points) {
      const k = p[key]
      rows.setXYZ(i++, v.getX(k), v.getY(k), v.getZ(k))
    }
    g.setAttribute(attr, rows)
  }
  g.setAttribute(
    'bead',
    new T.InstancedBufferAttribute(
      new Float32Array(points.flatMap((q) => [q.radius, q.phase, q.threshold])),
      3,
    ),
  )
  g.instanceCount = points.length
  return g
}

const vertex = (sway) => `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform mat4 pattern;
uniform float breeze;
uniform vec4 showers;
attribute vec3 pin;
attribute vec3 sidePoint;
attribute vec3 endPoint;
attribute vec3 bead;
varying vec3 localEye;
varying vec3 surface;
varying vec3 tangentUp;
varying vec3 curved;
varying float size;
vec3 anchored(vec3 point) {
  vec3 transformed=point;
  mat4 instanceMatrix=pattern;
  ${sway}
  return (modelViewMatrix*pattern*vec4(transformed,1.)).xyz;
}
void main() {
  vec3 a=anchored(pin);
  vec3 b=anchored(sidePoint);
  vec3 c=anchored(endPoint);
  vec3 x=normalize(b-a);
  vec3 z=normalize(cross(b-a,c-a));
  vec3 y=cross(z,x);
  vec3 centre=a*.5+(b+c)*.25;
  float amount=max(showers.z,showers.x*.8);
  // The same geometry may be reused at a different root. Vary the
  // amount on each cap without moving the three attachment points.
  float salt=dot(pattern[0].xz,vec2(3.02,4.27));
  float phase=6.283*bead.y+salt;
  float spread=.87+.13*sin(phase+bead.z*17.);
  float reach=.51+.33*bead.y;
  float wet=smoothstep(bead.z*.36,.47+bead.z*.48,amount);
  float tremor=sin(phase+breeze*(2.1+bead.z*2.6))*showers.x;
  size=spread*bead.x*sqrt(wet)*length(mat3(modelViewMatrix)*pattern[0].xyz);
  float height=reach+.063*tremor;
  vec3 cap=x*position.x+y*position.y;
  // Larger drops spread along the steepest slope. The inverse stretch
  // keeps the refracting normal consistent with the cap.
  vec3 uphill=viewMatrix[1].xyz;
  uphill-=z*dot(uphill,z);
  float lean=.34*clamp((size-.00076)*600.,0.,1.);
  vec3 slope=uphill*dot(uphill,cap);
  vec3 at=centre+size*(cap+lean*slope+z*(height*position.z-.047));
  curved=cap-lean*slope/(1.+lean*dot(uphill,uphill))+z*(position.z/height);
  tangentUp=z;
  surface=centre;
  localEye=at;
  gl_Position=projectionMatrix*vec4(at,1.);
  #include <logdepthbuf_vertex>
}
`

const fragment = `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D ground;
uniform vec2 raster;
uniform vec3 day;
uniform mat4 projectionMatrix;
varying vec3 localEye;
varying vec3 surface;
varying vec3 tangentUp;
varying vec3 curved;
varying float size;
void main() {
  if (raster.x<.5||size<.00004) discard;
  #include <logdepthbuf_fragment>
  vec3 normal=normalize(curved);
  vec3 ray=normalize(localEye);
  float face=max(0.,-dot(ray,normal));
  vec3 transmitted=refract(ray,normal,.7502);
  float thickness=max(0.,dot(tangentUp,localEye-surface));
  float d=min(2.4*size,thickness/max(.14,-dot(transmitted,tangentUp)));
  vec4 hit=projectionMatrix*vec4(localEye+d*transmitted,1.);
  vec2 uv=hit.xy/hit.w*.5+.5;
  vec3 colour=texture2D(ground,uv).rgb;
  vec3 reflected=reflect(ray,normal);
  vec3 sun=mat3(viewMatrix)*day;
  vec3 up=viewMatrix[1].xyz;
  float sky=dot(reflected,up);
  float angle=dot(reflected,sun);
  float fresnel=.0203+.9797*pow(1.-face,5.);
  float daylight=smoothstep(-.19,.27,day.y);
  vec3 canopy=vec3(.052,.095,.047);
  vec3 cloud=vec3(.76,.83,.94);
  vec3 light=mix(canopy,cloud,smoothstep(.12,.28,sky));
  // A bright crescent on the far side of a drop over a shaded petal.
  vec3 q=(localEye-surface-tangentUp*thickness)/max(.00001,size);
  vec3 fromLight=normalize(sun+.81*up);
  vec3 toward=fromLight-tangentUp*dot(fromLight,tangentUp);
  float radius=length(q);
  float arc=dot(q,toward);
  float band=exp2(-59.*pow(abs(radius-.56),2.));
  float caustic=band*smoothstep(.05,.42,-arc);
  float edge=1.-smoothstep(.65,1.,radius);
  vec3 behind=colour*(.62+.28*edge-.14*arc+.39*caustic);
  vec3 water=mix(behind,light*daylight,fresnel);
  float glint=pow(max(0.,angle),264.);
  float streak=pow(max(0.,dot(reflected,fromLight)),18.);
  float opening=smoothstep(.10,.68,sky)*(.17+.25*streak);
  water+=(vec3(.76,.86,1.)*opening+vec3(1.,.95,.85)*glint*.65)*daylight;
  gl_FragColor=vec4(water,1.);
}
`

// Transparent queue after the opaque petals. Capture the colour buffer on
// the GPU once, only for the wet selected tuft and only in the main view.
export function caughtRain(seed, breeze, showers, day, field, motion) {
  const raster = new T.Vector2()
  const ground = { value: null },
    pattern = { value: new T.Matrix4() }
  const caps = new Map()
  let current
  const material = new T.ShaderMaterial({
    name: 'Water on petals',
    transparent: true,
    blending: T.NoBlending,
    uniforms: {
      ...field,
      breeze,
      showers,
      day: { value: day },
      ground,
      pattern,
      raster: { value: raster },
    },
    vertexShader: motion.inputs + vertex(motion.bend),
    fragmentShader: fragment,
  })
  // The ground compiler visits hidden meshes. Queue the real material
  // without building a single cap or allocating the background texture.
  const program = new T.Mesh(new T.InstancedBufferGeometry(), material)
  program.name = 'Petal rain warmup'
  // Position presence is part of the shader variant even for an empty mesh.
  program.geometry.setAttribute('position', new T.Float32BufferAttribute([], 3))
  program.geometry.instanceCount = 0
  program.visible = false
  function clearPicture() {
    ground.value?.dispose()
    ground.value = null
    raster.set(0, 0)
  }
  function capture(renderer) {
    if (renderer.getRenderTarget()) {
      raster.set(0, 0)
      return
    }
    const w = renderer.domElement.width,
      h = renderer.domElement.height
    if (!w || !h) {
      clearPicture()
      return
    }
    if (ground.value?.image.width !== w || ground.value.image.height !== h) {
      clearPicture()
      const sheet = new T.FramebufferTexture(w, h)
      sheet.minFilter = sheet.magFilter = T.LinearFilter
      sheet.name = 'Petal colour behind rain'
      ground.value = sheet
    }
    raster.set(w, h)
    pattern.value.fromArray(this.parent.instanceMatrix.array)
    renderer.copyFramebufferToTexture(ground.value)
    material.uniformsNeedUpdate = true
  }
  function select(layer) {
    if (!(Math.max(showers?.value?.x || 0, showers?.value?.z || 0) > 0.02)) layer = undefined
    if (current?.parent === layer) return
    if (current) current.visible = false
    current = undefined
    if (!layer) {
      clearPicture()
      return
    }
    if (!caps.has(layer)) {
      const drops = new T.Mesh(beadGeometry(layer.geometry, seed), material)
      drops.name = 'Caught rain'
      drops.onBeforeRender = capture
      drops.frustumCulled = false
      drops.renderOrder = 6
      layer.add(drops)
      caps.set(layer, drops)
    }
    current = caps.get(layer)
    current.visible = true
  }
  return {
    program,
    select,
    dispose() {
      clearPicture()
      for (const [layer, drops] of caps) {
        layer.remove(drops)
        drops.geometry.dispose()
      }
      caps.clear()
      program.removeFromParent()
      program.geometry.dispose()
      material.dispose()
      current = undefined
    },
  }
}
