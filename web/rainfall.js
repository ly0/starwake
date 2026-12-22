// Camera-relative geometry with a planet-fixed lattice. Crossing a lattice
// face only recycles drops beyond the transparent edge of a shell.
// The shutter follows the motion relative to the aircraft. The falling
// particles themselves stay in the same place when the pilot pans.
import * as T from 'three'
import { flakeVertex, flakeFragment } from './snowfall.js'
import { unitPoint } from './geodesy.js'

const vertex = `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 drop;
uniform mat3 globalFrame;
uniform vec4 shell;
uniform vec3 drift;
uniform vec4 shutter;
uniform vec4 storm;
uniform vec3 daylight;
uniform float baseLight;
varying vec3 streak;
void main() {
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
uniform float baseLight;
uniform vec3 mist;
void main(){
  #include <logdepthbuf_fragment>
  float blur=(1.-smoothstep(.08,1.,abs(streak.x)))*(1.-smoothstep(.23,1.,abs(streak.y)));
  float bead=.81+.33*smoothstep(.32,.86,streak.y);
  vec3 tint=mix(vec3(.565,.673,.786),vec3(.831,.934,1.),baseLight);
  gl_FragColor=vec4(mix(tint,mist,.18),streak.z*blur*bead);
}
`
function column(seed, U, width, near, enter, weight, count, speed, snow = false) {
  const seeds = new Float32Array(count * 4)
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
    vertexShader: snow ? flakeVertex : vertex,
    fragmentShader: snow ? flakeFragment : fragment,
    uniforms: {
      ...U,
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
    frame(center, wind, velocity, dt, px, high) {
      v.set(wind.x, -speed, wind.z)
      shutter.set(v.x - velocity.x, v.y - velocity.y, v.z - velocity.z, px)
      travel.addScaledVector(v.applyMatrix3(U.globalFrame.value), dt)
      drift
        .copy(center)
        .sub(travel)
        .multiplyScalar(1 / width)
      drift.sub(v.copy(drift).floor())
      g.instanceCount = high ? count : Math.ceil(0.63 * count)
    },
    dispose() {
      g.dispose()
      mat.dispose()
    },
  }
}
export function rainfall(c, U) {
  const root = new T.Group()
  root.name = 'Precipitation'
  root.visible = false
  const center = new T.Vector3(),
    offset = new T.Vector3(),
    wind = new T.Vector3(),
    velocity = new T.Vector3()
  let columns, flakes, last
  function update(at, h, state, cam, t, sky, pixels, high, observer) {
    const on = !!sky && sky.falling > 0.001
    root.visible = on
    const dt = Math.min(0.1, Math.max(0, t - (last ?? t)))
    last = t
    if (!on) return
    const rain = sky.rain > 0.001
    const snow = sky.snow > 0.001
    if (rain && !columns) {
      columns = [
        column(c.seed, U, 23, 0.81, 2.85, 1.07, 7690, 7.87),
        column(c.seed + 857, U, 59, 6.7, 11.2, 0.93, 12100, 9.33),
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
    center.fromArray(unitPoint(at, c.R + h)).add(offset.copy(cam.position).applyMatrix3(U.globalFrame.value))
    const a = state.yaw || 0,
      sn = Math.sin(a),
      cs = Math.cos(a)
    const forward = state.speed || 0,
      side = state.side || 0
    velocity.set(forward * sn + side * cs, state.vs || 0, -forward * cs + side * sn)
    if (observer) velocity.set(0, 0, 0)
    if (columns)
      for (const layer of columns) {
        layer.mesh.visible = rain
        if (rain) layer.frame(center, wind, velocity, dt, 2 / pixels, high)
      }
    if (flakes) {
      wind.multiplyScalar(1.22)
      for (const layer of flakes) {
        layer.mesh.visible = snow
        if (snow) layer.frame(center, wind, velocity, dt, 2 / pixels, high)
      }
    }
  }
  return {
    root,
    update,
    dispose() {
      if (columns) for (const layer of columns) layer.dispose()
      if (flakes) for (const layer of flakes) layer.dispose()
      root.clear()
    },
  }
}
