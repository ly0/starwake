import * as T from 'three'
import { modelRequest } from './modelrequest.js'

// Original panels, formwork and service wells. Read as data. The shader
// interprets scan contrast as relief, then tints the underlying finish in
// linear light. A single landing may show dozens of shops and a port.
const sources = [
  new URL('./media/yards/coating.webp', import.meta.url),
  new URL('./media/yards/caisson.webp', import.meta.url),
  new URL('./media/yards/manifold.webp', import.meta.url),
]
const tower = [
  new URL('./media/yards/risers.webp', import.meta.url),
  new URL('./media/yards/jacket.webp', import.meta.url),
  new URL('./media/yards/brine.webp', import.meta.url),
]
const blanket = [
  new URL('./media/yards/shielding.webp', import.meta.url),
  new URL('./media/yards/belly.webp', import.meta.url),
]
const quarters = [new URL('./media/yards/quarters.webp', import.meta.url)]
const trim = [new URL('./media/yards/satin.webp', import.meta.url)]
const timber = [new URL('./media/yards/cedar.webp', import.meta.url)]
const breaker = [new URL('./media/yards/ablation.webp', import.meta.url)]
const recess = [new URL('./media/yards/berth-depth.png', import.meta.url)]
const ore = [new URL('./media/yards/ore.webp', import.meta.url)]
const shiftroom = [new URL('./media/yards/shiftroom.webp', import.meta.url)]
const freight = [new URL('./media/yards/railpress.webp', import.meta.url)]
const temper = [
  new URL('./media/yards/annealed.webp', import.meta.url),
  new URL('./media/yards/hotwork.webp', import.meta.url),
]
const brushed = [temper[0]]
let nickel, railDie, rooms, rollers
let shared, workings, flying, inhabited, edging, veneer, ablative, tooling, mineral

function openStock(urls) {
  const flags = new T.Vector3()
  const sheets = urls.map((url) => {
    const map = new T.Texture()
    map.name = url.pathname.split('/').pop()
    map.wrapS = map.wrapT =
      urls === breaker || urls === ore || urls === temper || urls === brushed
        ? T.MirroredRepeatWrapping
        : T.RepeatWrapping
    map.anisotropy = 4
    map.flipY = false
    return map
  })
  const batch = { sheets, users: 0 }
  if (urls === sources)
    batch.uniforms = {
      swPlate: { value: sheets[0] },
      swRock: { value: sheets[1] },
      swRecess: { value: sheets[2] },
      swFinish: { value: flags },
    }
  else if (urls === tower)
    batch.uniforms = {
      swTower: { value: sheets[0] },
      hullTile: { value: sheets[1] },
      oxidation: { value: sheets[2] },
      swLevels: { value: flags },
    }
  else if (urls === quarters)
    batch.uniforms = { swQuarters: { value: sheets[0] }, swCabins: { value: flags } }
  else if (urls === temper)
    batch.uniforms = {
      swAlloy: { value: sheets[0] },
      swDie: { value: sheets[1] },
      swTemper: { value: flags },
    }
  else if (
    urls === brushed ||
    urls === trim ||
    urls === timber ||
    urls === breaker ||
    urls === recess ||
    urls === ore ||
    urls === freight ||
    urls === shiftroom
  )
    batch.uniforms = { texture: sheets[0], flags }
  else batch.uniforms = spaceUniforms(sheets, flags)
  batch.ready = Promise.all(
    urls.map(async (url, i) => {
      if (typeof window === 'undefined' || typeof createImageBitmap !== 'function') return false
      try {
        const bitmap = await modelRequest(url, async (response) => {
          const image = await createImageBitmap(await response.blob(), {
            imageOrientation: 'flipY',
            colorSpaceConversion: 'none',
            premultiplyAlpha: 'none',
          })
          const size = url === tower[1] || url === temper[1] || urls === freight || urls === shiftroom ? 2048 : 1254
          const [width, height] = urls === recess ? [1792, 1184] : [size, size]
          if (image.width !== width || image.height !== height) {
            image.close()
            throw Error('Invalid surface stock')
          }
          return image
        })
        if (!batch.users) {
          bitmap.close()
          return false
        }
        sheets[i].image = bitmap
        sheets[i].needsUpdate = true
        flags.setComponent(i, 1)
        return true
      } catch {
        return false
      }
    }),
  )
  return batch
}

