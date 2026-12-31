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
  g.userData.fracture = { centres, slope, cut }
  return g
}

const vertexShader = `
  #ifdef ARMOUR
    attribute vec3 color;
    uniform vec4 pieces[31];
    uniform vec3 cutPlane;
    varying float compartment;
    // Match partingHull in the coordinate system of the installed model.
    // Fine meshes are indexed and shared, so never split or rewrite them.
    vec4 pickSection(vec3 pt){
      float rib=pt.x+pt.y*cutPlane.x+.19*pt.z+cutPlane.y;
      int keel=rib<-.16 ? 0 : rib<.16 ? 1 : 2;
      if(dot(pt.yz,pt.yz)>.0075+abs(rib)*.005){
        int station=int(clamp(floor(3.5+rib*6.8),0.,6.));
        int arm=abs(pt.z)>abs(pt.y) ? (pt.z<0. ? 0 : 1) : pt.y<0. ? 2 : 3;
        vec4 branch=pieces[3+station*4+arm];
        if(branch.w>=3.) return branch;
      }
      return pieces[keel];
    }
  #else
    attribute vec4 section;
    attribute float wall;
    attribute vec3 tint;
    uniform float lining;
  #endif

  uniform vec3 momentum,breach;
  uniform float seed,age;
  varying float depth;
  varying vec3 p,face,rgb;
  varying vec3 heat;
  varying vec3 fragment,look;
  vec3 rotatePart(vec3 v,vec3 axis,float c,float s) {
    return v*c+cross(axis,v)*s+axis*dot(axis,v)*(1.-c);
  }
  void main(){
    #ifdef ARMOUR
      vec3 local=position*cutPlane.z;
      vec4 section=pickSection(local);
      compartment=section.w;
      rgb=color;
      depth=0.;
    #else
      vec3 local=position*(1.-lining*.034);
      rgb=tint*tint;
      depth=wall;
    #endif
    float id=section.w;
    vec3 centre=section.xyz;
    float k=seed+id*19.34;
    vec3 noise=sin(vec3(1.76,.75,2.26)*k+vec3(.89,.16,-.78));
    vec3 spin=normalize(noise+vec3(.21,.09,.04));
    float outboard=step(2.5,id);
    float wave=abs(centre.x-.08*breach.x)*.34+.025*noise.x;
    // Continue tumbling after the light goes out. The largest sections
    // turn slowly enough to keep their silhouette in the wide shot.
    // Accelerate only while the frame tears. Once clear of the ship,
    // angular speed and drift stay constant even after the light fades.
    float free=max(0.,age-max(0.,wave));
    float push=.056-.037*outboard;
    float t=free<push?.5*free*free/push:free-.5*push;
    float angle=t*(1.43+noise.z*.75+outboard*2.7);
    float c=cos(angle),s=sin(angle);
    vec3 dir=centre*vec3(.93,2.,2.)+noise*(.081+.135*outboard)-breach*.07;
    vec3 drift=momentum*max(0.,age)+dir*t;
    vec3 pt=centre+drift+rotatePart(local-centre,spin,c,s);
    p=local;
    face=rotatePart(normal,spin,c,s);
    fragment=pt-momentum*max(0.,age);
    vec3 axis=modelViewMatrix[0].xyz;
    look=-(modelViewMatrix[3].xyz*mat3(modelViewMatrix))/dot(axis,axis)-momentum*max(0.,age);
    heat=vec3(t,outboard,abs(p.x-centre.x));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
  }
`
const fragmentShader = `
  #ifdef ARMOUR
    varying float compartment;
  #endif
  uniform highp sampler3D grains;
  uniform float age,power,broken;
  uniform vec3 insolation;
  varying float depth;
  varying vec3 p,face,rgb,heat;
  varying vec3 fragment,look;
  vec3 bounce(vec3 light,vec3 pt,vec3 n,float t){
    vec3 d=light-pt;
    float reach=dot(d,d);
    // Integrate a finite light source. A grazing plate can see a
    // portion of a burning compartment even past the point terminator.
    float pulse=(1.-exp(-t*82.))*exp(-t*6.32);
    float response=dot(n,d)*inversesqrt(max(.0001,reach));
    float shine=.035+.78*max(0.,response+.26);
    vec3 halfRay=d+sqrt(reach)*normalize(look-pt);
    float mirror=dot(n,halfRay)*inversesqrt(max(.00001,dot(halfRay,halfRay)));
    float glint=pow(max(.0,mirror),mix(4.,28.,min(1.,reach*3.)));
    vec3 glow=vec3(1.,.215,.039)*shine+vec3(2.62,1.02,.296)*glint*shine;
    return glow*pulse/(1.+18.*reach);
  }
  void main(){
    #ifdef ARMOUR
      // Drop triangles that straddle a cut instead of stretching them
      // between two pieces. The closed inner shell covers the torn edge.
      if(fwidth(compartment)>.00005) discard;
    #endif
    #ifdef LAMPS
      float row=floor(p.x*92.+p.z*43.+p.y*23.);
      float delay=fract(sin(row*7.441+compartment)*64.715);
      float outage=(heat.x-.027-.22*delay-.048*heat.y);
      if(outage>.07) discard;
      float arc=sin(age*48.+delay*11.);
      float flux=(1.-smoothstep(-.02,.07,outage))*(1.-step(0.,outage)*step(.13,arc)*.93);
      gl_FragColor=vec4(rgb*1.62,power*flux);
      return;
    #endif

    if(depth>0. && heat.x<=0.)discard;
    vec3 n=face*inversesqrt(max(.00001,dot(face,face)))*(gl_FrontFacing?1.:-1.);
    vec3 observer=normalize(look-fragment);
    float side=max(0.,dot(n,insolation));
    vec3 H=insolation+observer;
    float glint=pow(max(0.,dot(n,H)*inversesqrt(max(.00001,dot(H,H)))),39.);
    float flare=1.-smoothstep(.0,.53,heat.x);
    float scar=texture(grains,p*1.26).r*.57+texture(grains,p*6.4).r*.43;
    float rim=1.-min(1.,abs(dot(observer,n)));
    float cut=heat.z/(.167-.087*heat.y);
    float crack=smoothstep(.87,1.07,cut+.34*(scar-.5));
    float dust=texture(grains,p*13.).r;
    float slag=texture(grains,p*4.77+age*.031).r;
    float molten=smoothstep(.779,.943,scar+.134*crack-.27*heat.x+.148*slag);
    float hot=.002*rim+crack*.024+molten*1.47;
    vec3 fire=mix(vec3(1.,.062,.004),vec3(1.95,.63,.058),molten*flare);
    vec3 sky=vec3(.12,.246,.446)*(.26+.55*max(n.y,0.));
    vec3 pigment=rgb*(.67+.39*dust);
    vec3 base=pigment*(sky+side*vec3(.89,.625,.416))+vec3(.092,.195,.33)*rim*rim*.25;
    base+=vec3(.8,.662,.492)*glint*(.41+.45*dust);
    // The cut has alternating deck plates, dark trunks, hot edges and
    // exposed service openings. At distance collapse to the larger ribs.
    float fine=1.-smoothstep(.002,.008,fwidth(p.x));
    vec3 tile=abs(fract(p*vec3(41.,67.,47.))-.5);
    float seam=max(max(tile.x,tile.y),tile.z);
    float panel=1.-.62*smoothstep(.44,.49,seam)*fine;
    float line=0.;
    if(depth>0.){
      vec3 grid=fract(vec3(depth*22.+scar*.74,p.y*63.,(p.z-p.x*.42)*68.));
      float detail=1.-smoothstep(.023,.096,fwidth(depth));
      float rail=smoothstep(.79,.925,grid.x);
      float opening=step(.42,grid.x)*step(.49,grid.z);
      line=mix(.123,rail,detail);
      float port=detail*opening*step(.34,grid.y)*step(.49,dust);
      float rimWall=smoothstep(.90,1.,depth+.036*(scar-.5));
      float stem=smoothstep(.48,.71,slag+.34*rimWall-.21*heat.x);
      hot=(.019+1.33*line*stem+.51*rimWall*stem+.57*port*slag+.138*stem)*(.22+1.29*dust);
      fire=mix(vec3(.864,.027,.001),vec3(1.98,.526,.086),line*flare+port*.3);
      base=vec3(.036,.054,.084)*(.19+.7*side)*(.14+.96*line);
    }
    float cool=smoothstep(.21,1.19,age);
    base*=panel*(.63+dust*.55)*(1.-smoothstep(.0,.71,age)*.55);
    hot*=smoothstep(.0,.036,heat.x)*(.64+.38*flare);
    hot*=mix(1.,.013+.023*crack+.67*line*step(.49,slag),cool);
    vec3 lit=bounce(vec3(0.),fragment,n,max(.0,age))*1.74;
    lit+=bounce(vec3(.36,.0,.0),fragment,n,max(.0,age-.16))*1.94;
    lit+=bounce(vec3(-.36,.0,.0),fragment,n,max(.0,age-.31))*1.69;
    vec3 col=base+lit*(.45+rim*.93+dust*.76)*panel+fire*hot;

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
  uniforms.pieces = { value: new Float32Array(31 * 4) }
  uniforms.cutPlane = { value: new T.Vector3() }
  uniforms.lining = { value: 0 }
  const empty = new T.BufferGeometry()
  function make(name, defines) {
    const mesh = new T.Mesh(
      empty,
      new T.ShaderMaterial({
        defines,
        vertexShader,
        fragmentShader,
        uniforms,
        side: T.DoubleSide,
        forceSinglePass: true,
        transparent: true,
        depthWrite: !defines.LAMPS,
        toneMapped: false,
      }),
    )
    mesh.name = name
    mesh.frustumCulled = false
    mesh.renderOrder = defines.LAMPS ? 5.2 : 5
    mesh.raycast = () => {}
    mesh.visible = false
    root.add(mesh)
    return mesh
  }
  const lining = make('Parted hull', {})
  const skin = make('Parted armour', { ARMOUR: 1 })
  const lights = make('Parted lights', { ARMOUR: 1, LAMPS: 1 })
  function use(mesh, geometry) {
    mesh.visible = !!geometry
    mesh.geometry = geometry || empty
  }
  return (geometry, detail, age) => {
    use(lining, geometry)
    use(skin, detail?.hull)
    use(lights, detail?.lights && age < 0.7 ? detail.lights : null)
    uniforms.lining.value = detail ? 1 : 0
    if (detail) {
      const { slope, cut, centres } = geometry.userData.fracture
      uniforms.pieces.value.set(centres)
      uniforms.cutPlane.value.set(slope, cut, detail.scale)
    }
  }
}
