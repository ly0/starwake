// Each 4x4 block occupies 16 bytes, even at the two smallest levels.
// Tools/bedrock.mjs packs independent banks of the same size. Keep the
// tags distinct so an old or misrouted reply cannot become a new biome.
import * as T from 'three'
import { jointedStone } from './sheeting.js'
const edge = 1024
const groups = new Map()
const volumes = {
  bedrock: 'SWBED001',
  sheeting: 'SWJOINT1',
  shingle: 'SWBANK01',
  playa: 'SWPLAY01',
  brash: 'SWBRSH01',
  scoria: 'SWSCR001',
  regolith: 'SWDUST01',
  littoral: 'SWFOAM01',
  rind: 'SWRIND01',
}

export function materialLevels(data, name = 'bedrock') {
  // Support exact views as well as network ArrayBuffers. The typed
  // array constructor ignores offset and length when copying a view.
  if (ArrayBuffer.isView(data)) data = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
  // Boolean forms are accepted by older shoreline tools.
  if (typeof name === 'boolean') name = name ? 'shingle' : 'bedrock'
  const bank = name === 'shingle'
  const slab = name === 'sheeting'
  const layers = slab ? 1 : bank ? 2 : 4
  const rind = name === 'rind'
  const bytes = slab ? 2796264 : rind ? 2796424 : bank ? 5592520 : 11185032
  if (data.byteLength !== bytes || new TextDecoder().decode(data.slice(0, 8)) !== volumes[name])
    throw Error('山地材质文件损坏')
  let offset = 8
  function chain() {
    const mipmaps = []
    for (let width = rind ? 512 : edge; width >= 1; width >>= 1) {
      const count = layers * Math.ceil(width / 4) ** 2 * 16
      mipmaps.push({ width, height: width, data: new Uint8Array(data, offset, count) })
      offset += count
    }
    return mipmaps
  }
  return [chain(), chain()]
}
function load(name) {
  if (!groups.has(name)) {
    const request = fetch(new URL('./media/descent/' + name + '.bin', import.meta.url))
      .then((r) => {
        if (!r.ok) throw Error(String(r.status))
        return r.arrayBuffer()
      })
      .then((data) => materialLevels(data, name))
      .catch(() => {
        groups.delete(name)
        return null
      })
    groups.set(name, request)
  }
  return groups.get(name)
}
let granite
export function loadBedrock(terrain) {
  if (terrain !== 7) return load('bedrock')
  return (granite ??= Promise.all([load('bedrock'), load('sheeting')]).then(([bed, extra]) => {
    if (!bed || !extra) granite = undefined
    return jointedStone([bed, extra])
  }))
}
export const loadBanks = () => load('shingle')
export const loadRind = () => load('rind')
export const loadLittoral = () => load('littoral')
export const loadPlaya = () => load('playa')
export const loadBrash = () => load('brash')
export const loadScoria = () => load('scoria')
export const loadRegolith = () => load('regolith')

export function bindBedrock(renderer, bundle, shore) {
  if (
    !bundle ||
    !renderer.extensions.has('WEBGL_compressed_texture_s3tc') ||
    !renderer.extensions.has('EXT_texture_compression_rgtc')
  )
    return null
  const texture = (blocks, format, layers = 4) => {
    const width = blocks[0].width
    const t = new T.CompressedArrayTexture(blocks, width, width, layers, format, T.UnsignedByteType)
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.magFilter = T.LinearFilter
    t.minFilter = T.LinearMipmapLinearFilter
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    t.needsUpdate = true
    return t
  }
  const width = bundle[0][0].width
  const depth = bundle[0][0].data.length / (width * width)
  const albedo = texture(bundle[0], T.RGBA_S3TC_DXT5_Format, depth)
  const slope = texture(bundle[1], T.RED_GREEN_RGTC2_Format, depth)
  const uniforms = { alpineTiles: { value: albedo }, alpineSlope: { value: slope }, alpineFine: { value: 0 } }
  if (shore) {
    // BC3 and BC5 each use exactly one byte per texel in level zero.
    const layers = shore[0][0].data.length / (edge * edge)
    uniforms.siltColor = { value: texture(shore[0], T.RGBA_S3TC_DXT5_Format, layers) }
    uniforms.siltSlope = { value: texture(shore[1], T.RED_GREEN_RGTC2_Format, layers) }
  }
  return {
    uniforms,
    dispose() {
      uniforms.siltColor?.value.dispose()
      uniforms.siltSlope?.value.dispose()
      albedo.dispose()
      slope.dispose()
    },
  }
}

