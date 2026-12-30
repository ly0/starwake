// All measurements are fractions of the footprint and height of one
// surveyed feature. Each nearer mesh starts with the same triangles as
// the previous one. Only the smaller fragments have a retreat point.
import { spillLedge, waterWorn } from './cobble.js'
import { mineralTiles } from './bedrock.js'
import { brash } from './brash.js'
import { hoodoos } from './hoodoos.js'
import { seracs } from './seracs.js'
import { clinkers } from './clinkers.js'
import { looseEdge } from './rockfoot.js'
import { regolith } from './regolith.js'
import { scoria } from './scoria.js'
import * as T from 'three'
import { finishShader } from './finishgrain.js'
import { jitter, saturate, tau } from './crust.js'

const pigments = [0x76695e, 0x565457, 0x58463d, 0x95adc1, 0x858184, 0xb76e40, 0x43484d, 0x79766c]
const deposits = [0xce732c, 0x50a8c3, 0xe5ac44, 0x7ab595, 0x825c48]

// The baked mesh is closed, including the sill and the inside of
// the window. Cache the indexed points, normals and sky visibility.
// Every LOD shares the same exposed faces down to the last bit.
const cache = new Map()
function weathered(models, style) {
  if (!cache.has(models)) cache.set(models, [])
  const capstones = cache.get(models)
  if (capstones[style]) return capstones[style]
  const raw = atob(models[style])
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0))
  const view = new DataView(bytes.buffer)
  const n = view.getUint16(0, true),
    count = view.getUint16(2, true)
  if (4 + 7 * n + 6 * count !== bytes.length) throw Error('Invalid outcrop relief')
  const row = []
  let at = 4
  for (let i = 0; i < n; i++, at += 7) {
    const read = (j) => view.getInt16(at + j, true) / 16384
    row.push({
      point: new T.Vector3(read(0), read(2), read(4)),
      normal: new T.Vector3(),
      sky: bytes[at + 6] / 255,
    })
  }
  const shell = []
  for (let i = 0; i < count; i++, at += 6) {
    const tri = [0, 2, 4].map((j) => row[view.getUint16(at + j, true)])
    const [a, b, c] = tri.map((v) => v.point)
    const face = new T.Vector3().subVectors(b, a).cross(new T.Vector3().subVectors(c, a))
    // Weight the vertex normal by the square root of triangle area.
    face.multiplyScalar(1 / Math.sqrt(face.length()))
    for (const q of tri) q.normal.add(face)
    shell.push({ tri, face: face.normalize() })
  }
  for (const q of row) q.normal.normalize()
  return (capstones[style] = shell)
}

