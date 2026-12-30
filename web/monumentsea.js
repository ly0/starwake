import * as T from 'three'
import { apronLens } from './rainmirror.js'

// Above the local water pass, continue the towers' reflection out to
// the district perimeter. On a low pass, retain just the foundation
// foam and falls. The mirror of the bay already includes the towers.
const vertex = `
 varying vec2 uv0;
 void main(){
  uv0=position.xy*.5+.5;
  gl_Position=vec4(position.xy,0.,1.);
 }
`
const water = `
 #include <common>
 varying vec2 uv0;
 uniform sampler2D mirrorMap,groundRange,coast;
 uniform highp sampler3D grain;
 uniform mat4 viewWorld,localView,unproject;
 uniform float logRange,level,planet,sun,t,fade,working,distant;
 void main(){
  float d=texelFetch(groundRange,ivec2(gl_FragCoord.xy),0).r;
  vec3 ray=(unproject*vec4(uv0*2.-1.,1.,1.)).xyz;
  vec3 at=ray*(exp2(logRange*d)-1.)/max(.00001,-ray.z);
  if(length(at)>10300.)discard;
  vec3 q=(viewWorld*vec4(at,1.)).xyz;
  float surface=q.y+level+dot(q.xz,q.xz)*(.5/planet);
  if(abs(surface)>3.9)discard;
  vec2 p=(localView*vec4(at,1.)).xz;
  float edge=1.-smoothstep(2500.,4940.,length(p));
  if(edge<.001)discard;
  float view=abs(normalize(q-viewWorld[3].xyz).y);
  float calm=1.-smoothstep(1.1,3.88,abs(surface));
  vec3 drift=vec3(p*.009, t*.035);
  float crest=texture(grain,drift).r;
  float chop=texture(grain,drift*vec3(4.6,6.8,3.4)+.18).r;
  float ripple=texture(grain,drift*vec3(11.27,15.1,5.)).r;
  float pull=.29*(crest-.5)+.46*(chop-.5)+.27*(ripple-.5);
  vec2 bend=vec2(.005*(ripple+crest-1.),.069*pull)*(1.-.57*view);
  vec2 uv=vec2(1.-uv0.x,uv0.y)+bend;
  float visible=smoothstep(0.,.012,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
  float blur=mix(.9,2.34,view)+abs(pull)*3.41;
  vec4 echoed=distant>.001?textureLod(mirrorMap,uv,blur)*distant:vec4(0.);
  float alpha=echoed.a*visible*(.169+.56*pow(1.-view,3.1));
  vec3 light=echoed.rgb/max(.003,echoed.a);
  light=light*vec3(.71,.84,.939)+vec3(.004,.012,.017)*(.34+.76*sun);
  vec2 border=texture(coast,p/6400.+.5).rg;
  float wave=.5+.5*sin(border.r*24.+t*1.62-17.*pull);
  float turbulence=clamp(.51+.55*(chop-.5)+1.62*(ripple-.5),0.,1.);
  float surge=border.r*border.r*(.18+.63*wave)*smoothstep(.21,.68,turbulence+.20*border.r);
  float spit=border.g*working*smoothstep(.05,.79,turbulence+.24*border.g);
  float froth=clamp(surge+spit,.0,.858);
  light=light*alpha*(1.-froth)+vec3(.49,.695,.812)*(.11+.97*sun)*froth;
  alpha=mix(alpha,1.,froth);
  if(alpha<.006)discard;
  gl_FragColor=vec4(light/alpha,edge*fade*calm*alpha);
  #include <colorspace_fragment>
 }
`

