// A single mip chain shared by the mill, landing crew, rocks and hulls.
// RG stores signed slopes, B the variation in roughness and A abrasion
// or open pores. Keep the layers linear and isolated at every mip level.
import * as T from 'three'

const side = 256
const area = side * side
const index = (x, y) => (x & (side - 1)) + (y & (side - 1)) * side
const clamp = (t) => Math.max(0, Math.min(1, t))
const fade = (t) => t * t * (3 - 2 * t)

function plates() {
  let seed = 7591
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  // Periodic value noise. The long and short axes can be rolled separately.
  function grain(w, h = w) {
    const samples = Float32Array.from({ length: w * h }, () => 2 * random() - 1)
    const field = new Float32Array(area)
    for (let y = 0; y < side; y++) {
      const row = (y * h) / side
      const r = Math.floor(row)
      const t = fade(row - r)
      for (let x = 0; x < side; x++) {
        const u = (x * w) / side
        const a = Math.floor(u)
        const b = (a + 1) % w
        const v = fade(u - a)
        const start = r * w
        const end = ((r + 1) % h) * w
        const lo = samples[start + a] * (1 - v) + samples[start + b] * v
        const hi = samples[end + a] * (1 - v) + samples[end + b] * v
        field[index(x, y)] = lo + t * (hi - lo)
      }
    }
    return field
  }
  const low = grain(5)
  const chip = grain(23)
  const sand = grain(83)
  const brush = grain(5, 237)
  const noise = grain(256)
  const score = new Float32Array(area)
  // A few long scores, short nicks and a fan of hairline tool marks.
  for (let i = 0; i < 197; i++) {
    const angle = (i % 5 ? 0.43 : Math.PI) * (random() - 0.5)
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    const span = 4 + random() ** 3 * (i % 7 ? 32 : 96)
    const weight = 0.25 + random() * 0.7
    const x = random() * side
    const y = random() * side
    for (let j = 0; j < span; j += 0.5) {
      const q = x + dx * j
      const r = y + dy * j + 0.06 * j * (j / span - 0.5)
      const k = index(Math.floor(q), Math.floor(r))
      const f = r - Math.floor(r)
      const depth = Math.sin((Math.PI * j) / span) * weight * (0.8 + 0.2 * random())
      const next = (k + side) % area
      score[k] = Math.max(score[k], (1 - f) * depth)
      score[next] = Math.max(score[next], f * depth)
    }
  }
  const pixels = new Uint8Array(area * 4 * 3)
  const height = new Float32Array(area)
  function encode(layer, i, h, rough, wear) {
    const at = 4 * (i + layer * area)
    height[i] = h
    pixels[at + 2] = Math.round(255 * clamp(0.5 + rough))
    pixels[at + 3] = Math.round(255 * clamp(wear))
  }
  function slopes(layer) {
    for (let i = 0; i < area; i++) {
      const at = 4 * (i + layer * area)
      const x = i % side
      const y = i >> 8
      const dx = height[index(x + 1, y)] - height[index(x - 1, y)]
      const dy = height[index(x, y + 1)] - height[index(x, y - 1)]
      pixels[at] = Math.round(255 * clamp(0.5 + 0.5 * dx))
      pixels[at + 1] = Math.round(255 * clamp(0.5 + 0.5 * dy))
    }
  }
  for (let i = 0; i < area; i++) {
    const patina = low[i] * 0.23 + chip[i] * 0.12 + sand[i] * 0.12 + brush[i] * 0.13
    const nick = Math.max(score[i], clamp((patina + noise[i] * 0.09 - 0.32) * 5))
    encode(0, i, 0.12 * brush[i] + 0.09 * noise[i] - 0.86 * nick, patina - 0.39 * nick, nick)
  }
  slopes(0)
  for (let i = 0; i < area; i++) {
    const fissure = Math.abs(low[i] + 0.28 * chip[i] + 0.11 * sand[i] + 0.06 * noise[i])
    const crack = fade(clamp(1 - fissure * 12)) * clamp(0.51 + chip[i])
    const facet = 0.31 * sand[i] + 0.17 * noise[i] + 0.13 * chip[i]
    encode(1, i, facet - 0.73 * crack, 0.24 * chip[i] - 0.71 * facet + crack, crack)
  }
  slopes(1)
  // Irregular cells with a depressed rim on the grain side of the hide.
  const centers = Float32Array.from({ length: 32 * 32 * 2 }, random)
  for (let i = 0; i < area; i++) {
    const u = (i % side) / 8 + 0.217 * chip[i]
    const v = (i >> 8) / 8 + 0.11 * sand[i]
    let a = 8,
      b = 8
    for (let y = Math.floor(v) - 1; y <= Math.floor(v) + 1; y++) {
      for (let x = Math.floor(u) - 1; x <= Math.floor(u) + 1; x++) {
        const j = ((x & 31) + 32 * (y & 31)) * 2
        const d = (x + centers[j] - u) ** 2 + (y + centers[j + 1] - v) ** 2
        b = Math.min(b, Math.max(d, a))
        a = Math.min(d, a)
      }
    }
    const crease = 1 - fade(clamp(4 * (Math.sqrt(b) - Math.sqrt(a))))
    const fold = crease * 0.37 + 0.56 * score[i]
    encode(2, i, 0.06 * noise[i] - fold + 0.15 * chip[i], 0.28 * low[i] + 0.34 * fold + 0.08 * sand[i], fold)
  }
  slopes(2)
  return pixels
}