export function outcrop(c, kind, lod, variety, scans, coast) {
  const stream = kind === 0 && variety >= 4
  const ice = kind === 2
  const ore = kind === 4
  const basalt = kind === 3 && c.terrain === 2
  const sandstone = kind === 3 && !basalt
  let seed = c.seed + variety * 6781 + kind * 164
  const noise = () => jitter(++seed)
  const bed = new T.Color(ice ? 0x9ac8db : ore ? deposits[variety] : pigments[c.terrain])
  const shelf = stream && variety >= 8
  if (shelf) bed.lerp(new T.Color(variety === 8 ? 0xaaa18f : 0xa5a4a1), 0.43)
  const points = [],
    tints = [],
    normals = [],
    fragments = [],
    uvScan = []
  let layer = 0

  // The same faults run up all the courses of a block. A tilted crest
  // allows adjacent faces to break at different heights. Constrain the
  // outline to the radar footprint, even on leaning or shattered slabs.
  function block(n, x, z, w, depth, height, profile, rough, tint, lean = 0, slope = 0.06) {
    const turn = noise() * 0.52,
      shift = noise() * lean,
      slant = noise() * slope,
      lateral = noise() * slope
    const sectors = Array.from({ length: n }, (_, i) => {
      const angle = ((i + 0.142 * noise()) * tau) / n + turn
      return [Math.cos(angle), Math.sin(angle), noise() * rough]
    })
    const rings = profile.map(([level, radius, edge = 0]) =>
      sectors.map(([u, v, f]) => {
        const r = radius * (1 + f + noise() * rough * 0.38)
        const y = level < 0 ? level : (level + noise() * edge + (slant * u + lateral * v) * level) * height
        const rise = Math.max(0, level)
        return [x + u * w * r + rise * lean, y, z + v * depth * r + rise * shift]
      }),
    )
    // A narrow cap can lean past the course underneath. Keep one
    // shared edge on each sector, with strictly ascending courses.
    for (let i = 0; i < n; i++)
      for (let j = 1; j < rings.length; j++)
        rings[j][i][1] = Math.max(rings[j][i][1], rings[j - 1][i][1] + 0.023 * height)
    let peak = 0,
      extent = 1
    for (const row of rings)
      for (const [u, y, v] of row) {
        peak = Math.max(peak, y)
        extent = Math.max(extent, Math.hypot(u, v))
      }
    for (const row of rings)
      for (const p of row) {
        p[0] /= extent
        p[2] /= extent
        if (p[1] > 0) p[1] *= height / peak
      }
    const pivot = [x * 0.9, -0.09, z * 0.9, layer ? layer + 0.14 * noise() : 0]
    const color = bed.clone().multiplyScalar(tint)
    const corners = [],
      smooth = new Map()
    for (const row of rings) for (const p of row) smooth.set(p, new T.Vector3())
    function face(a, b, d, cap = false) {
      const p0 = new T.Vector3(...a)
      const fn = new T.Vector3(...b)
        .sub(p0)
        .cross(new T.Vector3(...d).sub(p0))
        .normalize()
      const light = 1 + noise() * 0.028
      for (const p of [a, b, d]) {
        smooth.get(p).add(fn)
        corners.push([p, fn, cap])
        points.push(...p)
        const k = light * (0.51 + 0.49 * saturate(0.22 + 1.24 * p[1]))
        tints.push(k * color.r, k * color.g, k * color.b)
        fragments.push(...pivot)
      }
    }
    for (let j = 1; j < rings.length; j++) {
      const lo = rings[j - 1],
        hi = rings[j]
      for (let i = 0; i < n; i++) {
        const b = (i + 1) % n
        face(lo[i], hi[i], hi[b])
        face(lo[i], hi[b], lo[b])
      }
    }
    const last = rings.at(-1)
    for (let i = 2; i < n; i++) face(last[0], last[i], last[i - 1], true)
    const round = ore ? 0.054 : basalt ? 0.132 : ice ? 0.345 : sandstone ? 0.694 : 0.526
    for (const v of smooth.values()) v.normalize()
    for (const [p, fn, cap] of corners) {
      const q = fn
        .clone()
        .lerp(smooth.get(p), round * (cap ? 0.43 : 1))
        .normalize()
      normals.push(q.x, q.y, q.z)
    }
  }

  // Fit an actual boulder to the server's surveyed clearance. Preserve
  // the planform and the fractured summit while burying the underside
  // deep enough to meet a sloping bank. All distances share this shell.
  function sculpt({ position: p, normal: n, index, uv }, burial = 0, x = 0, z = 0, w = 1, h = 1, tilt = 0) {
    let radius = 0,
      high = 0,
      low = 0
    for (let i = 0; i < p.length; i += 3) {
      radius = Math.max(radius, Math.hypot(p[i], p[i + 2]))
      high = Math.max(high, p[i + 1])
      low = Math.min(low, p[i + 1])
    }
    const horizon = (high - low) * burial
    high -= horizon
    const depth = (horizon - low) / 1.43
    const xScale = w / radius
    const co = Math.cos(tilt),
      si = Math.sin(tilt)
    const pivot = [x, -0.09, z, layer ? layer + 0.14 * noise() : 0]
    for (const j of index) {
      const i = j * 3
      const size = p[i + 1] < horizon ? depth : high
      const relief = (p[i + 1] - horizon) / size
      // Water-worn shoulders. Broaden the top of the buried scan and
      // transform its normals by the inverse derivative of the profile.
      const swell = stream && burial && !layer && relief > 0 ? [0.67, 0.382, 0.748, 0.591][variety % 4] : 0
      const y = relief * (1 + swell * (1 - relief))
      points.push(x + (co * p[i] + si * p[i + 2]) * xScale, y * h, z + (co * p[i + 2] - si * p[i]) * xScale)
      const nx = ((co * n[i] + si * n[i + 2]) * radius) / w,
        ny = (n[i + 1] * size) / (h * (1 + swell * (1 - 2 * relief))),
        nz = ((co * n[i + 2] - si * n[i]) * radius) / w
      const k = 1 / Math.hypot(nx, ny, nz)
      normals.push(nx * k, ny * k, nz * k)
      const light = 0.7 + 0.53 * saturate(y + 0.15)
      tints.push(light * bed.r, light * bed.g, light * bed.b)
      fragments.push(...pivot)
      if (burial) uvScan.push(uv[2 * j], uv[2 * j + 1])
    }
  }

  const shoulder = [
    [-1.25, 0.86],
    [0.04, 1, 0.026],
    [0.56, 0.87, 0.126],
    [0.92, 0.52, 0.075],
  ]
  const debris = [
    [-0.6, 1.12],
    [0.31, 1, 0.097],
    [0.88, 0.54, 0.12],
  ]
  const basaltToe = [
    [-0.71, 0.79],
    [0.077, 1, 0.063],
    [0.56, 0.68, 0.19],
    [0.845, 0.374, 0.114],
  ]
  function shard(x, z, w, h, fine) {
    const a = 1 + 0.27 * noise()
    if (ice) {
      block(
        6,
        x,
        z,
        w,
        w * a,
        h,
        [
          [-0.72, 1.37],
          [0.63, 1, 0.098],
          [0.941, 0.64, 0.058],
        ],
        0.18,
        0.8 + 0.22 * noise(),
        0.28 * x,
        0.16,
      )
    } else if (basalt) {
      // Broken talus, with the high edge dipping toward the cliff.
      const stretch = 0.882 + 0.397 * noise()
      block(
        fine ? 5 : 7,
        x,
        z,
        w * stretch,
        w * a,
        h,
        fine ? debris : basaltToe,
        0.251,
        0.79 + 0.31 * noise(),
        -x * w * 0.623,
        0.343,
      )
    } else {
      block(
        fine ? 5 : 6,
        x,
        z,
        w,
        w * a,
        h,
        fine ? debris : shoulder,
        0.173,
        0.9 + 0.18 * noise(),
        w * noise() * 0.44,
        0.16,
      )
    }
  }
  if (ore) {
    // A sample is always drawn at full detail, including the veins
    // between its coloured facets. Its interaction point never changes.
    for (let j = 0; j < 11; j++) {
      const angle = 2.39996 * j,
        r = j ? 0.59 + 0.12 * noise() : 0,
        w = j ? 0.205 + 0.066 * noise() : 0.5
      block(
        7,
        Math.cos(angle) * r,
        Math.sin(angle) * r,
        w,
        w,
        j ? 0.56 + 0.27 * noise() : 1,
        [
          [-0.71, 1.2],
          [0.51, 1, 0.037],
          [0.84, 0.89, 0.043],
          [1, 0.156, 0.04],
        ],
        0.11,
        1 + 0.21 * noise(),
        noise() * 0.17,
      )
    }
  } else {
    // Each of these forms is one inseparable silhouette, including its
    // foundation. The smaller parts below cannot replace the summit.
    const style = variety % 4
    if (ice) {
      for (const { tri, face } of weathered(seracs, style)) {
        for (const { point: p, normal: n, sky } of tri) {
          // Keep sheared faces sharp. Smooth the snowy upper lips and
          // echo the baked occlusion in the walls below them.
          const lobe = face.dot(n) > 0.73 ? 0.82 : 0.239
          const v = face.clone().lerp(n, lobe).normalize()
          const shade = (0.258 + 0.914 * sky) * (0.587 + 0.413 * saturate(0.314 + 1.573 * p.y))
          const band = p.y + 0.16 * p.x + 0.088 * p.z
          const dust = 0.089 * Math.cos(18.7 * band + style * 3.081)
          points.push(p.x, p.y, p.z)
          normals.push(v.x, v.y, v.z)
          tints.push(
            shade * bed.r * (0.79 + dust),
            shade * bed.g * (1.039 + dust),
            shade * bed.b * (1.081 + 0.67 * dust),
          )
          fragments.push(0, -0.09, 0, 0)
        }
      }
    } else if (basalt) {
      for (const { tri, face } of weathered(clinkers, style)) {
        for (const { point: p, normal: n, sky } of tri) {
          const smooth = face.dot(n) > (style < 2 ? 0.845 : 0.434)
          const v = face
            .clone()
            .lerp(n, smooth ? 0.81 : 0.112)
            .normalize()
          const shade = (0.176 + sky * 1.015) * (0.557 + 0.443 * saturate(0.282 + 1.71 * p.y))
          const band = 15.06 * p.y + 4.1 * p.z - 3.41 * p.x
          const oxide = saturate(0.332 + 0.154 * Math.cos(band) + 0.151 * v.y + 0.12 * p.x)
          points.push(p.x, p.y, p.z)
          normals.push(v.x, v.y, v.z)
          tints.push(
            shade * bed.r * (0.473 + oxide * 0.859),
            shade * bed.g * (0.881 + oxide * 0.272),
            shade * bed.b * (1.451 - oxide * 0.452),
          )
          fragments.push(0, -0.09, 0, 0)
        }
      }
    } else if (sandstone) {
      for (const { tri, face } of weathered(hoodoos, style)) {
        for (const { point: p, normal: n, sky } of tri) {
          const smooth = face.dot(n) > 0.35 ? 0.814 : 0.171
          const v = face.clone().lerp(n, smooth).normalize()
          const shade = (0.32 + 0.811 * sky) * (0.536 + 0.464 * saturate(0.196 + 1.819 * p.y))
          const seam = p.y + 0.024 * p.x - 0.057 * p.z
          const coat = 0.5 + 0.5 * Math.sin(seam * 27 + style * 3.041)
          const iron = coat * coat * Math.max(0.16, 1 - v.y * 0.69)
          const oxide = 0.35 * (1 - sky) + 0.17 * iron
          points.push(p.x, p.y, p.z)
          normals.push(v.x, v.y, v.z)
          tints.push(
            shade * bed.r * (1.057 - oxide * 0.39),
            shade * bed.g * (1.134 - oxide),
            shade * bed.b * (1.168 - oxide * 0.78),
          )
          fragments.push(0, -0.09, 0, 0)
        }
      }
    } else if (shelf) {
      sculpt(spillLedge(variety - 8))
    } else if (coast && kind === 0) {
      // A low shelf, a broken boulder, two split slabs and a bluff.
      // The cut edge of each scan lives below the survey surface.
      sculpt(coast[style * 2], [0.265, 0.157, 0.191, 0.149][style])
    } else if (scans && kind === 0 && c.terrain === 4) {
      // The whole base is below the radar surface. Use the same 378
      // triangles at every range, right out to the silhouette pass.
      sculpt(scans[3 * [1, 0, 4, 6][style] + 1], 0.16)
    } else if (scans && kind === 0) {
      // Only slots 8..13 are mossy rock scans. The last pair are wood.
      const scan = scans[8 + (stream ? [1, 4, 3, 0] : [3, 0, 2, 5])[style]]
      sculpt(stream ? waterWorn(scan, style) : scan)
    } else {
      block(
        7,
        0,
        0,
        0.862,
        0.71 + 0.146 * noise(),
        1,
        [
          [-1.43, 1.07],
          [0.087, 1, 0.062],
          [0.659, 0.861, 0.163],
          [0.92, 0.52, 0.095],
        ],
        0.169,
        1,
        noise() * 0.259,
        0.112,
      )
    }
    // Only the skirts and the talus recede with range. Collapse each
    // piece about its own foot, keeping the primary surface intact.
    for (layer = 1; layer <= 2 - lod; layer++) {
      const fine = layer === 2
      const count = basalt ? (fine ? 19 : 11) : kind === 0 ? (fine ? 4 : 2) : fine ? 8 : 5
      for (let i = 0; i < count; i++) {
        const az = (tau * (i + noise() * 0.21)) / count + layer * 0.71
        const r = basalt ? (fine ? 0.847 : 0.692) + 0.134 * noise() : (fine ? 0.818 : 0.644) + 0.088 * noise()
        const w = basalt
          ? fine
            ? 0.089 + 0.042 * noise()
            : 0.216 + 0.065 * noise()
          : (fine ? 0.157 : 0.293) + 0.055 * noise()
        const h =
          (ice
            ? 0.48
            : basalt
              ? style === 0
                ? 0.216
                : 0.342
              : sandstone
                ? [0.43, 0.56, 0.273, 0.51][style]
                : 1) *
          ((fine ? 0.185 : 0.472) + (fine ? 0.115 : 0.21) * noise()) *
          (kind === 0 ? 0.71 : 1)
        const x = r * Math.cos(az),
          z = r * Math.sin(az)
        if (coast && kind === 0) {
          const group = (style + 1 + i + (fine ? 1 : 0)) % 4
          sculpt(
            coast[group * 2 + 1],
            group ? 0.189 : 0.276,
            x,
            z,
            Math.min(w, 0.999 - r),
            h,
            az + noise() * 2.71,
          )
        } else if (scans && kind === 0 && c.terrain === 4) {
          const number = (2 + style * 3 + i * 2 + (fine ? 1 : 0)) % 7
          sculpt(scans[3 * number + 2], 0.169, x, z, Math.min(w, 0.999 - r), h, az + noise() * 3.11)
        } else if (sandstone && !fine)
          block(
            6,
            x,
            z,
            w,
            w,
            h,
            [
              [-0.71, 1.32],
              [0.62, 0.8, 0.061],
              [0.78, 0.59, 0.023],
              [0.97, 0.67, 0.025],
            ],
            0.13,
            0.88,
            0.064 * noise(),
          )
        else shard(x, z, w, h, fine)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  if (uvScan.length) g.setAttribute('uv', new T.Uint16BufferAttribute(uvScan, 2, true))
  g.setAttribute('color', new T.Float32BufferAttribute(tints, 3))
  g.setAttribute('fragmentRoot', new T.Float32BufferAttribute(fragments, 4))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  return g
}

const stoneVaryings = `
  #ifdef STONE_SCAN
    varying vec2 sampleUV;
  #endif
  varying vec3 metres;
  varying vec3 facet;
  varying vec3 fractureAxis;
  varying vec4 materialId;
  varying vec4 sampleFinish;
`
export const stoneVertex = 'attribute vec4 fragmentRoot;\nuniform vec4 surveySweep;\n' + stoneVaryings
export const stoneDetail = `
  // Outer skirts taper into the ground before the CPU releases them.
  // The triangle groups making up the summit never dissolve or resize.
${looseEdge}
  coverage=extent>0.?fade:0.;
  #ifdef STONE_SCAN
    sampleUV=uv;
  #endif
  sampleFinish=vec4(0.);
  if(instanceColor.g<0.){
    vColor.g=color.g*instanceColor.r;
    sampleFinish=vec4(instanceColor.g+24.,0.,0.,-1.);
  }
  if(bandId<-.5){
    float tag=floor(-bandId*.25);
    sampleFinish=vec4(fragmentRoot.xyz,1.+tag);
    bandId+=tag*4.;
    if(bandId<-2.5)coverage*=1.-smoothstep(233.,452.,distanceToEye);
    else if(bandId<-1.5)coverage*=1.-smoothstep(652.,1080.,distanceToEye);
  }
  metres=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
  facet=normal;
  vec3 axis=abs(facet.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.);
  fractureAxis=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*axis);
  // Rationalise the radius difference. Subtracting two planet-sized
  // floats here would round the snow line differently in each chart.
  float shell=planRadius+mount.y;
  float level=mount.y+dot(mount.xz,mount.xz)/(length(vec3(mount.x,shell,mount.z))+shell);
  float tracing=surveySweep.w*(1.-step(12.,length(under.xz-surveySweep.xy)));
  materialId=vec4(upperRoot.w==3.?1.:0.,instanceColor.r*41.3,level,tracing);
  #ifdef STREAM_STONE
    if(sampleFinish.w<-.5){
      // Two sides of a rock in a descending reach can differ in stage by
      // over a metre. Read the profile at the position of this vertex.
      vec3 tip=under+mat3(modelMatrix)*mat3(instanceMatrix)*transformed;
      float shrink=planRadius/(planRadius+level+lift+metres.y);
      vec4 profile=stoneRiver;
      float s=(dot(stoneAxis.xyz,tip)+stoneAxis.w+profile.w)*shrink-profile.w;
      #ifdef HANGING_STONE
      if(stoneBranch.x>0.){
        float offset=(dot(stoneRun.xyz,tip)+stoneRun.w+stoneBranch.w)*shrink-stoneBranch.w;
        float across=(dot(stoneCross.xyz,tip)+stoneCross.w)*shrink;
        int row=int(stoneBranch.y)/256;
        float mouth=texelFetch(stoneStage,ivec2(255,row),0).x;
        if(offset>=0.&&offset<=255.*stoneBranch.x&&abs(across-mouth)<39.){
          s=offset;profile=stoneBranch;
        }
      }
      #endif
      if(profile.x>0.){
        float u=clamp(s/profile.x,0.,255.);
        int k=min(254,int(u)), row=int(profile.y)/256;
        float a=texelFetch(stoneStage,ivec2(k,row),0).y;
        float b=texelFetch(stoneStage,ivec2(k+1,row),0).y;
        sampleFinish.x=mix(a,b,u-float(k))-level-lift;
      }
    }
  #endif
`

const surface = `
  #ifdef STONE_SCAN
    uniform sampler2D sourceRock;
    #ifdef STONE_GRAIN
      uniform sampler2D sourceEtch;
    #endif
  #endif
  uniform sampler2D chips;
  uniform float landscapeType,sampleTime;
  uniform vec4 surveySweep;
  varying vec3 instancePoint;
  // Use metre-scaled, mipmapped sediment and cracks on the three main
  // planes. Vertical facets need the same resolution as snow-covered ledges.
  vec3 weather(vec3 coordinate,vec3 weights) {
     return texture2D(chips,coordinate.yz,.46).rgb*weights.x
          + texture2D(chips,coordinate.zx,.46).rgb*weights.y
          + texture2D(chips,coordinate.xy,.46).rgb*weights.z;
  }
  float strata(float position,float scale,float footprint){
    return sin(position*scale)*(1.-smoothstep(.53,3.12,scale*footprint));
  }
`
const pigment = `
  #include <color_fragment>
  vec3 weights=facet*facet;
  weights*=weights;
  weights/=max(.01,weights.x+weights.y+weights.z);
  vec3 p=metres+materialId.y;
  vec3 broad=weather(p*.0107,weights);
  vec3 fine=weather(p*.073,weights);
  float haze=smoothstep(75.,1120.,length(vViewPosition));
  float flakes=broad.b*.41+fine.r*.59;
  float split=broad.g*.82+fine.g*.33;
  float pixel=length(fwidth(metres));
  float high=instancePoint.y;
  float facing=clamp(facet.y,0.,1.);
  float layer=metres.y+1.43*broad.b+.26*fine.r-.083*metres.x+materialId.y;
  float grain=flakes*.37+fine.b*.18+broad.r*.45;
  float raggedness=.49*broad.b+.38*fine.b+.13*broad.r-.65*split;
  float rockFilm=showers.z*(.41+.45*facing+.14*smoothstep(.2,.69,grain));
  float varnish=0.;
  float frostline=0.;
  if(sampleFinish.w>.5){
     float dry=sampleFinish.x;
     float band=strata(layer-.42*metres.z,6.7,pixel);
     float stria=strata(layer+.19*metres.x,22.,pixel);
     vec3 veins=weather(p*vec3(.224,.433,.191),weights);
     float crack=1.-smoothstep(.012,.081+.16*pixel,abs(veins.b+.21*grain-.526));
     float cavity=clamp(veins.g*.77+veins.r*.87+.36*fine.g,.143,1.62);
     float patina=clamp(.74+cavity*.31+.104*band+.083*stria-.274*crack,.3,1.39);
     diffuseColor.rgb*=mix(.853+.238*veins.g,patina,dry);
     raggedness+=dry*.197*(veins.g-.77*crack);
     if(sampleFinish.w>1.5&&sampleFinish.w<159.){
        float l=(sampleFinish.w-2.)/126.;
        float sweep=metres.y-l*(.661+.152*l)+.17*broad.g+.049*fine.r;
        float pulp=strata(sweep,12.19,pixel)+.64*strata(sweep,32.,pixel);
        float lengthwise=strata(l+.012*veins.g,89.,abs(fwidth(l)));
        diffuseColor.rgb*=vec3(.889,.917,.843)+vec3(.14,.103,.12)*pulp+.098*lengthwise;
        diffuseColor.rgb+=vec3(.053,.042,.014)*smoothstep(.76,1.34,pulp)*(1.-l)*(.52+.48*veins.g);
        raggedness+=pulp*.43;
     }
     varnish=.78-clamp(dry+.19*(grain-.56),.086,.94);
     raggedness=(raggedness+.15*band+.035*stria)*(.33+.67*dry);
     rockFilm*=clamp(dry*1.82,.26,1.);
  }else if(materialId.x>.5){
     float vein=smoothstep(.57,.72,grain+broad.b*.12);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.135,.103,.093),1.-smoothstep(-.17,.46,high+grain*.33));
     diffuseColor.rgb+=vec3(.34,.15,.042)*vein;
     varnish=.39;
  }else if(landscapeType==3.){
     float line=strata(metres.y+metres.z*.29+2.*broad.b,3.91,pixel);
     float snow=smoothstep(.45,.704,.238*high+.645*facing+.076+flakes*.435+line*.038);
     frostline=snow;
     float water=smoothstep(.21,.73,.61*broad.r+fine.b*.33+high*.24);
     vec3 glass=mix(vec3(.057,.281,.459),vec3(.382,.784,.935),water);
     vec3 albedo=mix(glass,vec3(.985,1.,1.01),snow);
     diffuseColor.rgb*=albedo/(vec3(.325,.565,.71));
     diffuseColor.rgb*=.8+.19*broad.b+.041*line;
     varnish=(1.-snow)*.35;
  }else if(landscapeType==5.){
     float bands=.37*strata(layer,1.23,pixel)+.28*strata(layer,2.9,pixel)+.17*strata(layer,8.3,pixel);
     float pale=smoothstep(.36,.89,bands+.53*broad.r);
     diffuseColor.rgb*=vec3(1.09,.96,.95)+vec3(.41,.78,1.04)*pale+.15*bands;
     raggedness+=bands*.32;
  }else if(landscapeType==2.){
     float fissure=smoothstep(.64,.96,strata(layer,2.19,pixel))*(1.-haze);
     float rust=smoothstep(.4,.72,broad.b+.076*fine.r-.19*facing);
     diffuseColor.rgb*=mix(vec3(.603,.857,1.256),vec3(1.178,.976,.861),rust*rust);
     diffuseColor.rgb*=.68+.38*facing+.39*grain-.29*fissure;
     raggedness-=fissure*.3;
  }else{
     float weathering=strata(layer+.25*metres.z,5.1,pixel);
     diffuseColor.rgb*=.91+.22*fine.r+.11*weathering;
     raggedness+=weathering*.097;
  }
  float relief=clamp(.49+grain*.97-split*.56,.24,1.44);
  diffuseColor.rgb*=sampleFinish.w>.5?mix(1.,relief,.23+.43*sampleFinish.x):landscapeType==3.?mix(1.,relief,.682):relief;
  #ifdef BEDROCK
    // Fractures are measured in metres on all sides of a boulder,
    // including the haunches and the small pieces at its foot.
    float detailWeight=sampleFinish.w>.5?.87*smoothstep(.23,.61,sampleFinish.x):1.-materialId.x;
    float distanceFade=(1.-smoothstep(215.,1090.,length(vViewPosition)))*detailWeight;
    vec3 detail=p*vec3(.092,.134,.092);
    vec3 nearGrain=p*.396;
    float polish=mix(1.5,1.,alpineFine);
    Mineral chipsAt=Mineral(vec3(1.),vec3(0.),.83);
    if(landscapeType==3.){
      float joint=smoothstep(.29,.724,grain+.137*split);
      float shelf=smoothstep(.154,.93,.53*flakes+.28*broad.g+.24*high);
      Mineral serac=frozenLayer(p,weights,frostline,joint,shelf,length(vViewPosition));
      float band=strata(layer-.31*metres.z,4.49,pixel);
      float film=(sampleFinish.w>.5?.239:1.)*distanceFade;
      chipsAt.tilt=serac.tilt*film;
      vec3 column=serac.color*(.91+.064*band+.24*grain);
      diffuseColor.rgb=mix(diffuseColor.rgb,column*column,.768*film);
      varnish=mix(varnish,.866-serac.rough,film);
    }else if(landscapeType==2.){
      float breccia=smoothstep(.287,.847,.54*grain+.48*broad.r+.164*facing);
      Mineral glass=basaltSkin(p,weights,breccia,.527,length(vViewPosition));
      float film=(sampleFinish.w>.5?.192:1.)*distanceFade;
      diffuseColor.rgb*=mix(vec3(1.),clamp(glass.color*glass.color*16.,.173,2.43),film);
      chipsAt.tilt=glass.tilt*film;
      varnish=mix(varnish,.89-glass.rough,film);
    }else if(landscapeType==4.){
       dustSample(chipsAt,p*.219,dFdx(p)*.219,dFdy(p)*.219,weights,2.,distanceFade*.983,2.16);
       dustSample(chipsAt,p*.664,dFdx(p)*.664,dFdy(p)*.664,weights,1.,distanceFade*.812,1.67);
       float value=dot(diffuseColor.rgb,vec3(.26,.65,.09));
       diffuseColor.rgb=mix(diffuseColor.rgb,value*mix(vec3(.87,.94,1.08),vec3(1.114,1.01,.91),broad.g),.73);
       diffuseColor.rgb*=chipsAt.color;
       varnish+=clamp(.927-chipsAt.rough,-.13,.13);
    }else{
    bool arid=landscapeType==5.;
    vec3 cliffTone=arid?vec3(.596,.569,.533):vec3(.453,.306,.18);
    vec3 veinTone=arid?vec3(.631,.588,.529):vec3(.463,.371,.28);
    addRock(chipsAt,detail,dFdx(detail)*polish,dFdy(detail)*polish,weights,0.,distanceFade*(arid?1.32:.82),cliffTone);
    float proximity=(1.-smoothstep(22.,153.,length(vViewPosition)))*distanceFade;
    addRock(chipsAt,nearGrain,dFdx(nearGrain)*polish,dFdy(nearGrain)*polish,weights,1.,proximity*(arid?1.17:.87),veinTone);
    diffuseColor.rgb*=clamp(chipsAt.color,vec3(.19),vec3(2.77));
    float moss=distanceFade*smoothstep(.77,1.21,grain-.11*high+.37*facing+.12*chipsAt.color.g);
    if(!arid)diffuseColor.rgb*=mix(vec3(1.),vec3(.66,.93,.46),moss);
    varnish+=clamp(.83-chipsAt.rough,-.16,.35)*.64;
    }
  #endif
  float frost=0.;
  if((landscapeType==7.||landscapeType==0.)&&materialId.x<.5){
     float altitude=materialId.z+metres.y;
     float granite=smoothstep(366.,776.,altitude);
     float lightness=dot(diffuseColor.rgb,vec3(.27,.63,.1));
     vec3 shale=vec3(.91,.976,1.116)*clamp(lightness*1.38,.025,.72);
     diffuseColor.rgb=mix(diffuseColor.rgb,shale,granite*.92);
     float cold=smoothstep(615.,874.,altitude+(grain-.43)*206.+high*49.);
     float hold=smoothstep(.427,.829,facing+.37*(high-.33)+.49*(grain-.5)-.197*split);
     frost=cold*hold;
     vec3 ice=mix(vec3(.282,.391,.49),vec3(.694,.763,.814),smoothstep(.26,.974,.56*high+.47*grain+.2*facing));
     diffuseColor.rgb=mix(diffuseColor.rgb,ice*(.886+.212*flakes-.16*split),frost);
     rockFilm*=1.-cold;
     varnish=mix(varnish,.012,frost);
  }
  #ifdef STONE_SCAN
    if(materialId.x<.5 && sampleFinish.w<.5){
      vec4 coat=texture2D(sourceRock,sampleUV);
      vec3 scan=sRGBTransferEOTF(coat).rgb;
      #ifdef TIDAL_SCAN
        // Keep the wet margin at the same elevation across a tall face.
        // Vary its edge with fine structure and the incoming wave train.
        float level=materialId.z+metres.y;
        float splash=level-.22-.18*sin(sampleTime*.999+2.9*broad.r)-.64*(grain-.44)-.25*facing;
        float wet=1.-smoothstep(.04,.45,splash);
        float algae=(1.-smoothstep(.19,1.09,abs(splash+.16)))*smoothstep(.22,.74,grain+.133*facing);
        vec3 grainTint=clamp(.23+scan*vec3(3.67,3.91,4.03),vec3(.29),vec3(2.21));
        diffuseColor.rgb*=mix(grainTint,vec3(1.),frost);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.55,.78,.52),algae);
        rockFilm=max(rockFilm,.91*wet);
        varnish=mix(varnish,.78-coat.a,.78*(1.-frost));
      #else
        vec3 gravel=clamp(1.+(scan-vec3(.226,.204,.171))*4.44,vec3(.21),vec3(2.39));
        diffuseColor.rgb*=gravel;
        varnish=mix(varnish,1.-coat.a,.57);
      #endif
    }
  #endif
  if(sampleFinish.w<-.5){
     // Spill water onto the lower face. A ragged darker rim extends
     // above the water, with moss in sheltered hollows above the rim.
     float line=metres.y-sampleFinish.x+.24*(grain-.46)+.133*(flakes-.4);
     float wick=1.-smoothstep(.034,.384+.268*grain,line);
     float lichen=smoothstep(.36,.59,grain+.31*split)*smoothstep(.16,.69,facing);
     float moss=(1.-wick)*lichen*max(.23,1.-smoothstep(.99,2.16,line));
     diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.66+vec3(.059,.114,.022),moss);
     diffuseColor.rgb*=mix(vec3(.91,.92,.93),vec3(.63,.76,.876),wick);
     rockFilm=max(rockFilm,.852*wick);
  }
  // The glacier, translucent minerals and survey beacons have authored
  // finishes of their own. Exposed chips of ordinary rock are dielectrics.
  float mineralSkin=float(landscapeType!=3. && sampleFinish.w<.5)*(1.-frost);
  Grain crystal=surfaceGrain(p,facet,1.,.679);
  float cleavage=mineralSkin*crystal.wear;
  diffuseColor.rgb*=1.+mineralSkin*.53*crystal.rough-.55*cleavage;
  diffuseColor.rgb*=1.-rockFilm*vec3(.44,.38,.33);
`

const normal = `
  #include <normal_fragment_maps>
  #ifdef STONE_GRAIN
    if(materialId.x<.5 && sampleFinish.w<.5){
      vec3 tRow=cross(-dFdy(vViewPosition),normal);
      vec3 tCol=cross(normal,-dFdx(vViewPosition));
      vec2 tU=dFdx(sampleUV),tV=dFdy(sampleUV);
      vec3 axisA=tRow*tU.x+tCol*tV.x;
      vec3 axisB=tRow*tU.y+tCol*tV.y;
      vec2 scuff=texture2D(sourceEtch,sampleUV).rg*2.-1.;
      float mag=max(dot(axisA,axisA),dot(axisB,axisB));
      normal=normalize(normal+1.279*(axisA*scuff.x+axisB*scuff.y)*inversesqrt(max(1.e-18,mag)));
    }
  #endif
  // Anchor roughness to the chipped stone. Neighbouring screen pixels
  // belong to different derivative quads as the camera crosses a texel.
  vec3 across=normalize(cross(normal,fractureAxis));
  vec3 along=cross(across,normal);
  vec3 grit=(raggedness-.5)*along+(fine.r-fine.b-.47*split)*across;
  if(sampleFinish.w>194.&&sampleFinish.w<207.){
    vec2 run=metres.xz+fine.g*.114;
    vec2 phase=vec2(dot(run,vec2(2.54,1.523)),dot(run,vec2(-1.72,4.262)));
    phase=sin(phase*3.51+sampleTime*vec2(2.134,-1.54));
    normal=normalize(normal+.044*(phase.x*along+phase.y*across));
  }
  normal=normalize(normal+(.39-.24*frost)*(1.-haze)*grit*(sampleFinish.w>.5?(.13+.67*sampleFinish.x):1.));
  #ifdef BEDROCK
    vec3 row=-dFdx(vViewPosition),col=-dFdy(vViewPosition);
    vec3 ra=cross(col,normal),rb=cross(normal,row);
    float area=dot(row,ra);
    vec3 grad=dot(chipsAt.tilt,dFdx(metres))*ra+dot(chipsAt.tilt,dFdy(metres))*rb;
    normal=normalize(normal-sign(area)*grad/max(1e-9,abs(area))*(.84-.65*frost));
  #endif
  normal=grainNormal(normal,-vViewPosition,metres,crystal.slope,mineralSkin*(.67-.51*rockFilm));
`
export function weatherStone(shader, c, stones, storm, clock) {
  if (clock?.waterTable) {
    const { streamMap, streamF, channel } = clock.waterTable
    Object.assign(shader.uniforms, { stoneStage: streamMap, stoneAxis: streamF, stoneRiver: channel })
    shader.vertexShader =
      `#define STREAM_STONE
      uniform highp sampler2D stoneStage;
      uniform vec4 stoneAxis,stoneRiver;
      ` + shader.vertexShader
    if (c.spring?.blocks?.length) {
      const { tributary, bankSide, branch } = clock.waterTable
      Object.assign(shader.uniforms, { stoneRun: tributary, stoneCross: bankSide, stoneBranch: branch })
      shader.vertexShader =
        `#define HANGING_STONE
         uniform vec4 stoneRun,stoneCross,stoneBranch;
       ` + shader.vertexShader
    }
  }
  shader.uniforms.sampleTime = clock || { value: 0 }
  shader.uniforms.surveySweep = clock?.sweep || { value: new T.Vector4(0, 0, 0, 0) }
  shader.uniforms.showers = storm
  if (stones) Object.assign(shader.uniforms, stones.uniforms)
  if (clock?.rubble) {
    shader.uniforms.sourceRock = { value: clock.rubble.color }
    shader.uniforms.sourceEtch = { value: clock.rubble.normal }
  }
  shader.uniforms.landscapeType = { value: c.terrain }
  shader.fragmentShader =
    finishShader +
    'uniform vec4 showers;\n' +
    stoneVaryings +
    mineralTiles +
    brash +
    scoria +
    regolith +
    surface +
    shader.fragmentShader
      .replace('#include <color_fragment>', pigment)
      .replace('#include <normal_fragment_maps>', normal)
      .replace(
        '#include <metalnessmap_fragment>',
        `
        #include <metalnessmap_fragment>
        metalnessFactor=sampleFinish.w>.5?sampleFinish.y:0.;
      `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        #if NUM_DIR_LIGHTS > 0
        if(landscapeType==3. && sampleFinish.w<.5){
           vec3 eye=normalize(vViewPosition);
           vec3 back=directionalLights[0].direction;
           float horizon=pow(1.-clamp(dot(eye,normal),0.,1.),2.7);
           float wrap=clamp(.39+dot(back,normal)*.57,0.,1.);
           float beam=pow(max(0.,dot(-eye,back)),3.);
           float thin=clamp(.12+.97*high+.042*grain,.061,1.)*(1.-frostline*.87);
           totalEmissiveRadiance+=directionalLights[0].color*vec3(.0053,.084,.103)
             *thin*(.182*wrap+beam*(.32+.71*horizon)+.58*horizon);
        }
        #endif
        if(sampleFinish.w>.5){
           // Cool skylight on polished seams. Diffuse cavities stay dark.
           vec3 n=normalize(vViewPosition);
           vec3 bounce=reflect(-n,normal);
           float sky=smoothstep(-.17,.61,dot(bounce,viewMatrix[1].xyz));
           float rim=pow(1.-clamp(dot(n,normal),0.,1.),3.);
           float gloss=clamp(1.-roughnessFactor,0.,1.);
           vec3 sheen=mix(vec3(.732,.876,.973),diffuseColor.rgb,metalnessFactor);
           float noon=0.;
           #if NUM_DIR_LIGHTS > 0
             noon=clamp(dot(directionalLights[0].color,vec3(.193,.22,.16)),.032,1.);
           #endif
           totalEmissiveRadiance+=sheen*gloss*sky*noon*(.032+.24*metalnessFactor+.147*rim);
           float gleam=.956+.086*sin(sampleTime*2.27+metres.y*1.11+broad.r*7.);
           if(sampleFinish.w>215.&&sampleFinish.w<225.){
              // Cooled flakes drift down the channel. Keep derivative
              // filtering for the hot cracks on the dark surface.
              float flow=metres.y+sampleTime*.724;
              vec3 stone=weather(vec3(metres.x,flow,metres.z)*.192,weights);
              float crust=smoothstep(.47,.714,.76*stone.g+.243*stone.r+.114*fine.g);
              float fire=.76+.22*sin(flow*2.54+metres.x+metres.z+stone.b*4.);
              gleam=fire*(1.-crust*.98);
              totalEmissiveRadiance+=vec3(.065,.013,.009)*fire;
           }else if(sampleFinish.w>234.){
              float field=.5+.5*sin(-metres.y*.82+sampleTime*6.26+metres.z*.74);
              gleam=.4+.7*field+.54*pow(field,11.);
           }
           totalEmissiveRadiance+=diffuseColor.rgb*sampleFinish.z*2.62*gleam;
           if(materialId.w>.5){
             // Filter a metre-space return footprint. The section must
             // vanish in the gaps between stalks and through an arch.
             float d=metres.y-surveySweep.z;
             float width=clamp(fwidth(d),.011,1.26);
             float core=(1.-smoothstep(.038,.08+width,abs(d)))*min(1.,.22/width);
             float halo=exp(-2.94*abs(d));
             float tail=exp(-.78*abs(d))*smoothstep(.1,.86,d);
             float ticks=pow(max(0.,cos(15.*metres.y+5.*metres.x)),5.);
             totalEmissiveRadiance+=vec3(.03,.68,.82)*(2.53*core+.48*halo+tail*(.047+.075*ticks));
             totalEmissiveRadiance+=vec3(.41,.74,.72)*core*core;
           }
        }
      `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        float splitFace=clamp(roughnessFactor-varnish+
            mineralSkin*(.029+.427*crystal.rough+.051*raggedness)+.121*cleavage,.086,.98);
        roughnessFactor=mix(splitFace,.207+.093*cleavage,rockFilm);
      `,
      )
}