// No global GPU ownership. The last consumer can leave during decoding,
// or while a new plant is being assembled on a different planet.
function retain(material, batch) {
  batch.users++
  function close() {
    material.removeEventListener('dispose', close)
    if (--batch.users) return
    if (shared === batch) shared = undefined
    if (workings === batch) workings = undefined
    if (flying === batch) flying = undefined
    if (inhabited === batch) inhabited = undefined
    if (edging === batch) edging = undefined
    if (veneer === batch) veneer = undefined
    if (ablative === batch) ablative = undefined
    if (tooling === batch) tooling = undefined
    if (rollers === batch) rollers = undefined
    if (nickel === batch) nickel = undefined
    if (railDie === batch) railDie = undefined
    if (rooms === batch) rooms = undefined
    if (mineral === batch) mineral = undefined
    for (const map of batch.sheets) {
      map.dispose()
      map.image?.close()
    }
  }
  material.addEventListener('dispose', close)
  return batch
}

export function surfaceStock(material, high = false) {
  const plates = retain(material, (shared ??= openStock(sources)))
  if (!high) {
    material.userData.ready = plates.ready
    return plates.uniforms
  }
  const risers = retain(material, (workings ??= openStock(tower)))
  const cabins = retain(material, (rooms ??= openStock(shiftroom)))
  material.userData.ready = Promise.all([plates.ready, risers.ready, cabins.ready]).then((results) => results.flat())
  return {
    ...plates.uniforms,
    ...risers.uniforms,
    swRooms: { value: cabins.uniforms.texture },
    swCrew: { value: cabins.uniforms.flags },
  }
}

// Start only when a real pad is selected. Undeveloped surfaces and
// planets left in orbit have no reason to decode a terminal interior.
export function airportStock(material, timberFrame) {
  const outside = surfaceStock(material)
  const trimSet = retain(material, (edging ??= openStock(trim)))
  const boards = timberFrame ? retain(material, (veneer ??= openStock(timber))) : null
  const fine = new T.Vector3()
  const pending = [material.userData.ready, trimSet.ready]
  if (boards) pending.push(boards.ready)
  material.userData.ready = Promise.all(pending).then((rows) => {
    fine.x = trimSet.uniforms.flags.x
    fine.y = boards?.uniforms.flags.x || 0
    return rows.flat()
  })
  return {
    ...outside,
    swBrushed: { value: trimSet.uniforms.texture },
    swTimber: { value: boards?.uniforms.texture || null },
    swJoinery: { value: fine },
  }
}

function spaceUniforms([first, second], flags) {
  return { swShield: { value: first }, swBelly: { value: second }, swSheets: { value: flags } }
}

// The far atmospheric silhouette shares the shader but should never
// start an orbital download. Each visible surface owns one reference.
export function orbitalStock(material, active = true) {
  if (!active) return spaceUniforms([null, null], new T.Vector3())
  const set = retain(material, (flying ??= openStock(blanket)))
  material.userData.ready = set.ready
  return set.uniforms
}

// The long tether is visible from both renderers. Keep its finish
// independent of the two large sheets used inside the orbital hall.
export function cableStock(material) {
  const scuffs = retain(material, (ablative ??= openStock(breaker)))
  material.userData.ready = scuffs.ready
  return { swScuff: { value: scuffs.uniforms.texture }, swWorn: { value: scuffs.uniforms.flags } }
}

