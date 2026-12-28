import * as T from 'three'
import { counterCable } from './haulcable.js'
import { lineBore } from './lockrooms.js'
import { transferLines } from './skytrams.js'
import { faceAngles } from './spatial.js'
import { headhouseFrame, liftRadius, fairway } from './skyliftframe.js'
import { gantryFinish } from './gantryfinish.js'
import { modelRequest } from './modelrequest.js'

import { ironStock, paintIron, ironBatch } from './ironstock.js'
import { shadowData, directionalPass } from './sundial.js'

import { plateStock } from './casttextures.js'
import { pressedMetal } from './pressmetal.js'
import { orbitalStock } from './surfacestock.js'
import { vacuumSkin } from './orbitfinish.js'

export { counterCable }

function deckClamps(stock, grips, skin) {
  const { material } = stock
  // Reuse the frame's depth, star disc and partial eclipse uniforms.
  // The sun pass still sees the embedded proxy, not 23 shadow maps.
  const sun = shadowData(skin)
  const { texture, label, ready } = plateStock()
  const temper = { value: 0 }
  ready.then((list) => (temper.value = +list.every(Boolean)))
  const shield = orbitalStock(material)
  material.customProgramCacheKey = () => 'sw-grip-2'
  material.onBeforeCompile = (shader) => {
    paintIron(shader)
    Object.assign(shader.uniforms, shield, {
      seamMap: { value: texture },
      deckMark: { value: label },
      temper,
    })
    shader.fragmentShader =
      pressedMetal +
      vacuumSkin +
      `
        uniform sampler2D seamMap,deckMark;
        uniform float temper;
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
         #include <color_fragment>
         vec3 site=yardPoint*16384.;
         vec3 axis=swCoverage(normalize(yardNormal));
         vec3 slope;
         vec2 stock=swRoll(seamMap,site/324.,axis,slope);
         vec4 markings=swSheet(deckMark,site/624.+.135,axis);
         vec3 cell=site/vec3(19.,13.,24.);
         vec3 cut=abs(fract(cell)-.5);
         vec3 footprint=max(fwidth(cell),vec3(.00001));
         vec3 joint=(1.-axis)*(1.-smoothstep(vec3(.122),vec3(.62),footprint));
         joint*=smoothstep(.471-.71*footprint,.505+.51*footprint,cut);
         float score=max(joint.x,max(joint.y,joint.z));
         float weather=temper*(1.-filament);
         float clearCoat=weather*(1.-.31*worked);
         vec3 layer=diffuseColor.rgb;
         // The arm has scanned seams, normal and packed PBR channels of
         // its own. Only expose the scale of small hatches on smooth spans.
         vec3 foil=mix(vec3(.581),swSheet(swShield,site/87.3+.37,axis).rgb,swSheets.x);
         vec3 iron=mix(vec3(.231),swSheet(swBelly,site/116.+.55,axis).rgb,swSheets.y);
         float bare=smoothstep(.062,.298,sheetLight(layer));
         float inlay=mix(sheetLight(iron)-.231,sheetLight(foil)-.581,bare);
         float tracer=smoothstep(.069,.174,foil.r-foil.b);
         float etched=clearCoat*(1.-.57*worked);
         layer*=mix(vec3(.945,.978,1.034),vec3(1.129,.948,.681),tracer);
         layer*=clamp(1.+inlay*1.396,.286,1.512);
         layer=mix(layer,vec3(.38,.097,.014),markings.r*.52);
         layer=mix(layer,vec3(.59,.625,.654),markings.g*.31);
         layer*=.659+.78*stock.x;
         diffuseColor.rgb=mix(diffuseColor.rgb,layer,clearCoat);
         diffuseColor.rgb*=1.-.445*score*weather;
      `,
        )
        .replace(
          'normal=mix(normal,machinedNormal,worked);',
          `
         normal=worked>.5?machinedNormal:normal;
         normal=swEmboss(slope*.429*clearCoat,normalize(yardNormal),normal);
         normal=hullGradient(normal,-vViewPosition,site,etched*(inlay*.137-.037*score));
      `,
        )
        .replace(
          'roughnessFactor=mix(clamp(roughnessFactor*.91,.27,.79),.43,worked);',
          `roughnessFactor=clamp(mix(roughnessFactor*.91,.438,worked)-etched*(.059*tracer+.179*inlay),.291,.81);`,
        )
        .replace(
          'totalEmissiveRadiance+=trim*filament*3.4;',
          `
         totalEmissiveRadiance+=trim*filament*1.83;
         totalEmissiveRadiance+=vec3(.23,.35,.42)*markings.b*clearCoat;
      `,
        )
    directionalPass(shader, sun)
    shader.vertexShader = shader.vertexShader.replace(
      'lightPos=sunProjection*position+.5;',
      'lightPos=sunProjection*yardPoint+.5;',
    )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
         vec3 N=normalize(yardNormal);
         float angle=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
         float rim=pow(1.-angle,3.7);
         float glint=max(0.,dot(N,sourceLocal))*(1.-yardShadow)*beam*localFraction;
         vec3 sky=vec3(.066,.149,.255)*(.41+.46*max(0.,-N.y));
         outgoingLight+=rim*(sky+starTint*glint*.87);
         outgoingLight+=diffuseColor.rgb*vec3(.084,.11,.126);
         #include <opaque_fragment>
      `,
    )
  }
  const poses = grips.map(({ anchor, u, v, w, k }) => {
    const axis = (d) => new T.Vector3().fromArray(d)
    const m = new T.Matrix4().makeBasis(axis(u), axis(v), axis(w))
    const matrix = m.scale(new T.Vector3().setScalar(k / liftRadius))
    matrix.setPosition(
      axis(anchor)
        .addScaledVector(axis(w), -214 * k)
        .multiplyScalar(1 / liftRadius),
    )
    return { matrix, center: new T.Vector3(0, 500, 214) }
  })
  return ironBatch(stock, poses, 'Tidal lift / Capture arms')
}

let cast
// This is an optional lighting pass. Loss of a texture or bake must
// never remove the frame or leave the bore out of the picking model.
function shadowBake(n) {
  cast ??= modelRequest(new URL('./media/skyshade.bin', import.meta.url), async (r) => {
    const data = await r.arrayBuffer(),
      view = new DataView(data)
    if (view.byteLength !== 8 + n * 2 || view.getUint32(0) !== 0x57494e31 || view.getUint32(4, true) !== n)
      throw Error('Mismatched winch bake')
    return new Uint8Array(data, 8)
  }).catch(() => {
    cast = undefined
    return null
  })
  return cast
}

export function cableBasis(face) {
  const { bearing: a, pitch: b } = faceAngles(face) || { bearing: 0, pitch: Math.PI * 0.5 }
  const across = new T.Vector3(Math.cos(a), 0, Math.sin(a))
  const up = new T.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b))
  return new T.Matrix4().makeBasis(across, up, across.clone().cross(up))
}

// Measured station lights. Cover a fraction of a pixel at a distance,
// grow at a grazing approach and let the near framing occult the halo.
function signalLamps(marks) {
  const xyz = [],
    tint = [],
    size = []
  const color = new T.Color()
  for (let i = 0; i < marks.length; i += 5) {
    for (let k = 0; k < 3; k++) xyz.push(marks[i + k] / liftRadius)
    tint.push(...color.setHex(marks[i + 3]).toArray())
    size.push(marks[i + 4] / liftRadius)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('signal', new T.Float32BufferAttribute(tint, 3))
  geo.setAttribute('aperture', new T.Float32BufferAttribute(size, 1))
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { clock: { value: 0 }, height: { value: 800 } },
    vertexShader: `
       attribute vec3 signal;
       attribute float aperture;
       varying vec3 light;
       uniform float clock,height;
       void main(){
         vec4 at=modelViewMatrix*vec4(position,1.);
         gl_Position=projectionMatrix*at;
         float radius=height*projectionMatrix[1][1]*aperture*length(modelViewMatrix[0].xyz)/max(.00001,-at.z);
         float strobe=1.;
         if(signal.g<.1)strobe=.31+.69*pow(.5+.5*sin(clock*2.07+position.y*.32),12.);
         light=signal*strobe*min(1.1,radius*2.4);
         gl_PointSize=clamp(radius*12.,4.,91.);
       }
     `,
    fragmentShader: `
       varying vec3 light;
       void main(){
         vec2 q=gl_PointCoord*2.-1.;
         float r2=dot(q,q);
         float spill=exp(-5.*r2)*.157+exp(-32.*r2)*.43;
         float ray=exp(-abs(q.y)*38.-abs(q.x)*2.8)*.24;
         float core=1.7*exp(-184.*r2);
         gl_FragColor=vec4(light*(spill+core+ray),1.);
         #include <colorspace_fragment>
       }
     `,
  })
  const obj = new T.Points(geo, mat)
  obj.raycast = () => {}
  const pixels = new T.Vector2()
  obj.onBeforeRender = (renderer) => {
    mat.uniforms.height.value = renderer.getDrawingBufferSize(pixels).y
  }
  obj.userData.animate = (t) => (mat.uniforms.clock.value = t)
  return obj
}

// V on the selected elevator visits fixed inspection points, in km in
// the same local frame as the steel. Only the orbit camera moves. No
// steering order, simulated observer or extra visibility on the grid.
const lookouts = [
  ['全港', [-21.86, 29, -13.56], [0, 1.15, 0.36]],
  ['重载接驳臂', [15.118, -3.16, 2.12], [14.77, -3.65, 0.03]],
  ['船坞入口', [10.38, 6.015, -1.983], [-3.14, 5.728, -1.1]],
  ['双线列车', [1.16, 6.045, 1.59], [0.31, 6.48, 2.13]],
  ['主索锚座', [-3.82, -17.1, 7.1], [0, -4.88, 0.12]],
  ['引航灯廊', [8.15, 5.24, -1.86], [9.46, 4.975, -2.93]],
  // The outer tender deck is at rib 26. Use the tangent to this
  // specific bay as up so either side of the aperture stays in shot.
  ['值班栈桥', [9.58, 5.912, -2.12], [9.467, 5.905, -2.168], (53 * Math.PI) / 32],
]
export function liftLookout(art, index) {
  if (index === 'bay') index = lookouts.length - 1
  const slot = lookouts[index]
  if (!slot || !art.userData.passage) return null
  const q = art.getWorldQuaternion(new T.Quaternion())
  const from = (p) => new T.Vector3().fromArray(p).applyQuaternion(q)
  const offset = from(slot[2])
  const axis = offset.clone().sub(from(slot[1]))
  // At rib 26, finish the dolly over the near lane of the second
  // workshop. Its flatbed faces across the mouth of the tender bay.
  let bay
  if (slot[3] !== undefined) {
    const u = 216.84,
      v = -9.446,
      z = 51.2
    const c = Math.cos(slot[3]),
      s = Math.sin(slot[3])
    const at = from([9413.75 + z, fairway + c * (2251 + u) - s * v, s * (2251 + u) + c * v])
    // Pan parallel to the apron. Even a long drag at the near stop
    // should leave the eye outside the gantry, clear of the kickplate.
    const across = from([0, c, s])
    const up = from([0, -s, c])
    const out = from([1, 0, 0])
    const travel = new T.Vector3()
    const back = axis.clone().normalize().negate()
    const limit = 0.0175
    const shift = at.multiplyScalar(0.001).sub(offset)
    let setback = 0
    let x = 0,
      y = 0
    function place() {
      const beam = T.MathUtils.smoothstep(y, 5, 15)
      const sign = T.MathUtils.smoothstep(y, 28, 41)
      // Back away from the girder between decks, then draw close to
      // the office windows. Keep the large sector number in frame.
      setback = 0.011 * beam * (1 - T.MathUtils.smoothstep(y, 15, 25)) + 0.021 * sign
      travel.copy(across).multiplyScalar(T.MathUtils.lerp(x, -16, 0.44 * sign))
      travel.addScaledVector(up, y).addScaledVector(out, 4.5 * beam).multiplyScalar(0.001)
    }
    const framed = (r) => 1 - T.MathUtils.smoothstep(r, 0.064, 0.119)
    bay = {
      limit,
      shift,
      travel,
      frame(aim, range) {
        aim.addScaledVector(shift, 1 - T.MathUtils.smoothstep(range, limit, 0.11)).add(travel)
        // Fade the axial move before recentering the pan. Zooming out
        // must never move the camera back toward the face of the sign.
        aim.addScaledVector(back, setback * (1 - T.MathUtils.smoothstep(range, limit, 0.064)))
      },
      pan(dx, dy, metres) {
        x = T.MathUtils.clamp(x - dx * metres * 1.06, -55, 16)
        y = T.MathUtils.clamp(y + dy * metres * 1.03, -2.6, 41)
        place()
      },
      pullBack(previous, next) {
        if (next <= previous) return
        // Use the ratio so a slow trackpad and a single wheel detent
        // return to the same point on the wide view.
        const retain = framed(next) / Math.max(1e-9, framed(previous))
        x *= retain
        y *= retain
        place()
      },
    }
  }
  return {
    mode: 'hoist',
    index,
    title: slot[0],
    offset,
    bay,
    deckUp: slot[3] === undefined ? null : from([0, -Math.sin(slot[3]), Math.cos(slot[3])]),
    range: axis.length(),
    yaw: Math.atan2(axis.x, -axis.z),
    pitch: -Math.atan2(axis.y, Math.hypot(axis.x, axis.z)),
    cut: true,
  }
}

// The same hardware is visible from both the local flight grid and
// the last part of the atmospheric departure. In the latter view the
// suspension line belongs to the terrain frame.
export function skyTerminal(e) {
  const root = new T.Group()
  root.name = 'Tidal lift / Headhouse'
  const { points, colors, finish, plateMetres, lights, grips, blocks, panels } = headhouseFrame()
  const g = new T.BufferGeometry()
  const bake = new Uint8Array((points.length / 3) * 2)
  for (let i = 0; i < bake.length; i += 2) bake[i] = 242
  const foundry = new T.BufferAttribute(bake, 2)
  g.setAttribute('position', new T.BufferAttribute(points, 3))
  g.setAttribute('enamel', new T.BufferAttribute(colors, 3, true))
  g.setAttribute('passivation', new T.BufferAttribute(finish, 2))
  g.setAttribute('plateMetres', new T.BufferAttribute(plateMetres, 4))
  g.setAttribute('foundry', foundry)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  const milled = { value: 0 }
  const shell = new T.Mesh(g, gantryFinish(milled, !!e))
  shell.name = 'Tidal lift / Freight bore'
  const lamps = signalLamps(lights)
  root.add(shell, lamps)
  const guard = blocks.at(-1)[1]
  const transfer = e ? transferLines(g, guard) : null
  if (transfer) root.add(transfer.glaze, transfer.train)
  else for (let i = guard * 6; i < finish.length; i += 2) finish[i] = 0
  let cable,
    clamps,
    rooms,
    time = 0,
    disposed = false,
    still = false
  if (e) {
    root.quaternion.setFromRotationMatrix(cableBasis(e.face))
    const length = 1100000
    cable = counterCable(length, -length - 8000, 0, true)
    cable.scale.setScalar(1 / liftRadius)
    cable.position.y = -8000 / liftRadius
    root.add(cable)
  }
  root.userData.passage = new T.Vector3(0, fairway / liftRadius, 0)
  // In the far atmospheric view the whole arm may span a single pixel.
  // Defer the images until the player enters the actual orbital grid.
  root.userData.fittings = e
    ? ironStock(new URL('./media/grips.bin', import.meta.url))
        .then((stock) => {
          if (disposed) {
            stock.material.dispose()
            return false
          }
          clamps = deckClamps(stock, grips, shell.material)
          root.add(clamps.branch)
          milled.value = 1
          return true
        })
        .catch(() => false)
    : Promise.resolve(false)
  root.userData.lining = e
    ? lineBore(shell, panels, () => !disposed)
        .then((job) => {
          if (!job) return false
          if (disposed) {
            job.release()
            return false
          }
          rooms = job
          root.add(rooms.branch)
          rooms.move(time)
          return true
        })
        .catch(() => false)
    : Promise.resolve(false)
  root.userData.ready = shadowBake(points.length / 3).then((data) => {
    if (!data || disposed) return false
    bake.set(data)
    foundry.needsUpdate = true
    return true
  })
  root.userData.read = (_, quiet) => {
    still = !!quiet
  }
  root.userData.animate = (t) => {
    if (still) return
    time = t
    rooms?.move(t)
    transfer?.move(t)
    lamps.userData.animate(t)
    cable?.userData.animate(t)
  }
  root.userData.release = () => {
    disposed = true
    rooms?.release()
    clamps?.release()
    transfer?.train.dispose()
    for (const m of root.children) {
      m.geometry.dispose()
      m.material.dispose()
    }
  }
  return root
}

// Separate the high tether from the terrain pass. At 200 km the land
// yard is already culled, but a line can still cross the field of view.
export function upperWorks(plan) {
  const group = new T.Group()
  group.matrixAutoUpdate = false
  group.visible = false
  group.name = 'A-01 / Upper reach'
  const to = new T.Vector3().fromArray(plan.cable || [0, 0, 0])
  const length = to.length()
  if (!(length > 17000 && plan.across)) return group
  const normal = to.clone().normalize()
  const steel = length - 8000
  const tip = new T.Vector3(0, 13340, -3260)
  const align = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), normal)
  const across = new T.Vector3().fromArray(plan.across).projectOnPlane(normal).normalize()
  const local = across.clone().applyQuaternion(align.clone().invert())
  const cable = counterCable(steel, -length, Math.atan2(-local.z, local.x))
  cable.position.copy(tip)
  cable.quaternion.copy(align)
  group.add(cable)
  const coordinate = new T.Vector3()
  let tower
  group.userData.place = (matrix) => {
    group.matrix.copy(matrix)
    group.matrixWorldNeedsUpdate = true
    const distance = coordinate.copy(tip).add(to).applyMatrix4(matrix).length()
    if (distance < 479000 && !tower) {
      tower = skyTerminal()
      const basis = new T.Matrix4().makeBasis(across, normal, across.clone().cross(normal))
      tower.quaternion.setFromRotationMatrix(basis)
      tower.position.copy(tip).add(to)
      tower.scale.setScalar(liftRadius)
      group.add(tower)
    }
    if (tower) tower.visible = distance < 479000
  }
  group.userData.animate = (t) => {
    cable.userData.animate(t)
    if (tower?.visible) tower.userData.animate(t)
  }
  group.userData.release = () => {
    cable.material.dispose()
    cable.geometry.dispose()
    tower?.userData.release()
  }
  return group
}
