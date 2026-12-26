// Sheets and shed droplets in the surveyed river frame. All springs have
// fixed coordinates and seeds, including in camera changes and LOD swaps.
import * as T from 'three'
import { unitPoint, nearSquared } from './geodesy.js'
import { hillVertex, hillFragment } from './hillshade.js'
import { solarMask } from './skyprint.js'
import { lipStride } from './rockflow.js'

const vertexShader =
  hillVertex +
  `
 #include <common>
 #include <logdepthbuf_pars_vertex>
 attribute vec4 source;
 attribute vec4 axis;
 attribute vec4 surge;
 attribute float bead;
 uniform float clock,gravity,span;
 varying vec4 wet;
 varying vec3 pos,beadNormal;

 float rand(uint x){
   x ^= x>>16u;
   x *= 0x7feb352du;
   x ^= x>>15u;
   x *= 0x846ca68bu;
   x ^= x>>16u;
   return float(x>>8u)*(1./16777216.);
 }

 void main(){
   vec3 p=source.xyz;
   vec2 along=axis.xy;
   vec2 across=vec2(-along.y,along.x);
   uint key=uint(source.w);
   float phase=rand(key);
   float seconds=clock*(1./128.);
   float cycles=floor(196.+135.*rand(key+1u));
   float angle=6.2831853*fract(phase+seconds*cycles);
   float width=surge.w;
   vec2 stream=surge.xy;
   float speed=surge.z;
   float alpha,progress;
   vec3 shell=vec3(0.);
   float distanceToEye=length((modelViewMatrix*vec4(p,1.)).xyz);
   float pixel=distanceToEye/max(1.,span);
   beadNormal=vec3(0.,1.,0.);
   if(bead<.5){
     // Across a single standing bow the crest rises, thins and folds over.
     // The corrugation passes across lanes. No vertex slides along a rock.
     float x=position.x;
     progress=position.y;
     float tick=angle+3.1*x-4.4*progress;
     speed*=.879-.197*x*x+.124*sin(tick)+.055*sin(tick*3.+4.*x);
     p.xz+=across*(x*width*.71);
     stream+=vec2(.162*cos(tick)-.087,.19*sin(tick*2.)+.407*x);
     alpha=.71*(1.-smoothstep(.756,1.,abs(x)))*smoothstep(.06,.31,progress)*(1.-smoothstep(.61,1.,progress));
     wet.y=x;
     wet.w=tick;
   }else{
     uint seed=key+uint(bead)*3123u;
     speed*=.36+.96*rand(seed+1u);
     // Quantise repeat rate only. The ballistic part always runs at 1x.
     float life=2.*speed/gravity;
     float frequency=max(1.,floor((93.+34.*rand(seed+2u))/life));
     float age=fract(seconds*frequency+rand(seed+3u))*128./frequency;
     progress=min(1.,age/life);
     float x=2.*rand(seed+4u)-1.;
     p.xz+=across*(x*width*.451);
     stream+=surge.z*vec2(.55*(rand(seed+5u)-.47),.26*x+.58*(rand(seed+6u)-.5));
     float radius=.0041+.020*pow(rand(seed+7u),1.42);
     float extent=max(radius,pixel*.83);
     vec2 flow=along*stream.x+across*stream.y;
     vec3 motion=vec3(flow.x,speed+dot(flow,axis.zw)-gravity*age,flow.y);
     // A bead stretched by a short shutter along its velocity.
     vec3 tangent=motion*inversesqrt(.0001+dot(motion,motion));
     float streak=.0053*length(motion);
     float stretch=dot(position,tangent);
     shell=extent*position+tangent*stretch*streak;
     beadNormal=mat3(modelMatrix)*(position-tangent*stretch*(streak/(extent+streak)));
     alpha=.83*min(1.,radius*radius/(extent*extent))*smoothstep(.01,.11,progress)*(1.-smoothstep(.84,1.,progress));
     wet.y=2.;
     wet.w=rand(seed+8u);
   }
   // A parabola relative to the *sloping* water. The linear term is the
   // corresponding rate of change of the surface in this tangent frame.
   vec2 delta=along*stream.x+across*stream.y;
   float t=progress*2.*speed/gravity;
   p.y+=dot(p.xz-source.xz,axis.zw)+t*(speed+dot(delta,axis.zw)-.5*gravity*t);
   p.xz+=delta*t;
   p+=shell;
   vec4 mvPosition=modelViewMatrix*vec4(p,1.);
   hillUV=(hillView*mvPosition).xyz;
   pos=(modelMatrix*vec4(p,1.)).xyz-cameraPosition;
   gl_Position=projectionMatrix*mvPosition;
   wet.x=progress;
   wet.z=alpha*smoothstep(1.,5.,distanceToEye)*(1.-smoothstep(.22,.49,pixel))*(1.-smoothstep(850.,1320.,distanceToEye));
   #include <logdepthbuf_vertex>
 }
`