// Machinery reuses the fine scuff sheet, never the orbital panel atlas.
// A kiln or warehouse by itself needs no mineral pattern.
export function toolStock(material, carriesOre) {
  const scuffs = cableStock(material)
  if (!carriesOre) return { ...scuffs, swOre: { value: null }, swLoad: { value: new T.Vector3() } }
  const load = retain(material, (mineral ??= openStock(ore)))
  material.userData.ready = Promise.all([material.userData.ready, load.ready]).then((rows) => rows.flat())
  return { ...scuffs, swOre: { value: load.uniforms.texture }, swLoad: { value: load.uniforms.flags } }
}

export function tramStock(material) {
  const base = toolStock(material, true)
  const batch = retain(material, (railDie ??= openStock(freight)))
  material.userData.ready = Promise.all([material.userData.ready, batch.ready]).then((rows) => rows.flat())
  return { ...base, swRoll: { value: batch.uniforms.texture }, swPress: { value: batch.uniforms.flags } }
}

// The wheel shares one scan and four relief maps. Its temperature and the apparent
// length of a reflection are functions of the plant, not the bitmap.
export function alloyStock(material) {
  const kit = retain(material, (nickel ??= openStock(temper)))
  material.userData.ready = kit.ready
  return kit.uniforms
}

// Orbit has no use for the hot tooling sheet. The dolly needs just
// the brushed alloy scan when a bay is actually within sight.
export function rollerStock(material) {
  return retain(material, (rollers ??= openStock(brushed)))
}

export function liningStock(material) {
  const outside = orbitalStock(material)
  const smooth = material.userData.ready
  const scuffs = cableStock(material)
  material.userData.ready = Promise.all([smooth, material.userData.ready]).then((rows) => rows.flat())
  return { ...outside, ...scuffs }
}

export function mechanismStock(material) {
  const lining = liningStock(material)
  const detail = retain(material, (tooling ??= openStock(recess)))
  material.userData.ready = Promise.all([material.userData.ready, detail.ready]).then((rows) => rows.flat())
  return {
    ...lining,
    swMechanism: { value: detail.uniforms.texture },
    swToolReady: { value: detail.uniforms.flags },
  }
}

export function stationStock(material, occupied) {
  const outside = orbitalStock(material)
  if (!occupied) return { ...outside, swQuarters: { value: null }, swCabins: { value: new T.Vector3() } }
  const rooms = retain(material, (inhabited ??= openStock(quarters)))
  material.userData.ready = Promise.all([material.userData.ready, rooms.ready]).then((rows) => rows.flat())
  return { ...outside, ...rooms.uniforms }
}

// The orbit renderer already has a budgeted upload queue. Do not force
// an upload after the last structure has left that renderer.
export function prepareOrbital(queue) {
  for (const set of [flying, inhabited, ablative, tooling])
    set?.ready.then((maps) => {
      if (set.users) for (const [i, ok] of maps.entries()) if (ok) queue(set.sheets[i])
    })
}

export const reliefPrint = `
vec3 sheetGradient(vec3 normal,vec3 dx,vec3 dy,float height){
  vec3 u=cross(dy,normal),v=cross(normal,dx);
  float area=dot(dx,u);
  vec3 d=(dFdx(height)*u+dFdy(height)*v)*sign(area)/max(abs(area),1.e-9);
  return normalize(normal-d/(1.+length(d)*1.27));
}
float sheetLight(vec3 z){return dot(z,vec3(.29,.64,.07));}
`

export const surfacePrint =
  reliefPrint +
  `
uniform sampler2D swPlate,swRock,swRecess;
uniform vec3 swFinish;

vec3 sheetRelief(vec3 normal,vec3 position,float height){
  return sheetGradient(normal,dFdx(position),dFdy(position),height);
}
vec3 marinePaint(vec2 uv){
  return mix(vec3(.568),texture2D(swPlate,uv).rgb,swFinish.x);
}
vec3 formwork(vec2 uv){
  return mix(vec3(.54),texture2D(swRock,uv).rgb,swFinish.y);
}
vec3 serviceBay(vec2 uv){
  return mix(vec3(.25),texture2D(swRecess,uv).rgb,swFinish.z);
}
`
