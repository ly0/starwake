// Small reef fish live in the top few metres of the water column. One
// orbit has a leader and offset files, each sampling a different part of
// a curved path. An absolute clock keeps them swimming through camera
// cuts, worker restarts and changes of detail.
import * as T from 'three'
import { apparentShelf } from './waterlens.js'
import { smooth } from './geodesy.js'
const { sin, cos, hypot, abs } = Math
export const shoalRadius = 146

export function voyage(lane, time) {
  const { bearing, angle, rate, hue } = lane
  const a = bearing + time * rate
  const p = angle + 2.19 * a,
    q = 6.17 * a - hue * 9.71
  return {
    heading: a + 0.075 * sin(p) + 0.031 * sin(q),
    speed: rate * (1 + 0.075 * 2.19 * cos(p) + 0.031 * 6.17 * cos(q)),
    x: cos(angle),
    z: sin(angle),
    sign: Math.sign(rate),
    wobble: time * 0.78 + angle,
  }
}

// Resolve the path tangent including lateral slip and depth variation.
// The inside file shortens its stride while the outside file speeds up.
export function swim(lane, w, j, radius, out) {
  const row = Math.floor((j + 2) / 3)
  const rank = j ? ((j - 1) % 3) - 1 : 0
  const phase = j * 2.39996 + lane.bearing
  const shuffle = w.wobble + j * 4.41
  const delay = row * 1.34 + rank * 0.43 + 0.045 * sin(shuffle)
  const u = w.heading - (w.sign * delay) / lane.track
  const du = w.speed - (w.sign * 0.045 * 0.78 * cos(shuffle)) / lane.track
  const a = 2 * u + 0.45 * lane.angle,
    b = phase + 0.917 * w.wobble
  const r = lane.track + 0.856 * rank + 0.17 * sin(a) + 0.078 * sin(b)
  const dr = 0.34 * du * cos(a) + 0.078 * 0.917 * 0.78 * cos(b)
  const s = sin(u),
    c = cos(u)
  const along = r * c,
    across = r * s * lane.stretch
  const de = dr * c - r * s * du,
    dn = (dr * s + r * c * du) * lane.stretch
  const x = along * w.x - across * w.z,
    z = along * w.z + across * w.x
  const v = hypot(de, dn)
  const delta = phase + w.wobble * 1.24
  const depth = 0.07 * rank + 0.145 * sin(u * 3.17) + 0.088 * sin(delta)
  const rise = 0.145 * 3.17 * du * cos(u * 3.17) + 0.088 * 0.78 * 1.24 * cos(delta)
  out.x = lane.x + x
  out.z = lane.z + z
  out.y = lane.y - depth - (x * (lane.x + 0.5 * x) + z * (lane.z + 0.5 * z)) / radius
  out.forwardX = (de * w.x - dn * w.z) / v
  out.forwardZ = (de * w.z + dn * w.x) / v
  out.slope = -rise / v
  out.lean = -w.sign * (0.07 + 0.126 * v) + 0.115 * sin(shuffle)
  out.speed = v
  out.length = lane.size * (0.527 + 0.069 * cos(phase))
  out.tint = 0.64 * lane.hue + 0.18 + 0.18 * sin(phase)
  out.beat = phase + w.wobble * (18.61 + 1.43 * sin(phase)) + 4.3 * w.sign * w.heading
  out.lash = 0.72 + 0.22 * v
  return out
}

