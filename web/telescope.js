// Independent narrow-field camera. CPU transforms retain double precision
// until subtraction of the target's direction. A 10 arcsecond planet and
// a nearby 140 degree moon use the same tangent ray projection.
import * as T from 'three'
import { stars } from './galaxy.js'
import { alignClouds, dropLight, backdrop, dustlight } from './dustlight.js'
import { fieldStars } from './starfield.js'
import { environment, worlds } from './regions.js'
import { cloudShader, setClouds } from './clouddeck.js'
import { jetShader } from './jets.js'
import { nightShader, setNightways } from './nightways.js'
import { microterrain } from './relief.js'
import { torus, installLens } from './eventhorizon.js'
import { offset } from './parallax.js'
import { ringSeed, ringTilt, bandTexture } from './annuli.js'
import { ringLight, dustBands, reach } from './ringlight.js'
import { setShadow, shadowShader } from './shadowshader.js'

const vertex = `varying vec2 xy;
void main(){xy=position.xy;gl_Position=vec4(position.xy,0.,1.);}`
const common = `
varying vec2 xy;
uniform vec2 slope;
uniform mat3 toWorld;
const float PI=3.14159265359;
vec2 lonlat(vec3 n){return vec2(atan(n.x,-n.z),asin(clamp(n.y,-1.,1.)));}
vec3 instrumentRay(vec2 sensor){
#ifdef STARWAKE_HAMMER
  float q=.125*sensor.x*sensor.x+.5*sensor.y*sensor.y;
  if(q>1.)discard;
  float z=sqrt(1.-q*.5);
  float y=clamp(sensor.y*z,-1.,1.);
  float k=sqrt(max(0.,1.-y*y));
  float lon=2.*atan(sensor.x*z,max(1.e-8,2.*(1.-q)));
  return vec3(k*sin(lon),y,k*cos(lon));
#elif defined(STARWAKE_EQUATOR)
  float c=cos(sensor.y);
  return vec3(c*sin(sensor.x),sin(sensor.y),c*cos(sensor.x));
#else
  return normalize(vec3(sensor,1.));
#endif
}
`
export const panorama = `
uniform sampler2D pano,cloud;
${dustlight}
uniform mat3 axes;
uniform float exposure;
vec3 skyAt(vec3 d){
 return vec3(.004,.006,.012)+carrier(d,axes*d,pano,cloud)*exposure;
}
`
const sky =
  common +
  panorama +
  `
void main(){gl_FragColor=vec4(skyAt(toWorld*instrumentRay(xy*slope)),1.);}
`

