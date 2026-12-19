import * as T from 'three'
import { torus, installLens } from './eventhorizon.js'
import { skyTexture } from './skytexture.js'
import { probe, rayFrame } from './rayprobe.js'

// An orthographic image of the same light cone, oriented with the pole
// at the top. One pixel-to-ray mapping serves the optics and the reticle.
export function opticsBox(w, h, zoom) {
  const radius = Math.max(1, Math.min(0.111 * w, 0.177 * h) * zoom)
  const cx = w * 0.5,
    cy = h * 0.5
  return {
    w,
    h,
    cx,
    cy,
    radius,
    hit: (x, y) => [(x - cx) / radius, (cy - y) / radius],
    screen: (x, y) => [cx + radius * x, cy - radius * y],
  }
}
const fragment = `
  varying vec2 point;
  uniform vec2 extent;
  uniform vec3 eyeV,rightV,upV;
  uniform float tick,foot,lum;
  uniform sampler2D grains;
  ${torus}
  float speck(vec2 p){
   vec3 g=fract(p.xyx*vec3(.1234,.2254,.4159));
   g+=dot(g,g.yzx+19.19);
   return fract((g.x+g.y)*g.z);
  }
  void main(){
   vec2 p=point*extent;
   float r=length(p);
   vec4 lens=vec4(0.);
   float t=0.;
   if(r<9.){
    lens=traceSheet(r,eyeV,rightV*p.x+upV*p.y,tick,grains,foot);
    if(r>1.) t=(pathEnd(rayX(r),r)-pathPi)*(1.-smoothstep(6.,9.,r));
   }
   // A dark sensor backdrop with faint film grain. Apparent object
   // diameters stay in units of the catalogue's critical shadow.
   vec2 plane=p+(p/max(r,.01))*sin(t)*.67;
   float haze=max(.0,1.-.12*r);
   vec3 base=vec3(.008,.018,.036)*(.83+.55*haze);
   float chip=speck(floor(plane*8.));
   float s=exp(-118.*dot(fract(plane*8.)-.5,fract(plane*8.)-.5));
   base+=vec3(.12,.18,.28)*s*smoothstep(.91,1.,chip);
   vec3 col=base*(1.-lens.a)+lens.rgb;
   col+=vec3((speck(gl_FragCoord.xy)-.5)*.007);
   gl_FragColor=vec4(clamp(col*lum,0.,1.),1.);
  }
`
function camera(canvas, context, ready) {
  const renderer = new T.WebGLRenderer({
    canvas,
    context,
    alpha: false,
    depth: false,
    stencil: false,
    antialias: false,
    preserveDrawingBuffer: true,
  })
  const uniforms = {
    holeTrace: null,
    holeAxes: new T.Matrix3(),
    spectrum: 0,
    extent: new T.Vector2(),
    eyeV: new T.Vector3(),
    rightV: new T.Vector3(),
    upV: new T.Vector3(),
    foot: 0.01,
    tick: 0,
    lum: 1,
    grains: skyTexture('helium', true, ready),
  }
  const u = Object.fromEntries(Object.entries(uniforms).map(([key, value]) => [key, { value }]))
  const film = new T.ShaderMaterial({
    uniforms: u,
    defines: { STARWAKE_BEAM: 1 },
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 point;void main(){point=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: fragment,
  })
  const obj = new T.Mesh(new T.PlaneGeometry(2, 2), film)
  obj.frustumCulled = false
  const scene = new T.Scene(),
    camera = new T.Camera()
  scene.add(obj)
  return (o, box, seconds, dpr) => {
    const { w, h, radius } = box
    const width = Math.round(w * dpr),
      height = Math.round(h * dpr)
    if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false)
    u.extent.value.set(w / (radius * 2), h / (radius * 2))
    installLens(u, o.id)
    // The model is already in the primary's disc frame here.
    u.holeAxes.value.identity()
    const { eye, right, up } = rayFrame(o.latitude, o.longitude)
    u.eyeV.value.fromArray(eye)
    u.rightV.value.fromArray(right)
    u.upV.value.fromArray(up)
    u.spectrum.value = o.mode
    u.tick.value = seconds
    u.lum.value = o.light
    u.foot.value = Math.max(0.0003, Math.min(0.1, 0.75 / (radius * dpr)))
    renderer.render(scene, camera)
  }
}

