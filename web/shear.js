import * as T from 'three'

// The proxy is split at paint and normal seams. Weld only for edge
// discovery, leaving the outer normals and colours of each triangle intact.
// A pair of exposed edges gets two new walls, each anchored to the rib
// of its own fragment. Adjacent faces on the same piece remain uncut.
function boundaries(position, indices, pieces) {
  const key = new Map(),
    shared = new Map(),
    out = []
  const n = indices.length
  const ids = new Uint32Array(position.count)
  for (let i = 0; i < position.count; i++) {
    // The flight mesh uses signed 16-bit positions quantised in steps of 1/5700.
    const x = Math.round(position.getX(i) * 5700)
    const y = Math.round(position.getY(i) * 5700)
    const z = Math.round(position.getZ(i) * 5700)
    const point = x * 4294967296 + y * 65536 + z
    let id = key.get(point)
    if (id === undefined) {
      id = key.size
      key.set(point, id)
    }
    ids[i] = id
  }
  for (let i = 0; i < n; i++) {
    const j = i % 3 === 2 ? i - 2 : i + 1
    const a = ids[indices[i]],
      b = ids[indices[j]]
    if (a === b) continue
    const edge = Math.min(a, b) * n + Math.max(a, b)
    const other = shared.get(edge)
    if (other === undefined) shared.set(edge, i)
    else {
      shared.delete(edge)
      if (pieces[Math.floor(other / 3)] !== pieces[Math.floor(i / 3)]) out.push(i, other)
    }
  }
  return out
}

