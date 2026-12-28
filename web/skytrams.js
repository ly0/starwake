// Two pressurised transfer lines in the centre race. The protective
// glazing is part of the shared solid. Both trains, their coupling rods
// and motors remain inside it, even across the chord of each pane.
import * as T from 'three'
import { orbitalStock } from './surfacestock.js'
import { vacuumSkin } from './orbitfinish.js'
import { fairway, liftRadius, railway } from './skyliftframe.js'

const tau = 2 * Math.PI
const pitch = 132
const cars = 7
const stations = 4
const carRadius = 2698
const count = cars * stations * 2

// The same hull shell in an instanced draw. Window lights and the
// rear signal are separate from the diffuse enamel.
function coach() {
  const positions = [],
    colors = [],
    panels = []
  const stock = new T.Color()
  function box(x, y, z, w, h, d, tint, mode = 0, bev = 0) {
    const a = w * 0.5,
      b = h * 0.5
    const k = Math.min(a * 0.7, b * 0.7, bev)
    const face = k
      ? [
          [-a + k, -b],
          [a - k, -b],
          [a, -b + k],
          [a, b - k],
          [a - k, b],
          [-a + k, b],
          [-a, b - k],
          [-a, -b + k],
        ]
      : [
          [-a, -b],
          [a, -b],
          [a, b],
          [-a, b],
        ]
    const end = (s) => face.map(([u, v]) => [x + u, y + v, z + s * d * 0.5])
    const l = end(-1),
      r = end(1)
    const { r: red, g, b: blue } = stock.setHex(tint)
    function tri(a, b, c) {
      positions.push(...a, ...b, ...c)
      for (let j = 0; j < 3; j++) {
        colors.push(red, g, blue)
        panels.push(mode)
      }
    }
    for (let i = 0; i < l.length; i++) {
      const j = (i + 1) % l.length
      tri(l[i], l[j], r[j])
      tri(l[i], r[j], r[i])
      if (i && j) {
        tri(l[0], l[j], l[i])
        tri(r[0], r[i], r[j])
      }
    }
  }
  const steel = 0x758189,
    base = 0x222c32,
    black = 0x111b21,
    bone = 0xd2d0c1,
    yellow = 0xb87838
  box(0, -6, 0, 81, 51, 119, steel, 0, 7)
  box(0, 10, 0, 85, 25, 107, bone, 0, 6)
  box(0, -7, 0, 83, 13, 116, black)
  box(0, 21, 0, 69, 9, 102, base)
  box(0, 27, 4, 55, 7, 76, steel, 0, 3)
  for (const side of [-1, 1]) {
    box(0, 0, side * 59, 73, 44, 6, base, 0, 8)
    box(0, 3, side * 63, 42, 29, 5, black, 0, 4)
    box(0, -19, side * 66, 18, 8, 11, steel)
    box(side * 24, 29, 0, 5, 5, 92, yellow)
    box(side * 42, -15, 0, 4, 3, 103, yellow)
    box(side * 16, -34, 0, 16, 7, 125, black)
    for (let i = -4; i < 5; i++) {
      const z = 10.8 * i
      box(side * 42, -6, z, 1.5, 5, 7.2, i % 3 ? 0xbcecff : 0xffc879, 1)
      box(side * 39, 18, z, 4, 4, 7, 0xd2eaff, 1)
    }
    for (const j of [-1, 1]) {
      box(side * 34, -24, 37 * j, 20, 21, 23, base, 0, 5)
      box(side * 45, -24, 37 * j, 4, 11, 14, steel)
      box(side * 42, 6, 40 * j, 5, 22, 9, black)
      box(side * 45, 7, 40 * j, 4, 14, 7, yellow)
      box(side * 20, 27, 46 * j, 11, 5, 7, 0xffad47, 2)
      box(side * 27, -13, 63 * j, 9, 6, 5, j === -1 ? 0xc7efff : 0xff4023, j === -1 ? 3 : 4)
    }
  }
  for (let j = 0; j < 6; j++) box(0, 31, j * 10 - 21, 34, 2, 5, base)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('panel', new T.Float32BufferAttribute(panels, 1))
  geo.computeVertexNormals()
  geo.computeBoundingBox()
  return geo
}

function trainAngle(seconds, i) {
  const line = i < cars * stations ? 1 : -1
  const set = Math.floor(i / cars) % stations
  const car = i % cars
  const wheel = seconds * (line > 0 ? 111 : 138) - car * pitch
  return ((set + line * 0.12) * tau) / stations + (line * wheel) / carRadius
}

export function trainHeads(seconds, out) {
  return out.set(trainAngle(seconds, 0), trainAngle(seconds, cars * stations))
}

