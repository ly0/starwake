import * as T from 'three'
import { pressedMetal } from './pressmetal.js'
import { fireUniforms, reflectedFire, hullLighting, orbitalReflection } from './battlelight.js'

// Mount coordinates are right, up and forward. Machine the rotating
// body separately from the fixed fairing; one fitting can occupy a
// curved cheek, another a steep or inverted hull plate.
const tau = 2 * Math.PI
const V = (...p) => new T.Vector3(...p)
const shade = (hex, metal = 0.6, rough = 0.38, power = 0, livery = 0) => ({
  tint: new T.Color(hex),
  metal,
  rough,
  power,
  livery,
})
const enamel = shade(0x909eac, 0.42, 0.41, 0, 0.92)
const edge = shade(0xc0b398, 0.71, 0.33, 0, 0.52)
const carbon = shade(0x17202e, 0.46, 0.52)
const channel = shade(0x0b1018, 0.22, 0.53)
const steel = shade(0x505c68, 0.73, 0.38)
const nickel = shade(0xbcc2bf, 0.86, 0.29)
const bronze = shade(0xa68150, 0.79, 0.34)
const copper = shade(0x99492b, 0.67, 0.43)
const lens = shade(0x509cc5, 0.27, 0.21, 1.6)
const heat = shade(0xffae62, 0.28, 0.18, 1.45)
const seal = shade(0xe68937, 0.39, 0.41)

