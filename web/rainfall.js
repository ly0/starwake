// Camera-relative geometry with a planet-fixed lattice. Crossing a lattice
// face only recycles drops beyond the transparent edge of a shell.
// The shutter follows the motion relative to the aircraft. The falling
// particles themselves stay in the same place when the pilot pans.
import * as T from 'three'
import { waitFrames } from './yardroads.js'
import { flakeVertex, flakeFragment } from './snowfall.js'
import { rainShelter, throughfall } from './throughfall.js'
import { unitPoint } from './geodesy.js'

const vertex = `
#include <common>
#include <logdepthbuf_pars_vertex>
#ifdef CROWN_RAIN
${throughfall}
#endif
attribute vec4 drop;
uniform mat3 globalFrame;
uniform vec4 shell;
uniform vec3 drift;
uniform vec4 shutter;
uniform vec4 storm;
uniform vec3 daylight;
uniform float baseLight;
varying vec3 streak;
// Current road lighting in the terminal's local metres. Keep each
// beam attached to its own vehicle as the ground chart is rebased.
uniform mat4 weatherApron;
uniform vec4 weatherCar[2];
uniform float weatherLights;
uniform int baseDrops;
varying vec3 stray;
vec3 lampCone(vec3 p,vec4 car,float nose){
   vec2 rel=p.xz-car.xy;
   float fore=-dot(rel,car.zw)-nose;
   if(fore<=0.||fore>=14.)return vec3(0.);
   float side=abs(dot(rel,vec2(car.w,-car.z)))-.765;
   vec2 reach=vec2(side,p.y-.79+.031*fore)/vec2(.31+.204*fore,.251+.093*fore);
   float beam=exp2(-1.54*dot(reach,reach))/(1.+.044*fore*fore);
   return vec3(.847,.929,1.)*beam*3.35;
}
vec3 localLamps(vec3 q){
   if(weatherLights<=.0)return vec3(0.);
   vec3 p=(weatherApron*vec4(q,1.)).xyz;
   if(abs(p.y-3.)>8.||dot(p.xz,p.xz)>16200.)return vec3(0.);
   vec3 col=lampCone(p,weatherCar[0],3.55)+lampCone(p,weatherCar[1],2.91);
   float d=length(p.xz);
   // 36 pairs of marker lamps, centred on the same 10-degree
   // sectors as the apron mesh. One sector in three is amber.
   if(d>28.&&d<49.){
      float bearing=atan(p.z,p.x)*5.729577951;
      float sector=floor(bearing+.5);
      float gap=abs(bearing-sector)*6.391;
      vec3 r=vec3((d-36.62)*.25,(p.y-3.26)*.51,(gap-1.29)*.92);
      vec3 hue=mod(sector,3.)<.5?vec3(1.12,.69,.25):vec3(.32,.912,1.21);
      col+=exp2(-dot(r,r))*hue;
   }
   // Grazing light on the falling drops near a kerb. The lit
   // intervals and shelter lamps use the same metres as the pavement.
   if(d>36. && d<62.){
     float edge=abs(d-46.)-3.11;
     float stud=abs(fract(max(abs(p.x),abs(p.z))*4./max(.01,d))-.5);
     float strip=exp2(-.21*edge*edge-13.*stud*stud-.081*pow(abs(p.y-1.15),2.));
     col+=vec3(.228,.513,.698)*strip;
     vec2 waitAt=vec2(90.),lane,vec;
     ${waitFrames.replaceAll('pathXZ', 'p.xz')}
     vec3 gate=vec3(waitAt.x-2.746,max(.0,abs(waitAt.y+3.78)-1.883),p.y-2.18);
     vec3 info=vec3(waitAt-vec2(4.7,-1.),p.y-1.33);
     col+=vec3(1.17,.705,.303)*exp2(-.18*dot(gate,gate));
     col+=vec3(.168,.641,.69)*exp2(-.41*dot(info,info));
   }
   // The diffuse glow of the landing lights falls away outside the apron.
   // Keep the unlit sky and the original long-distance rain undisturbed.
   float back=(1.-smoothstep(5.,13.,p.y))*(1.-smoothstep(50.,86.,d));
   return (col+vec3(.117,.185,.231)*back)*weatherLights;
}
void main() {
  stray=vec3(0.);
  vec3 offset=transpose(globalFrame)*((fract(drop.xyz-drift+.5)-.5)*shell.x);
  vec3 eye=mat3(viewMatrix)*offset;
  float range=length(eye);
  float fade=smoothstep(shell.y,shell.z,range)*(1.-smoothstep(.37,.49,range/shell.x));
  float strength=fade*smoothstep(drop.w*.63,drop.w*.63+.34,storm.x);
  if(eye.z>-.49 || strength<.001) {
    gl_Position=vec4(-3.,0.,0.,1.);
    streak=vec3(0.);
    return;
  }
  #ifdef CROWN_RAIN
  strength*=throughfall(cameraPosition+offset,range,fract(drop.y*13.1+drop.z*51.2));
  #endif
  vec3 relative=mat3(viewMatrix)*shutter.xyz;
  float randomSize=fract(drop.x*13.31+drop.z*6.84);
  vec2 proj=relative.xy-relative.z*eye.xy/eye.z;
  float across=max(.0001,length(proj));
  float exposure=(.018+.008*randomSize)*min(1.,(8.+range*1.45)/max(.001,length(relative)));
  // Soft, subpixel width. The opacity carries the remaining coverage.
  float metres=max(.000001,-eye.z*shutter.w/projectionMatrix[1][1]);
  vec2 lateral=vec2(-proj.y,proj.x)/across;
  float width=(.72+.49*randomSize)*max(metres,.0027);
  float valve=clamp(.014/(.002+metres),.45,1.12);
  float size=across*exposure;
  float visibility=smoothstep(.0,.93,size/metres);
  float ray=pow(clamp(dot(daylight,offset/max(.01,range)),0.,1.),4.);
  float alpha=valve*(.32+.68*randomSize)*(.378+.125*ray)*shell.w;
  alpha*=.25+.75*baseLight;
  alpha*=min(1.,.75+14./max(1.,length(relative)));
  stray=localLamps(cameraPosition+offset);
  // A denser set of illuminated drops near the actual light cones.
  // The first set remains fixed during lighting and quality changes.
  if(gl_InstanceID>=baseDrops) {
    float gleam=max(stray.r,max(stray.g,stray.b));
    alpha*=smoothstep(.035,.375,gleam)*smoothstep(.13,.83,storm.x);
  }
  streak=vec3(position.xy,alpha*strength*visibility);
  eye+=relative*(position.y*.5*exposure);
  eye.xy+=lateral*width*position.x;
  gl_Position=projectionMatrix*vec4(eye,1.);
  #include <logdepthbuf_vertex>
}
`
const fragment = `
#include <logdepthbuf_pars_fragment>
varying vec3 streak;
varying vec3 stray;
uniform float baseLight;
uniform vec3 mist;
void main(){
  #include <logdepthbuf_fragment>
  float blur=(1.-smoothstep(.08,1.,abs(streak.x)))*(1.-smoothstep(.23,1.,abs(streak.y)));
  float bead=.81+.33*smoothstep(.32,.86,streak.y);
  vec3 tint=mix(vec3(.565,.673,.786),vec3(.831,.934,1.),baseLight);
  float boost=max(stray.r,max(stray.g,stray.b));
  gl_FragColor=vec4(mix(tint,mist,.18)+.24*stray,min(.79,streak.z*blur*bead*(1.+4.28*boost)));
}
`
function column(seed, U, width, near, enter, weight, count, speed, snow = false, shelter) {
  const dense = !snow && width === 23 ? count * 3 : count
  const seeds = new Float32Array(dense * 4)
  for (let i = 0; i < seeds.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    seeds[i] = seed / 4294967296
  }
  const g = new T.InstancedBufferGeometry()
  g.instanceCount = count
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  g.setIndex([0, 1, 2, 1, 3, 2])
  g.setAttribute('drop', new T.InstancedBufferAttribute(seeds, 4))
  const drift = new T.Vector3(),
    shutter = new T.Vector4()
  const mat = new T.ShaderMaterial({
    defines: shelter ? { CROWN_RAIN: 1 } : {},
    vertexShader: snow ? flakeVertex : vertex,
    fragmentShader: snow ? flakeFragment : fragment,
    uniforms: {
      ...U,
      ...(shelter && { ...shelter.uniforms, rainStep: shelter.column(speed) }),
      baseDrops: { value: count },
      shell: { value: new T.Vector4(width, near, enter, weight) },
      drift: { value: drift },
      shutter: { value: shutter },
    },
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  mat.forceSinglePass = true
  const mesh = new T.Mesh(g, mat)
  mesh.frustumCulled = false
  mesh.name = (snow ? 'Snow ' : 'Rain ') + width + ' m'
  mesh.renderOrder = 17
  const travel = new T.Vector3(),
    v = new T.Vector3()
  return {
    mesh,
    frame(center, wind, velocity, dt, px, high, cabin) {
      // The lander's eye is behind the windscreen. Start the nearest
      // layer beyond the nose and restore its original radii on exit.
      if (near < 5.8) {
        const bounds = mat.uniforms.shell.value
        bounds.y = cabin ? 5.8 : near
        bounds.z = cabin ? (snow ? 6.6 : 7.2) : enter
      }
      v.set(wind.x, -speed, wind.z)
      shutter.set(v.x - velocity.x, v.y - velocity.y, v.z - velocity.z, px)
      travel.addScaledVector(v.applyMatrix3(U.globalFrame.value), dt)
      drift
        .copy(center)
        .sub(travel)
        .multiplyScalar(1 / width)
      drift.sub(v.copy(drift).floor())
      g.instanceCount = high ? (U.weatherLights.value > 0.015 ? dense : count) : Math.ceil(0.63 * count)
    },
    dispose() {
      g.dispose()
      mat.dispose()
    },
  }
}
// A parked lander has no horizontal velocity. Its chase camera
// travels on a different arc from each vehicle. Project that arc
// velocity into the local sky frame without differencing cuts or pans.
export function roadVelocity(out, eye, frame, car, track) {
  const a = frame.elements
  const dx = eye.x - a[12],
    dy = eye.y - a[13],
    dz = eye.z - a[14]
  const omega = car.speed / (track === 1 ? 47.55 : -44.45)
  const x = (dx * a[8] + dy * a[9] + dz * a[10]) * omega
  const z = -(dx * a[0] + dy * a[1] + dz * a[2]) * omega
  return out.set(x * a[0] + z * a[8], x * a[1] + z * a[9], x * a[2] + z * a[10])
}

export function rainfall(c, U) {
  const root = new T.Group()
  root.name = 'Precipitation'
  root.visible = false
  const center = new T.Vector3(),
    offset = new T.Vector3(),
    wind = new T.Vector3(),
    velocity = new T.Vector3()
  const weatherApron = { value: new T.Matrix4() }
  const weatherLights = { value: 0 }
  const weatherCar = { value: [new T.Vector4(), new T.Vector4()] }
  U = { ...U, weatherApron, weatherLights, weatherCar }
  const shelter = c.terrain === 7 ? rainShelter() : null
  let columns, flakes, last
  function update(at, h, state, cam, t, sky, pixels, high, observer, roadside = 0, roadFrame, cabin = false) {
    const on = !!sky && sky.falling > 0.001
    root.visible = on
    const dt = Math.min(0.1, Math.max(0, t - (last ?? t)))
    last = t
    if (!on) {
      shelter?.setRain(false, wind)
      return
    }
    const rain = sky.rain > 0.001
    const snow = sky.snow > 0.001
    if (rain && !columns) {
      columns = [
        column(c.seed, U, 23, 0.81, 2.85, 1.07, 7690, 7.87, false, shelter),
        column(c.seed + 857, U, 59, 6.7, 11.2, 0.93, 12100, 9.33, false, shelter),
        column(c.seed + 2069, U, 152, 19, 29, 0.85, 13660, 8.42),
      ]
      for (const layer of columns) root.add(layer.mesh)
    }
    if (snow && !flakes) {
      flakes = [
        column(c.seed + 4201, U, 19, 0.71, 1.58, 1.12, 7930, 1.32, true),
        column(c.seed + 7729, U, 47, 5.91, 8.31, 1.14, 16780, 1.45, true),
        column(c.seed + 8941, U, 137, 14.23, 19.34, 1.04, 22800, 1.87, true),
      ]
      for (const layer of flakes) root.add(layer.mesh)
    }
    const [east, north] = state.wind || [0, 0]
    wind.set(east * 0.68, 0, -north * 0.68)
    shelter?.setRain(rain, wind)
    center.fromArray(unitPoint(at, c.R + h)).add(offset.copy(cam.position).applyMatrix3(U.globalFrame.value))
    const a = state.yaw || 0,
      sn = Math.sin(a),
      cs = Math.cos(a)
    const forward = state.speed || 0,
      side = state.side || 0
    velocity.set(forward * sn + side * cs, state.vs || 0, -forward * cs + side * sn)
    if (observer) velocity.set(0, 0, 0)
    else if (roadside === 1 || roadside === 2) {
      const car = state.service?.find((v) => v.id === 2 * state.surface.site + roadside)
      if (car) roadVelocity(velocity, cam.position, roadFrame, car, roadside)
    }
    if (columns)
      for (const layer of columns) {
        layer.mesh.visible = rain
        if (rain) layer.frame(center, wind, velocity, dt, 2 / pixels, high, cabin)
      }
    if (flakes) {
      wind.multiplyScalar(1.22)
      for (const layer of flakes) {
        layer.mesh.visible = snow
        if (snow) layer.frame(center, wind, velocity, dt, 2 / pixels, high, cabin)
      }
    }
  }
  return {
    root,
    shelter,
    update,
    headlights(station, cars, eye) {
      weatherLights.value =
        station?.root.visible && cars && eye.distanceToSquared(station.wash.deck.value) < 182 * 182
          ? station.wash.deck.value.w
          : 0
      if (weatherLights.value > 0) {
        weatherApron.value.copy(station.yardFrame.value)
        weatherCar.value = cars
      }
    },
    dispose() {
      shelter?.dispose()
      if (columns) for (const layer of columns) layer.dispose()
      if (flakes) for (const layer of flakes) layer.dispose()
      root.clear()
    },
  }
}
