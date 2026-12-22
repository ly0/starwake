import * as T from 'three'
import { modelRequest } from './modelrequest.js'
import { decode } from './keel.js'
import { windray, windrayMesh } from './windray.js'
import { pennant, pennantMesh } from './pennant.js'

import { baleen, baleenMesh } from './baleen.js'
import { exhalation } from './exhalation.js'
import { pinion, pinionMesh } from './pinion.js'
import { tine, tineMesh } from './tine.js'
const animate = [windray, pennant, baleen, tine, null, pinion]
export function wildlife(terrain) {
  if (terrain === 0) return Promise.all([windrayMesh(), pennantMesh(), baleenMesh()])
  if (terrain === 7) return Promise.all([null, null, null, tineMesh(), null, pinionMesh()])
  return null
}
import { gravel } from './gravel.js'
import { mix, smooth, interpolatePoint, headingDelta, rangeBearing, basis } from './crust.js'
import { localPoint } from './terrainkit.js'

const { sin, cos, abs, max, min, PI } = Math
let models
export function fieldAnimals() {
  if (models) return models
  models = Promise.all([
    modelRequest(new URL('./media/descent/tidekin.bin', import.meta.url), (r) => r.arrayBuffer()),
    modelRequest(new URL('./media/descent/tidekin.json', import.meta.url), (r) => r.json()),
  ])
    .then(([bytes, guide]) => {
      const { layers } = decode(bytes, null)
      if (!layers[1].attributes.normal) layers[1].computeVertexNormals()
      let triangles = 0
      const animals = guide.animals.map(({ joints, metres }, kind) => {
        const names = Object.keys(joints)
        const face = [],
          pos = [],
          norm = [],
          indices = [],
          weights = [],
          tint = [],
          glow = []
        for (const part of guide.parts) {
          if (part.kind !== kind) continue
          const lit = !!part.light
          const layer = layers[+lit]
          const [start, n] = part.light || part.steel
          const { position, normal, color } = layer.attributes
          const bone = names.indexOf(part.joint)
          const { p, parent, soft } = joints[part.joint]
          const previous = parent ? names.indexOf(parent) : 0
          const cache = new Map()
          for (const i of layer.index.array.subarray(start, start + n)) {
            if (!cache.has(i)) {
              cache.set(i, pos.length / 3)
              const x = position.getX(i),
                y = position.getY(i),
                z = position.getZ(i)
              pos.push(x, y, z)
              norm.push(normal.getX(i), normal.getY(i), normal.getZ(i))
              tint.push(color.getX(i), color.getY(i), color.getZ(i))
              glow.push(lit ? 1 : 0)
              const r = Math.hypot(x - p[0], y - p[1], z - p[2])
              const blend = parent ? 0.48 * (1 - smooth(r / max(0.001, soft))) : 0
              indices.push(bone, previous, 0, 0)
              weights.push(1 - blend, blend, 0, 0)
            }
            face.push(cache.get(i))
          }
          triangles += n / 3
        }
        const geometry = new T.BufferGeometry()
        for (const [name, arr, size] of [
          ['position', pos, 3],
          ['normal', norm, 3],
          ['color', tint, 3],
          ['skinWeight', weights, 4],
          ['living', glow, 1],
        ]) {
          geometry.setAttribute(name, new T.Float32BufferAttribute(arr, size))
        }
        geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4))
        geometry.setIndex(face)
        geometry.computeBoundingSphere()
        return { geometry, joints, metres, kind }
      })
      if (triangles !== guide.triangles) throw Error('生态档案模型缺失')
      for (const g of layers) g.dispose()
      return animals
    })
    .catch((e) => {
      models = null
      throw e
    })
  return models
}
function hideMaterial(kind, young) {
  const furry = kind === 3 || kind === 4
  const m = new T.MeshStandardMaterial({
    color: young ? 0xffe1be : 0xffffff,
    vertexColors: true,
    roughness: furry ? 0.92 : kind === 1 || kind === 2 ? 0.33 : 0.53,
    metalness: furry ? 0.008 : 0.072,
  })
  m.customProgramCacheKey = () => (furry ? 'coat' : 'scutes')
  m.onBeforeCompile = (s) => {
    s.uniforms.pores = { value: gravel() }
    s.vertexShader =
      'attribute float living;varying vec3 restP;varying float fleck;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       restP=position;fleck=living;
    `,
      )
    s.fragmentShader =
      'varying vec3 restP;varying float fleck;uniform sampler2D pores;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
       #include <color_fragment>
       vec2 cord=restP.zy+restP.x*vec2(.44,-.29);
       vec3 details=texture2D(pores,cord*vec2(${furry ? '3.21,.84' : '1.07,1.62'})).rgb;
       float wear=texture2D(pores,.39*cord).r;
       diffuseColor.rgb*=.69+.37*details.r+.32*wear;
       ${furry ? 'diffuseColor.rgb*=.81+.32*details.b;' : 'diffuseColor.rgb*=1.-.14*details.g;'}
    `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
       totalEmissiveRadiance+=fleck*diffuseColor.rgb*1.46;
    `,
        )
  }
  return m
}
export function livingModel(spec, young = false) {
  const { joints, kind, geometry, metres } = spec
  const node = new T.Group(),
    bones = {},
    links = []
  const mat = hideMaterial(kind, young)
  const mesh = new T.SkinnedMesh(geometry, mat)
  const m = metres * (young ? 0.59 : 1)
  for (const [name, { p, parent }] of Object.entries(joints)) {
    const b = new T.Bone()
    b.name = name
    b.position.fromArray(p)
    if (parent) {
      b.position.sub(new T.Vector3().fromArray(joints[parent].p))
      bones[parent].add(b)
    } else mesh.add(b)
    bones[name] = b
    links.push(b)
  }
  mesh.bind(new T.Skeleton(links))
  node.add(mesh)
  node.scale.setScalar(m)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  let gait = 0,
    lastTime = 0
  function update(t, state) {
    const id = state.id || 0,
      clock = t + id * 0.391
    const dt = lastTime ? min(0.13, max(0, t - lastTime)) : 0.045
    lastTime = t
    const alarm = state.state === 2
    const swim = state.speed || 0.0
    const stride = swim / m
    const sprint = smooth((stride - 2.12) / 5)
    const rest = state.state === 4
    if (kind === 3 || kind === 4) {
      gait += dt * (0.041 + min(17.6, stride * PI * mix(1.4, 0.63, sprint)))
      const amplitude = smooth(stride * 0.97) * (0.27 + 0.34 * sprint)
      const trunk = bones.trunk
      trunk.position.y = 0.021 * sin(2.31 * clock) - amplitude * 0.13 * (1 - cos(gait * 2))
      trunk.rotation.x = sin(gait * 2) * amplitude * 0.088
      trunk.rotation.z = sin(gait) * amplitude * 0.089
      bones.neck.rotation.x =
        -(kind === 3 && !alarm ? 0.15 + 0.42 * smooth((cos(clock * 0.87) + 0.19) * 1.41) : 0.056) +
        sin(clock * 1.35) * 0.068 +
        sin(gait * 2) * 0.057
      bones.head.rotation.y = 0.11 * sin(clock * 0.726) + 0.063 * sin(clock * 2.13)
      bones.head.rotation.x = 0.074 * sin(gait + 0.72) - 0.076 + (alarm ? 0.11 : 0)
      bones.tail.rotation.y = 0.42 * sin(clock * 1.36) + 0.36 * sin(clock * 3.5)
      bones.tail.rotation.x = 0.16 * cos(clock * 1.06) + 0.14 * sin(gait)
      if (rest) bones.neck.rotation.x = -0.41
      for (let j = 0; j < 4; j++) {
        const tag = ['pFore', 'sFore', 'pHind', 'sHind'][j]
        const a = gait + [0, PI, PI, 0][j] + (j > 1 ? 0.47 : 0)
        const flex = max(0, sin(a))
        const swing = cos(a) * amplitude
        bones[tag].rotation.x = swing + 0.11 * flex * amplitude
        bones[tag + 'Knee'].rotation.x = (j > 1 ? 1 : -1) * flex * amplitude * 1.28
        bones[tag + 'Heel'].rotation.x = -0.72 * swing + (j > 1 ? -1 : 1) * flex * amplitude * 0.75
      }
    } else {
      gait += dt * (kind === 2 ? 1.7 : kind === 5 ? 5.2 : 2.4) * (1 + min(0.71, 0.032 * stride))
      const beat = gait + id
      const active = kind === 5 ? 0.5 + 0.5 * smooth(0.25 + 0.76 * sin(0.32 * clock)) : 1
      const flight = kind === 5 || kind === 0
      const amplitude = (kind === 5 ? 0.66 : kind === 2 ? 0.14 : 0.42) * active
      bones.trunk.rotation.x = 0.081 * cos(beat) + 0.026 * sin(0.74 * clock)
      bones.trunk.rotation.z = 0.14 * sin(0.67 * clock)
      bones.trunk.position.y = (flight ? 0.184 : 0.052) * cos(beat - 0.7)
      for (const sign of [-1, 1]) {
        const k = sign < 0 ? 'p' : 's'
        bones[k + 'Shoulder'].rotation.z = sign * (sin(beat) * amplitude + 0.066)
        bones[k + 'Shoulder'].rotation.x = 0.123 * sin(beat - 0.82)
        if (bones[k + 'Tip']) {
          bones[k + 'Tip'].rotation.z = sign * sin(beat - 0.91) * amplitude * 0.96
          bones[k + 'Tip'].rotation.y = sign * cos(beat) * 0.134
        }
      }
      bones.tail.rotation.x = (kind === 1 ? 0.023 : 0.291) * sin(beat - 1.37)
      bones.tail.rotation.y = kind === 1 ? 0.55 * sin(beat - 1.37) : 0.297 * sin(clock * 1.76)
      if (bones.fluke) {
        if (kind === 1) bones.fluke.rotation.y = 0.48 * sin(beat - 2.1)
        else bones.fluke.rotation.x = 0.36 * sin(beat - 2.1)
      }
    }
  }
  return {
    node,
    bones,
    mesh,
    update,
    dispose() {
      mat.dispose()
      mesh.skeleton.dispose()
    },
  }
}
function specimen(spec, sky, track, gravity, field) {
  const { rig, bones, pose, detail, dispose } = animate[track.kind](spec, sky, track.small)
  const node = new T.Group()
  node.add(rig)
  const spray = track.kind === 2 ? exhalation(node, bones, sky, track.small, gravity) : null
  return {
    node,
    bones,
    mesh: rig,
    dispose() {
      spray?.dispose()
      dispose()
    },
    update(t, state, d, observer) {
      detail(d)
      pose(t, state, field, d)
      spray?.update(state, d, observer)
    },
  }
}
export function herd(c, specs, wild, sky, tide) {
  const root = new T.Group(),
    units = new Map()
  function update(player, t, focus = false, zoom = 1) {
    const have = new Set()
    tide.clear()
    const frame = basis(player.at)
    if (player.height < 6500)
      for (const v of player.life || []) {
        const r = rangeBearing(player.at, v.at, c.R).range
        if (r > 3390 && !focus) continue
        let a = units.get(v.id)
        if (!a) {
          a = wild?.[v.kind]
            ? specimen(wild[v.kind], sky, v, c.chart.gravity, c)
            : livingModel(specs[v.kind], v.small)
          a.node.name = 'field-' + v.id
          units.set(v.id, a)
          root.add(a.node)
        }
        have.add(v.id)
        a.node.position.fromArray(localPoint(frame, c.R, v.at, v.height))
        a.node.position.y -= player.height
        a.node.rotation.set(v.pitch || 0, -v.yaw, v.bank || 0, 'YXZ')
        a.node.visible = true
        a.mesh.castShadow = r < 362 || !!focus
        a.update(t, v, Math.hypot(r, v.height - player.height) / Math.max(0.51, zoom), player)
        tide.mark(v, a, player.height)
      }
    for (const [i, u] of units) if (!have.has(i)) u.node.visible = false
  }
  return {
    root,
    units,
    update,
    dispose() {
      for (const a of units.values()) a.dispose()
      if (specs) for (const s of specs) s.geometry.dispose()
      if (wild) for (const model of wild) if (model) for (const g of model.levels) g.dispose()
    },
  }
}