// Keep the material channels that survive the foundry export. Light
// the installed pieces in the same orbital and weapon rig as the hull.
export function ordnanceMetal() {
  const material = new T.MeshStandardMaterial({ vertexColors: true })
  const fire = fireUniforms()
  const light = hullLighting()
  material.onBeforeRender = (_renderer, scene) => {
    fire.use(scene)
    light.use(scene)
  }
  material.onBeforeCompile = (s) => {
    fire.wire(s)
    light.wire(s)
    const shared = `
    varying vec4 alloy;
    varying vec2 optics;
    varying vec3 casing, millNormal, localX, localY;
   `
    s.vertexShader =
      shared +
      'attribute vec4 stock;\n#ifdef USE_INSTANCING\nattribute float vacant;\n#endif\n' +
      s.vertexShader.replace(
        '#include <color_vertex>',
        `
     #include <color_vertex>
     #if defined(USE_INSTANCING_COLOR) && defined(USE_COLOR)
       vColor.rgb=color.rgb*(instanceColor.g>1.5?instanceColor:mix(vec3(1.),instanceColor,stock.w));
     #endif
     alloy=stock;
     optics=uv;
     #ifdef USE_INSTANCING
       if(uv.y>.99&&abs(vacant-255.*uv.x)<.25)optics.y=2.;
     #endif
     casing=position*max(1.,stock.w);
     millNormal=normal;
     #ifdef USE_INSTANCING
       localX=normalize(normalMatrix*instanceMatrix[0].xyz);
       localY=normalize(normalMatrix*instanceMatrix[1].xyz);
     #else
       localX=normalize(normalMatrix[0]);
       localY=normalize(normalMatrix[1]);
     #endif
   `,
      )
    s.fragmentShader =
      shared +
      pressedMetal +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
       if(optics.y>1.5)discard;
       vec3 plate=normalize(millNormal);
       vec3 undercoat=diffuseColor.rgb;
       vec3 weights=swCoverage(plate),rolled=vec3(0.);
       vec2 channels=vec2(.0,1.);
       #ifdef USE_MAP
         vec3 wash=swSheet(map,casing*.311,weights).rgb;
         diffuseColor.rgb*=mix(vec3(1.),wash,.71);
       #endif
       #ifdef USE_NORMALMAP
         channels=swRoll(normalMap,casing*.484,weights,rolled);
         diffuseColor.rgb*=mix(1.,channels.y*1.135,.83);
       #endif
       if(optics.x>.04)diffuseColor.rgb=undercoat;
     `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
       float fade=1.-smoothstep(.003,.032,length(fwidth(casing)));
       float lathe=sin(casing.z*415.+3.1*sin(casing.z*17.+casing.x*6.2));
       float nick=sin(casing.x*169.+.98*sin(casing.z*71.)+19.*casing.y);
       float wear=fade*(.041*lathe+.024*nick);
       float roughnessFactor=clamp(alloy.g+.066+wear-.31*channels.x+.104*(1.-channels.y),.209,.83);
       diffuseColor.rgb*=1.+.28*wear;
     `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
       float metalnessFactor=clamp(alloy.r-.059+.296*channels.x,.05,.93);
     `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
       #ifdef USE_NORMALMAP
         // An instance's barrel can swivel independently of the ship.
         // Carry the stamped relief through that turn before shading.
         vec3 emboss=rolled-plate*dot(rolled,plate);
         mat3 frame=mat3(localX,localY,cross(localX,localY));
         normal=normalize(normal+.48*(frame*emboss));
       #endif
     `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
       totalEmissiveRadiance+=diffuseColor.rgb*min(2.6,alloy.b)*.29;
     `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
       vec3 look=normalize(vViewPosition);
       float glancing=pow(1.-clamp(dot(normal,look),0.,1.),3.1);
       if(hasSun){
         ${orbitalReflection}
       }else{
         vec3 sky=reflect(-look,normal);
         float strip=exp2(-abs(sky.y-.413)*18.)+.48*exp2(-abs(sky.y-.252)*61.);
         outgoingLight+=mix(vec3(.043),diffuseColor.rgb,metalnessFactor)*(.14+strip*vec3(.39,.56,.66));
         outgoingLight+=glancing*vec3(.068,.117,.143);
       }
       if(optics.x>.04){
         // A recessed, coated lens inside the darker bore. Its concavity
         // and the reflected key light move with the optic, not the hull.
         vec2 q=(optics*255.-128.)/104.;
         float r=length(q);
         float soft=max(.012,fwidth(r));
         vec3 tint=diffuseColor.rgb/max(.01,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));
         vec3 view=vec3(dot(look,localX),dot(look,localY),dot(look,cross(localX,localY)));
         vec2 caustic=q-vec2(.29,-.32)+view.xy*.43;
         float edge=1.-smoothstep(.025,.025+soft,abs(r-.86));
         float core=exp2(-48.*r*r);
         float ring=exp2(-94.*abs(r-.41));
         float glint=exp2(-74.*dot(caustic,caustic));
         float arc=exp2(-16.*abs(length(q+view.xy*.22)-.69))*smoothstep(.05,.7,q.y);
         vec3 coat=tint*(.042+.15*edge+.085*ring+.19*core);
         coat+=vec3(.38,.65,.96)*(glint*1.21+arc*.54)+vec3(.96,.81,.59)*glancing*.23;
         outgoingLight=.18*outgoingLight+coat;
       }
       ${reflectedFire}
       #include <opaque_fragment>
     `,
        )
  }
  material.customProgramCacheKey = () => 'fitted-metals-2'
  return material
}
function casting() {
  const points = [],
    rgb = [],
    index = [],
    finish = [],
    uv = []
  let projection = 0
  const add = (p, m) => {
    points.push(p.x, p.y, p.z)
    if (m.optic) {
      const [x, y, r] = m.optic
      uv.push(Math.round(128 + (104 * (p.x - x)) / r), Math.round(128 + (104 * (p.y - y)) / r))
    } else uv.push(0, 0)
    rgb.push(m.tint.r, m.tint.g, m.tint.b)
    finish.push(m.metal, m.rough, m.power, projection || m.livery)
  }
  // A separate strip for every cut or rolled edge keeps the silhouette
  // rounded and the transition between enamel and metal sharp.
  function sheet(n, rings, fn, m, reverse = false, closed = true) {
    const first = points.length / 3
    for (let j = 0; j <= rings; j++) {
      for (let k = 0; k < n; k++) add(fn(j, k, (tau * k) / n), m)
      if (j === 0) continue
      for (let k = 0; k < (closed ? n : n - 1); k++) {
        const a = first + (j - 1) * n + k,
          b = first + (j - 1) * n + ((k + 1) % n)
        if (reverse) index.push(a, a + n, b, b, a + n, b + n)
        else index.push(a, b, a + n, b, b + n, a + n)
      }
    }
  }
  function finishPart() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    geo.setAttribute('stock', new T.Float32BufferAttribute(finish, 4))
    geo.setAttribute('uv', new T.Uint8BufferAttribute(uv, 2, true))
    geo.setIndex(index)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }
  return {
    sheet,
    finishPart,
    project(scale) {
      projection = scale
    },
  }
}

