import * as T from 'three'
import { template, unpackCasting, castingBounds } from '../partsweep.js'
import { castingMetal } from '../castfinish.js'
import { installationRadius } from '../stationgauge.js'
import { plateStock } from '../casttextures.js'
import { fireUniforms, reflectedFire, hullLighting, orbitalReflection } from '../battlelight.js'
import { gasField } from '../astralfog.js'
import { ringPort } from './ringport.js'
import { tower, port, ringAngle, wallAngle, dice, towerBreak } from './course.js'

// Weld the quantised vertices of each original assembly. Plating and
// deck lights on the same solid must coast together, even across hard
// normals. A union occurs only at an actual vertex of a triangle.
function districts(geo, part, center) {
  const p = geo.attributes.position,
    n = p.count
  const parents = Int32Array.from({ length: n }, (_, i) => i)
  const first = new Map()
  function root(i) {
    while (i !== parents[i]) i = parents[i] = parents[parents[i]]
    return i
  }
  for (let i = 0; i < n; i++) {
    const key =
      ((p.getZ(i) * 8192 + 32768) * 65536 + p.getY(i) * 8192 + 32768) * 65536 + p.getX(i) * 8192 + 32768
    if (first.has(key)) parents[i] = first.get(key)
    else first.set(key, i)
  }
  const indices = geo.index.array
  for (let i = 0; i < indices.length; i += 3) {
    const f = root(indices[i])
    parents[root(indices[i + 1])] = f
    parents[root(indices[i + 2])] = f
  }
  geo.translate(-center.x, -center.y, -center.z)
  const sums = new Map()
  for (let i = 0; i < n; i++) {
    const k = root(i)
    if (!sums.has(k)) sums.set(k, new T.Vector4(0, 0, 0, 0))
    const a = sums.get(k)
    a.x += p.getX(i)
    a.y += p.getY(i)
    a.z += p.getZ(i)
    a.w++
  }
  const section = new T.BufferAttribute(new Float32Array(4 * n), 4)
  const motion = new T.BufferAttribute(new Float32Array(2 * n), 2)
  for (const v of sums.values()) {
    const grid = v.w > 2048 ? 2 : 4
    const cell = (k) => Math.round((k / v.w) * grid) / grid
    v.set(cell(v.x), cell(v.y), cell(v.z), 0)
  }
  for (let i = 0; i < n; i++) {
    const a = sums.get(root(i))
    const serial = (part + 1) * 7513 + Math.round(a.x * 313 + a.z * 29 + a.y * 73)
    const lane = part === 0 || part === 21
    const dock = (part >= 7 && part <= 10) || (part >= 17 && part <= 20)
    const lag = lane ? 0.14 : 0.51 + Math.abs(a.x) * 1.14 + Math.abs(a.z) * 0.93 + (a.x > 0 ? 1.06 : 0)
    section.setXYZW(i, a.x, a.y, a.z, towerBreak + lag + 1.41 * dice(serial))
    motion.setXY(i, serial, (dock ? 0.098 : 0.049) * (0.59 + 1.3 * dice(serial + 149)))
  }
  geo.setAttribute('section', section)
  geo.setAttribute('motion', motion)
  return geo
}

