import * as T from 'three'

let map

// Stagger short guard hairs over one seamless patch. Each fibre crosses
// adjacent rows gradually and narrows at the tip.
export function pelage() {
  if (map) return map
  const width = 256
  const mask = width - 1
  const strokes = new Float32Array(width * width)
  let state = 47179
  const draw = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  for (let k = 0; k < 5120; k++) {
    const x = Math.floor(draw() * width)
    const length = 9 + Math.floor(23 * draw())
    let y = draw() * width
    let tilt = (draw() - 0.5) * 0.4134
    const hook = (draw() - 0.5) * 0.01404
    const value = draw() - 0.5
    for (let j = 0; j < length; j++) {
      const row = Math.floor(y)
      const fy = y - row
      const pt = (x + j) & mask
      const f = j / length
      const t = value * f * (1 - f) * (1 - 0.61 * f)
      strokes[(row & mask) * width + pt] += (1 - fy) * t
      strokes[((row + 1) & mask) * width + pt] += fy * t
      y += tilt
      tilt += hook
    }
  }
  const pack = new Uint8Array(width * width)
  for (let i = 0; i < pack.length; i++) {
    pack[i] = Math.max(0, Math.min(255, Math.round(127.5 + strokes[i] * 1193)))
  }
  map = new T.DataTexture(pack, width, width, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

export const tracePelage = `
uniform sampler2D fibres;
varying vec3 mantleNormal;

// The tails share the plain material with the hooves and antlers.
// Only the tail extends past this plane on either unposed skeleton
// outside the welded body. The geometry test checks this on both animals.
float furCover(float flank,vec3 p){
  return max(flank,step(1.56,p.z));
}

// Blend rest-space projections at the shoulder and the back, even
// when the legs are bent. The seed varies with the individual.
float sweepFur(vec3 p,vec3 m,float seed,float belt){
  vec3 w=m*m; w*=w;
  w/=max(.001,w.x+w.y+w.z);
  vec3 q=p+seed*vec3(.624,-.93,.117);
  vec2 flow=texture2D(pores,vec2(q.z+.37*q.x,q.y-.23*q.x)*.32).rb-.5;
  float flank=smoothstep(.39,.96,p.y/belt);
  float curl=.083*sin(2.66*p.z+.37*p.y)+.045*sin(3.29*p.y-1.46*p.z);
  q+=vec3(flow.x,.83*flow.y,flow.x-flow.y)*.02;
  q.z-=.27*q.y;
  q.y+=curl+.36*p.z;
  q.x+=.094*sin(1.28*p.z+1.86*p.y);
  // Change to a downward comb below the shoulder.
  vec2 contour=vec2(q.z,q.y);
  vec2 foot=vec2(q.y,q.z+.102*p.x);
  vec2 fore=vec2(q.y,q.x);
  vec2 spine=vec2(q.z,q.x);
  vec2 tile=vec2(.837,1.04);
  float along=texture2D(fibres,contour*tile).r;
  float down=texture2D(fibres,foot*tile).r;
  float chest=texture2D(fibres,fore*tile).r;
  float ridge=texture2D(fibres,spine*tile).r;
  return mix(down,along,flank)*w.x+ridge*w.y+chest*w.z-.5;
}
`
