import * as T from 'three'

// The picket is a free-flying structure with its own collar, heat
// radiators and trainable launch head. Bake each rigid part once.
let tooling
function cast() {
  const box = new T.BoxGeometry(), drum = new T.CylinderGeometry(.5,.5,1,12)
  const bevel = new T.CylinderGeometry(.38,.5,1,12), oct = new T.CylinderGeometry(.5,.5,1,8)
  const lamp = new T.SphereGeometry(.5,8,6)
  const ink=0x253038, steel=0x667583, pale=0xc1c9c7, scale=0x40505a, brass=0xd38343, orange=0xf29943
  const metal = new T.MeshStandardMaterial({vertexColors:true,metalness:.49,roughness:.45})
  const lit = new T.MeshBasicMaterial({vertexColors:true})
  const loose = new T.Vector3(), rotate = new T.Euler(), transform = new T.Matrix4()
  const quat = new T.Quaternion(), norm = new T.Matrix3(), dim = new T.Vector3(), rgb = new T.Color()
  function batch(draw) {
    const points=[], normals=[], colors=[], index=[]
    function put(shape, tint, x,y,z, w,h,l, pitch=0,yaw=0,roll=0) {
      const first=points.length/3
      quat.setFromEuler(rotate.set(pitch,yaw,roll,'YXZ'))
      transform.compose(loose.set(x,y,z),quat,dim.set(w,h,l))
      norm.getNormalMatrix(transform)
      rgb.setHex(tint)
      const a = shape.attributes
      for(let i=0;i<a.position.count;i++){
        loose.fromBufferAttribute(a.position,i).applyMatrix4(transform).toArray(points,points.length)
        loose.fromBufferAttribute(a.normal,i).applyNormalMatrix(norm).toArray(normals,normals.length)
        rgb.toArray(colors,colors.length)
      }
      for(const j of shape.index.array) index.push(first+j)
    }
    draw(put)
    const g=new T.BufferGeometry()
    g.setIndex(index)
    for(const [key,buf] of [['position',points],['normal',normals],['color',colors]])
      g.setAttribute(key,new T.Float32BufferAttribute(buf,3))
    g.computeBoundingSphere()
    return g
  }
  const axis=Math.PI/2
  function main(p, distant=false){
    p(oct,scale,0,-.017,0,.61,.42,.61)
    p(bevel,pale,0,-.34,0,.516,.27,.516,Math.PI)
    p(drum,ink,0,-.515,0,.32,.12,.32)
    p(drum,steel,0,.20,0,.54,.08,.54)
    p(drum,brass,0,-.194,0,.632,.045,.632)
    for(const sign of [-1,1]) {
      p(box,steel,.53*sign,-.11,0,.65,.106,.11)
      p(box,ink,.65*sign,-.105,0,.397,.076,.777)
      p(box,steel,0,-.072,.283*sign,.28,.225,.202)
      p(box,pale,0,-.08,.38*sign,.204,.157,.071)
      if(distant) continue
      for(const side of [-1,1]) {
        for(let i=0;i<7;i++){
          const z=side*(.063+.049*i)
          p(box,i===0?brass:0x476078,.652*sign,-.106,z,.377,.087,.043)
          p(box,0x1c3549,.652*sign,-.106,z,.35,.09,.032)
        }
        for(const off of [-1,1]) p(box,steel,(.649+.194*off)*sign,-.104,side*.2,.014,.087,.385)
        p(box,ink,.35*sign,-.104,side*.182,.172,.075,.083,0,-side*sign*.48)
        p(box,brass,.221*sign,-.362,.073*side,.032,.194,.036,0,0,-sign*.17)
        p(box,pale,.22*sign,.016,.22*side,.164,.28,.082,0,side*sign*.785)
        p(box,steel,.244*sign,.003,.244*side,.122,.218,.066,0,side*sign*.785)
        p(box,brass,.252*sign,.046,.252*side,.119,.044,.063,0,side*sign*.785)
      }
      p(box,pale,.654*sign,-.095,0,.451,.123,.062)
      p(box,orange,.582*sign,-.094,0,.043,.126,.067)
      p(drum,ink,.399*sign,-.10,0,.19,.081,.19,0,0,axis)
      p(box,scale,0,-.06,.419*sign,.161,.079,.012)
      p(box,ink,.316*sign,.004,0,.085,.19,.262)
      for(let i=0;i<4;i++) p(box,pale,.354*sign,.061-i*.042,0,.023,.018,.208)
      p(drum,steel,.09*sign,-.613,0,.043,.138,.043)
      p(drum,pale,.09*sign,-.718,0,.011,.092,.011)
    }
    if(distant) return
    p(drum,ink,0,.154,0,.632,.037,.632)
    p(drum,brass,0,.25,0,.484,.019,.484)
    p(drum,ink,0,.285,0,.416,.068,.416)
    p(drum,steel,0,-.228,0,.564,.029,.564)
    p(drum,ink,0,-.442,0,.48,.025,.48)
    p(drum,brass,0,-.55,0,.341,.023,.341)
    p(drum,ink,0,-.689,0,.036,.25,.036)
    p(drum,pale,0,-.831,0,.012,.145,.012)
  }
  function head(p){
    p(drum,pale,0,.329,0,.36,.105,.36)
    p(box,ink,0,.382,0,.566,.135,.216)
    p(box,steel,0,.417,-.019,.218,.156,.245)
    p(box,brass,0,.476,-.035,.146,.091,.152)
    p(drum,scale,0,.55,-.03,.055,.087,.055)
    p(box,ink,0,.62,-.037,.259,.104,.036,-.25)
    for(const side of [-1,1]){
      const x=side*.299
      p(box,scale,x,.466,0,.294,.252,.452,-.24)
      p(box,pale,x,.485,-.021,.307,.236,.383,-.24)
      p(box,brass,x,.452,-.127,.312,.24,.039,-.24)
      p(box,ink,x,.516,.191,.275,.223,.054,-.24)
      p(box,steel,x,.419,-.2,.27,.214,.061,-.24)
      for(let i=-1;i<=1;i++) for(const j of [-1,1]){
        p(drum,steel,x+i*.084,.519+.045*j,.221-.011*j,.08,.049,.08,axis-.24)
        p(drum,0x0d1821,x+i*.084,.525+.045*j,.244-.011*j,.064,.016,.064,axis-.24)
        p(drum,brass,x+i*.084,.527+.045*j,.252-.011*j,.037,.012,.037,axis-.24)
      }
      p(drum,ink,side*.46,.455,0,.132,.063,.132,0,0,axis)
      p(drum,brass,side*.493,.455,0,.084,.02,.084,0,0,axis)
    }
  }
  const hull=batch(main), rack=batch(head), low=batch(p=>{
    main(p,true)
    p(box,pale,0,.406,0,.781,.244,.399)
  })
  const glass=batch(p=>{
    for(const side of [-1,1]){
      for(const i of [-1,0,1]) p(box,0x8eeaff,i*.043,-.052,.426*side,.031,.018,.009)
      p(lamp,0x7fd6ff,side*.892,-.09,0,.029,.029,.029)
    }
    p(lamp,0xff883b,0,-.91,0,.019,.021,.019)
  })
  const strip=batch(p=>{
    p(box,0xffffff,0,.628,-.037,.236,.022,.045,-.25)
    for(const side of [-1,1]) p(box,0xffffff,.452*side,.542,-.022,.016,.022,.198,-.24)
  })
  for(const g of [box,drum,bevel,oct,lamp]) g.dispose()
  const colors = Object.fromEntries(Object.entries({armed:0xff6929,standby:0x5affdb,building:0xffc763,offline:0x424d59})
    .map(([k,color])=>[k,new T.MeshBasicMaterial({color})]))
  return {hull,rack,glass,strip,low,lit,metal,colors}
}

export function picketModel(e,scale) {
  const t=tooling ||= cast()
  const root=new T.Group(), lod=new T.LOD()
  const hull=new T.Mesh(t.hull,t.metal), rack=new T.Mesh(t.rack,t.metal)
  const lamp=new T.Mesh(t.strip,t.colors.standby)
  rack.add(lamp)
  hull.add(rack,new T.Mesh(t.glass,t.lit))
  lod.addLevel(hull,0)
  lod.addLevel(new T.Mesh(t.low,t.metal),scale*70,.07)
  root.add(lod)
  root.rotation.z=-.18
  root.rotation.x=.16
  let active=false
  root.userData.cast=e.variant
  root.userData.read=(a,reduced)=>{
    active=!reduced && a.machinery==='armed'
    lamp.material=t.colors[a.machinery]||t.colors.offline
    rack.visible=a.machinery!=='building'
  }
  root.userData.animate=(time)=>{
    if(active && hull.visible) rack.rotation.y=time*.32
  }
  root.userData.read(e,false)
  return root
}
