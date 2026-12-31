import * as T from 'three'
import { splitInstallation } from './xlfracture.js'

// All thermal masks are evaluated in the original casting coordinates. A
// camera orbit, LOD change or reconnect cannot re-seed the broken surfaces.
const ash = `
  varying vec3 lostFrame;
  uniform vec4 swPortFrame;
  uniform vec2 swCinder;
  float clinker(vec3 v) {
    vec3 p=fract(v*vec3(.1031,.11369,.13787));
    p+=dot(p,p.yzx+19.19);
    return fract((p.x+p.y)*p.z);
  }
`
const weathering = `
  {
    vec3 q=(lostFrame-swPortFrame.xyz)*swPortFrame.w;
    vec3 p=q+vec3(.71, .54, .32)*swCinder.x;
    float panel=clinker(floor(p*vec3(28.,59.,34.)));
    float strip=clinker(floor(p*vec3(115.,124.,385.)));
    float web=clinker(floor(p*vec3(51.,76.,176.)));
    float bite=panel*.041+web*.014+strip*.003;
    float cut=abs(q.x+.29*q.z-.13*q.y)-.054-bite;
    float shear=abs(q.z-.242+.48*q.x+.24*q.y)+.23*abs(q.x-.44)-.019-.63*bite;
    float gap=min(cut,shear);
    if(gap<0.) discard;
    float torn=exp(-gap*25.);
    float charred=clamp(.45+.56*torn+.33*panel+.23*web,0.,1.);
    float thickness=max(fwidth(gap),.0006);
    float lip=1.-smoothstep(.0005,.0016+min(.007,thickness),gap);
    float plate=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
    vec3 carbon=.36*vec3(.69,.79,.96)*plate+vec3(.006,.0065,.008);
    diffuseColor.rgb=mix(diffuseColor.rgb,carbon,charred)*mix(.43,1.,web);
    roughnessFactor=mix(roughnessFactor,.83,.65*charred);
    metalnessFactor=mix(metalnessFactor,.35,torn*.78);
    totalEmissiveRadiance*=.001;
    float core=clamp((strip-.29)*2.3,0.,1.)*(.24+.76*panel);
    float ember=swCinder.y*((1.8*lip+pow(torn,3.)*.79)*core+
      .25*torn*web*web+.46*smoothstep(.971,.999,panel)*step(.81,strip));
    totalEmissiveRadiance+=vec3(1.58,.142,.009)*ember+vec3(1.31,.61,.095)*ember*ember;
  }
`

export function ruinFinish(material, bank, seed) {
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  const frame = new T.Vector4(...bank.center.toArray(), 1 / bank.radius)
  const cinder = new T.Vector2((seed % 191) / 191, 1)
  material.customProgramCacheKey = () => key + '-burnt-port-1'
  material.side = T.DoubleSide
  material.onBeforeCompile = function (shader, ...args) {
    compile.call(this, shader, ...args)
    shader.uniforms.swPortFrame = { value: frame }
    shader.uniforms.swCinder = { value: cinder }
    shader.vertexShader =
      'varying vec3 lostFrame;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n lostFrame=position;')
    const head = '#include <lights_physical_fragment>'
    shader.fragmentShader = ash + shader.fragmentShader.replace(head, weathering + head)
  }
  return (ttl) => {
    cinder.y = 0.11 + 0.89 * Math.exp(-Math.max(0, 7200 - ttl) / 234)
  }
}

const V = () => new T.Vector3()
function generator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Where the two largest castings have authored structural joints, take one
// settled pose of those joints. No live demolition timeline is played here.
function crushedBanks(body, variant, scale, center) {
  if (variant !== 5334 && variant !== 5340) return false
  body.updateWorldMatrix(true, true)
  const at = body.localToWorld(center.clone())
  const normal = new T.Vector3(0.14, -1, 0.13).transformDirection(body.matrixWorld)
  const fall = splitInstallation(body, variant, at, {
    point: at.clone().addScaledVector(normal, 0.34 * scale),
    normal,
    origin: at.clone().addScaledVector(normal, scale * 1.8),
  })
  if (!fall) return false
  fall.move(18.75)
  return true
}

// Off-axis trusses, doors and sheets cluster around sheared joints, sharing
// the same rest pose for every observer. Their area stays below that of the
// missing central spine. No extra light sources or per-frame simulation.
function scrapField(body, center, radius, rand) {
  const count = 1560
  const g = new T.BoxGeometry()
  const material = new T.MeshStandardMaterial({ roughness: 0.75, metalness: 0.51 })
  const field = new T.InstancedMesh(g, material, count)
  const c = new T.Color(),
    pose = new T.Object3D(),
    p = V(),
    axis = V()
  field.name = '断桁与隔板'
  let length = 0
  for (let i = 0; i < count; i++) {
    if (i % 30 === 0) {
      p.set((rand() - 0.5) * 0.45, (rand() - 0.5) * 0.62, (rand() - 0.5) * 0.86)
      axis.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize()
      length = 0.046 + rand() * 0.17
    }
    const f = 0.004 + 0.044 * Math.pow(rand(), 3)
    const width = f * (i % 3 ? 0.065 : 0.57)
    const scatter = 0.023 + rand() ** 5 * 0.098
    pose.position
      .set(rand() - 0.5, rand() - 0.5, rand() - 0.5)
      .multiplyScalar(scatter)
      .add(p)
      .addScaledVector(axis, length * (rand() - 0.5))
      .multiplyScalar(radius)
      .add(center)
    pose.rotation.set(rand() * 6, rand() * 6, rand() * 6)
    pose.scale.set(f, width, 0.031 * f).multiplyScalar(radius)
    pose.updateMatrix()
    field.setMatrixAt(i, pose.matrix)
    field.setColorAt(i, c.setHex(i % 7 === 0 ? 0x87432a : 0x596371).multiplyScalar(0.19 + rand() * 0.82))
  }
  field.computeBoundingSphere()
  body.add(field)
  return () => {
    field.dispose()
    g.dispose()
    material.dispose()
  }
}

export function restPort(body, variant, scale, bank, seed) {
  const { center, radius } = bank
  const random = generator(seed + variant * 1337)
  if (!crushedBanks(body, variant, scale, center)) {
    for (const mesh of body.children) {
      const middle = mesh.geometry.boundingBox.getCenter(V())
      const away = middle.clone().sub(center)
      const side = away.x > 0 ? 1 : -1
      const arm = away.length() / radius
      const roll = 0.18 + 0.65 * random()
      mesh.rotation.set((random() - 0.5) * roll, (random() - 0.5) * roll, side * roll * 0.37)
      mesh.position
        .copy(middle)
        .applyQuaternion(mesh.quaternion)
        .negate()
        .add(middle)
        .addScaledVector(away, 0.12 + 0.16 * random())
        .addScaledVector(V().set(side, 0.5 - random(), -side * 0.74), radius * (0.034 + 0.058 * arm))
    }
  }
  return scrapField(body, center, radius, random)
}