// Model space has the snout along +Z. Each paired fin has a shoulder
// attachment, a ribbed membrane, a leading ray and a trailing edge.
export function silverside() {
  const vertices = [],
    paint = [],
    faces = []
  function vertex(x, y, z, kind = 0, f = 0) {
    paint.push(kind, f)
    vertices.push(x, y, z)
    return vertices.length / 3 - 1
  }
  function strip(a, b, next, prev) {
    faces.push(a, b, next, a, next, prev)
  }
  const steps = 16
  const ribs = [
    [0.476, 0.003, 0.003, -0.004],
    [0.459, 0.026, 0.026, 0.001],
    [0.411, 0.045, 0.058, 0.008],
    [0.355, 0.06, 0.083, 0.009],
    [0.296, 0.071, 0.101, 0.011],
    [0.21, 0.079, 0.107, 0.012],
    [0.127, 0.077, 0.105, 0.015],
    [0.016, 0.069, 0.094, 0.017],
    [-0.104, 0.051, 0.072, 0.014],
    [-0.19, 0.033, 0.047, 0.011],
    [-0.25, 0.022, 0.03, 0.007],
    [-0.302, 0.018, 0.021, 0.006],
    [-0.342, 0.006, 0.01, 0.005],
  ]
  for (const [i, [z, w, h, o]] of ribs.entries())
    for (let j = 0; j < steps; j++) {
      const a = (j * Math.PI * 2) / steps
      const k = vertex(w * sin(a), o + h * cos(a), z, 0, w)
      const v = i * steps + ((j + 1) % steps)
      if (i) strip(k - steps, v - steps, v, k)
    }
  for (let j = 1; j < steps - 1; j++) {
    faces.push(0, j + 1, j)
    const k = (ribs.length - 1) * steps
    faces.push(k, k + j, k + j + 1)
  }
  function fin(inner, edge, kind) {
    let key
    for (let i = 0; i < inner.length; i++) {
      const a = vertex(...inner[i], kind, 0)
      const b = vertex(...edge[i], kind, 1)
      if (i) strip(key, a, b, key + 1)
      key = a
    }
  }
  for (const side of [-1, 1]) {
    // A narrow fork on the caudal peduncle.
    fin(
      [
        [0, 0.004, -0.307],
        [0, 0.006 + side * 0.011, -0.306],
        [0, 0.004 + side * 0.019, -0.294],
        [0, 0.003 + side * 0.022, -0.272],
      ],
      [
        [0, 0.004, -0.374],
        [0, 0.005 + side * 0.041, -0.41],
        [0, 0.005 + side * 0.155, -0.523],
        [0, 0.005 + side * 0.12, -0.45],
      ],
      1,
    )
    fin(
      [
        [side * 0.057, 0.032, 0.263],
        [side * 0.071, 0.019, 0.218],
        [side * 0.068, -0.002, 0.177],
        [side * 0.047, -0.004, 0.114],
      ],
      [
        [side * 0.088, 0.027, 0.245],
        [side * 0.177, 0.012, 0.041],
        [side * 0.158, -0.015, 0.033],
        [side * 0.096, -0.032, 0.107],
      ],
      2,
    )
    fin(
      [
        [0.039 * side, -0.067, 0.117],
        [0.044 * side, -0.048, 0.028],
        [0.034 * side, -0.046, -0.025],
      ],
      [
        [0.061 * side, -0.093, 0.072],
        [0.105 * side, -0.104, -0.095],
        [0.058 * side, -0.071, -0.064],
      ],
      2,
    )
  }
  fin(
    [
      [0, 0.096, 0.195],
      [0, 0.111, 0.14],
      [0, 0.094, 0.022],
      [0, 0.078, -0.093],
      [0, 0.037, -0.196],
    ],
    [
      [0, 0.142, 0.114],
      [0, 0.167, 0.051],
      [0, 0.134, -0.059],
      [0, 0.086, -0.162],
      [0, 0.044, -0.224],
    ],
    1,
  )
  fin(
    [
      [0, -0.064, 0.038],
      [0, -0.062, -0.067],
      [0, -0.021, -0.215],
    ],
    [
      [0, -0.107, -0.042],
      [0, -0.112, -0.145],
      [0, -0.028, -0.239],
    ],
    1,
  )
  const sphere = new T.SphereGeometry(1, 10, 6)
  for (const side of [-1, 1]) {
    const base = vertices.length / 3
    const attr = sphere.attributes.position
    for (let i = 0; i < attr.count; i++) {
      const x = attr.getX(i),
        y = attr.getY(i),
        z = attr.getZ(i)
      vertex(
        0.052 * side + 0.024 * x,
        0.049 + 0.024 * y,
        0.367 + 0.024 * z,
        3,
        side * x * 0.8 + y * 0.59 + z * 0.12,
      )
    }
    for (const index of sphere.index.array) faces.push(index + base)
  }
  sphere.dispose()
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('scaleBand', new T.Float32BufferAttribute(paint, 2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

const vertexSkin = `
  attribute vec4 fishSite,fishAxis,fishMotion;
  attribute vec2 scaleBand;
  varying vec4 restFish;
  varying vec2 finSeed;
  vec2 wag(float s) {
    float a=fishMotion.x-4.16*s;
    float f=.006+.121*s*s;
    return fishMotion.y*vec2(f*sin(a),4.16*f*cos(a)-.242*s*sin(a));
  }
  float shorten(float x){return 1.-sqrt(max(.01,1.-x*x));}
  void poseFish(out vec3 tip,out vec3 n){
     vec3 f=normalize(vec3(fishAxis.x,fishAxis.z,fishAxis.y));
     vec3 r=vec3(fishAxis.y,0.,-fishAxis.x);
     vec3 up=cross(f,r);
     vec2 tilt=vec2(cos(fishAxis.w),sin(fishAxis.w));
     mat3 school=mat3(tilt.x*r-tilt.y*up,tilt.x*up+tilt.y*r,f);
     float s=.476-position.z;
     vec2 spine=wag(s);
     // Integrate the projected backbone with the same tangent used
     // to turn the transverse sections. The tail cannot stretch on turns.
     float loss=shorten(spine.y);
     float off=s*(shorten(wag(0.).y)+4.*shorten(wag(.5*s).y)+loss)/6.;
     mat3 curve=mat3(1.-loss,0.,-spine.y,0.,1.,0.,spine.y,0.,1.-loss);
     vec3 body=vec3(spine.x,0.,position.z+off)+curve*vec3(position.xy,0.);
     tip=fishSite.xyz+fishSite.w*(school*body);
     n=school*curve*normal;
     restFish=vec4(position,scaleBand.x);
     finSeed=vec2(scaleBand.y,fishMotion.z);
  }
`
const pigment = `
  float x=abs(restFish.x),y=restFish.y,z=restFish.z;
  float family=finSeed.y;
  float fade=1.-smoothstep(.004,.018,fwidth(z));
  vec3 belly=vec3(.82,.883,.69);
  vec3 back=mix(vec3(.012,.123,.214),vec3(.067,.379,.29),family);
  vec3 silver=mix(vec3(.69,.865,.941),vec3(.688,.876,.596),family);
  vec3 amber=mix(vec3(1.,.37,.027),vec3(.95,.651,.069),family);
  vec3 body;
  if(restFish.w<.5){
     float h=clamp((y-.01)/max(.031,finSeed.x*1.39),-1.,1.);
     float line=abs(h-.19-.081*sin(z*13.+family));
     float ridge=smoothstep(.03,.71,h);
     body=mix(mix(belly,silver,smoothstep(-.8,-.16,h)),back,ridge);
     // The satin stripe narrows into the base of the fork. Bars and
     // scales are filtered before their spacing falls below a pixel.
     float bands=pow(.5+.5*cos(z*66.+x*11.+h*3.),4.);
     body*=1.-.39*bands*ridge*(1.-smoothstep(.18,.30,z));
     float side=1.-smoothstep(.06,.18,line);
     body=mix(body,amber,.94*side);
     float rim=1.-smoothstep(.055,.161,abs(h-.46));
     body=mix(body,vec3(.796,.932,1.),.78*rim);
     vec2 uv=vec2(68.*z,17.*atan(x,max(.001,y)));
     uv.x+=.5*mod(floor(uv.y),2.);
     float scale=1.-smoothstep(.32,.49,length(fract(uv)-.5));
     body*=1.+fade*(.38*scale-.13);
     float cut=abs(z-.273-y*.19-1.73*y*y);
     body*=1.-.62*(1.-smoothstep(.003,.009,cut))*fade;
     body=mix(body,back*.36,smoothstep(.76,.995,h)*.72);
  }else if(restFish.w<2.5){
     float span=restFish.w<1.5?y:x;
     float ray=pow(.5+.5*sin(343.*span+73.*z),3.)*fade;
     body=mix(amber,silver,.21+.23*ray);
     body=mix(body,back,.68*(1.-smoothstep(.0,.55,finSeed.x)));
     body*=1.-.36*ray;
     body=mix(body,vec3(.98,.787,.138),smoothstep(.81,.973,finSeed.x));
  }else{
     body=mix(vec3(.023,.043,.06),amber,smoothstep(.34,.56,finSeed.x));
     body=mix(body,vec3(.003,.008,.012),smoothstep(.688,.8,finSeed.x));
     body+=vec3(1.,.97,.83)*smoothstep(.951,.99,finSeed.x);
  }
  diffuseColor.rgb*=body;
`
function dress(shared, shadow) {
  const skin = shadow
    ? new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
    : new T.MeshStandardMaterial({ roughness: 0.39, metalness: 0.22, side: T.DoubleSide })
  skin.customProgramCacheKey = () => (shadow ? 'dart-shadow' : 'dart-silver')
  skin.onBeforeCompile = (s) => {
    s.vertexShader =
      vertexSkin +
      s.vertexShader
        .replace('void main() {', 'void main() {vec3 swimmer,axis; poseFish(swimmer,axis);')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=axis;')
        .replace('#include <begin_vertex>', 'vec3 transformed=swimmer;')
    if (!shadow) {
      apparentShelf(s, shared)
      s.fragmentShader =
        'varying vec4 restFish; varying vec2 finSeed;\n' +
        s.fragmentShader.replace('#include <color_fragment>', pigment)
    }
  }
  return skin
}

export function silversides(root, shared, radius) {
  const g = silverside()
  const skin = dress(shared, false),
    shadow = dress(shared, true)
  const mesh = new T.Mesh(g, skin)
  mesh.name = 'Silver reef fish'
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.customDepthMaterial = shadow
  mesh.castShadow = mesh.receiveShadow = true
  root.add(mesh)
  const sphere = new T.Sphere()
  let count = 0,
    stream
  function allocate(capacity) {
    const old = stream
    if (old) g.dispose()
    stream = new T.InstancedInterleavedBuffer(new Float32Array(12 * capacity), 12).setUsage(
      T.DynamicDrawUsage,
    )
    if (old) stream.array.set(old.array)
    for (const [j, name] of ['fishSite', 'fishAxis', 'fishMotion'].entries())
      g.setAttribute(name, new T.InterleavedBufferAttribute(stream, 4, 4 * j))
  }
  allocate(128)
  const out = {}
  function submit(lane, w, j, gain) {
    if (count === stream.count) allocate(2 * count)
    swim(lane, w, j, radius, out)
    const a = stream.array,
      i = 12 * count++
    a[i] = out.x
    a[i + 1] = out.y
    a[i + 2] = out.z
    a[i + 3] = out.length * gain
    a[i + 4] = out.forwardX
    a[i + 5] = out.forwardZ
    a[i + 6] = out.slope
    a[i + 7] = out.lean
    a[i + 8] = out.beat % (2 * Math.PI)
    a[i + 9] = out.lash
    a[i + 10] = out.tint
    a[i + 11] = 0
  }
  return {
    select(rows, eye, frustum, pixels, age, time) {
      for (const lane of rows) {
        const d = sphere.center.set(lane.x, lane.y, lane.z).distanceTo(eye)
        if (d > shoalRadius) continue
        const rise = 0.74 * lane.depth * shared.shelfView.value.z
        sphere.center.y += rise * 0.5
        sphere.radius = lane.track + 2.05 + 0.5 * rise
        if (!frustum.intersectsSphere(sphere)) continue
        const px = (0.53 * lane.size * pixels) / Math.max(1, d)
        const gain = age * smooth((shoalRadius - d - 18 * lane.hue) / 31) * smooth((px - 2.1) / 3.27)
        if (gain < 0.03) continue
        const w = voyage(lane, time)
        for (let j = 0; j < lane.count; j++) submit(lane, w, j, gain)
      }
    },
    flush() {
      mesh.visible = count > 0
      g.instanceCount = count
      if (count) {
        stream.clearUpdateRanges()
        stream.addUpdateRange(0, count * 12)
        stream.needsUpdate = true
      }
      count = 0
      return g.instanceCount
    },
    dispose() {
      g.dispose()
      skin.dispose()
      shadow.dispose()
    },
  }
}
