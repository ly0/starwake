// A single, lazily created renderer for all resolved discs on the map.
// The chart uses parallel rays, the observatory uses perspective rays,
// and both use the same surface, illumination and rotation constants.
import * as T from 'three'
import { skyTexture } from './skytexture.js'
import { ringLight, dustBands } from './ringlight.js'
import { ringOuter } from './annuli.js'
import { stellarRadius } from './parallax.js'
import { pigments } from './galaxy.js'
import { parameters, surfaceLibrary, writeSphere } from './telescope.js'
import { plate } from './skycontrol.js'
import { worlds } from './regions.js'

const fragment =
  surfaceLibrary +
  ringLight +
  `
void main(){
  vec2 p=vec2(xy.x,-xy.y)*slope+sensorShift;
  float r=length(p);
  if(r>(dust>0.?2.22:1.23)+aa)discard;
  vec3 pole=vec3(sin(tilt),cos(tilt),0.);
  float depth=1.-r*r;
  vec4 q=vec4(0.);
  if(r<=1.23+aa){
    vec3 n=toWorld*normalize(vec3(p,sqrt(max(0.,depth))));
    q=planet(r,n,-toWorld[2]);
    // Preserve sufficient night-side relief to read the radial scale.
    float twilight=1.-smoothstep(-.1,.22,dot(n,toSun));
    q.rgb=q.rgb*shadeFromRings(n,pole)*(1.+.48*twilight)+ink*.039*twilight;
  }
  if(dust>0.)q=overRings(q,-toWorld[2],toWorld*vec3(p,0.),pole,1.,depth);
  gl_FragColor=vec4(q.rgb*q.a,q.a);
}`
const vertex = `varying vec2 xy;
void main(){xy=position.xy;gl_Position=vec4(xy,0.,1.);}`
let renderer
function makeRenderer() {
  const canvas = document.createElement('canvas')
  const config = {
    alpha: true,
    preserveDrawingBuffer: true,
    premultipliedAlpha: true,
    antialias: false,
    powerPreference: 'low-power',
  }
  const context = canvas.getContext('webgl2', config)
  if (!context) return null
  const gl = new T.WebGLRenderer({ canvas, context, ...config })
  const geometry = new T.PlaneGeometry(2, 2)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 10)
  const uniforms = Object.fromEntries(
    Object.entries(parameters()).map(([key, value]) => [key, { value }]),
  )
  const toWorld = new T.Matrix3(),
    slope = new T.Vector2()
  const material = new T.ShaderMaterial({
    uniforms: { ...uniforms, toWorld: { value: toWorld }, slope: { value: slope } },
    vertexShader: vertex,
    fragmentShader: fragment,
    defines: { STARWAKE_ORTHOGRAPHIC: 1 },
    depthTest: false,
    depthWrite: false,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  const textures = new Map()
  let previous = '',
    version = 0
  canvas.addEventListener('webglcontextrestored', () => {
    previous = ''
    version++
  })
  function get(img, name) {
    let t = textures.get(name)
    if (t && !t.image && img) {
      // An atlas may be opened before the flight prefetch resolves.
      // It already has a drawable image, so keep the same immediate path.
      t.dispose()
      textures.delete(name)
      t = null
    }
    if (!t) {
      if (img) {
        t = new T.Texture(img)
        t.needsUpdate = true
        t.wrapS = T.RepeatWrapping
        t.anisotropy = 4
      } else {
        t = skyTexture(name, true, (ready) => {
          if (textures.get(name) === ready && !context.isContextLost()) gl.initTexture(ready)
        })
      }
      if (textures.size >= 4) {
        const first = textures.keys().next().value
        textures.get(first).dispose()
        textures.delete(first)
      }
    } else textures.delete(name)
    textures.set(name, t)
    return t
  }
  gl.setClearColor(0x000000, 0)
  return {
    available: (name) => textures.get(name)?.image,
    prepare(name) {
      if (context.isContextLost() || textures.has(name)) return
      get(null, name)
      if (gl.extensions.has('KHR_parallel_shader_compile')) gl.compileAsync(mesh, camera)
    },
    draw(c, star, i, frame, img, x, y, r, w, h, pixel, dust) {
      if (context.isContextLost()) return false
      const kind = star.ways[i][4]
      const margin = r * (dust ? ringOuter : 1.19) + 1
      const left = Math.max(0, Math.floor(x - margin)),
        right = Math.min(w, Math.ceil(x + margin))
      const top = Math.max(0, Math.floor(y - margin)),
        bottom = Math.min(h, Math.ceil(y + margin))
      const width = right - left,
        height = bottom - top
      if (width < 1 || height < 1) return true
      const density = Math.min(pixel * 1.18, 1440 / Math.max(width, height))
      // Round up in blocks, avoiding drawing-buffer reallocations while zooming.
      const size = (n) => Math.max(32, Math.ceil((n * density) / 32) * 32)
      const u = size(width),
        v = size(height)
      const key = [
        version,
        star.id,
        i,
        dust,
        // Course-aligned frames include roll, which two camera angles
        // cannot represent. A change of view must invalidate the plate.
        ...frame.right,
        ...frame.down,
        ...frame.toward,
        x - left,
        y - top,
        r,
        width,
        height,
        u,
        v,
      ].join(',')
      if (key !== previous) {
        const b = star.bodies[i - 5],
          d = -1 / Math.hypot(b[0], b[1], b[2])
        const q = {
          way: i,
          type: star.ways[i][3] ? 'moon' : 'planet',
          terrain: kind,
          half: Math.PI / 2,
          radius: b[3],
          tint: pigments[kind],
          light: [d * b[0], d * b[2], d * b[1]],
        }
        const a = frame.right,
          m = frame.down,
          t = frame.toward
        // Catalogue Z is the instrument's up vector, catalogue Y its depth.
        toWorld.set(a[0], m[0], t[0], a[2], m[2], t[2], a[1], m[1], t[1])
        slope.set(width / (2 * r), height / (2 * r))
        writeSphere(uniforms, star, q, [0, 0, 0], (name) => get(img, name), r * density)
        uniforms.dust.value = dust
        uniforms.sourceRadius.value = dust ? Math.min(0.2, -d * stellarRadius[star.star]) : 0
        uniforms.sensorShift.value.set((left + width / 2 - x) / r, (top + height / 2 - y) / r)
        if (canvas.width !== u || canvas.height !== v) gl.setSize(u, v, false)
        gl.render(mesh, camera)
        previous = key
      }
      c.drawImage(canvas, left, top, width, height)
      return true
    },
  }
}

// The range finder has its own GL context. Decode the bodies at both
// ends during alignment rather than at the first visible frame.
export function preparePlates(star, from, to) {
  const names = new Set()
  for (const way of [from, to]) {
    const p = star.ways[way]
    if (!p?.[2]) continue
    names.add(worlds[p[4]].map)
    if (p[3]) names.add(worlds[star.ways[4 + p[2]][4]].map)
  }
  if (!names.size) return
  if (renderer === undefined) renderer = makeRenderer()
  for (const name of names) renderer?.prepare(name)
}

export function worldPlate(c, star, i, frame, x, y, r, w, h, ready, rings = true) {
  const marker = star.ways[i]
  const dust = dustBands({ type: marker[3] ? 'moon' : 'planet', terrain: marker[4] }, rings)
  if (r < 11 || r * (dust ? ringOuter : 1.24) < Math.max(-x, -y, x - w, y - h)) return false
  const name = worlds[star.ways[i][4]].map
  const img = renderer?.available(name) || plate(name, ready)
  if (!img.width) return false
  if (renderer === undefined) renderer = makeRenderer()
  if (!renderer) return false
  return renderer.draw(c, star, i, frame, img, x, y, r, w, h, c.getTransform().a, dust)
}
