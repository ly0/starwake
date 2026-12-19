import { shipModel } from './shipkeys.js'
import * as T from 'three'
import { hull, rememberModel } from './hulls.js'
import { trimJets } from './trimjets.js'

// A common planet, star field and ground reference for the two tracking
// cameras. The flight plane is expressed in metres, including the metre
// scale of the two different hulls. Move the origin to each ship before
// projecting to keep high-frequency details stable on a long run.
function rangeSky(texture) {
  const uniforms = {
    surface: { value: texture },
    look: { value: new T.Matrix3() },
    span: { value: new T.Vector2() },
    observer: { value: new T.Vector3() },
    stationaryGrid: { value: new T.Vector2() },
    shade: { value: new T.Color() },
    stride: { value: 50 },
    blur: { value: new T.Vector2() },
    time: { value: 0 },
  }
  const sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms,
      vertexShader: `
    uniform mat3 look;
    uniform vec2 span;
    varying vec3 sight;
    void main(){
      sight=look*vec3(position.xy*span,-1.);
      gl_Position=vec4(position.xy,.99999,1.);
    }`,
      fragmentShader: `
    varying vec3 sight;
    uniform vec3 observer,shade;
    uniform vec2 stationaryGrid,blur;
    uniform float stride,time;
    uniform sampler2D surface;
    float hash(vec2 p){
      vec3 x=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
      x+=dot(x,x.yzx+33.33);
      return fract((x.x+x.y)*x.z);
    }
    float stars(vec3 eye,float k){
      vec2 grid=vec2(atan(eye.x,eye.z),asin(clamp(eye.y,-.9999,.9999)))*k;
      vec2 c=floor(grid);
      float b=hash(c);
      vec2 uv=fract(grid)-vec2(hash(c+24.),hash(c+43.))*.74-.13;
      return smoothstep(.906,1.,b)*(.28+1.6*pow(b,60.))*exp(-dot(uv,uv)*96.);
    }
    vec3 distanceField(vec3 eye){
      vec3 sun=normalize(vec3(-.16,.38,-1.));
      float s=max(dot(sun,eye),0.);
      float cloud=max(0.,1.-abs(eye.y-.11*eye.x+.094*cos(eye.z*9.))*.99);
      vec3 far=vec3(.001,.0035,.009)+vec3(.014,.026,.047)*pow(cloud,7.);
      far+=stars(eye,61.)*vec3(.46,.65,.84)+stars(eye,137.)*vec3(.16,.26,.4);
      far+=vec3(.37,.27,.18)*pow(s,48.)+vec3(1.,.8,.5)*pow(s,900.);
      vec3 center=normalize(vec3(.87,-.835,-1.0));
      float dotp=dot(eye,center);
      float radius=.59;
      float h=dotp*dotp-1.+radius*radius;
      if(dotp<=0.)return far;
      float halo=exp(-15.*abs(h));
      if(h<=0.)return far+vec3(.032,.177,.40)*halo*halo+vec3(.44,.78,1.)*exp(h*293.);
      vec3 n=normalize(eye*(dotp-sqrt(h))-center);
      vec2 uv=vec2(atan(n.z,n.x)/6.28318+.53+time*.00008,asin(clamp(n.y,-1.,1.))/3.14159+.5);
      vec3 albedo=texture2D(surface,uv).rgb;
      float morning=clamp(dot(n,normalize(vec3(-.95,.69,.25)))*1.15+.1,0.,1.);
      float fres=pow(1.-max(dot(n,-eye),0.),3.2);
      vec3 ocean=mix(vec3(.002,.013,.048),vec3(.36,.58,.67),albedo.g);
      ocean=mix(ocean,.8*albedo+.004,.55);
      ocean*=.42*morning+.06;
      return ocean+vec3(.022,.11,.28)*halo+.86*vec3(.49,.76,1.)*fres;
    }
    vec2 rules(vec2 m,vec2 aa){
      vec2 f=abs(fract(m+.5)-.5);
      return (1.-smoothstep(vec2(0.),aa*1.05,f))*max(vec2(0.),1.-aa*1.8);
    }
    void main(){
      vec3 ray=normalize(sight);
      vec3 color=distanceField(ray);
      // Anti-aliased kilometre grid with finer ticks. Blur the moving
      // axis, otherwise rapid flight produces backwards strobing.
      if(ray.y<-.0001){
        float t=observer.y/(-ray.y);
        vec2 local=observer.xz+ray.xz*t;
        float reach=length(local)/stride;
        vec2 coord=local/stride+stationaryGrid;
        vec2 footprint=max(vec2(.0005),fwidth(coord));
        vec2 aa=footprint+blur;
        vec2 fine=rules(coord,aa)*min(vec2(1.),footprint/aa*1.6);
        vec2 coarse=rules(coord*.2,(footprint*1.9+blur)*.2);
        vec2 alignment=rules(local/stride,footprint*1.38);
        float fog=exp(-.19*reach);
        float plus=coarse.x*coarse.y;
        color*=1.-.51*fog;
        color+=shade*(.07*(fine.x+fine.y)+.14*(coarse.x+coarse.y)+.35*plus)*fog;
        color+=shade*.15*(alignment.x+alignment.y)*exp(-.86*reach);
      }
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  )
  sky.frustumCulled = false
  sky.renderOrder = -1000
  return sky
}
export function trialWorld(canvas, onPaint) {
  const config = { alpha: false, powerPreference: 'high-performance', antialias: true }
  const context = canvas.getContext('webgl2', config)
  if (!context) return
  const gpu = new T.WebGLRenderer({ canvas, context, ...config })
  gpu.toneMapping = T.ACESFilmicToneMapping
  gpu.toneMappingExposure = 1.18
  gpu.setScissorTest(true)
  const stage = new T.Scene(),
    cam = new T.PerspectiveCamera(29, 1, 0.08, 300)
  const texture = new T.TextureLoader().load(new URL('./media/pelagos.webp', import.meta.url).href, onPaint)
  texture.wrapS = T.RepeatWrapping
  texture.colorSpace = T.SRGBColorSpace
  const sky = rangeSky(texture),
    u = sky.material.uniforms
  stage.add(sky, new T.HemisphereLight(0xcde7ff, 0x53647f, 1.02))
  function sun(color, intensity, x, y, z) {
    const light = new T.DirectionalLight(color, intensity)
    light.position.set(x, y, z)
    stage.add(light)
  }
  sun(0xffdfba, 3.7, 3.6, 4, -2.75)
  sun(0xb5d9ff, 1.88, -2.7, 1.2, 3.5)
  sun(0x6dafff, 1.47, 2.4, 1, 3)
  sun(0xff9045, 1.4, -2, -0.58, -2.8)
  const ship = new T.Group()
  ship.rotation.order = 'YZX'
  const jets = trimJets(ship)
  stage.add(ship)
  const cache = new Map()
  let active
  function load(id) {
    return rememberModel(cache, id, () => {
      const art = hull(shipModel(id))
      art.userData.detail?.then(onPaint)
      return art
    })
  }
  const prepared = new Set()
  async function warm(ids) {
    const pending = [...new Set(ids)].filter((id) => !prepared.has(id))
    if (!pending.length) return
    const models = pending.map(load)
    await Promise.all(models.map((art) => art.userData.detail))
    // Compile without changing the model being displayed by either eye.
    const sample = new T.Scene()
    sample.add(sky.clone())
    for (const mesh of models) sample.add(mesh.clone())
    const fittings = new T.Group()
    trimJets(fittings).step(shipModel(pending[0]), [-1, 0, 0], 1, 0, 1, false)
    sample.add(fittings)
    await gpu.compileAsync(sample, cam, stage)
    for (const id of pending) prepared.add(id)
    for (const part of fittings.children) part.material.dispose()
  }
  function resize(w, h, dpr) {
    gpu.setPixelRatio(dpr)
    gpu.setSize(w, h, false)
  }
  function draw(rect, craft, pose, view) {
    const { w, h, left, bottom } = rect,
      { length, id, paint } = craft
    const body = load(id)
    if (active !== body) {
      if (active) ship.remove(active)
      ship.add(body)
      active = body
    }
    const { t, scale, azimuth, pitch, stride, zoom } = view
    const { x, y, vx, vy, yaw, bank, axis, effort, hot } = pose
    cam.aspect = w / h
    const v = Math.tan((cam.fov * Math.PI) / 360)
    const half = Math.max(5.2, 8 / cam.aspect) * zoom
    const d = half / v
    cam.position
      .set(Math.sin(azimuth) * Math.cos(pitch), Math.sin(pitch), Math.cos(azimuth) * Math.cos(pitch))
      .multiplyScalar(d)
    cam.lookAt(0, 0, 0)
    cam.updateMatrixWorld()
    cam.updateProjectionMatrix()
    u.look.value.setFromMatrix4(cam.matrixWorld)
    u.span.value.set(cam.aspect * v, v)
    u.observer.value
      .copy(cam.position)
      .add(new T.Vector3(0, 4, 0))
      .multiplyScalar(1 / scale)
    u.stationaryGrid.value.set((x / stride) % 10, (-y / stride) % 10)
    u.shade.value.setHex(paint)
    u.stride.value = stride
    u.blur.value
      .set(Math.abs(vx), Math.abs(vy))
      .multiplyScalar(view.playing ? (0.005 * view.rate) / stride : 0)
    u.time.value = t
    ship.scale.setScalar((length * scale) / 10)
    ship.rotation.y = yaw
    ship.rotation.x = 0.12 + bank
    const power = jets.step(shipModel(id), axis, effort, t, 2, hot, true, view.reduced)
    active.userData.setFit?.(craft.fit || 0, craft.livery || 0)
    active.userData.animate?.(t, power, hot ? power : 0)
    gpu.setViewport(left, bottom, w, h)
    gpu.setScissor(left, bottom, w, h)
    gpu.render(stage, cam)
    return (2 * half) / (h * scale)
  }
  function dispose() {
    for (const body of cache.values()) body.userData.release?.()
    cache.clear()
    texture.dispose()
    sky.material.dispose()
    sky.geometry.dispose()
    gpu.dispose()
  }
  return { load, resize, draw, dispose, warm }
}