const fragmentShader =
  hillFragment +
  solarMask +
  `
 #include <common>
 #include <logdepthbuf_pars_fragment>
 uniform vec3 daylight,mist;
 uniform vec4 storm;
 uniform float baseLight;
 varying vec4 wet;
 varying vec3 pos,beadNormal;
 void main(){
  #include <logdepthbuf_fragment>
  vec3 normal=normalize(cross(dFdx(pos),dFdy(pos)));
  if(wet.y>1.5)normal=normalize(beadNormal);
  float key=sunOnSlope(1.)*throughCloud()*(1.-.8*storm.y);
  float sheen=pow(max(0.,dot(reflect(normalize(pos),normal),daylight)),12.);
  float heat=smoothstep(-.07,.31,daylight.y);
  vec3 tint=mix(vec3(1.,.61,.34),vec3(1.,.948,.873),heat);
  float diffusion=.47+.53*abs(dot(daylight,normal));
  vec3 color=vec3(.49,.643,.731)*sqrt(baseLight)+
    tint*(.34+.26*diffusion+sheen)*key*smoothstep(-.06,.09,daylight.y);
  float alpha=wet.z;
  if(wet.y<1.5){
    float breakup=sin(19.*wet.y+wet.w*4.)*cos(22.*wet.x+wet.w*3.);
    alpha*=clamp(.82-.85*breakup,0.,1.);
    color*=.789+.211*smoothstep(.14,.53,wet.x);
  }else{
    // One specular side and a softer luminous rim at grazing angles.
    if(!gl_FrontFacing)discard;
    float edge=max(0.,-dot(normal,normalize(pos)));
    float rim=1.-min(1.,edge);
    color*=.66+wet.w*.158+rim*.276;
    color+=tint*key*heat*pow(max(0.,dot(daylight,normal)),5.)*.38;
    alpha*=smoothstep(.0,.44,edge)*(.61+.39*rim);
  }
  gl_FragColor=vec4(mix(color,mist,smoothstep(100.,1600.,length(pos))),alpha);
 }
`

// Shared template for one translucent sheet and a cluster of beads. Use
// true 3D geometry to keep the silhouettes valid even in near-axial views.
export function bowTemplate() {
  const pos = [],
    bead = [],
    indices = []
  const lanes = 10,
    bands = 9
  for (let j = 0; j <= bands; j++)
    for (let i = 0; i <= lanes; i++) {
      const k = bead.length
      pos.push((i * 2) / lanes - 1, j / bands, 0)
      bead.push(0)
      if (i && j) {
        const a = k - lanes - 1
        indices.push(a - 1, k - 1, k, a - 1, k, a)
      }
    }
  const shape = new T.IcosahedronGeometry(1, 0)
  const verts = shape.attributes.position
  const point = new T.Vector3()
  const keys = new Map(),
    balls = [],
    tri = []
  for (let j = 0; j < verts.count; j++) {
    point.fromBufferAttribute(verts, j)
    const key = point.toArray().join(',')
    if (!keys.has(key)) {
      keys.set(key, keys.size)
      balls.push(...point.toArray())
    }
    tri.push(keys.get(key))
  }
  shape.dispose()
  for (let i = 1; i <= 49; i++) {
    const k = bead.length
    pos.push(...balls)
    for (let j = 0; j < keys.size; j++) bead.push(i)
    for (const q of tri) indices.push(k + q)
  }
  return {
    position: new T.Float32BufferAttribute(pos, 3),
    bead: new T.Float32BufferAttribute(bead, 1),
    index: new T.Uint16BufferAttribute(indices, 1),
  }
}

// Partition once in chart metres. The camera can cross a sector or
// switch to an animal far from the pilot without a CPU re-seed or upload.
export function bowWaves(c, image, U, shade, chartMatrix) {
  if (!shade || !image?.lips?.some((a) => a.length)) return null
  const scene = new T.Scene()
  const template = bowTemplate()
  const uniforms = {
    ...shade.uniforms,
    daylight: U.daylight,
    baseLight: U.baseLight,
    mist: U.mist,
    storm: U.storm,
    gravity: { value: c.chart.gravity },
    clock: { value: 0 },
    span: { value: 1 },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  })
  const eye = new T.Vector3()
  const zones = image.lips.map((data, i) => {
    const root = new T.Group(),
      bins = new Map()
    root.matrixAutoUpdate = false
    scene.add(root)
    for (let n = 0; n < data.length; n += lipStride) {
      const key = Math.floor(data[n] / 192) * 1000 + Math.floor(data[n + 2] / 192)
      if (!bins.has(key)) bins.set(key, [])
      bins.get(key).push(...data.subarray(n, n + lipStride))
    }
    for (const bin of bins.values()) {
      const g = new T.InstancedBufferGeometry()
      g.setIndex(template.index)
      g.setAttribute('position', template.position)
      g.setAttribute('bead', template.bead)
      const a = new T.InstancedInterleavedBuffer(new Float32Array(bin), lipStride)
      for (const [i, name] of ['source', 'axis', 'surge'].entries())
        g.setAttribute(name, new T.InterleavedBufferAttribute(a, 4, i * 4))
      g.instanceCount = bin.length / lipStride
      g.boundingSphere = new T.Box3()
        .setFromBufferAttribute(g.attributes.source)
        .getBoundingSphere(new T.Sphere())
      g.boundingSphere.radius += 18
      root.add(new T.Mesh(g, material))
    }
    const district = i < c.chart.sites.length ? i : c.spring.site
    return { root, origin: c.chart.sites[district].at, pad: c.pads[district] }
  })
  function update(at, h, cam, height, t) {
    const pos = unitPoint(at, c.R)
    const focal = height * 0.5 * cam.projectionMatrix.elements[5]
    uniforms.span.value = focal
    uniforms.clock.value = t % 128
    let visible = false
    for (const { root, origin, pad } of zones) {
      root.visible = false
      if (!root.children.length || nearSquared(pad, ...pos) > 8000 ** 2) continue
      chartMatrix(root.matrix, c, at, origin, h)
      root.matrixWorldNeedsUpdate = true
      for (const mesh of root.children) {
        const sphere = mesh.geometry.boundingSphere
        eye.copy(sphere.center).applyMatrix4(root.matrix)
        mesh.visible = eye.distanceTo(cam.position) < sphere.radius + Math.min(1320, 0.49 * focal)
        if (mesh.visible) visible = root.visible = true
      }
    }
    return visible
  }
  return {
    scene,
    update,
    dispose() {
      scene.traverse((m) => m.geometry?.dispose())
      material.dispose()
    },
  }
}