// Low-power and WebGL-less clients still inspect the same paths and
// Doppler ratios. Only fine gas structure and animation are omitted.
function smooth(a, b, x) {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
function lowPower(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false })
  let prev = '',
    cached
  return (o, box) => {
    const { w, h, radius } = box
    const ratio = Math.min(1.25, 564 / Math.max(w, h), Math.sqrt(191000 / (w * h)))
    const width = Math.max(1, Math.round(w * ratio)),
      height = Math.max(1, Math.round(h * ratio))
    const key = [w, h, radius, width, height, o.id, o.latitude.toFixed(5), o.longitude.toFixed(5), o.mode].join(
      ':',
    )
    if (prev !== key) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      cached = ctx.createImageData(width, height)
      const data = cached.data
      const cos = Math.cos(o.latitude),
        sin = Math.sin(o.latitude)
      for (let y = 0, i = 0; y < height; y++)
        for (let x = 0; x < width; x++, i += 4) {
          const a = (((x + 0.5) / width - 0.5) * w) / radius,
            b = ((0.5 - (y + 0.5) / height) * h) / radius
          const r = Math.hypot(a, b)
          let rr = r > 1 ? 0.007 : 0,
            gg = rr * 2,
            bb = rr * 4
          if (r <= 9) {
            const ray = probe(a, b, o.latitude)
            let opacity = 1
            for (const q of ray.images) {
              const z = 3 * q.u
              const edge = smooth(0.045, 0.079, q.u) * (1 - smooth(0.302, 0.33333, q.u))
              const heat = Math.max(0, 17.65 * z * z * z * (1 - Math.sqrt(z))) ** 0.25
              const band = -Math.log(z)
              const k = Math.sin(q.phase) / r
              const theta = o.longitude + Math.atan2(k * a, cos * Math.cos(q.phase) - sin * b * k)
              const swirl =
                band + 0.018 * Math.sin(theta * 3 - 4 * band) + 0.012 * Math.cos(theta * 2 + 1.7 * band)
              const plumes =
                0.81 + 0.25 * Math.sin(theta + swirl * 2.7) + 0.23 * Math.cos(2 * theta - swirl * 11.4)
              const grain =
                0.155 * Math.sin(53 * swirl + 46 * swirl * swirl - 3 * theta) +
                0.12 * Math.sin(173 * swirl - 5 * theta)
              const v = heat ** 3 * q.g ** 2.33 * edge * opacity * (0.23 + 1.4 * Math.max(0.18, plumes + grain))
              if (o.mode === 1) {
                const blue = smooth(0.965, 1.035, q.g)
                const weight = edge * opacity * (0.39 + 0.41 * (plumes + grain))
                rr += weight * (1 - 0.975 * blue)
                gg += weight * (0.1 + 0.4 * blue)
                bb += weight * (0.04 + 1.28 * blue)
              } else if (o.mode === 2) {
                rr += v * (q.order ? 0.15 : 0.055)
                gg += v * (q.order ? 1.66 : 0.033)
                bb += v * (q.order ? 1.99 : 0.019)
              } else {
                const colour = smooth(0.35, 1.09, heat * q.g),
                  tip = smooth(1.08, 1.67, heat * q.g)
                rr += v * (0.86 + 0.14 * colour - 0.26 * tip)
                gg += v * (0.14 + 0.49 * colour + 0.24 * tip)
                bb += v * (0.046 + 0.264 * colour + 0.69 * tip)
              }
              if (o.mode !== 2) opacity *= 1 - edge * 0.77
            }
            const delta = Math.abs(r - 1)
            const line = Math.exp(-delta * ratio * radius * 1.45)
            if (o.mode === 2) {
              rr += 0.19 * line
              gg += 0.31 * line
              bb += 0.47 * line
            } else {
              const arc =
                (0.09 * Math.exp(-delta * 3.7) + 0.28 * Math.exp(-delta * 46) + 0.98 * line) *
                Math.max(0.36, 1 - 0.61 * a * cos)
              rr += arc
              gg += 0.58 * arc
              bb += 0.31 * arc
            }
          }
          data[i] = 255 * (1 - Math.exp(-1.38 * rr))
          data[i + 1] = 255 * (1 - Math.exp(-1.38 * gg))
          data[i + 2] = 255 * (1 - Math.exp(-1.38 * bb))
          data[i + 3] = 255
        }
      prev = key
    }
    if (o.light === 1) return ctx.putImageData(cached, 0, 0)
    const image = ctx.createImageData(width, height)
    for (let i = 0; i < image.data.length; i++) image.data[i] = i % 4 === 3 ? 255 : cached.data[i] * o.light
    ctx.putImageData(image, 0, 0)
  }
}

export function diskView(canvas, ready) {
  const options = { alpha: false, depth: false, stencil: false, antialias: false, preserveDrawingBuffer: true }
  const context = canvas.getContext('webgl2', options)
  const paint = context ? camera(canvas, context, ready) : lowPower(canvas)
  canvas.dataset.backend = context ? 'gl' : 'canvas'
  canvas.addEventListener('webglcontextrestored', ready)
  return { paint, moving: !!context }
}