// The foundry survey and the flight pose use the same trunnion height
// and rise per unit of forward travel when the director is at rest.
export const fieldPivot = 0.821
export const parkRise = 0.123
export function mountScale(heavy, km) {
  return heavy ? Math.min(0.016, 0.085 / km) : Math.min(0.013, 0.048 / km)
}

// Each skirt is a single continuous casting that follows a socket's
// own deck. Probe in its normal frame, excluding bridges high above
// the base. Follow a sloping plate down into the armour at the edge.
export function seatPlates(surface, mounts, km) {
  const mesh = casting()
  const steps = 32
  for (const gun of mounts) {
    const unit = mountScale(!!gun.unit, km)
    mesh.project(1 / unit)
    for (const { pad } of gun.halves) {
      const n = pad.normal
      const fwd = V(1, 0, 0).projectOnPlane(n)
      if (fwd.lengthSq() < 0.01) fwd.set(0, 0, 1).projectOnPlane(n)
      fwd.normalize()
      const right = n.clone().cross(fwd)
      const down = n.clone().negate()
      const stock = pad.paint?.clone() || new T.Color(0x6a808e)
      const painted = { ...enamel, tint: stock.clone().multiplyScalar(0.86) }
      const shoulder = { ...edge, tint: stock.clone().lerp(edge.tint, 0.29) }
      const point = (x, y, z) =>
        pad.point
          .clone()
          .addScaledVector(right, x * unit)
          .addScaledVector(n, y * unit)
          .addScaledVector(fwd, z * unit)
      const top = gun.unit ? 0.216 : 0.168
      const edgeHeights = []
      const probe = surface.bedding(pad.point, 2.65 * unit)
      for (let k = 0; k < steps; k++) {
        const a = (tau * k) / steps
        const c = Math.cos(a),
          d = -Math.sin(a)
        // A pair of long, swept-back cheeks continues the keel lines.
        // Shorten a cheek at a neighbouring bearing or at a break in the deck.
        const x = 1.422 * wave(c, 0.76) * (1 - 0.09 * d),
          z = 1.966 * wave(d, 0.91) - 0.243
        let extent = 1
        const reach = V().addScaledVector(right, x).addScaledVector(fwd, z)
        for (const other of mounts)
          for (const adjacent of other.halves) {
            if (adjacent.pad === pad || adjacent.pad.normal.dot(n) < 0.04) continue
            const gap = adjacent.pad.point.clone().sub(pad.point).divideScalar(unit)
            const along = gap.dot(reach)
            if (along > 0) extent = Math.min(extent, Math.max(0.49, (0.496 * gap.lengthSq()) / along))
          }
        const origin = point(x * extent, 0.42, z * extent)
        const y = 0.42 - probe(origin, down) / unit
        const onDeck = Number.isFinite(y) && y > -0.61 && y < top + 0.18
        if (!onDeck) extent *= 0.78
        edgeHeights.push({ x: x * extent, z: z * extent, height: onDeck ? y : -0.18 })
      }
      // Run the visible armour almost flush at the outer seam. Allow
      // fractional stations so separate panels can leave real reveals.
      function ring(k, s, h) {
        const index = Math.floor(k)
        const p = edgeHeights[(index + steps) % steps],
          q = edgeHeights[(index + 1 + steps) % steps]
        const edge = (key) => T.MathUtils.lerp(p[key], q[key], k - index)
        const a = (tau * k) / steps
        return point(
          T.MathUtils.lerp(0.853 * Math.cos(a), edge('x'), s),
          top + (edge('height') - top) * s + h,
          T.MathUtils.lerp(-0.853 * Math.sin(a), edge('z'), s),
        )
      }
      const profile = [
        [1, -0.102],
        [1, 0.003],
        [0.954, 0.01],
        [0.894, 0.006],
        [0.804, 0.007],
        [0.16, 0.017],
        [0.116, 0.025],
        [0.081, 0.029],
        [0.05, 0.019],
        [0, 0],
      ]
      const finishes = [painted, shoulder, painted, steel, carbon, steel, shoulder, steel, carbon]
      for (let j = 0; j < finishes.length; j++)
        mesh.sheet(steps, 1, (i, k) => ring(k, ...profile[j + i]), finishes[j])
      function panel(k0, k1, stations, tone) {
        const count = Math.ceil(k1 - k0) + 1
        mesh.sheet(
          count,
          stations.length - 1,
          (row, column) => {
            const [s, h, inset = 0] = stations[row]
            const edge = Math.min(column, count - 1 - column)
            return ring(
              T.MathUtils.lerp(k0 + inset, k1 - inset, column / (count - 1)),
              s,
              h * (edge ? 1 : 0.82),
            )
          },
          tone,
          false,
          false,
        )
      }
      const belt = [
        [0.926, 0.018, 0.037],
        [0.825, 0.038, 0.012],
        [0.34, 0.062],
        [0.208, 0.045, 0.012],
        [0.15, 0.026, 0.038],
      ]
      for (let group = 0; group < 8; group++) {
        const k = 4 * group - 2
        if (group % 4 === 0) {
          panel(
            k + 0.05,
            k + 3.95,
            [
              [0.864, 0.017],
              [0.242, 0.032],
            ],
            channel,
          )
          for (let i = 0; i < 7; i++) {
            const s = 0.824 - i * 0.083
            panel(
              k + 0.142,
              k + 3.858,
              [
                [s, 0.025, 0.22],
                [s - 0.009, 0.056, 0.23],
                [s - 0.056, 0.035, 0.29],
              ],
              i === 2 ? bronze : steel,
            )
          }
        } else {
          panel(k + 0.03, k + 3.97, belt, group % 2 === 0 ? shoulder : painted)
          // Chamfered tie downs near the load path and flank markings.
          for (const end of [k + 0.52, k + 3.48]) {
            const bolt = ring(end, 0.392, 0.063)
            mesh.sheet(
              8,
              3,
              (row, j, a) => {
                const r = [0.043, 0.041, 0.032, 0][row]
                return bolt
                  .clone()
                  .addScaledVector(n, unit * [-0.045, 0.011, 0.02, 0.02][row])
                  .addScaledVector(right, unit * r * Math.cos(a))
                  .addScaledVector(fwd, -unit * r * Math.sin(a))
              },
              steel,
            )
          }
          if (group % 2 === 1)
            panel(
              k + 0.42,
              k + 3.54,
              [
                [0.643, 0.057],
                [0.609, 0.058],
              ],
              bronze,
            )
        }
      }
      // Seal the socket round the original azimuth bearing.
      const rim = [
        [0.853, top],
        [0.806, top - 0.07],
        [0.794, -0.051],
        [0.135, -0.13],
      ]
      for (let j = 1; j < rim.length; j++)
        mesh.sheet(
          steps,
          1,
          (i, k, a) => {
            const [r, y] = rim[j - 1 + i]
            return point(Math.cos(a) * r, y, -Math.sin(a) * r)
          },
          j === 1 ? bronze : carbon,
        )
    }
  }
  return mesh.finishPart()
}