export function transferPose(seconds, i, out) {
  const line = i < cars * stations ? 1 : -1
  const a = trainAngle(seconds, i)
  const s = Math.sin(a),
    c = Math.cos(a),
    t = 1 / liftRadius
  // The nose is -Z and the inspection hatch faces into the bore.
  out.set(
    line * t,
    0,
    0,
    railway * line * t,
    0,
    -c * t,
    line * s * t,
    (fairway + c * carRadius) * t,
    0,
    -s * t,
    -line * c * t,
    carRadius * s * t,
    0,
    0,
    0,
    1,
  )
  return out
}

function ballast() {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.43 })
  const panels = orbitalStock(material)
  material.customProgramCacheKey = () => 'sw-haulcar-2'
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, panels)
    const surface = 'varying vec2 lamp,rolling;varying vec3 flank;\n'
    shader.vertexShader =
      surface +
      'attribute float panel;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
          #include <begin_vertex>
          flank=position;
          vec3 plane=abs(normal);
          rolling=plane.z>.69?flank.xy:(plane.y>.69?flank.zx:flank.zy);
          float car=mod(float(gl_InstanceID),7.);
          lamp=vec2(panel,car);
      `,
      )
    shader.fragmentShader =
      surface +
      vacuumSkin +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float cab=step(lamp.y,.5);
      float signal=step(.5,lamp.x);
      float trim=step(11.,flank.y)*step(abs(flank.z),52.);
      vec3 lead=mix(vec3(.145,.235,.329),vec3(.936,.291,.053),cab);
      vec3 paint=mix(diffuseColor.rgb,lead,trim*.59*(1.-signal));
      vec2 sheet=flank.zy/vec2(16.,7.);
      vec2 seam=abs(fract(sheet)-.5);
      vec2 stripe=smoothstep(.416,.5,seam)*(1.-smoothstep(vec2(.23),vec2(.72),fwidth(sheet)));
      Shield coat=thermalPanels(rolling,lamp.y*.132+.14,smoothstep(.088,.39,sheetLight(paint)),34.);
      float solid=1.-signal;
      float score=max(stripe.x,stripe.y);
      vec3 hull=(paint*coat.finish+vec3(.046,.059,.062)*coat.foil)*(1.-.302*score);
      diffuseColor.rgb=mix(paint,hull,solid);
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `normal=hullGradient(normal,-vViewPosition,flank,solid*(coat.height-.037*score));`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor=clamp(roughness+coat.rough*solid,.289,.83);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `float metalnessFactor=metalness+(.26*coat.foil-.19*coat.well)*solid;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
      float shine=lamp.x>3.5?step(5.5,lamp.y):lamp.x>2.5?cab:lamp.x>1.5?.85:1.;
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(.137,.149,.169)+paint*(signal*shine*1.95);
   `,
        )
  }
  return material
}

// The structural mesh retains the borders and vertical mullions. A
// second, thin shell reflects the star in the clear panes only.
export function transferLines(frame, block) {
  const shell = new T.BufferGeometry()
  const start = block * 3
  const n = frame.attributes.position.count - start
  for (const key of ['position', 'normal']) {
    const attr = frame.attributes[key]
    shell.setAttribute(key, new T.BufferAttribute(attr.array.subarray(start * 3), 3))
  }
  if (n !== 3072) throw Error('Unexpected rail section')
  const glaze = new T.Mesh(
    shell,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
       varying vec3 face,eye;
       void main(){
         vec4 v=modelViewMatrix*vec4(position,1.);
         face=normalize(normalMatrix*normal);
         eye=-v.xyz;
         gl_Position=projectionMatrix*v;
       }
    `,
      fragmentShader: `
       varying vec3 face,eye;
       void main(){
         float f=1.-clamp(dot(normalize(face),normalize(eye)),0.,1.);
         float sky=pow(f,4.);
         gl_FragColor=vec4(.106,.224,.334,.054+.29*sky);
         #include <colorspace_fragment>
       }
    `,
    }),
  )
  glaze.name = 'Tidal lift / Pressure glass'
  glaze.raycast = () => {}
  const train = new T.InstancedMesh(coach(), ballast(), count)
  train.name = 'Tidal lift / Cross transfer'
  train.instanceMatrix.setUsage(T.DynamicDrawUsage)
  train.boundingSphere = new T.Sphere(new T.Vector3(0, fairway / liftRadius, 0), 2862 / liftRadius)
  train.raycast = () => {}
  const pose = new T.Matrix4()
  function move(t) {
    for (let i = 0; i < count; i++) train.setMatrixAt(i, transferPose(t, i, pose))
    train.instanceMatrix.needsUpdate = true
  }
  move(0)
  return { glaze, train, move }
}