export const surfaceLibrary =
  common +
  torus +
  microterrain +
  shadowShader +
  `
uniform sampler2D relief;
uniform float stellarTime;
uniform vec2 sensorShift;
uniform float density,linearOutput;
uniform float radius,kind,gas,spin,air,tilt,lightClass,aa,boost;
uniform vec3 center,toSun,ink;
${cloudShader}
${nightShader}
${jetShader}
vec3 skin(vec2 uv){
  float t=fract(uv.x);
  vec3 a=texture2D(relief,vec2(.06+.88*t,uv.y)).rgb;
  if(t>.94)a=mix(a,texture2D(relief,vec2(.06+.88*(t-1.),uv.y)).rgb,smoothstep(.94,1.,t));
  return a;
}
float noise(vec2 uv){
  vec3 p=fract(vec3(uv.xyx)*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
vec4 planetAt(float r,vec3 n,vec3 d,float rimOffset){
  float direct=shadowLight(n);
  float footprint=0.;
  if(cloudDeck.z!=0.)footprint=rockRadius*max(length(dFdx(n)),length(dFdy(n)));
  float coverage=0.,stepKm=0.;
  if(rockRadius>0.&&aa<.0019&&kind>=1.5&&kind<=5.5){
    stepKm=rockRadius*max(length(dFdx(n)),length(dFdy(n)));
    coverage=(1.-smoothstep(.00044,.0019,aa))*(1.-smoothstep(1.,8.,stepKm));
    if(r<1.&&aa<.00054&&stepKm<2.25){
      float amount=(1.-smoothstep(.00016,.00054,aa))*(1.-smoothstep(.48,2.25,stepKm));
      n=contour(n,d,spin,kind==5.?.81:1.33,amount);
    }
  }
  float c=cos(tilt),s=sin(tilt);
  vec3 m=vec3(n.x*c-n.y*s,n.x*s+n.y*c,n.z);
  vec2 uv=lonlat(m)/vec2(2.*PI,PI)+vec2(spin,.5);
  vec3 albedo=skin(uv);
  float cosine=dot(n,toSun);
  vec2 slope=vec2(.00069,.00087);
  float rock=1.-max(gas,step(kind,.5));
  if(rock>.5){
    vec3 diff=skin(uv+slope)-skin(uv-slope);
    albedo*=clamp(1.+dot(diff,vec3(.53,1.24,.41)),.47,1.58);
  }
  if(coverage>.001)albedo=landscape(n,toSun,albedo,kind,spin,coverage,stepKm);
  float sunSpot=pow(max(0.,dot(reflect(d,n),toSun)),44.);
  if(cloudDeck.z>0.&&rimOffset>0.)albedo=shore(albedo,n,d,footprint,sunSpot);
  float evening=smoothstep(-.12,.24,cosine);
  if(cloudDeck.z<0.&&rimOffset>0.)albedo=jets(m,albedo,footprint,evening);
  float beam=pow(max(cosine,0.),.58);
  vec3 lit=albedo*(.40*evening+.90*beam);
  float rim=pow(clamp(1.+dot(d,n),0.,1.),2.7);
  float hot=(1.-smoothstep(.0,.24,abs(cosine)));
  float ocean=kind==0.||kind==7.?1.:0.;
  float water=clamp((albedo.b-albedo.r)*2.94,.0,1.)*ocean;
  lit+=sunSpot*(.018+.64*water)*vec3(1.,.94,.83)*evening;
  float ash=clamp((albedo.r-albedo.b)*1.95,0.,1.);
  float magma=kind==2.?ash:0.;
  vec3 night=albedo*(.145+.06*gas)+vec3(.003,.014,.032)+albedo*magma*.87;
  if(ocean>.5 && rimOffset>0.)night+=nightways(n,albedo,footprint,evening);
  vec3 color=lit*direct*primaryGain+night*(1.-.85*evening*direct);
  // Long exposure reveals reflected light in the storm systems.
  color+=ocean*albedo*(1.-evening)*vec3(.034,.085,.14);
  if(cloudDeck.z>0.&&rimOffset>0.)color=cloudLight(color,n,d,footprint,rimOffset);
  color+=ocean*vec3(.1,.44,1.)*pow(max(0.,1.+dot(n,d)),1.7)*(.08+.19*evening*primaryGain);
  color+=rim*ink*(.035+.28*evening*primaryGain)*air;
  color+=vec3(.99,.38,.11)*hot*rim*air*.26*primaryGain;
  float h=abs(rimOffset),e=exp(-h*97.);
  float haze=(.13*exp(-h*27.)+.63*e+.54*pow(e,3.5))*(.02+.94*smoothstep(-.32,.55,cosine))*air;
  if(coverage>0.){
    color+=coverage*(1.-evening)*(.25*albedo+ink*.025);
    color=mix(color,color/(.89+.53*color),coverage);
    haze*=1.-.56*coverage;
  }
  float disk=smoothstep(-aa,aa,rimOffset);
  float opacity=disk+(1.-disk)*clamp(haze,0.,1.);
  return vec4((color*disk+ink*haze*primaryGain)/max(.0001,opacity),opacity);
}
vec4 planet(float r,vec3 n,vec3 d){return planetAt(r,n,d,1.-r);}
// Project the contact point onto a fixed equatorial frame. Dotting
// the ray and subtracting in world space loses small angles.
vec2 poleFrame(vec3 p){
  vec3 axis=normalize(toWorld*center);
  vec3 east=normalize(cross(axis,abs(axis.y)<.99999?vec3(0.,1.,0.):vec3(0.,0.,1.)));
  vec3 north=cross(east,axis);
  vec3 world=toWorld*p;
  return vec2(dot(world,east),dot(world,north));
}
vec3 polarWind(vec2 p,float r){
  vec2 axis=normalize(vec2(.412,1.));
  float z=dot(p,axis),x=dot(p,vec2(axis.y,-axis.x));
  float v=abs(z),t=stellarTime;
  float a=abs(x-.019*z*sin(5.*v-t*1.8));
  float surge=.8+.13*cos(17.*v-t*4.)+.07*sin(38.*v-t*5.);
  float width=.021+.023*v;
  float core=exp(-a/width)*1.41+.31*exp(-.25*a/width);
  float fall=smoothstep(.52,1.03,v)*(1.-smoothstep(1.,5.8,v));
  vec3 jet=vec3(.36,.72,1.32)*surge*fall*core;
  float bow=abs(z-.038*sin(x*4.2+t*.82));
  jet+=vec3(.14,.33,.87)*exp(-bow*6.-abs(r-1.)*1.37)*.51;
  return jet;
}
vec4 star(float r,vec3 n,vec3 p){
  float disk=1.-smoothstep(1.-aa,1.+aa,r);
  if(lightClass==5.){
    vec4 diskLight=traceSheet(r,toWorld*(-center),toWorld*p,stellarTime,relief,clamp(aa,.0001,.16));
    float fade=1.-smoothstep(4.8,6.,r);
    float opacity=max(diskLight.a,min(1.,max(diskLight.r,max(diskLight.g,diskLight.b))));
    return vec4(diskLight.rgb/max(.0001,opacity),opacity*fade);
  }
  float theta=atan(p.y,p.x+1e-9);
  float h=abs(r-1.);
  vec2 uv=lonlat(n)/vec2(2.*PI,PI)+vec2(.47+spin,.5);
  vec3 col=skin(uv);
  float grain=skin(uv*2.1).g;
  vec3 flux=skin(vec2(theta/PI,clamp(.17+.16*h+.032*sin(theta*17.),.0,1.)));
  vec3 tint=lightClass==2.?vec3(1.,.67,.42):lightClass==1.||lightClass==6.||lightClass==3.?vec3(.53,1.38,2.93):vec3(1.,1.,.93);
  float plume=exp(-h*(3.7+9.*flux.g))*(.4+1.6*grain);
  vec3 fire=(.75+.38*pow(max(0.,1.-r*r),.30))*col+.11*grain*vec3(1.,.89,.58);
  vec3 halo=.56*flux*plume+vec3(1.,.56,.27)*(.117*exp(-h*1.32)+.185*exp(-h*32.)+.63*exp(-h*143.));
  vec3 l=(fire*disk+halo)*tint;
  if(lightClass==1.||lightClass==3.||lightClass==6.){
    // A warm relief texture stores flux, not the emitted spectrum.
    float power=dot(fire,vec3(.5,.33,.17))*.94;
    float glow=dot(halo,vec3(.51,.31,.18));
    vec3 blue=lightClass==6.?vec3(.16,.63,1.06):lightClass==3.?vec3(.68,.84,1.):vec3(.48,.73,1.);
    l=(blue*power+vec3(.68,.59,.41)*power*power)*disk*1.52+blue*1.71*glow;
    if(lightClass==6.)l+=polarWind(poleFrame(p),r);
  }
  // A compact unresolved stellar core saturates the sensor.
  l=mix(l,vec3(1.,.99,.96)*max(disk,.65*exp(-h*7.)),smoothstep(.025,.12,aa));
  float opacity=max(disk,min(1.,max(l.r,max(l.g,l.b))));
  return vec4(l/max(.0001,opacity),opacity);
}`
export const surface =
  surfaceLibrary +
  ringLight +
  `
uniform float limbResidual;
#ifdef STARWAKE_BERTH
varying vec3 bearing;
#endif
void main(){
  vec2 sensor=(xy+sensorShift)*slope;
#ifdef STARWAKE_BERTH
  vec3 ray=normalize(bearing);
#else
  vec3 ray=instrumentRay(sensor);
#endif
  float cosine=dot(ray,center);
  if(cosine<=0.&&dust<=0.)discard;
  // The double cross avoids subtracting two nearly identical +Z components.
  vec3 contact=cross(ray,cross(ray,center))/radius;
  float r=length(contact);
  if(r>(kind<0.?6.:dust>0.?2.22:1.32)+aa)discard;
  float depth=1.-r*r;
  // At very high magnification the whole field can be narrower than
  // one float ULP at r=1. Expand the quadratic in the sensor's tangent
  // plane. The small constant term is supplied in double-derived form.
  if(abs(r-1.)<.02&&max(slope.x,slope.y)<.03*radius){
    #if defined(STARWAKE_EQUATOR) || defined(STARWAKE_HAMMER)
    sensor=ray.xy/ray.z;
    #endif
    float v=dot(center.xy,sensor);
    float s=dot(sensor,sensor);
    float rr=radius*radius;
    depth=(limbResidual+v*(2.*center.z+v)-(1.-rr)*s)/(rr*(1.+s));
  }
  vec3 n=toWorld*normalize(contact-ray*sqrt(max(0.,depth)));
  vec4 outColor=vec4(0.);
  if(cosine>0.&&r<=(kind<0.?6.:1.32)+aa)
    outColor=kind<0.?star(r,n,contact):planetAt(r,n,toWorld*ray,depth/(1.+r));
#ifdef STARWAKE_BERTH
  // The berth camera has a longer exposure on a dark horizon.
  if(kind>=0.&&outColor.a>.001){
    float dim=1.-smoothstep(.15,.42,dot(outColor.rgb,vec3(.24,.64,.12)));
    outColor.rgb*=1.08+.86*dim;
    outColor.rgb+=ink*exp(-abs(1.-r)*88.)*(.032+.1*air);
  }
#endif
  if(dust>0.){
    vec3 pole=vec3(sin(tilt),cos(tilt),0.);
    if(depth>0.)outColor.rgb*=shadeFromRings(n,pole);
    outColor=overRings(outColor,toWorld*ray,toWorld*contact,pole,cosine,depth);
    if(outColor.a<.00001)discard;
  }
  vec3 color=clamp(outColor.rgb*boost,0.,1.);
  if(linearOutput>.5)color=sRGBTransferEOTF(vec4(color,1.)).rgb;
  gl_FragColor=vec4(color,outColor.a*density);
#ifdef STARWAKE_BERTH
  #include <colorspace_fragment>
#endif
}`

