import * as T from 'three'
import { lineBore } from './lockrooms.js'
import { transferLines } from './skytrams.js'
import { faceAngles } from './spatial.js'
import { headhouseFrame, liftRadius, hawser, fairway } from './skyliftframe.js'
import { gantryFinish } from './gantryfinish.js'
import { modelRequest } from './modelrequest.js'

import { ironStock, paintIron, ironBatch } from './ironstock.js'
import { shadowData, directionalPass } from './sundial.js'

import { plateStock } from './casttextures.js'
import { pressedMetal } from './pressmetal.js'
import { orbitalStock } from './surfacestock.js'
import { vacuumSkin } from './orbitfinish.js'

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

// Vertical lift tape, in metres. Draw the carriers as bands on the tape,
// within its swept volume. Their spacing and velocity do not depend on
// frame rate or zoom, and there is no transparent layer over the ship.
export function counterCable(length, offset = 0) {
  const geometry = new T.CylinderGeometry(hawser, hawser, length, 24, 1, true)
  const material = new T.MeshStandardMaterial({ color: 0x607277, roughness: 0.47, metalness: 0.56 })
  const phase = { value: 0 }
  material.customProgramCacheKey = () => 'sw-haulage-1'
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { transit: phase, originM: { value: offset + length * 0.5 } })
    shader.vertexShader =
      'varying vec3 rail;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      rail=position;
    `,
      )
    shader.fragmentShader =
      'varying vec3 rail;uniform float transit,originM;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
         #include <color_fragment>
         float above=rail.y+originM;
         float guide=abs(sin(atan(rail.z,rail.x)*6.));
         float wire=1.-smoothstep(.091,.182,guide);
         float shade=max(fwidth(above),.01);
         float band=abs(fract(above/718.)-.5);
         float joint=(1.-smoothstep(.032,.05+shade/1450.,band))*(1.-smoothstep(77.,311.,shade));
         diffuseColor.rgb*=.52+wire*.713;
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.49,.178,.031),joint);
         float wagon=abs(fract((above-transit*106.*sign(rail.x))/6221.)-.5)*6221.;
         float truck=1.-smoothstep(112.,132.+shade*.5,wagon);
         vec3 loading=mix(vec3(1.8,.57,.161),vec3(.21,.945,1.57),step(0.,rail.x));
         float portLight=(1.-smoothstep(5.,23.+shade*.4,abs(wagon-108.)))*(1.-smoothstep(72.,283.,shade));
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.447,.476),truck);
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
         totalEmissiveRadiance+=loading*(.023+wire*.134+portLight*1.83);
      `,
        )
  }
  const mesh = new T.Mesh(geometry, material)
  mesh.userData.animate = (t) => (phase.value = t % 6221)
  return mesh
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
  const slot = lookouts[index]
  if (!slot || !art.userData.passage) return null
  const q = art.getWorldQuaternion(new T.Quaternion())
  const from = (p) => new T.Vector3().fromArray(p).applyQuaternion(q)
  const offset = from(slot[2])
  const axis = offset.clone().sub(from(slot[1]))
  return {
    mode: 'hoist',
    index,
    title: slot[0],
    offset,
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
    cable = counterCable(length, -length - 8000)
    cable.scale.setScalar(1 / liftRadius)
    cable.position.y = -(8000 + length / 2) / liftRadius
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
  const cable = counterCable(steel, -length)
  cable.position.copy(tip).addScaledVector(normal, steel * 0.5)
  cable.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), normal)
  group.add(cable)
  const coordinate = new T.Vector3()
  let tower
  group.userData.place = (matrix) => {
    group.matrix.copy(matrix)
    group.matrixWorldNeedsUpdate = true
    const distance = coordinate.copy(tip).add(to).applyMatrix4(matrix).length()
    if (distance < 479000 && !tower) {
      tower = skyTerminal()
      const across = new T.Vector3().fromArray(plan.across).projectOnPlane(normal).normalize()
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