// Distance to the actual sea-level footings. The second channel marks
// waterfall impact zones and goes quiet when the works are de-energised.
function coastMask(site) {
  const n = 384,
    step = 6400 / n
  const data = new Uint8Array(n * n * 2)
  function add(x, z, r, s, round, index) {
    const limit = index ? 242 : 97
    const edge = (v) => T.MathUtils.clamp(Math.floor(n * 0.5 + v / step), 0, n - 1)
    const x0 = edge(x - r - limit),
      x1 = edge(x + r + limit),
      y0 = edge(z - s - limit),
      y1 = edge(z + s + limit)
    for (let j = y0; j <= y1; j++) {
      const b = Math.abs((j + 0.5 - n * 0.5) * step - z)
      for (let i = x0; i <= x1; i++) {
        const a = Math.abs((i + 0.5 - n * 0.5) * step - x)
        const d = round ? Math.hypot(a, b) - r : Math.hypot(Math.max(0, a - r), Math.max(0, b - s))
        const k = (j * n + i) * 2 + index
        data[k] = Math.max(data[k], 255 * (1 - T.MathUtils.smoothstep(d, 0, limit)))
      }
    }
  }
  for (const part of site.plan.parts) {
    const [x, y, z] = part.center,
      [w, h, d] = part.size
    if (y - h * 0.5 + site.plan.datum > 0) continue
    add(x, z, w * 0.46, d * 0.46, part.round, 0)
  }
  for (const row of site.effects)
    if (row.kind === 'foam') add(row.pos.x, row.pos.z, row.w * 0.237, row.d * 0.237, true, 1)
  const tex = new T.DataTexture(data, n, n, T.RGFormat)
  tex.minFilter = tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

export function seaImage(gl, c, grain) {
  if (c.terrain !== 0 && c.terrain !== 7) return
  const { mirror, aim } = apronLens({ radius: 4096, distance: 10300, ceiling: 4590, offset: 0 })
  const n = new T.Vector3(),
    point = new T.Vector3(),
    colour = new T.Color()
  const target = new T.WebGLRenderTarget(16, 16, {
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
    generateMipmaps: true,
  })
  target.texture.name = 'Works / sea reflection'
  const u = {
    mirrorMap: { value: target.texture },
    groundRange: { value: null },
    grain: { value: grain },
    coast: { value: null },
    viewWorld: { value: new T.Matrix4() },
    localView: { value: new T.Matrix4() },
    unproject: { value: new T.Matrix4() },
    logRange: { value: 1 },
    planet: { value: c.R },
    level: { value: 0 },
    sun: { value: 1 },
    t: { value: 0 },
    fade: { value: 0 },
    working: { value: 0 },
    distant: { value: 0 },
  }
  const mat = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: vertex,
    fragmentShader: water,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat)
  quad.frustumCulled = false
  const plane = new T.Scene()
  plane.add(quad)
  const eye = new T.Camera()
  let last
  return {
    draw(site, cam, seconds, level, depth, amount) {
      if (!depth || amount < 0.01 || level < 0 || level > 4900) return
      const root = site.root.parent
      const world = root?.parent
      if (!world) return
      const model = site.root.matrix
      n.setFromMatrixColumn(model, 1)
      point.setFromMatrixPosition(model).addScaledVector(n, -site.plan.datum)
      if (!aim(cam, point, model)) return
      if (last !== site) {
        last = site
        u.coast.value?.dispose()
        u.coast.value = coastMask(site)
      }
      const mask = (cam.userData.waterCoverage || 0) * (1 - T.MathUtils.smoothstep(site.range, 2700, 5590))
      u.distant.value = 1 - mask
      if (u.distant.value > 0.001) {
        const { width: w, height: h } = gl.domElement
        const ratio = Math.min(0.45, Math.sqrt(182000 / (w * h)))
        const width = Math.max(16, Math.round(w * ratio)),
          height = Math.max(16, Math.round(h * ratio))
        if (target.width !== width || target.height !== height) target.setSize(width, height)
        const prior = gl.getRenderTarget(),
          opacity = gl.getClearAlpha(),
          hide = []
        gl.getClearColor(colour)
        const shadow = gl.shadowMap,
          automatic = shadow.autoUpdate,
          queued = shadow.needsUpdate
        try {
          shadow.needsUpdate = shadow.autoUpdate = false
          for (const child of world.children) {
            if (child.visible && child !== root && !child.isLight) {
              hide.push(child)
              child.visible = false
            }
          }
          for (const child of root.children) {
            if (child.visible && child !== site.root) {
              hide.push(child)
              child.visible = false
            }
          }
          gl.setRenderTarget(target)
          gl.setClearColor(0, 0)
          gl.clear()
          gl.render(world, mirror)
        } finally {
          for (const child of hide) child.visible = true
          shadow.autoUpdate = automatic
          shadow.needsUpdate = queued
          gl.setRenderTarget(prior)
          gl.setClearColor(colour, opacity)
        }
      }
      u.groundRange.value = depth
      u.viewWorld.value.copy(cam.matrixWorld)
      u.localView.value.copy(model).invert().multiply(cam.matrixWorld)
      u.unproject.value.copy(cam.projectionMatrixInverse)
      u.logRange.value = Math.log2(cam.far + 1)
      u.level.value = level
      u.sun.value = site.paint.uniforms.millSun.value
      u.t.value = seconds
      u.fade.value = amount
      u.working.value = +(site.plan.stage === 3)
      gl.render(plane, eye)
    },
    dispose() {
      target.dispose()
      quad.geometry.dispose()
      mat.dispose()
      u.coast.value?.dispose()
    },
  }
}