// Use the same surface model for the instrument and the flight camera.
export function parameters() {
  return {
    density: 1,
    dust: 0,
    strata: null,
    sourceRadius: 0,
    linearOutput: 0,
    sensorShift: new T.Vector2(),
    relief: null,
    weather: null,
    cloudDeck: new T.Vector4(),
    harbourLights: [new T.Vector4(), new T.Vector4(), new T.Vector4()],
    colonies: 0,
    primaryGain: 1,
    toSun: new T.Vector3(),
    shadowAxis: new T.Vector4(0, 0, 0, 0),
    shadowMiss: new T.Vector4(),
    shadowScale: new T.Vector2(),
    ink: new T.Color(),
    center: new T.Vector3(),
    radius: 1,
    rockRadius: 0,
    limbResidual: 0,
    kind: 0,
    gas: 0,
    spin: 0,
    air: 0,
    tilt: 0,
    lightClass: 0,
    stellarTime: 0,
    holeTrace: null,
    holeAxes: new T.Matrix3(),
    aa: 0,
    boost: 1,
  }
}
export function writeSphere(u, field, q, local, get, pixelSize, gain = 1, detail = 1) {
  const sun = q.type === 'star' || q.type === 'stellar'
  const world = worlds[q.terrain]
  const key = q.remote != null ? q.remote * 73 + 4 * 51 : (q.host ?? field.id) * 73 + q.way * 51
  u.relief.value = get(sun ? 'helium' : world.map, true)
  // Small satellites retain a tenuous exosphere. Avoid projecting
  // a planet's optically thick atmosphere over a background station.
  u.air.value = sun
    ? 0
    : q.type === 'moon'
      ? Math.min(world.air, 0.014 + 0.052 * Math.min(1, (q.radius / 3000) ** 2))
      : world.air
  u.ink.value.set(q.tint).convertLinearToSRGB()
  u.toSun.value.fromArray(q.light || [1, 0, 0])
  setShadow(u, field, q)
  setClouds(u, q, pixelSize, detail)
  setNightways(u, field, q)
  u.gas.value = Number([1, 6].includes(q.terrain))
  u.center.value.fromArray(local)
  u.rockRadius.value = sun ? 0 : q.radius || 0
  const rho = Math.sin(q.half)
  const transverse = Math.hypot(local[0], local[1])
  u.limbResidual.value = (rho - transverse) * (rho + transverse)
  u.radius.value = rho
  u.kind.value = sun ? -1 : q.terrain
  u.lightClass.value = q.spectral || 0
  if (sun && q.spectral === 5) installLens(u, q.remote ?? q.host ?? field.id)
  u.spin.value = (key * 0.2147188) % 1
  const system = q.host ?? field.id
  const ringed = q.type === 'planet' && (q.terrain === 1 || q.terrain === 6)
  u.tilt.value = ringed ? ringTilt(system, q.way) : 0.4 * Math.cos(key)
  u.strata.value = ringed ? bandTexture(ringSeed(system, q.way, q.terrain)) : null
  u.sourceRadius.value =
    ringed && q.xyz && field.light?.radius
      ? Math.min(0.2, field.light.radius / Math.hypot(...q.xyz))
      : 0
  u.aa.value = Math.min(0.77, 0.78 / pixelSize)
  u.boost.value = gain
}

