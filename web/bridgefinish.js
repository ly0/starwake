import * as T from 'three'
import { modelRequest } from './modelrequest.js'

const side = 256
const layers = 6
export async function finishPixels(data) {
  const view = new DataView(data)
  if (
    view.getUint32(0) !== 0x53574631 ||
    view.getUint16(4, true) !== side ||
    view.getUint8(6) !== layers ||
    view.getUint8(7) !== 4
  )
    throw Error('Invalid bridge finish')
  const stream = new Blob([new Uint8Array(data, 8)]).stream().pipeThrough(new DecompressionStream('deflate'))
  const pixels = new Uint8Array(side * side * layers * 4)
  let offset = 0
  for await (const chunk of stream) {
    pixels.set(chunk, offset)
    offset += chunk.length
  }
  if (offset !== pixels.length) throw Error('Incomplete bridge finish')
  return pixels
}

function texture(bytes, width) {
  const map = new T.DataArrayTexture(bytes, width, width, layers)
  map.name = 'Bridge normals, roughness and wear'
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

let pending
export function bridgeFinish() {
  const fallback = new Uint8Array(4 * layers)
  for (let i = 0; i < layers; i++) fallback.set([128, 128, 128, 158], 4 * i)
  const grain = { value: texture(fallback, 1) }
  let retired = false
  function prepare() {
    if (!globalThis.DecompressionStream || retired) return
    if (!pending)
      pending = modelRequest(new URL('./media/bridgefinish.bin', import.meta.url), async (response) =>
        finishPixels(await response.arrayBuffer()),
      ).catch(() => {
        pending = null
      })
    return pending.then((pixels) => {
      if (!pixels || retired || grain.value.image.width === side) return
      grain.value.dispose()
      grain.value = texture(pixels, side)
    })
  }
  return {
    grain,
    prepare,
    dispose() {
      retired = true
      grain.value.dispose()
    },
  }
}

// Object-space projection keeps the weave on a rotating arm and the
// brush direction on a moving throttle. Choose the tangent axes on the
// bind mesh, then build the perturbed normal in the lighting frame.
export const finishGLSL = `
uniform highp sampler2DArray finishAtlas;
vec2 millUV(vec3 p, vec3 normal){
  vec3 n=abs(normal);
  return n.x>max(n.y,n.z)?p.zy:(n.y>n.z?p.xz:p.xy);
}
vec3 relief(vec3 n, vec3 pos, vec2 uv, vec2 xy, float intensity){
  vec3 dx=dFdx(pos), dy=dFdy(pos);
  vec2 u=dFdx(uv), v=dFdy(uv);
  vec3 a=cross(dy,n), b=cross(n,dx);
  vec3 t=a*u.x+b*v.x;
  vec3 k=a*u.y+b*v.y;
  float scale=inversesqrt(max(1.e-19,max(dot(t,t),dot(k,k))));
  return normalize(n+intensity*scale*(t*xy.x+k*xy.y));
}
vec4 tooling(vec2 uv,float layer){
  vec4 s=texture(finishAtlas,vec3(uv,layer));
  return vec4((s.rg-vec2(128./255.))*2.,s.b,s.a*1.604);
}`
