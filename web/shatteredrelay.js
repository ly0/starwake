import * as T from 'three'
import { quayMetal } from './quaymetal.js'
import { sortieDesign } from './sortieshape.js'

// Use the same triangles, colours and moving rotor as the live 9170 unit.
// Assign a fracture cell to the whole triangle. Assigning per vertex pulls
// long sheets of metal across the gaps as the towers separate.
let casting
function relayGeometry() {
  if (casting) return casting
  const { skin, blades } = sortieDesign(9170)
  const source = [skin, blades]
  const count = source.reduce((n, s) => n + s.points.length / 3, 0)
  const piece = new Float32Array(count * 4)
  casting = new T.BufferGeometry()
  for (const [name, key, size] of [
    ['position', 'points', 3],
    ['paint', 'paint', 3],
    ['finish', 'finish', 4],
  ]) {
    const a = new Float32Array(count * size)
    a.set(skin[key])
    a.set(blades[key], skin[key].length)
    casting.setAttribute(name, new T.BufferAttribute(a, size))
  }
  let offset = 0
  for (const { points: p } of source) {
    for (let i = 0; i < p.length; i += 9) {
      const x = (p[i] + p[i + 3] + p[i + 6]) / 3
      const y = (p[i + 1] + p[i + 4] + p[i + 7]) / 3
      const z = (p[i + 2] + p[i + 5] + p[i + 8]) / 3
      const radius = Math.hypot(x, y)
      const radial = radius > 0.58 ? 0.77 : radius > 0.22 ? 0.4 : 0.095
      const step = (2 * Math.PI) / (radial > 0.6 ? 17 : radial > 0.2 ? 9 : 4)
      const tier = Math.round(z * 3) * 0.31
      const az = Math.round((Math.atan2(y, x) + tier * 0.63) / step) * step - tier * 0.63
      for (let j = 0; j < 3; j++) {
        piece[offset++] = Math.cos(az) * radial
        piece[offset++] = Math.sin(az) * radial
        piece[offset++] = tier
        piece[offset++] = p === blades.points ? 1 : 0
      }
    }
  }
  casting.setAttribute('piece', new T.BufferAttribute(piece, 4))
  casting.computeVertexNormals()
  return casting
}

// Reuse the material hooks of the actual live assembly. Relief, welds and
// cabin lights are evaluated in the original casting coordinates, so the
// metal does not become flat or swim across a rotating fragment.
const common = `varying vec3 current;
  varying float attenuation,gridPower;
`
const cut = `
  uniform float age,seed,spindle;
  attribute vec4 piece;
  vec3 rotatePiece(vec3 p,vec3 axis,float a){
    float c=cos(a),s=sin(a);
    return p*c+cross(axis,p)*s+axis*dot(axis,p)*(1.-c);
  }
  vec3 tumble(vec3 v, inout vec3 face){
    vec3 z=vec3(0.,0.,1.);
    vec3 hub=piece.xyz;
    float n=fract(sin(dot(hub,vec3(17.1,41.21,27.4))+seed)*375.32);
    float phase=spindle*piece.w;
    float time=max(0.,age-.018-n*.083);
    float progress=smoothstep(0.,.59,time);
    vec3 outward=normalize(hub+z*(n-.5)*.23);
    vec3 axis=normalize(cross(outward,z)+vec3(0.,0.,n-.5));
    float spin=time*(3.+n*9.);
    vec3 local=rotatePiece(v-hub,axis,spin);
    vec3 flight=hub+outward*(.53+1.8*n)*(time+progress)+z*time*(n-.48);
    float pulse=smoothstep(-.03,.057,age)*(1.-smoothstep(.09,.32,age));
    float glow=.17+max(0.,-dot(face,outward))*.98;
    gridPower=mix(1.,.03,smoothstep(-.01,.061,age+n*.022));
    current=vec3(.089,.41,.89)*pulse*glow*glow;
    attenuation=1.-smoothstep(.18+.12*n,.39+.15*n,time);
    face=rotatePiece(rotatePiece(face,axis,spin),z,phase);
    return rotatePiece(local+flight,z,phase);
  }`
export const relayEnvelope = 1.32
export function shatteredRelay({ age, seed, spindle }) {
  const base = quayMetal()
  const material = base.clone()
  material.transparent = true
  material.customProgramCacheKey = () => base.customProgramCacheKey() + '-severed'
  material.onBeforeCompile = (shader, ...args) => {
    base.onBeforeCompile(shader, ...args)
    Object.assign(shader.uniforms, { age, seed, spindle })
    shader.vertexShader =
      common +
      cut +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
        #include <beginnormal_vertex>
        vec3 ruptured=tumble(position,objectNormal);
      `,
        )
        .replace('#include <begin_vertex>', 'vec3 transformed=ruptured;')
    shader.fragmentShader =
      common +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        if(attenuation<.01)discard;
        outgoingLight+=(gridPower-1.)*totalEmissiveRadiance+current;
        diffuseColor.a*=attenuation;
        #include <opaque_fragment>
      `,
      )
  }
  const mesh = new T.Mesh(relayGeometry(), material)
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  mesh.name = 'Severed relay'
  mesh.rotation.x = -Math.PI / 2
  mesh.scale.setScalar(1 / relayEnvelope)
  mesh.visible = false
  return mesh
}