export function setSurveySky(bg, id, get) {
  const s = stars[id],
    env = environment(id)
  const forward = new T.Vector3(-s.x - 17, -s.z - 3, -s.y + 12).normalize()
  const up = new T.Vector3(-0.18, 1, 0.047)
  up.addScaledVector(forward, -forward.dot(up)).normalize()
  const right = new T.Vector3().crossVectors(forward, up)
  bg.axes.value.set(...right.toArray(), ...up.toArray(), ...forward.toArray())
  bg.cloud.value = get(env.sky)
}
export function optics(canvas, invalidate, spherical = false) {
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'low-power',
  })
  if (!context) throw Error('WebGL 2 unavailable')
  const gl = new T.WebGLRenderer({
    context,
    canvas,
    alpha: false,
    antialias: false,
    powerPreference: 'low-power',
  })
  gl.autoClear = false
  const loader = new T.TextureLoader()
  const textures = new Map(),
    points = fieldStars()
  let alive = true,
    revision = 0
  const wideMaterials = new Set()
  function get(name) {
    if (!textures.has(name)) {
      const t = loader.load('media/' + name + '.webp', () => {
        if (alive) {
          revision++
          invalidate()
        }
      })
      t.wrapS = T.RepeatWrapping
      t.anisotropy = 4
      textures.set(name, t)
    }
    const t = textures.get(name)
    textures.delete(name)
    textures.set(name, t)
    return t
  }
  const geometry = new T.PlaneGeometry(2, 2)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 10)
  const scene = new T.Scene()
  const view = { slope: { value: new T.Vector2() }, toWorld: { value: new T.Matrix3() } }
  function layer(source, uniforms, transparent) {
    return new T.ShaderMaterial({
      uniforms: {
        ...view,
        ...Object.fromEntries(Object.entries(uniforms).map(([key, value]) => [key, { value }])),
      },
      vertexShader: vertex,
      fragmentShader: source,
      defines:
        spherical === 'hammer' ? { STARWAKE_HAMMER: 1 } : spherical ? { STARWAKE_EQUATOR: 1 } : {},
      transparent,
      depthTest: false,
      depthWrite: false,
    })
  }
  const base = layer(
    sky,
    {
      axes: new T.Matrix3(),
      ...backdrop(get),
      cloud: null,
      pano: get('meridian'),
      exposure: 1,
    },
    false,
  )
  const detail = layer(surface, parameters(), true)
  const plane = new T.Mesh(geometry, base)
  plane.frustumCulled = false
  scene.add(plane)
  let last = -1,
    w = 0,
    h = 0,
    res = 1
  const bg = base.uniforms,
    u = detail.uniforms
  function prepare(id) {
    if (last === id) return
    last = id
    setSurveySky(bg, id, get)
  }
  function draw(field, lens, ratio, gain = 1, plates = null, rings = null) {
    const { width, height } = lens
    const scale = Math.min(ratio, Math.sqrt(3500000 / (width * height)))
    if (w !== width || h !== height || res !== scale) {
      w = width
      h = height
      res = scale
      gl.setPixelRatio(res)
      gl.setSize(w, h, false)
    }
    wideMaterials.clear()
    if (plates)
      plates(revision, (chart, v, panel) => {
        // Share the primary buffer and shader cache. A plate occupies
        // the lower-left viewport, and is copied before the next pass.
        gl.setViewport(0, 0, v.width, v.height)
        paint(chart, v, 1, true)
        const sw = Math.floor(res * v.width),
          sh = Math.floor(res * v.height)
        panel.drawImage(canvas, 0, canvas.height - sh, sw, sh, 0, 0, v.width, v.height)
      })
    gl.setViewport(0, 0, w, h)
    paint(field, lens, gain, false, rings)
  }
  function paint(field, lens, gain, preview, rings = null) {
    const { width: w, height: h, f, r, u: up, focal } = lens
    prepare(field.id)
    alignClouds(bg, field.id, field.origin, () => {
      if (!alive) return
      revision++
      invalidate()
    })
    view.slope.value.set(w / (2 * focal), h / (2 * focal))
    view.toWorld.value.set(...r, ...up, ...f).transpose()
    plane.material = base
    const k = spherical ? Math.max(0.34, lens.cone) : 2 * Math.tan(lens.cone / 2)
    bg.exposure.value = Math.min(0.98, 0.071 + k * 1.04)
    gl.clear()
    gl.render(scene, camera)
    points.draw(gl, camera, field, lens, res)
    plane.material = detail
    const diagonal = Math.hypot(w, h) / (2 * focal)
    const fieldRadius = lens.hammer
      ? Math.PI
      : spherical
        ? Math.min(Math.PI, diagonal)
        : Math.atan(diagonal)
    // Opaque spheres and thin atmospheric rims. Nearer disks are drawn last.
    const annulus = (q) => dustBands(q, rings === true || rings === q.key)
    const visible = field.discs
      .filter(
        (q) =>
          (!q.shadow?.full || annulus(q) > 0) &&
          offset(q.n, f) < fieldRadius + reach(q, annulus(q)),
      )
      .sort((a, b) => b.distance - a.distance)
    for (const q of visible) {
      const sun = q.type === 'star' || q.type === 'stellar'
      const cos = Math.max(0.00001, lens.local(q.n)[2])
      const pos = lens.project(q.n)
      // Latitude stretches the projected radius in longitude. Objects on
      // the far hemisphere remain visible on the unfolded equator.
      const size = lens.hammer
        ? q.half * focal
        : spherical
          ? (q.half * focal) / Math.max(0.12, Math.cos(pos.lat))
          : (Math.tan(q.half) * focal) / (cos * cos)
      if (size * res < 0.27) continue
      writeSphere(u, field, q, lens.local(q.n), get, size * res, gain)
      u.dust.value = annulus(q)
      // Scissor only when the entire cone is in the front hemisphere.
      // Additional padding accounts for oblique stretching at field edges.
      const limit = u.dust.value ? reach(q, u.dust.value) : q.half * (sun ? 6.3 : 1.42)
      if (
        !lens.hammer &&
        pos &&
        (spherical ? Math.abs(pos.lat) + limit < 1.42 : cos > 0.5) &&
        limit < 0.21
      ) {
        const bound = spherical
          ? Math.cos(Math.abs(pos.lat) + limit)
          : cos * (cos - Math.sin(limit))
        const pad = Math.ceil((limit * focal) / bound + 4)
        const x = Math.max(0, Math.floor(pos.x - pad)),
          y = Math.max(0, Math.floor(h - pos.y - pad))
        const dw = Math.min(w, Math.ceil(pos.x + pad)) - x,
          dh = Math.min(h, Math.ceil(h - pos.y + pad)) - y
        if (dw <= 0 || dh <= 0) continue
        gl.setScissorTest(true)
        gl.setScissor(x, y, dw, dh)
      }
      gl.render(scene, camera)
      gl.setScissorTest(false)
    }
    const used = wideMaterials
    used.add(bg.cloud.value)
    used.add(bg.pano.value)
    used.add(bg.skyMosaic.value)
    used.add(bg.highDust.value)
    for (const q of visible)
      used.add(textures.get(q.spectral != null ? 'helium' : worlds[q.terrain].map))
    if (preview) return
    for (const [key, t] of textures) {
      if (textures.size <= 9) break
      if (used.has(t)) continue
      textures.delete(key)
      t.dispose()
    }
  }
  function close() {
    alive = false
    dropLight(bg)
    for (const t of textures.values()) t.dispose()
    textures.clear()
    points.close()
    geometry.dispose()
    base.dispose()
    detail.dispose()
    gl.dispose()
    if (!context.isContextLost()) gl.forceContextLoss()
  }
  return { draw, close }
}