// These centres are also the flight renderer's firing points. All
// four field mounts keep the same optical axes at the distant LOD.
export const mouths = [
  [],
  [V(-0.269, 0, 2.14), V(0.269, 0, 2.077)],
  [V(0, 0, 2.61)],
  [V(-0.319, -0.229, 1.122), V(0.319, 0.229, 1.166), V(0.319, -0.229, 1.096), V(-0.319, 0.229, 1.138)],
  [V(-0.356, 0, 1.41), V(0, 0, 1.566), V(0.356, 0, 1.41)],
]
const wave = (a, p) => Math.sign(a) * Math.abs(a) ** p
export function turret(shape, near) {
  const { sheet, finishPart } = casting()
  // Turn the yoke around the vertical and the barrels around the bore.
  function turned(x, y, rows, metal, vertical = false, n = 16) {
    for (let j = 1; j < rows.length; j++) {
      sheet(
        near ? n : 6,
        1,
        (i, k, a) => {
          const [z, r] = rows[j - 1 + i]
          const u = x + Math.cos(a) * r,
            v = y + Math.sin(a) * r
          return vertical ? V(u, z, -v) : V(u, v, z)
        },
        metal,
      )
    }
  }
  function drum(rows, m, n = 32) {
    turned(0, 0, rows, m, true, n)
  }
  // A bevelled, closed sleeve whose centre can move from section to
  // section. Mirrored shoulders merge with the moving breech.
  function plate(rows, m, side = 1, e = 0.62) {
    const n = near ? 12 : 6
    const first = rows[0],
      last = rows.at(-1)
    const path = [[...first.slice(0, 3), 0, 0], ...rows, [...last.slice(0, 3), 0, 0]]
    const emit = (row, a) => {
      const [z, x, y, w, h] = row
      return V(side * (x + wave(Math.cos(a), e) * w), y + wave(Math.sin(a), e) * h, z)
    }
    sheet(n, 1, (j, k, a) => emit(path[j], a), m, side < 0)
    sheet(n, rows.length - 1, (j, k, a) => emit(rows[j], a), m, side < 0)
    sheet(n, 1, (j, k, a) => emit(path[j + rows.length], a), m, side < 0)
  }
  if (!shape) {
    drum(
      [
        [-0.074, 0.41],
        [0.03, 0.874],
        [0.278, 0.846],
        [0.343, 0.774],
        [0.358, 0.686],
        [0.393, 0.584],
        [0.393, 0],
      ],
      carbon,
    )
    drum(
      [
        [0.16, 0.871],
        [0.277, 0.887],
        [0.303, 0.854],
        [0.306, 0.799],
      ],
      steel,
    )
    if (near) {
      drum(
        [
          [0.197, 0.887],
          [0.214, 0.887],
        ],
        bronze,
      )
      drum(
        [
          [0.342, 0.76],
          [0.373, 0.738],
          [0.378, 0.694],
        ],
        nickel,
      )
      drum(
        [
          [0.38, 0.653],
          [0.426, 0.655],
          [0.458, 0.617],
          [0.47, 0],
        ],
        steel,
      )
    }
    // The yoke turns with azimuth. Its bearings stay on the deck
    // even when the upper slide recoils at high elevation.
    for (const side of [-1, 1]) {
      plate(
        [
          [-0.659, 0.544, 0.424, 0.063, 0.042],
          [-0.39, 0.684, 0.557, 0.147, 0.203],
          [-0.081, 0.732, 0.662, 0.165, 0.319],
          [0.174, 0.733, 0.652, 0.155, 0.288],
          [0.49, 0.604, 0.428, 0.084, 0.11],
        ],
        enamel,
        side,
      )
      if (!near) continue
      function wheel(rows, m) {
        for (let j = 1; j < rows.length; j++)
          sheet(
            20,
            1,
            (i, k, a) => {
              const [x, r] = rows[j - 1 + i]
              return V(side * x, fieldPivot + Math.cos(a) * r, Math.sin(a) * r)
            },
            m,
            side < 0,
          )
      }
      wheel(
        [
          [0.386, 0.208],
          [0.772, 0.221],
          [0.819, 0.247],
          [0.893, 0.247],
          [0.941, 0.203],
          [0.946, 0.171],
          [0.899, 0.141],
          [0.899, 0],
        ],
        steel,
      )
      wheel(
        [
          [0.918, 0.219],
          [0.953, 0.197],
          [0.958, 0.169],
          [0.922, 0.153],
        ],
        bronze,
      )
      wheel(
        [
          [0.901, 0.12],
          [0.929, 0.111],
          [0.936, 0],
        ],
        carbon,
      )
      wheel(
        [
          [0.932, 0.068],
          [0.943, 0.051],
          [0.945, 0],
        ],
        seal,
      )
    }
    return finishPart()
  }
  const rack = shape === 3,
    prism = shape === 2,
    sabot = shape === 4
  const root = prism ? 0.517 : 0.658
  plate(
    [
      [-0.962, 0, 0.04, 0.318, 0.171],
      [-0.851, 0, 0.004, 0.48, 0.313],
      [-0.521, 0, 0.002, root, 0.392],
      [-0.04, 0, 0, root, 0.351],
      [0.243, 0, 0, root * 0.798, 0.329],
      [0.383, 0, -0.026, root * 0.581, 0.235],
    ],
    carbon,
  )
  plate(
    [
      [-0.941, 0, 0.134, 0.272, 0.103],
      [-0.828, 0, 0.296, 0.387, 0.143],
      [-0.44, 0, 0.378, root * 0.72, 0.153],
      [-0.169, 0, 0.361, root * 0.68, 0.137],
      [0.262, 0, 0.229, root * 0.49, 0.088],
    ],
    enamel,
  )
  if (near) {
    plate(
      [
        [-0.84, 0, 0.304, 0.254, 0.103],
        [-0.638, 0, 0.451, 0.334, 0.114],
        [-0.23, 0, 0.472, 0.284, 0.056],
        [0.127, 0, 0.329, 0.175, 0.028],
      ],
      steel,
    )
    for (let i = 0; i < 9; i++) {
      const z = -0.791 + 0.071 * i,
        y = 0.531 - 0.504 * (z + 0.478) ** 2 + 0.043
      plate(
        [
          [z - 0.027, 0, y - 0.071, 0.241, 0.012],
          [z - 0.012, 0, y - 0.027, 0.264, 0.038],
          [z + 0.011, 0, y - 0.031, 0.252, 0.018],
        ],
        i % 4 ? carbon : bronze,
        1,
        0.38,
      )
    }
  }
  for (const side of [-1, 1]) {
    const lead = rack ? 0.611 : prism ? 1.396 : sabot ? 0.781 : 1.082
    const cheek = rack ? 0.567 : prism ? 0.396 : 0.548
    plate(
      [
        [-0.763, cheek * 0.862, 0.006, 0.076, 0.109],
        [-0.425, cheek, -0.019, 0.179, 0.34],
        [-0.067, cheek + 0.034, 0.014, 0.211, 0.393],
        [0.356, cheek + 0.011, 0.051, 0.157, 0.286],
        [lead * 0.774, cheek - 0.03, 0.014, 0.096, 0.178],
        [lead, cheek - 0.119, -0.093, 0.019, 0.036],
      ],
      enamel,
      side,
    )
    if (!near) continue
    plate(
      [
        [-0.639, cheek + 0.053, -0.101, 0.041, 0.043],
        [-0.143, cheek + 0.168, -0.135, 0.106, 0.231],
        [0.073, cheek + 0.169, -0.086, 0.081, 0.186],
        [0.459, cheek + 0.072, -0.052, 0.046, 0.137],
        [lead * 0.964, cheek - 0.014, -0.094, 0.009, 0.018],
      ],
      steel,
      side,
    )
    plate(
      [
        [-0.582, cheek + 0.064, 0.181, 0.02, 0.033],
        [-0.233, cheek + 0.109, 0.309, 0.052, 0.067],
        [0.117, cheek + 0.113, 0.318, 0.061, 0.058],
        [lead * 0.629, cheek + 0.083, 0.126, 0.036, 0.044],
        [lead * 0.973, cheek - 0.097, -0.053, 0.012, 0.021],
      ],
      edge,
      side,
    )
    plate(
      [
        [-0.511, cheek + 0.177, 0.038, 0.025, 0.033],
        [-0.256, cheek + 0.23, 0.093, 0.016, 0.013],
        [0.018, cheek + 0.252, 0.062, 0.018, 0.012],
        [0.276, cheek + 0.194, 0.017, 0.007, 0.008],
      ],
      rack ? heat : lens,
      side,
    )
    for (let i = 0; i < 6; i++) {
      const z = -0.47 + i * 0.064,
        x = cheek + 0.184 + (0.062 * i) / 6
      plate(
        [
          [z - 0.012, x, -0.104, 0.023, 0.103],
          [z + 0.018, x + 0.011, -0.126, 0.028, 0.077],
        ],
        i === 1 ? seal : carbon,
        side,
        0.43,
      )
    }
  }
  if (prism) {
    turned(
      0,
      0,
      [
        [0.125, 0.343],
        [0.427, 0.393],
        [0.737, 0.358],
        [1.488, 0.273],
        [2.083, 0.237],
        [2.403, 0.262],
        [2.56, 0.209],
        [2.61, 0.187],
        [2.61, 0.128],
        [2.511, 0.107],
      ],
      carbon,
      false,
      24,
    )
    turned(
      0,
      0,
      [
        [2.501, 0.121],
        [2.566, 0.09],
        [2.579, 0],
      ],
      { ...lens, optic: [0, 0, 0.121] },
      false,
      24,
    )
    if (near) {
      for (let j = 0; j < 4; j++) {
        const x = 0.748 + j * 0.205,
          r = 0.394 - 0.019 * j
        turned(
          0,
          0,
          [
            [x - 0.09, r * 0.8],
            [x - 0.07, r],
            [x, r],
            [x + 0.04, r * 0.811],
          ],
          j === 2 ? copper : steel,
        )
        turned(
          0,
          0,
          [
            [x + 0.003, r - 0.016],
            [x + 0.026, r - 0.046],
          ],
          j === 2 ? heat : bronze,
        )
      }
      turned(
        0,
        0,
        [
          [2.16, 0.231],
          [2.207, 0.269],
          [2.377, 0.262],
          [2.424, 0.23],
        ],
        steel,
        false,
        24,
      )
      turned(
        0,
        0,
        [
          [2.49, 0.239],
          [2.537, 0.224],
          [2.541, 0.218],
        ],
        bronze,
        false,
        24,
      )
      turned(
        0,
        0,
        [
          [2.556, 0.132],
          [2.582, 0.131],
          [2.589, 0.12],
        ],
        heat,
        false,
        24,
      )
      for (const side of [-1, 1]) {
        plate(
          [
            [0.337, 0.433, 0.049, 0.037, 0.147],
            [0.791, 0.405, 0.08, 0.103, 0.156],
            [1.271, 0.341, 0.055, 0.096, 0.142],
            [1.907, 0.294, 0.027, 0.071, 0.109],
            [2.473, 0.207, -0.021, 0.028, 0.061],
          ],
          enamel,
          side,
          0.42,
        )
        plate(
          [
            [0.562, 0.443, 0.123, 0.026, 0.041],
            [1.103, 0.413, 0.132, 0.044, 0.068],
            [1.86, 0.334, 0.089, 0.034, 0.042],
            [2.388, 0.253, 0.032, 0.012, 0.024],
          ],
          bronze,
          side,
        )
      }
    }
  } else if (rack) {
    // Four open launch shoes with rolled lips and separately seated rounds.
    for (const { x, y, z } of mouths[shape]) {
      const dz = z - 1.1
      turned(
        x,
        y,
        [
          [-0.429, 0.181],
          [0.104, 0.228],
          [0.699, 0.231],
          [0.891 + dz, 0.201],
          [0.917 + dz, 0.182],
          [0.917 + dz, 0.145],
          [0.463, 0.138],
        ],
        steel,
      )
      turned(
        x,
        y,
        [
          [0.514, 0.117],
          [0.89 + dz, 0.127],
          [1 + dz, 0.091],
          [z - 0.031, 0.04],
          [z, 0],
        ],
        carbon,
      )
      if (!near) continue
      turned(
        x,
        y,
        [
          [0.622, 0.224],
          [0.643, 0.238],
          [0.718, 0.232],
          [0.742, 0.221],
        ],
        enamel,
      )
      turned(
        x,
        y,
        [
          [0.833 + dz, 0.218],
          [0.865 + dz, 0.214],
          [0.904 + dz, 0.197],
          [0.922 + dz, 0.174],
          [0.922 + dz, 0.154],
          [0.884 + dz, 0.141],
        ],
        bronze,
      )
      turned(
        x,
        y,
        [
          [0.856 + dz, 0.128],
          [0.906 + dz, 0.126],
          [0.944 + dz, 0.11],
        ],
        nickel,
      )
      turned(
        x,
        y,
        [
          [0.967 + dz, 0.105],
          [0.978 + dz, 0.102],
        ],
        seal,
      )
      turned(
        x,
        y,
        [
          [z - 0.031, 0.041],
          [z - 0.015, 0.029],
          [z, 0],
        ],
        heat,
      )
    }
  } else {
    const r = sabot ? 0.127 : 0.186
    for (const { x, y, z } of mouths[shape]) {
      turned(
        x,
        y,
        [
          [0.176, r],
          [0.317, r * 1.18],
          [0.731, r * 1.157],
          [0.851, r],
          [z - 0.16, r * 0.827],
          [z - 0.117, r * 1.05],
          [z - 0.037, r * 1.061],
          [z, r * 0.894],
          [z, r * 0.612],
          [z - 0.16, r * 0.57],
        ],
        steel,
      )
      turned(
        x,
        y,
        [
          [z - 0.121, r * 0.603],
          [z - 0.095, 0],
        ],
        sabot ? channel : { ...lens, optic: [x, y, r * 0.603] },
      )
      if (!near) continue
      turned(
        x,
        y,
        [
          [0.289, r * 1.191],
          [0.363, r * 1.22],
          [0.737, r * 1.184],
          [0.798, r * 1.124],
        ],
        enamel,
      )
      turned(
        x,
        y,
        [
          [z - 0.234, r * 0.87],
          [z - 0.197, r * 0.997],
          [z - 0.099, r],
        ],
        carbon,
      )
      turned(
        x,
        y,
        [
          [z - 0.104, r * 1.052],
          [z - 0.059, r * 1.071],
        ],
        bronze,
      )
      for (let i = 0; i < 4; i++) {
        const a = 0.831 + i * 0.103
        turned(
          x,
          y,
          [
            [a, r * 0.913],
            [a + 0.013, r * 1.158],
            [a + 0.051, r * 1.141],
            [a + 0.071, r * 0.873],
          ],
          i === 1 ? copper : carbon,
        )
      }
      for (const side of [-1, 1])
        plate(
          [
            [0.215, x, r * 0.931 * side, 0.031, 0.024],
            [0.879, x, r * side, 0.041, 0.056],
            [z - 0.249, x, 0.904 * r * side, 0.021, 0.025],
          ],
          bronze,
          1,
          0.493,
        )
    }
  }
  return finishPart()
}