const separate = `
  uniform float filmTime;
  attribute vec4 section;
  attribute vec2 motion;
  centroid varying vec3 castState;
  vec3 roll(vec3 v,vec3 axis,float w){
    return v*cos(w)+cross(axis,v)*sin(w)+axis*dot(axis,v)*(1.-cos(w));
  }
`
const fracture = `
  float elapsed=filmTime-section.w;
  float seconds=clamp(elapsed,0.,65.);
  vec3 hashDir=sin(vec3(.75,2.18,3.944)*motion.x);
  vec3 spindle=normalize(hashDir+vec3(.29,.071,.31));
  float travel=motion.y*seconds;
  float angle=travel*(.57+1.68*hashDir.y);
  vec3 drift=normalize(section.xyz+.53*spindle+vec3(.021,.13,.061));
  objectNormal=roll(objectNormal,spindle,angle);
  castState=vec3(elapsed,motion.x,dot(drift,objectNormal));
`
const translation = `
  transformed=roll(position-section.xyz,spindle,angle)+section.xyz+drift*travel;
`
function material(id, metres, radius, clock) {
  const metal = castingMetal(id, metres, radius, true)
  const compile = metal.onBeforeCompile,
    cache = metal.customProgramCacheKey()
  const fire = fireUniforms(),
    lighting = hullLighting()
  metal.customProgramCacheKey = () => cache + '-fracture'
  metal.onBeforeRender = (_, scene) => {
    fire.use(scene)
    lighting.use(scene)
  }
  metal.onBeforeCompile = function (s, ...args) {
    compile.call(this, s, ...args)
    s.uniforms.filmTime = clock
    s.uniforms.burnMap = { value: gasField() }
    fire.wire(s)
    lighting.wire(s)
    s.vertexShader =
      separate +
      s.vertexShader
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + fracture)
        .replace('#include <project_vertex>', translation + '\n#include <project_vertex>')
    s.fragmentShader =
      'uniform highp sampler3D burnMap;centroid varying vec3 castState;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 look=normalize(vViewPosition);
      float glancing=pow(1.-clamp(dot(normal,look),0.,1.),3.1);
      if(hasSun){${orbitalReflection}}
      float t=castState.x;
      float black=smoothstep(-.21,1.6,t);
      // Hot fissures open in islands, then cool away. The mask is fixed
      // in the casting, so heat travels with each detached district.
      vec3 burnCell=relief*vec3(.282,.217,.216)+castState.y*.00091;
      float ash=texture(burnMap,burnCell).r;
      float cracks=texture(burnMap,burnCell*3.9+ash*.035).r;
      float embers=texture(burnMap,burnCell*13.7+.052*cracks).r;
      float grit=.59*ash+.28*cracks+.13*embers;
      outgoingLight*=1.-black*(.87-.22*grit);
      float lip=pow(clamp(-castState.z,0.,1.),2.);
      float melt=smoothstep(-.14,.35,t)*exp(-max(0.,t)*.194);
      float ignition=grit+.109*lip;
      float fires=smoothstep(.671,.84,ignition)*melt;
      outgoingLight+=vec3(.29,.036,.002)*fires+vec3(1.69,.45,.044)*fires*fires;
      outgoingLight+=vec3(.25,.023,.003)*lip*melt*grit;
      ${reflectedFire}
      float depthKm=length(vViewPosition);
      float haze=1.-exp2(-.0061*max(0.,depthKm-23.));
      float facingSun=max(0.,-dot(look,stellarRay));
      vec3 atmosphere=mix(vec3(.009,.018,.036),vec3(.066,.037,.028),pow(facingSun,6.));
      outgoingLight=mix(outgoingLight,atmosphere,haze*.913);
      #include <opaque_fragment>
    `,
      )
  }
  return metal
}
export async function facilities(scene) {
  const stream = await fetch(new URL('../art/mill/5340.bin', import.meta.url))
  if (!stream.ok) throw Error('星髓天垒模型未载入')
  const cast = unpackCasting(await stream.arrayBuffer(), 15340)
  const nodes = cast.parts.map(template)
  const { center, radius } = castingBounds(nodes)
  const clock = { value: 0 }
  const body = new T.Group()
  const extent = installationRadius(5340)
  const walls = material(5340, extent, radius, clock)
  for (const [i, g] of nodes.entries()) {
    const part = new T.Mesh(districts(g, i, center), walls)
    part.name = cast.parts[i].role
    part.frustumCulled = false
    body.add(part)
  }
  body.scale.setScalar((extent * 0.001) / radius)
  body.position.copy(tower)
  body.quaternion.copy(wallAngle)
  body.name = '星髓天垒'
  const shell = material(5333, 13200, 2.4, clock)
  const station = new T.Mesh(ringPort(), shell)
  station.position.copy(port)
  station.scale.setScalar(5.5)
  station.quaternion.copy(ringAngle)
  station.frustumCulled = false
  station.name = '远潮环港'
  scene.add(station, body)
  await Promise.all([walls.userData.ready, shell.userData.ready, plateStock().ready])
  return (t) => {
    clock.value = t
    // Leave conservative bounds while the sections fly out of the ruins.
    station.frustumCulled = t < 66
    for (const part of body.children) part.frustumCulled = t < towerBreak
  }
}
