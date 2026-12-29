import {night,seaAddress} from './reach.js'
import {secondaryLight,twins} from './doublelight.js'
import {tides,windlight} from './tideglass.js'
import { exposeStructures } from './sundial.js'
import * as T from 'three'
import { yardLight } from './yardlight.js'
import { skyTexture } from './skytexture.js'
import { longLens, grain, wisps } from './longlens.js'
import { starChart } from './calibrated.js'
import { skyExposure } from './firmament.js'
import { backdrop, dustlight } from './dustlight.js'
import { photosphere } from './photosphere.js'
import { transit } from './sliplight.js'
import { horizon, installLens } from './eventhorizon.js'
import { environment, worlds } from './regions.js'
import { wayAt, gateDest, gateWay, stars as atlas } from './galaxy.js'

// The scene is rendered at three scales. Background rays are angular,
// the body layers use the exact catalogue tangent cones and the foreground
// (ship, port, local objects) uses the server plane in kilometres.
export function createSky(scene, key, bounce, renderer, primary, planet) {
  let vault = 1,
    reflected = 1
  const textures = new Map()
  const retained = new Set()
  function load(name, repeat = false) {
    if (!textures.has(name)) {
      const t = skyTexture(name, repeat, (texture) => {
        if (textures.get(name) === texture) renderer.initTexture(texture)
      })
      textures.set(name, t)
    }
    const used = textures.get(name)
    textures.delete(name)
    textures.set(name, used)
    return used
  }
  let activeMode
  const measured = starChart(scene, load)
  const nebula = load('vela'),
    ocean = load('regolith', true)
  // A single exposure is reused across the entire voyage. Never keep one
  // 32 MiB map per system. A small display needs one quarter of the texels.
  const width = innerWidth < 900 ? 2048 : 4096
  const field = new Uint8Array(width * width * 2)
  const chart = new T.DataTexture(field, width, width / 2, T.RGBAFormat)
  chart.minFilter = chart.magFilter = T.LinearFilter
  chart.wrapS = T.RepeatWrapping
  let previous = -1,
    orbit = -1
  const aurora=windlight(), twin=secondaryLight()
  const u = {
    ...aurora.u,...twin.u,
    linearOutput: { value: 0 },
    chartEnabled: { value: 0 },
    skyBasis: { value: new T.Matrix3() },
    chartGlow: { value: 0 },
    intensity: { value: 0 },
    irradiance: { value: 1 },
    solarSize: { value: 0 },
    spectral: { value: 0 },
    shadowSize: { value: 0.06 },
    holeTrace: { value: null },
    holeAxes: { value: new T.Matrix3() },
    solarMap: { value: ocean },
    place: { value: 0 },
    solarEnergy: { value: 0 },
    fold: { value: 0 },
    limbPass: { value: new T.Vector4(0, 0, 0, 0) },
    limbDye: { value: new T.Color() },
    limbNorth: { value: new T.Vector3() },
    corridor: { value: new T.Vector4() },
    jumpAxis: { value: new T.Vector3() },
    progress: { value: 0 },
    slipMap: { value: nebula },
    sky: { value: nebula },
    ...Object.fromEntries(Object.entries(backdrop(load)).map(([k, value]) => [k, { value }])),
    meridian: { value: load('meridian', true) },
    centerAxis: { value: new T.Vector3() },
    poleAxis: { value: new T.Vector3() },
    chart: { value: chart },
    star: { value: new T.Vector3() },
    skyGain: { value: 1 },
    telephoto: { value: 0 },
    starFocus: { value: 1 },
    opticalDepth: { value: 0 },
    dustGrid: { value: grain() },
    inverseView: { value: new T.Matrix4() },
    clock: { value: 0 },
    sector: { value: 0 },
    sun: { value: new T.Vector3() },
  }
  const shader = new T.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms: u,
    vertexShader: `
    uniform mat4 inverseView;
    varying vec3 ray;
    void main(){
      ray=(inverseView * vec4(position.xy,1.,1.)).xyz;
      gl_Position=vec4(position.xy,1.,1.);
    }`,
    fragmentShader: `
    varying vec3 ray;
    uniform sampler2D sky,chart,meridian;
    uniform float skyGain,telephoto,starFocus,opticalDepth;
    #define FLIGHT_SKY
    ${dustlight}
    ${wisps}
    ${tides}
    ${twins}
    uniform vec3 centerAxis,poleAxis,star,sun;
    uniform mat3 skyBasis;
    uniform float linearOutput,clock,sector,chartEnabled,chartGlow,solarSize,intensity,irradiance;
    const float pi=3.14159265;
    vec2 coords(vec3 v){
      return vec2(atan(v.x,-v.z),asin(clamp(v.y,-1.,1.)));
    }
    float hash(vec2 p){
       vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
       a+=dot(a,a.yzx+33.33);
       return fract((a.x+a.y)*a.z);
    }
    ${photosphere}
    ${horizon}
    vec3 stars(vec2 uv,float scale,float squeeze) {
      vec2 p=scale*uv;
      float key=hash(floor(p));
      vec2 q=fract(p)-.5;
      float r=dot(q,q)*squeeze;
      return mix(vec3(.63,.8,1.),vec3(1.,.89,.72),fract(key*167.))*
        smoothstep(.923,1.,key)*(exp(-r*144.)+.062*exp(-r*18.));
    }
    void main(){
      vec3 d=normalize(ray);
      vec3 remote=spectral==5.&&chartEnabled<.5&&intensity>.001?deflect(d):d;
      // All deep sky directions are inertial, including the small
      // synthetic stars. The camera and the berth share the same basis.
      vec3 physical=skyBasis*remote;
      vec3 disk=vec3(dot(physical,cross(centerAxis,poleAxis)),dot(physical,poleAxis),dot(physical,centerAxis));
      vec3 col=carrier(physical,disk,meridian,sky)*skyGain;
      // In flight the eye meters on the local sun and hulls. Keep
      // background emission below the catalogue stars, especially
      // looking through the illuminated arc of a neighbouring world.
      if(chartEnabled<.5){
        float luma=dot(col,vec3(.28,.62,.10));
        vec3 cool=vec3(.51,.755,1.12);
        vec3 core=mix(cool,vec3(1.12,.84,.65),smoothstep(.18,.49,luma));
        col=mix(col,core*luma,.51)*(.42+.2*smoothstep(.13,.52,luma));
        col+=vec3(.002,.008,.017);
      }
      vec2 lon=coords(physical);
      col*=1.-.48*opticalDepth;
      float lens=starFocus;
      col+=stars(lon,119.,lens)*.47+stars(lon,237.,lens)*.29;
      if(telephoto>.0){
        col=mix(col,threads(physical,col),telephoto);
        col+=telephoto*(stars(lon,597.,max(1.,lens*.11))*.61+stars(lon,1131.,max(1.,lens*.053))*.54);
      }
      // Apparent positions include the gravitational lens, followed by
      // local star, rings and planet occlusion in the observer's sky.
      col+=texture2D(chart,coords(physical)/vec2(2.*pi,pi)+.5).rgb*(1.-.96*telephoto);
      float off=length(sun-d);
      float streak=abs(d.y-sun.y);
      vec3 scatter=star*(.012/(off+.009)+.35*exp(-off*off*759.));
      if(chartEnabled>.5)scatter+=star*(.62*exp(-streak*950.)+.13*exp(-streak*201.))*exp(-off*5.);
      if(chartEnabled>.5)col+=scatter*chartGlow;
      else if(intensity>.001){
        if(spectral==5.) col=mix(col,accretion(d,col),intensity);
        else{
          if(place==4.&&solarSize>.003){
            vec3 flare=corona(d,col);
            vec3 pigment=spectral==1.?vec3(.52,1.49,2.79):spectral==3.?vec3(.79,1.62,2.84):spectral==6.?vec3(.33,1.55,3.31):spectral==2.?vec3(1.14,.72,.62):vec3(1.);
            flare=mix(flare,flare*pigment,1.-smoothstep(1.14,2.,off/solarSize));
            col=mix(col,flare,intensity);
          }else {
            // Warm, long-exposure diffraction without a second hard core.
            // Only a catalogue-sized disk is drawn over this scattered light.
            col+=scatter*(.6*intensity+.6*chartGlow)*irradiance;
          }
          if(spectral==6.) col+=pulsar(d)*intensity;
        }
      }
      if(stormPower>.0)col=tideSky(col,d);
      if(skyTwin.w>.5)col=twinSky(col,d);
      if(linearOutput>.5) col=sRGBTransferEOTF(vec4(col,1.)).rgb;
      gl_FragColor=vec4(col,1.);
    }`,
  })
  const sky = new T.Mesh(new T.PlaneGeometry(2, 2), shader)
  sky.frustumCulled = false
  sky.renderOrder = -1000
  const fold = new T.Mesh(
    sky.geometry,
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader: shader.vertexShader,
      fragmentShader: transit,
      depthWrite: false,
      depthTest: false,
      transparent: false,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendEquation: T.AddEquation,
    }),
  )
  fold.renderOrder = -820
  fold.frustumCulled = false
  fold.visible = false
  let firstPass = true
  scene.add(sky, fold)
  const tele = longLens(scene, u, renderer)
  // A position vector would move this sky with the observer. Keep rotation only.
  const basis = new T.Matrix4()
  const temperatures = [0xffd789, 0xabcfff, 0xff8341, 0xe4f8ff, 0xffdc96, 0xffb77b, 0x91faff]
  // Keep the visible sky and, at most, a small set of recently visited
  // worlds. We reuse textures on a return jump without retaining a gallery
  // of every sky the player has ever crossed.
  function trim() {
    if (textures.size <= 13) return
    const active = new Set(Object.values(u).map((slot) => slot.value))
    measured.visibleTextures(active)
    for (const texture of retained) active.add(texture)
    for (const [name, image] of textures) {
      if (active.has(image)) continue
      image.dispose()
      textures.delete(name)
      if (textures.size <= 13) break
    }
  }
  let ahead = -1
  function preheat(id, grid) {
    const a = atlas[id],
      path = wayAt(a, grid)
    if (!path || ahead === id * 64 + grid) return
    ahead = id * 64 + grid
    const [, , order, moon] = path
    const body = order > 0 ? night(grid)?wayAt(a,seaAddress(order)):a.ways[4 + order] : path
    const neighbor = moon ? path : night(grid)?null:order > 0 ? a.ways.find((w) => w[2] === order && w[3] === 1) : null
    load(environment(id).sky)
    if (grid === 4 || a.star === 5) load('helium', true)
    load(worlds[body[4]].map, true)
    load(worlds[neighbor?.[4] ?? 4].map, true)
    // The disk in a gate shows a projection of the receiving sky.
    // Only request its two lightweight materials, never the remote grid.
    const other = gateDest(a, grid)
    if (other != null) {
      const station = atlas[other].ways[gateWay(other, id)]
      load(environment(other).sky)
      load(station?.[2] ? worlds[station[4]].map : 'helium', true)
    }
    trim()
  }
  // One inertial exposure, shared with the interior of this port.
  // Returning to the flight camera can reuse the same point-spread map.
  let plateSystem = -1,
    plateGrid = -1
  function stellarChart(id, grid) {
    if (plateSystem !== id || plateGrid !== grid) {
      const a = atlas[id],
        path = wayAt(a, grid) || a.ways[0]
      skyExposure(id, field, width, [path[0], path[6], path[1]])
      chart.needsUpdate = true
      plateSystem = id
      plateGrid = grid
    }
    return chart
  }
  function setRegion(id, grid) {
    ahead = -1
    orbit = grid
    u.place.value = grid
    if (previous !== id) {
      const s = atlas[id],
        axis = u.centerAxis.value
      axis.set(-s.x - 17, -s.z - 3, -s.y + 12).normalize()
      const pole = u.poleAxis.value.set(-0.18, 1, 0.047)
      pole.addScaledVector(axis, -axis.dot(pole)).normalize()
    }
    previous = id
    const r = environment(id)
    const a = atlas[id]
    const path = wayAt(a, grid) || a.ways[0]
    stellarChart(id, grid)
    const order = path[2]
    u.spectral.value = a.star
    u.sky.value = load(r.sky)
    // Warm the surface for a rapid turn, even if it starts off-screen.
    load(worlds[path[4]].map, true)
    if (order && path[3]) load(worlds[(night(grid)?wayAt(a,seaAddress(order)):a.ways[4 + order])[4]].map, true)
    if (grid === 2) Object.assign(r, { sky: 'aurora', light: 0xbcdeff, bounce: 0x68aaf5 })
    if (grid === 3)
      Object.assign(r, {
        sky: 'nocturne',
        light: 0xffbd93,
        bounce: 0x88acff,
      })
    if (grid === 4) Object.assign(r, { sky: 'nocturne', light: 0xffc98b, bounce: 0xfb8f46 })
    if (grid === 4 || a.star === 5) u.solarMap.value = load('helium', true)
    if (a.star === 5) {
      installLens(u, id)
      // In the exterior view a compact primary's lens is an artistic
      // effect. The instrument uses its tabulated 50 km shadow.
      u.shadowSize.value = grid === 4 ? 0.209 : grid === 0 ? 0.081 : grid === 1 ? 0.064 : 0.041
      r.light = 0xffbe85
      r.bounce = 0x948eff
    } else if (a.star === 6) {
      r.light = 0xa6e9ff
      r.bounce = 0x8b97ff
    } else if (grid >= 4) {
      r.light = temperatures[a.star]
      if ([1, 3].includes(a.star)) r.bounce = 0x779ff1
    }
    u.star.value.fromArray([16, 8, 0].map((n) => ((temperatures[a.star] >> n) & 255) / 255))
    if (!id) u.star.value.set(1, 0.685, 0.33)
    u.skyGain.value = grid === 4 ? 0.53 : grid >= 5 ? 0.861 : 1
    if (a.star === 5) u.skyGain.value *= 0.56
    u.sector.value = id
    if (key) {
      key.color.setHex(r.light)
      vault = key.intensity = r.eclipse ? 2.8 : 3.72
      key.position.set(grid === 0 && r.horizontal < -0.97 ? 1.52 : -1, 1.34, -2.3)
      bounce.position.set(2, 0.42, -1)
      bounce.color.setHex(r.bounce)
      reflected = bounce.intensity = r.sky === 'nocturne' ? 1.61 : 1.2
    }
    trim()
  }
  const update = (
    camera,
    time,
    id,
    grid = 0,
    energy = 0,
    drive = 0,
    bearing = 0,
    phase = 0,
    mode,
    weather,
  ) => {
    if (
      id !== previous ||
      orbit !== grid ||
      mode.instrument !== !!u.chartEnabled.value ||
      !!mode.eclipseLighting !== !!activeMode?.eclipseLighting
    )
      setRegion(id, grid)
    u.clock.value = time
    u.opticalDepth.value = T.MathUtils.smoothstep(mode.longExposure || 0, 1700, 14280)
    tele(camera.fov, id, grid, u.spectral.value === 5 && !mode.instrument)
    // Zero opacity on first use exercises the flight shader before launch.
    const shade = mode.shade
    fold.visible = drive > 0.001 || !!shade || firstPass
    if (shade) {
      u.limbPass.value.set(shade.gain, shade.sweep, shade.miss, shade.inside ? 1 : 0)
      u.limbDye.value.set(shade.tint).convertLinearToSRGB()
      u.limbNorth.value.fromArray(shade.normal).applyMatrix3(mode.local)
    } else u.limbPass.value.x = 0
    firstPass = false
    u.solarEnergy.value = energy
    u.fold.value = drive
    u.progress.value = phase
    if (mode.course) {
      const course = mode.flow || mode.course
      u.jumpAxis.value.fromArray(course.n)
      u.corridor.value.set(
        course.elapsed || 0,
        (mode.way * 1.233 + id * 3.9) % 6.283,
        course.speed || 0,
        course.yaw,
      )
    } else u.jumpAxis.value.set(Math.sin(bearing), 0, -Math.cos(bearing))
    activeMode = mode
    measured.sync(camera, mode, u, drive, renderer)
    trim()
    if (key) {
      key.intensity = grid === 4 ? 4.5 + energy * 2.8 : vault
      bounce.intensity = grid === 4 ? 1.41 + energy * 0.7 : reflected
      measured.illuminate(key, bounce, energy, primary, mode, planet)
    }
    aurora.frame(id,grid,camera,weather,time,mode,key,bounce,primary)
    twin.frame(id,grid,time,mode,weather?.still)
    basis.extractRotation(camera.matrixWorld)
    u.inverseView.value.multiplyMatrices(basis, camera.projectionMatrixInverse)
  }
  update.preheat = preheat
  // Indoor and exterior views share decoded sky and parent-body textures.
  update.texture = load
  update.stellarChart = stellarChart
  update.retained = retained
  update.blocked = measured.blocked
  update.target = measured.target
  update.aperture = () => {
    if (u.chartEnabled.value || !u.linearOutput.value) return null
    const source = measured.aperture()
    if (!source) return null
    return { ...source, normal: u.sun.value }
  }
  const lamps = { key, bounce, planet, vault: 0, reflected: 0 }
  const profile = (mesh) => yardLight(mesh, activeMode)
  update.structures = (root) => {
    lamps.vault = vault
    lamps.reflected = reflected
    const star = measured.primaryDisk()
    return exposeStructures(renderer, root, primary, {
      profile,
      lamps,
      diagnostic: activeMode?.diagnostic,
      local: activeMode?.local,
      half: star?.half || 0,
      enabled: !!star && star.spectral !== 5 && !u.chartEnabled.value,
      compact: !u.linearOutput.value,
    })
  }
  update.grain = u.dustGrid.value
  update.linear = (on) => (u.linearOutput.value = on ? 1 : 0)
  return update
}