// Assign each exterior face to one of three keel sections or to a
// detached outboard assembly. The result owns its buffers and does not
// retain a reference into the hull cache when its contact is retired.
export function partingHull(mesh, seq) {
  if (!mesh) return
  const { index, attributes } = mesh.geometry
  const { position, normal, color } = attributes
  if (!normal || !color || !index || index.count > 96000) return
  const n = index.count
  const scale = mesh.scale * 0.1
  const slope = Math.cos(seq * 2.17) * 0.31
  const cut = Math.sin(seq * 1.74) * 0.037
  const pieces = new Uint8Array(n / 3)
  const centres = new Float32Array(31 * 4)
  for (let i = 0; i < n; i += 3) {
    let x = 0,
      y = 0,
      z = 0
    for (let k = i; k < i + 3; k++) {
      const p = index.array[k]
      x += position.getX(p)
      y += position.getY(p)
      z += position.getZ(p)
    }
    x *= scale / 3
    y *= scale / 3
    z *= scale / 3
    const rib = x + y * slope + 0.19 * z + cut
    let id = rib < -0.16 ? 0 : rib < 0.16 ? 1 : 2
    if (y * y + z * z > 0.0075 + Math.abs(rib) * 0.005) {
      const station = Math.min(6, Math.max(0, Math.floor(3.5 + rib * 6.8)))
      const arm = Math.abs(z) > Math.abs(y) ? (z < 0 ? 0 : 1) : y < 0 ? 2 : 3
      id = 3 + station * 4 + arm
    }
    pieces[i / 3] = id
    centres[4 * id] += x
    centres[4 * id + 1] += y
    centres[4 * id + 2] += z
    centres[4 * id + 3]++
  }
  for (let k = 0; k < centres.length; k += 4) {
    const mass = centres[k + 3]
    if (!mass) continue
    for (let j = 0; j < 3; j++) centres[k + j] /= mass
    if (mass < 6) for (let j = 0; j < 3; j++) centres[k + j] *= 0.92
    centres[k + 3] = k / 4
  }
  const edges = boundaries(position, index.array, pieces)
  const count = n + 3 * edges.length
  const xyz = new Float32Array(count * 3)
  const normalData = new Int8Array(count * 3)
  const rgb = new Uint8Array(count * 3)
  const section = new Float32Array(count * 4)
  const wall = new Uint8Array(count)
  function writePiece(i, k) {
    section[i * 4] = centres[k]
    section[i * 4 + 1] = centres[k + 1]
    section[i * 4 + 2] = centres[k + 2]
    section[i * 4 + 3] = centres[k + 3]
  }
  for (let i = 0; i < n; i++) {
    const k = index.array[i],
      p = 3 * i
    xyz[p] = position.getX(k) * scale
    xyz[p + 1] = position.getY(k) * scale
    xyz[p + 2] = position.getZ(k) * scale
    for (let c = 0; c < 3; c++) {
      normalData[p + c] = normal.array[k * 3 + c]
      rgb[p + c] = Math.round(255 * Math.sqrt(color.array[3 * k + c]))
    }
    writePiece(i, 4 * pieces[Math.floor(i / 3)])
  }
  const a = new T.Vector3(),
    b = new T.Vector3(),
    rib = new T.Vector3()
  let i = n
  for (const edge of edges) {
    const k = 4 * pieces[Math.floor(edge / 3)]
    rib.fromArray(centres, k)
    a.fromArray(xyz, 3 * edge)
    b.fromArray(xyz, 3 * (edge % 3 === 2 ? edge - 2 : edge + 1))
    b.toArray(xyz, 3 * i)
    a.toArray(xyz, 3 * i + 3)
    rib.toArray(xyz, 3 * i + 6)
    a.sub(rib).cross(b.sub(rib)).normalize().multiplyScalar(-127)
    for (let j = 0; j < 3; j++, i++) {
      writePiece(i, k)
      a.toArray(normalData, 3 * i)
      wall[i] = j === 2 ? 1 : 255
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(xyz, 3))
  g.setAttribute('normal', new T.BufferAttribute(normalData, 3, true))
  g.setAttribute('tint', new T.BufferAttribute(rgb, 3, true))
  g.setAttribute('section', new T.BufferAttribute(section, 4))
  g.setAttribute('wall', new T.BufferAttribute(wall, 1, true))
  return g
}

const vertexShader = `
  attribute vec4 section;
  attribute float wall;
  attribute vec3 tint;
  uniform vec3 momentum,breach;
  uniform float seed,age;
  varying float depth;
  varying vec3 p,face,rgb;
  varying vec3 heat;
  vec3 rotatePart(vec3 v,vec3 axis,float c,float s) {
    return v*c+cross(axis,v)*s+axis*dot(axis,v)*(1.-c);
  }
  void main(){
    float id=section.w;
    vec3 centre=section.xyz;
    float k=seed+id*19.34;
    vec3 noise=sin(vec3(1.76,.75,2.26)*k+vec3(.89,.16,-.78));
    vec3 spin=normalize(noise+vec3(.21,.09,.04));
    float outboard=step(2.5,id);
    float wave=abs(centre.x-.08*breach.x)*.34+.025*noise.x;
    // Continue tumbling after the light goes out. The largest sections
    // turn slowly enough to keep their silhouette in the wide shot.
    float coast=max(0.,age-1.);
    float driftTime=min(1.,age)+.17*(1.-exp(-5.*coast))+.07*coast;
    float t=max(0.,driftTime-wave);
    float angle=t*(1.43+noise.z*.75+outboard*2.7);
    float c=cos(angle),s=sin(angle);
    vec3 dir=centre*vec3(.93,2.,2.)+noise*(.081+.135*outboard)-breach*.07;
    vec3 drift=momentum*max(0.,age)+dir*(t+.23*t*t);
    vec3 pt=centre+drift+rotatePart(position-centre,spin,c,s);
    p=position;
    depth=wall;
    face=normalMatrix*rotatePart(normal,spin,c,s);
    rgb=tint*tint;
    heat=vec3(t,outboard,abs(p.x-centre.x));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
  }
`
const fragmentShader = `
  uniform highp sampler3D grains;
  uniform float age,power,broken;
  varying float depth;
  varying vec3 p,face,rgb,heat;
  void main(){
    if(depth>0. && heat.x<=0.)discard;
    vec3 n=face*inversesqrt(max(.00001,dot(face,face)))*(gl_FrontFacing?1.:-1.);
    float side=max(0.,dot(n,vec3(.37,.67,.62)));
    float flare=1.-smoothstep(.0,.49,heat.x);
    float scar=texture(grains,p*1.26).r*.72+texture(grains,p*6.4).r*.28;
    float rim=1.-min(1.,abs(n.z));
    float cut=heat.z/(.167-.087*heat.y);
    float crack=smoothstep(.84,1.16,cut+.57*(scar-.5));
    float interior=gl_FrontFacing?.0:.43;
    float rimWall=smoothstep(.71,1.,depth+.27*(scar-.5));
    float molten=smoothstep(.56,.86,scar+.12*crack-.36*heat.x+interior*.23+rimWall*.31);
    float hot=.032*rim+crack*.16+interior*.22+molten*2.38+rimWall*.54;
    hot*=smoothstep(-.009,.039,heat.x)*(.36+.64*flare);
    vec3 fire=mix(vec3(1.,.071,.003),vec3(1.85,.59,.048),molten*flare);
    vec3 base=rgb*(.19+side*.83)+vec3(.07,.127,.195)*rim*.26;
    vec3 tile=abs(fract(p*vec3(55.,67.,48.))-.5);
    float seam=max(max(tile.x,tile.y),tile.z);
    float dust=texture(grains,p*13.).r;
    float panel=1.-.56*smoothstep(.44,.5,seam)*(1.-smoothstep(.002,.006,fwidth(p.x)));
    if(depth>0.){
      // Preserve alternating dark baffles and bright bands at the cut.
      float band=.5+.5*sin((depth+.14*scar)*92.);
      float line=smoothstep(.53,.82,band)*(1.-smoothstep(.002,.021,fwidth(depth)));
      base=vec3(.06,.084,.112)*(.4+side)*(.57+.8*line);
      hot*=.55+line*.63;
    }
    float cool=smoothstep(.24,1.64,age);
    base*=panel*(.22+dust*.89)*(1.-smoothstep(.0,.69,age)*.59);
    hot*=.56+.78*dust;
    hot*=mix(1.,.012+.024*crack+.74*rimWall*smoothstep(.47,.72,dust),cool);
    vec3 light=vec3(.89,.24,.064)*flare*(.32+side)*max(.0,.25-age);
    vec3 col=base+light+fire*hot;
    float fade=1.-smoothstep(.55+.22*scar,1.,age);
    if(broken>1.5) {
      fade=1.-smoothstep(2.52+.88*scar,4.2,age);
      col*=1.-.61*smoothstep(1.,3.8,age);
    }
    gl_FragColor=vec4(col,fade*power);
  }
`

// Pool slots move between casualties as they leave the frustum. Geometry
// follows its destruction receipt, never a reusable actor id or pool slot.
export function shedPlates(root, uniforms) {
  const shell = new T.Mesh(
    undefined,
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      side: T.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      depthWrite: true,
      toneMapped: false,
    }),
  )
  const empty = shell.geometry
  shell.name = 'Parted hull'
  shell.frustumCulled = false
  shell.renderOrder = 5
  shell.raycast = () => {}
  root.add(shell)
  return (geometry) => {
    shell.visible = !!geometry
    shell.geometry = geometry || empty
  }
}
