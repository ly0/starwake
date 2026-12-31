import * as T from 'three'
import { sunBearing } from './course.js'

// Joint surfaces use the ship's own painted-metal material and the same
// ten-unit texture scale as its cast plates. Loft stations are given in
// thousandths of hull length. +X is forward, +Y dorsal and +Z starboard.
const tau = Math.PI * 2
const wave = (x, k) => Math.sign(x) * Math.abs(x) ** k
const alloy = new Map()
function pigment(hex) {
  if (!alloy.has(hex)) alloy.set(hex, new T.Color(hex))
  return alloy.get(hex)
}
const cache = new Map()
function skin() {
  const p = [],
    rgb = [],
    uv = [],
    ix = [],
    travel = []
  function vertex(x, y, z, c, u, v, lit = 0) {
    p.push(x * 0.01, y * 0.01, z * 0.01)
    const color = pigment(c)
    rgb.push(color.r, color.g, color.b)
    uv.push(u, v)
    travel.push(lit)
  }
  function patch(n, m, fn, turn = false) {
    const begin = p.length / 3
    for (let j = 0; j <= m; j++)
      for (let k = 0; k <= n; k++) {
        fn(k / n, j / m, j, k)
        if (!j || !k) continue
        const b = begin + (n + 1) * j + k,
          a = b - n - 2
        if (turn) ix.push(a, b, a + 1, a, b - 1, b)
        else ix.push(a, a + 1, b, a, b, b - 1)
      }
  }
  // A curved ribbon can rise from the skin, roll through a shoulder
  // and taper back into its parent plate, with a real underside.
  function foil(rows, c, side = 1, e = 0.68, segments = 14, steps = 5) {
    const strip = rows[0].length > 5
    const spans = rows.length - 1
    function sample(u, i) {
      const j = Math.min(spans - 1, Math.floor(u * spans)),
        f = u * spans - j
      const a = rows[j][i],
        b = rows[j + 1][i]
      const left = (b - rows[Math.max(0, j - 1)][i]) * 0.5
      const right = (rows[Math.min(spans, j + 2)][i] - a) * 0.5
      return a + f * (left + f * (3 * (b - a) - 2 * left - right + f * (left + right - 2 * (b - a))))
    }
    const n = Math.max(2, spans * steps)
    patch(
      segments,
      n,
      (v, u) => {
        const a = v * tau
        const normal = wave(Math.cos(a), e) * Math.max(0.001, sample(u, 3))
        const radial = wave(Math.sin(a), e) * Math.max(0.001, sample(u, 4))
        const roll = strip ? sample(u, 5) : 0
        vertex(
          sample(u, 0),
          sample(u, 1) + Math.cos(roll) * normal - Math.sin(roll) * radial,
          side * (sample(u, 2) + Math.sin(roll) * normal + Math.cos(roll) * radial),
          c,
          u,
          v,
          u,
        )
      },
      side < 0,
    )
  }
  // Turn a section through a complete revolution or just one iris leaf.
  // Independent bands keep the machined corners crisp.
  function revolve(profile, c, start = 0, span = tau, n = 48, coiled = 0, y = 0, z = 0) {
    for (let j = 1; j < profile.length; j++) {
      const [x1, r1] = profile[j - 1],
        [x2, r2] = profile[j]
      patch(n, 1, (v, u) => {
        const x = u ? x2 : x1,
          r = u ? r2 : r1
        const a = start + span * v + coiled * x
        vertex(
          x,
          y + r * Math.cos(a),
          z + r * Math.sin(a),
          c,
          v,
          u,
          c === 0xff0000 ? r / profile[0][1] : 0.95,
        )
      })
    }
    if (span < tau - 0.0001) {
      for (const [a, rev] of [
        [start, true],
        [start + span, false],
      ]) {
        const first = p.length / 3
        for (const [x, r] of profile)
          vertex(x, y + r * Math.cos(a + coiled * x), z + r * Math.sin(a + coiled * x), c, 0, 0, 1)
        for (let k = 1; k < profile.length - 2; k++) {
          if (rev) ix.push(first, first + k + 1, first + k)
          else ix.push(first, first + k, first + k + 1)
        }
      }
    }
  }
  function ring(x, r, height, wall, c, start, arc, n, twist) {
    const d = Math.min(height * 0.19, wall * 0.24)
    revolve(
      [
        [x, r - d],
        [x + d, r],
        [x + height - d, r],
        [x + height, r - d],
        [x + height, r - wall + d],
        [x + height - d, r - wall],
        [x, r - wall],
        [x, r - d],
      ],
      c,
      start,
      arc,
      n,
      twist,
    )
  }
  // Loft a noncircular optical cavity. Independent cross sections can
  // narrow to a slit, or sweep the rim forward at the tips of a petal.
  // The same angular frame is used for the metal and the buried glass.
  function vault(rows, color, shape, n = 48) {
    const { power = 1, petals = 0, rise = 0 } = shape
    for (let j = 1; j < rows.length; j++) {
      patch(n, 1, (v, u) => {
        const [x, h, w, bow = 0] = rows[j - 1 + u]
        const a = v * tau
        const scallop = Math.cos(a * petals)
        const r = 1 + rise * scallop
        vertex(
          x + bow * scallop,
          r * h * wave(Math.cos(a), power),
          r * w * wave(Math.sin(a), power),
          color,
          v,
          u,
          color === 0xff0000 ? h / rows[0][1] : 0.95,
        )
      })
    }
  }
  function finish() {
    if (!ix.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setAttribute('stripe', new T.Float32BufferAttribute(new Float32Array(travel.length), 1))
    g.setAttribute('feed', new T.Float32BufferAttribute(travel, 1))
    g.setIndex(ix)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
  return { foil, revolve, ring, vault, finish }
}

function illumination(hue) {
  const current = { value: 0 }
  const glow = new T.ShaderMaterial({
    uniforms: { current, tint: { value: pigment(hue) }, star: { value: sunBearing } },
    vertexShader: `
    attribute float feed;
    attribute vec3 color;
    varying vec3 code;
    varying float station;
    varying vec3 eye;
    varying vec3 facing;
    varying float angular;
    void main(){
      code=color;
      station=feed;
      vec4 p=modelViewMatrix*vec4(position,1.);
      facing=normalMatrix*normal;
      angular=uv.x;
      eye=-p.xyz;
      gl_Position=projectionMatrix*p;
    }
  `,
    fragmentShader: `
    uniform vec3 tint;
    uniform vec3 star;
    uniform float current;
    varying vec3 code;
    varying float station;
    varying vec3 eye;
    varying vec3 facing;
    varying float angular;
    void main(){
      float charge=smoothstep(-.18,.09,current*1.47-station);
      float peak=max(0.,1.-abs(station-current*1.27)*7.);
      vec3 power=code.g*tint*(.086+current*(.742+2.71*charge+1.239*peak));
      power+=code.b*vec3(1.,.68,.32)*(.41+current*.49);
      if(code.r > .5) {
        // Radial distance on the reflecting surface (not a screen-space
        // glow). Keep the outer laminate visible through a full charge.
        float r=clamp(station,0.,1.);
        vec3 glint=reflect(-normalize(eye),normalize(facing));
        vec3 key=mat3(viewMatrix)*star;
        float crest=max(dot(glint,key),0.);
        float skim=1.-abs(dot(normalize(facing),normalize(eye)));
        float layer=1.-smoothstep(.004,.021,abs(r-.905));
        float bands=(.5+.5*cos(101.*r+2.4*skim))*(1.-smoothstep(.012,.054,fwidth(r)));
        float turn=pow(max(.0,cos(angular*62.83185)),12.);
        float radial=exp(-17.*abs(r-.735));
        float gate=smoothstep(.16,1.,current);
        float image=exp(-r*r*mix(61.,11.,gate));
        float halo=exp(-17.*abs(r-1.+.685*gate));
        vec3 coated=vec3(.019,.031,.041)+tint*.032;
        power=coated*(.381+skim+.47*bands)+vec3(1.,.73,.44)*(.67*pow(crest,61.)+.067*pow(crest,9.));
        power+=tint*(.124+.89*current)*(.25*bands+.75*layer+.46*radial+turn*radial);
        power+=tint*current*(halo*.968+image*2.72);
        power+=vec3(1.,.86,.67)*image*image*current*current*3.07;
      }
      gl_FragColor=vec4(power,1.);
    }
  `,
  })
  return glow
}

export function castings(actor, hue) {
  const solid = actor.obj.userData.solid
  const metal = solid.children[0].children[0].material
  const light = illumination(hue)
  function make(parent, key, label, design, emit = light) {
    let forms = cache.get(key)
    if (!forms) {
      const body = skin(),
        lit = skin()
      design(body, lit)
      forms = [body.finish(), lit.finish()]
      cache.set(key, forms)
    }
    const joint = new T.Group()
    joint.name = label
    for (const [index, g] of forms.entries()) {
      if (!g) continue
      const panel = new T.Mesh(g, index ? emit : metal)
      panel.name = label + (index ? ' · 导光槽' : ' · 甲板')
      panel.scale.setScalar(0.1)
      joint.add(panel)
    }
    parent.add(joint)
    return joint
  }
  return { make, current: light.uniforms.current }
}

// Inset catapult rails follow the approach vector and the original
// floor, under the fin envelope. Their longitudinal clearance is
// independent of the ship's heading and of the current camera.
function tracks(frame, lit, wide) {
  const top = wide ? -40 : -89
  const trim = wide ? 0x347469 : 0x986837
  frame.foil(
    [
      [-324, -158, 0, 4, 21],
      [-254, -148, 0, 41, 49],
      [-104, -148, 0, 44, 47],
      [28, -161, 0, 36, 39],
      [117, -185, 0, 3, 14],
    ],
    0x303941,
    1,
    0.36,
    12,
    3,
  )
  for (const side of [-1, 1]) {
    // The breech bed stops behind the two moving leaves. The other
    // half runs down to the toe of the sloping original ramp.
    const pad = wide ? -60 : -103
    frame.foil(
      [
        [-986, pad, 21, 1, 5],
        [-954, pad, 22, 21, 17],
        [-537, pad, 22, 21, 17],
        [-441, pad, 22, 18, 16],
        [-432, pad, 22, 1, 12],
      ],
      0x526472,
      side,
      0.477,
      10,
      2,
    )
    lit.foil(
      [
        [-955, pad + 21, 26, 0.61, 1],
        [-918, pad + 21, 26, 1.21, 3],
        [-484, pad + 21, 26, 1.21, 3],
        [-435, pad + 17, 26, 0.31, 0.68],
      ],
      0x0099aa,
      side,
      0.72,
      6,
      2,
    )
    for (let i = 0; i < 8; i++) {
      const x = -947 + i * 64
      frame.foil(
        [
          [x - 6, pad + 1, 39, 8, 1],
          [x - 2, pad + 1, 39, 18, 4],
          [x + 4, pad + 1, 39, 16, 4],
          [x + 7, pad + 1, 39, 7, 0.91],
        ],
        i % 2 ? trim : 0x303941,
        side,
        0.411,
        6,
        1,
      )
    }
    const end = wide ? -125 : -168
    const ways = [
      [-36, top - 11, 21, 6, 8],
      [44, top - 11, 21, 8.3, 12],
      [193, top - 14, 20.5, 9, 13],
      [332, top - 23, 20, 8.7, 9],
      [441, end + 16, 17, 6.7, 8.44],
      [476, end - 8, 16, 1.3, 3],
    ]
    frame.foil(ways, 0x596169, side, 0.44, 8, 3)
    lit.foil(
      ways.map(([x, y, z, h, w]) => [x, y + h, z, 1.09, w * 0.185]),
      0x00bb77,
      side,
      0.831,
      6,
      3,
    )
    frame.foil(
      [
        [15, top - 48, 21, 22, 13],
        [104, top - 51, 21, 34, 12],
        [236, top - 53, 21, 35, 13],
        [342, top - 59, 21, 31, 11],
        [438, end + 3, 17, 17, 13],
        [474, end - 12, 16, 5, 6],
      ],
      0x202a33,
      side,
      0.49,
      8,
      2,
    )
    for (let i = 0; i < 9; i++) {
      const x = 68 + i * 38
      const y = top - 44 - 15 * (i / 8) ** 2
      frame.foil(
        [
          [x - 7, y - 16, 35, 7, 1],
          [x, y - 4, 34, 25, 6],
          [x + 7, y + 6, 33, 7, 1],
        ],
        i % 4 ? 0x374248 : trim,
        side,
        0.58,
        6,
        1,
      )
    }
    const h = (top + 177) * 0.5
    const bed = top - h
    frame.foil(
      [
        [-318, bed, 18, 3, 3],
        [-271, bed, 19, h * 0.893, 19],
        [-103, bed, 21, h * 0.92, 18],
        [16, bed - 11, 23, h * 0.742, 15],
        [81, -176, 28, 2, 7],
      ],
      0x172332,
      side,
      0.46,
      8,
      3,
    )
    frame.foil(
      [
        [-304, top - 24, 21, 1, 1],
        [-267, top - 9, 21, 7, 19],
        [-66, top - 9, 23, 7, 21],
        [21, top - 11, 26, 7, 13],
        [53, top - 24, 27, 1, 1],
      ],
      0x71706b,
      side,
      0.611,
      10,
      3,
    )
    frame.foil(
      [
        [-294, top - 17, 37, 1, 1],
        [-248, top - 19, 38, 9, 4],
        [-27, top - 18, 39, 9, 4],
        [28, top - 24, 39, 1, 1],
      ],
      trim,
      side,
      0.483,
      8,
      3,
    )
    lit.foil(
      [
        [-279, top - 6, 34, 0.6, 0.71],
        [-243, top - 2, 35, 1, 2],
        [-87, top - 2, 36, 1.3, 2],
        [-9, top - 4, 37, 1, 1.33],
      ],
      0x00ff00,
      side,
      0.68,
      6,
      2,
    )
    for (let j = 0; j < 11; j++) {
      const x = -244 + 22.9 * j
      frame.foil(
        [
          [x - 8, bed, 39, 2, 2],
          [x, bed, 41, 0.82 * h, 7],
          [x + 8, bed, 39, 2, 2],
        ],
        j % 4 ? 0x3e454b : trim,
        side,
        0.56,
        8,
        3,
      )
    }
  }
}

// The four walls of the magazine meet the back of the native lock.
// Guide lights fade into the recess behind the moving pressure doors.
function well(body, lit) {
  for (const side of [-1, 1]) {
    function wall(y, z, h, w, c) {
      body.foil(
        [
          [-1037, y, z, h, w],
          [-862, y, z, h, w],
          [-514, y, z, h, w],
          [-437, y, z, h, w],
        ],
        c,
        side,
        0.147,
        16,
        1,
      )
    }
    wall(-9, 255, 131, 8, 0x131823)
    const y = side * 126 - 9
    wall(y, 124, 9, 128, 0x181821)
    for (let j = 0; j < 9; j++) {
      const x = -957 + 54.6 * j
      body.foil(
        [
          [x - 11, -9, 249, 124, 3],
          [x - 5, -9, 249, 121, 6],
          [x + 3, -9, 248, 122, 6],
          [x + 6, -9, 249, 122, 4],
        ],
        0x36414b,
        side,
        0.26,
        8,
        1,
      )
      lit.foil(
        [
          [x - 5, -8, 243, 28, 2],
          [x, -8, 243, 47, 1],
          [x + 2, -8, 243, 39, 1],
        ],
        0x005522,
        side,
        0.41,
        6,
        1,
      )
    }
  }
  body.foil(
    [
      [-1044, -9, 0, 123, 254],
      [-1022, -9, 0, 123, 254],
      [-993, -9, 0, 1, 1],
    ],
    0x040609,
    1,
    0.16,
    12,
    1,
  )
}
// The launch induction strips are physically embedded in each track.
// Hold a low standby light. The hot section follows this round only.
function guideStrip() {
  return new T.ShaderMaterial({
    uniforms: { amp: { value: 0 }, at: { value: 0 } },
    vertexShader: `
      varying float distanceAlong;
      void main(){
        distanceAlong=position.x*.1;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying float distanceAlong;
      uniform float at,amp;
      void main(){
        float d=distanceAlong-at;
        float wave=exp2(-abs(d)*mix(9.,33.,step(0.,d)));
        float key=smoothstep(.135,.64,fract((distanceAlong+1.)*21.4));
        vec3 cold=vec3(.027,.143,.198)*(.45+.55*key);
        vec3 hot=vec3(.41,1.18,1.61)*wave*(1.68+.92*key);
        gl_FragColor=vec4(cold+amp*(vec3(.055,.32,.45)+hot),1.);
      }
    `,
  })
}
export function cradles(actor, slots) {
  const wide = actor.model === 202
  const { make, current } = castings(actor, 0x62bfff)
  const liners = new Map()
  for (const slot of slots) {
    const { index, axis, up, right, length, lip, start } = slot
    if (!liners.has(index)) {
      const lining = make(actor.obj, 'well', '装填井 ' + (index + 1), well)
      lining.position.copy(lip)
      lining.scale.setScalar(length)
      lining.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(axis, up, right.clone().negate()))
      liners.set(index, lining)
    }
    const strip = guideStrip()
    const body = make(
      actor.obj,
      'rail:' + actor.model,
      '弹射导轨 ' + (index + 1),
      (f, lit) => tracks(f, lit, wide),
      strip,
    )
    body.position.copy(start).addScaledVector(axis, lip.clone().sub(start).dot(axis))
    body.scale.setScalar(length)
    body.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(axis, up, right.clone().negate()))
    slot.rail = body
    slot.induction = strip.uniforms
  }
  return current
}