let bank, users = 0
export function finishMap(material) {
  if (!bank) {
    bank = new T.DataArrayTexture(plates(), side, side, 3)
    bank.name = 'Rolled steel, split rock and grained leather'
    bank.wrapS = bank.wrapT = T.RepeatWrapping
    bank.magFilter = T.LinearFilter
    bank.minFilter = T.LinearMipmapLinearFilter
    bank.generateMipmaps = true
    bank.anisotropy = 4
    bank.needsUpdate = true
  }
  users++
  function close() {
    material.removeEventListener('dispose', close)
    if (--users === 0) {
      bank.dispose()
      bank = undefined
    }
  }
  material.addEventListener('dispose', close)
  return { value: bank }
}

// Gradients live in the model's own metres, including on animated rigs.
// Use a right handed projection on each face and take derivatives before
// the early exit. Texel footprints select mipmaps even at grazing angles.
export const finishShader = `
uniform highp sampler2DArray swFinishMap;
struct Grain {
  vec3 slope;
  float rough;
  float wear;
};
Grain surfaceGrain(vec3 point, vec3 axes, float layer, float repeatRate) {
  vec3 p=point*repeatRate;
  vec3 x=dFdx(p),y=dFdy(p);
  float pixel=max(length(x),length(y));
  float strength=1.-smoothstep(.12,.46,pixel);
  if(strength<=.0)return Grain(vec3(0.),0.,0.);
  vec3 w=axes*axes;
  w*=w;
  w/=max(.00001,w.x+w.y+w.z);
  vec3 slope=vec3(0.);
  vec2 patina=vec2(0.);
  if(w.x>.002){
    vec4 f=textureGrad(swFinishMap,vec3(p.zy,layer),x.zy,y.zy);
    slope.zy+=(f.rg-.5)*w.x;
    patina+=f.ba*w.x;
  }
  if(w.y>.002){
    vec4 f=textureGrad(swFinishMap,vec3(p.xz,layer),x.xz,y.xz);
    slope.xz+=(f.rg-.5)*w.y;
    patina+=f.ba*w.y;
  }
  if(w.z>.002){
    vec4 f=textureGrad(swFinishMap,vec3(p.xy,layer),x.xy,y.xy);
    slope.xy+=(f.rg-.5)*w.z;
    patina+=f.ba*w.z;
  }
  return Grain(2.*strength*slope, strength*(patina.x-.5), strength*patina.y);
}
// Dual vectors map the two height differences back to the camera frame.
// Bound the slope on stretched seams. Never normalize a zero tangent.
vec3 grainNormal(vec3 n,vec3 cameraPoint,vec3 point,vec3 slope,float scale) {
  vec3 dx=dFdx(cameraPoint),dy=dFdy(cameraPoint);
  vec3 x=cross(dy,n),y=cross(n,dx);
  float area=dot(dx,x);
  vec3 gradient=dot(slope,dFdx(point))*x+dot(slope,dFdy(point))*y;
  float norm=max(1.e-12,max(abs(area),length(gradient)));
  return normalize(n-(scale*sign(area)/norm)*gradient);
}
vec3 grazingLight(vec3 base,float metal,float rough,float cosine){
  vec3 f0=mix(vec3(.04),clamp(base,.0,1.),metal);
  float angle=pow(1.-clamp(cosine,0.,1.),5.);
  return mix(f0,max(vec3(1.-rough),f0),angle)*(1.-.71*rough*rough);
}
`

// Sample the same scratch for the normal, albedo, roughness and exposed
// metal. Scale is the width of a repeat in the model's own metres.
export const plateShader = finishShader + `
void weatherPlate(vec2 metres, float span, float mineral, float wet, float weight,
                  vec3 positionV, inout vec3 n, inout vec3 color,
                  inout float roughness, inout float metal) {
  vec3 point=vec3(metres,0.);
  float stone=clamp(mineral,0.,1.);
  Grain stock=surfaceGrain(point,vec3(0.,0.,1.),step(.55,stone),1./span);
  float strength=clamp(weight,0.,1.);
  float film=clamp(wet,0.,1.);
  float worn=stock.wear*strength;
  float cut=worn*(1.-stone);
  float grain=stock.rough*strength;
  float contact=.89-.57*film;
  n=grainNormal(n,positionV,point,stock.slope,strength*(.43+.51*stone)*contact);
  // A coating is dielectric until it breaks through to the metal.
  float iron=smoothstep(.22,.7,metal)*(1.-stone);
  float fleck=clamp(cut*1.21,0.,1.);
  metal=mix(metal,mix(iron*.93,.94,fleck),strength);
  float dull=mix(.28,.86,stone)+.54*grain;
  float dry=mix(roughness,dull,.31*strength)+grain*.422-.21*cut+.17*stone*worn;
  roughness=clamp(mix(dry,roughness,film),.094,.977);
  color*=max(.22,1.-.67*worn*stone+grain*mix(.681,.51,stone));
  color=mix(color,vec3(.526,.514,.465)*(.88+grain*.61),fleck*.51);
}
`