export const mineralTiles = `
#ifdef BEDROCK
uniform highp sampler2DArray alpineTiles,alpineSlope;
uniform float alpineFine;
struct Mineral {
  vec3 color;
  vec3 tilt;
  float rough;
};
vec4 stoneTile(vec3 q,vec3 dx,vec3 dy,vec3 weights,float index,out vec3 gradient){
  vec4 stone=vec4(0.);
  gradient=vec3(0.);
  if(weights.y>.003){
    vec3 uv=vec3(q.xz,index);
    stone+=weights.y*textureGrad(alpineTiles,uv,dx.xz,dy.xz);
    gradient.xz+=weights.y*(textureGrad(alpineSlope,uv,dx.xz,dy.xz).rg-vec2(.50196));
  }
  if(weights.z>.003){
    vec3 uv=vec3(q.xy,index);
    stone+=weights.z*textureGrad(alpineTiles,uv,dx.xy,dy.xy);
    gradient.xy+=weights.z*(textureGrad(alpineSlope,uv,dx.xy,dy.xy).rg-vec2(.50196));
  }
  if(weights.x>.003){
    vec3 uv=vec3(q.zy,index);
    stone+=weights.x*textureGrad(alpineTiles,uv,dx.zy,dy.zy);
    gradient.zy+=weights.x*(textureGrad(alpineSlope,uv,dx.zy,dy.zy).rg-vec2(.50196));
  }
  return stone;
}
void addRock(inout Mineral rock,vec3 q,vec3 dx,vec3 dy,vec3 weights,float index,float amount,vec3 average){
  if(amount<.001)return;
  vec3 gradient;
  vec4 stone=stoneTile(q,dx,dy,weights,index,gradient);
  vec3 rgb=stone.rgb/average;
  float grey=dot(rgb,vec3(.26,.605,.135));
  rock.color+=amount*(mix(vec3(grey),rgb,.38)-1.);
  rock.tilt-=amount*gradient*2.;
  rock.rough+=amount*(stone.a-.88);
}
#endif
`
export const alpineRock =
  mineralTiles +
  `
#ifdef BEDROCK
Mineral stoneFaces(vec3 p,vec3 cliff,vec3 n,float rock,float moss,float len) {
  // Separate the characteristic size of each bed. Project the eroded
  // cliff in three directions so steep ledges keep their full texel width.
  vec3 axis=vec3(.087*bed.z+.078*bed.w, .17*bed.y-.14*bed.w,.115*bed.w-.16*bed.y);
  vec3 broad=p*vec3(.00432,.0071,.00432)+axis;
  broad.y+=dot(p.xz,vec2(.00065,-.00029));
  vec3 mid=p*vec3(.0261,.0317,.0261)+axis*1.8;
  mid.y-=dot(p.xz,vec2(.001,.0027));
  vec3 grass=p*.012+.23*axis;
  vec3 vein=p*.1851;
  vec3 soil=p*.309;
  float bias=mix(1.52,1.0,alpineFine);
  vec3 bd=dFdx(broad)*bias,be=dFdy(broad)*bias;
  vec3 md=dFdx(mid)*bias,me=dFdy(mid)*bias;
  vec3 gd=dFdx(grass)*bias,ge=dFdy(grass)*bias;
  vec3 vd=dFdx(vein)*bias,ve=dFdy(vein)*bias;
  vec3 sd=dFdx(soil)*bias,se=dFdy(soil)*bias;
  Mineral sampleRock=Mineral(vec3(1.),vec3(0.),.88);
  float close=1.-smoothstep(41.,248.,len);
  float wide=1.-smoothstep(210.,1220.,len);
  vec3 meadow=vec3(0.,1.,0.);
  float nearRock=rock*wide;
  addRock(sampleRock,broad,bd,be,cliff,0.,rock*(.94-.32*wide),vec3(.453,.306,.18));
  addRock(sampleRock,mid,md,me,cliff,1.,nearRock*(.72-.19*close),vec3(.463,.371,.28));
  addRock(sampleRock,grass,gd,ge,meadow,2.,(1.-rock)*1.3,vec3(.292,.284,.106));
  addRock(sampleRock,soil,sd,se,meadow,3.,(1.-rock)*(.27+close*.75)*wide,vec3(.357,.303,.231));
  addRock(sampleRock,vein,vd,ve,cliff,1.,rock*close*.68,vec3(.463,.371,.28));
  float value=dot(sampleRock.color,vec3(.26,.605,.135));
  sampleRock.color=clamp(sampleRock.color,vec3(.26),vec3(2.17));
  sampleRock.color*=mix(vec3(1.),vec3(.7,.91,.62),smoothstep(.76,1.,moss)*rock*smoothstep(.28,.64,n.y));
  sampleRock.rough=clamp(sampleRock.rough+.08*(1.-value),.44,.99);
  return sampleRock;
}
#endif
`
