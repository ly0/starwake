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
let shared

function openStock() {
  const flags = new T.Vector3()
  const sheets = sources.map((url) => {
    const map = new T.Texture()
    map.name = url.pathname.split('/').pop()
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 4
    map.flipY = false
    return map
  })
  const batch = { sheets, users: 0 }
  batch.uniforms = {
    swPlate: { value: sheets[0] },
    swRock: { value: sheets[1] },
    swRecess: { value: sheets[2] },
    swFinish: { value: flags },
  }
  batch.ready = Promise.all(
    sources.map(async (url, i) => {
      if (typeof window === 'undefined' || typeof createImageBitmap !== 'function') return false
      try {
        const bitmap = await modelRequest(url, async (response) => {
          const image = await createImageBitmap(await response.blob(), {
            imageOrientation: 'flipY',
            colorSpaceConversion: 'none',
            premultiplyAlpha: 'none',
          })
          if (image.width !== 1254 || image.height !== 1254) {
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
export function surfaceStock(material) {
  const batch = (shared ??= openStock())
  batch.users++
  material.userData.ready = batch.ready
  function close() {
    material.removeEventListener('dispose', close)
    if (--batch.users) return
    if (shared === batch) shared = undefined
    for (const map of batch.sheets) {
      map.dispose()
      map.image?.close()
    }
  }
  material.addEventListener('dispose', close)
  return batch.uniforms
}

export const surfacePrint = `
uniform sampler2D swPlate,swRock,swRecess;
uniform vec3 swFinish;

vec3 sheetRelief(vec3 normal,vec3 position,float height){
  vec3 dx=dFdx(position),dy=dFdy(position);
  vec3 u=cross(dy,normal),v=cross(normal,dx);
  float area=dot(dx,u);
  vec3 d=(dFdx(height)*u+dFdy(height)*v)*sign(area)/max(abs(area),1.e-9);
  return normalize(normal-d/(1.+length(d)*1.27));
}
float sheetLight(vec3 z){return dot(z,vec3(.29,.64,.07));}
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
