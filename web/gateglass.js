import * as T from 'three'
import { syncPlating, platingPosition } from './hullpass.js'

// The local observer alone sees this shell. It borrows rigid geometry, never
// the paints or material callbacks shared with other hulls. No copied canvas,
// frame history or texture read-back. The view contains the current sky,
// gate and traffic at their actual positions behind the absent ship.
const vertex = `
  #include <morphtarget_pars_vertex>
  varying vec3 surface, viewPoint, normalEye;
  varying float bright;
  uniform mat4 toKeel;
  void main(){
    ${platingPosition}
    vec4 world=modelMatrix*vec4(transformed,1.);
    surface=(toKeel*world).xyz*.1;
    vec4 eye=viewMatrix*world;
    viewPoint=eye.xyz;
    normalEye=normalize(normalMatrix*normal);
    bright=dot(color.rgb,vec3(.22,.68,.10));
    gl_Position=projectionMatrix*eye;
  }`

const fragment = `
  uniform sampler2D behind;
  uniform highp sampler2D actualDepth;
  uniform bool light;
  uniform vec2 pixel;
  uniform float widthPx, time, age, lift;
  varying vec3 surface, viewPoint, normalEye;
  varying float bright;

  // Quasi-periodic wavefronts in rigid local coordinates. When the pilot
  // orders thrust the front runs from the bow to the aftermost thruster.
  float wave(vec3 p){
    return sin(p.x*12.+p.y*3.6+time*1.54)
        +.48*sin(p.z*28.+p.y*11.-time*.89)
        +.28*cos(dot(p,vec3(57.,-41.,19.))+time*1.8);
  }
  float line(float v,float k){
    float fuzz=max(.00025,fwidth(v));
    return (1.-smoothstep(k,k+fuzz,abs(v)))*min(1.,k*2./fuzz);
  }
  vec3 sampleLight(vec2 uv){
    vec3 c=textureLod(behind,clamp(uv,.001,.999),0.).rgb;
    return pow(max(c*(.99+.29*c),vec3(.0001)),vec3(.488));
  }
  void main(){
    vec2 uv=gl_FragCoord.xy*pixel;
    // On the full optics path the resolved world depth is separate from
    // the final colour surface. On the compact path use native depth.
    if(!light && texture2D(actualDepth,uv).r<gl_FragCoord.z-.000001)discard;
    vec3 p=surface;
    vec3 n=normalize(normalEye);
    vec3 v=normalize(-viewPoint);
    float facing=clamp(abs(dot(v,n)),0.,1.);
    float rim=pow(1.-facing,2.3);
    float w=wave(p);
    float q=p.x+.065*w+.023*sin(p.y*63.-time*2.)+.02*cos(dot(p,vec3(87.,9.,51.)));
    float front=.77-1.54*lift-q;
    float edgeWidth=max(.004,fwidth(q)*1.1);
    float amount=smoothstep(-.029-edgeWidth,.029+edgeWidth,front);
    float clearBand=exp(-abs(front)*55.);
    float ridge=exp(-abs(sin(q*3.8+time*1.11-.9)) * 8.);
    float wake=exp(-abs(age*1.47-.64-p.x+.032*w)*31.)*max(0.,1.-age);
    float plate=smoothstep(.03,.67,bright);
    float fine=line(fract(21.*p.x+1.8*p.z)-.5,.012)*.21;
    float flare=line(fract(6.*p.x-.94*p.z-.075*time)-.5,.012);
    float f=sin(dot(n,v)*8.+p.x*3.+.4*w+time*.44)*.5+.5;
    vec3 tint=mix(vec3(.225,.44,1.),vec3(.16,1.,.95),f);
    float gleam=pow(max(0.,dot(reflect(-v,n),normalize(vec3(.35,.80,.44)))),22.);
    vec2 shift=(n.xy*(.45+.4*rim)+vec2(.075*w,.042*sin(14.*p.z+time)))*pixel*widthPx;
    vec3 env=vec3(.115,.16,.215);
    if(!light){
      vec2 st=uv+shift;
      env=vec3(sampleLight(st-.155*shift).r,sampleLight(st).g,sampleLight(st+.155*shift).b);
    }
    // Restrict highlights to the plate edges, with a faint interference
    // pattern on the flat faces. Most of the light passes straight through.
    float arc=pow(1.-facing,5.);
    float lightGain=.014+.039*plate+.021*max(0.,n.y)+.014*bright;
    vec3 beam=tint*(.026+.23*arc+.045*rim+fine*.4+.075*flare+.065*ridge+.04*gleam);
    vec3 sheen=env*(.992-.21*rim-.05*plate)+lightGain*tint;
    vec3 colour=sheen+beam+(.33*gleam+.25*arc)*vec3(.49,.85,1.);
    colour+=wake*vec3(.38,.7,1.)+clearBand*vec3(.68,1.,.98);
    colour+=vec3(.04,.115,.135)*(1.-smoothstep(.0,.44,age));
    if(light)colour+=.27*tint*rim;
    float alpha=(light ? .51+.45*rim : 1.)*amount;
    if(alpha<.002)discard;
    gl_FragColor=vec4(colour,min(1.,alpha+clearBand));
  }`

// Find the visible contour in screen space, after the surface depth test.
// Interior plate joins never outline through a nearer part of the hull.
// The first halo is one physical pixel even at maximum magnification.
const edge = `
  uniform sampler2D hull;
  uniform vec2 pixel;
  uniform float time, age;
  varying vec2 uv0;
  vec4 at(vec2 p){return texture2D(hull,uv0+p*pixel);}
  float crossMean(float k){
    return .25*(at(vec2(k,0.)).a+at(vec2(-k,0.)).a+
               at(vec2(0.,k)).a+at(vec2(0.,-k)).a);
  }
  void main(){
    vec4 c=at(vec2(0.));
    float core=crossMean(1.08), lobe=crossMean(2.5), aura=crossMean(5.8);
    float strand=abs(core-c.a);
    float halo=max(0.,.55*lobe+.32*aura-.87*c.a);
    float arc=.5+.5*sin(dot(uv0,vec2(76.,25.))-time*2.1+.24*sin(uv0.y*78.));
    vec3 tint=mix(vec3(.105,.48,.94),vec3(.46,.95,1.),arc);
    float intensity=1.72*strand+.18*abs(lobe-c.a);
    float a=min(1.,c.a+intensity+.46*halo);
    vec3 light=(tint+vec3(.30,.35,.38)*strand)*(intensity+.38*halo);
    light*=1.+.72*(1.-smoothstep(.24,1.4,age));
    gl_FragColor=vec4((c.rgb*c.a+light)/max(.001,a),a);
  }`

export function gateGlass(canvas) {
  const layer = new T.Scene()
  const size = new T.Vector2()
  const u = {
    toKeel: {value:new T.Matrix4()},
    light: {value:true},
    pixel: {value:new T.Vector2()},
    behind:{value:null},
    actualDepth:{value:null},
    widthPx:{value:10},
    time:{value:0},
    age:{value:1},
    lift:{value:0}
  }
  const film = new T.ShaderMaterial({
    uniforms:u, vertexShader:vertex, fragmentShader:fragment, vertexColors:true,
    transparent:true, depthWrite:true, toneMapped:false,
  })
  const blend = new T.Scene()
  const rect = new T.Vector4()
  const paint = new T.ShaderMaterial({
    uniforms:{box:{value:rect},hull:{value:null},pixel:u.pixel,time:u.time,age:u.age},
    transparent:true,
    toneMapped:false,
    depthTest:false,
    depthWrite:false,
    vertexShader:`
      uniform vec4 box;
      varying vec2 uv0;
      void main(){
        uv0=mix(box.xy,box.zw,uv);
        gl_Position=vec4(uv0*2.-1.,0.,1.);
      }`,
    fragmentShader:edge,
  })
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),paint)
  quad.frustumCulled=false
  blend.add(quad)
  let mask
  const ink=new T.Color(), clip=new T.Matrix4(), frame=new T.Box3(), part=new T.Box3()
  const segments = []
  let identity='',state='',present=false,begin=-1,end=-1
  function mark(next) {
    if (next === state) return
    state=next
    if(next) canvas.dataset.gateVeil=next
    else delete canvas.dataset.gateVeil
  }
  function clear() {
    if (mask) {
      mask.dispose()
      mask=undefined
      paint.uniforms.hull.value=null
    }
    mark('')
    identity=''
    present=false
    end=-1
    u.behind.value=u.actualDepth.value=null
  }
  function draw(renderer, cam, target) {
    renderer.getDrawingBufferSize(size)
    u.pixel.value.set(1/size.x,1/size.y)
    u.light.value=!target
    u.behind.value=target?.texture ?? null
    u.actualDepth.value=target?.depthTexture ?? null
    const old=renderer.autoClear
    try {
      renderer.autoClear=false
      if(!target) {
        film.blending=T.NormalBlending
        renderer.render(layer,cam)
        return
      }
      // Only touch the rectangle around the actual projected meshes.
      clip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
      frame.makeEmpty()
      for(const partMesh of segments) {
        if(!partMesh.visible)continue
        const g=partMesh.geometry
        if (!g.boundingBox)g.computeBoundingBox()
        frame.union(part.copy(g.boundingBox).applyMatrix4(partMesh.matrix).applyMatrix4(clip))
      }
      const left=Math.max(0,Math.floor((frame.min.x*.5+.5)*size.x)-16)
      const bottom=Math.max(0,Math.floor((frame.min.y*.5+.5)*size.y)-16)
      const right=Math.min(size.x,Math.ceil((frame.max.x*.5+.5)*size.x)+16)
      const top=Math.min(size.y,Math.ceil((frame.max.y*.5+.5)*size.y)+16)
      if (left>=right || bottom>=top) return
      if(!mask) {
        mask=new T.WebGLRenderTarget(size.x,size.y)
        mask.scissorTest=true
        paint.uniforms.hull.value=mask.texture
      } else mask.setSize(size.x,size.y)
      rect.set(left/size.x,bottom/size.y,right/size.x,top/size.y)
      // Also clear the filter footprint beyond the current silhouette.
      mask.scissor.set(Math.max(0,left-7),Math.max(0,bottom-7),right-left+14,top-bottom+14)
      const alpha=renderer.getClearAlpha()
      renderer.getClearColor(ink)
      try{
        renderer.setRenderTarget(mask)
        renderer.setClearColor(0,0)
        renderer.clear()
        film.blending=T.NoBlending
        renderer.render(layer,cam)
      } finally {
        renderer.setRenderTarget(null)
        renderer.setClearColor(ink,alpha)
      }
      renderer.render(blend,cam)
    } finally {
      renderer.autoClear=old
    }
  }
  const pass={draw}
  function render(lens, scene, cam, source, ship, body, s, t, calm) {
    const sector=s.scene?.sector
    const hidden=!!(s.features?.gateVeil && s.scene?.reception?.[s.id])
    const key=hidden ? [s.id,sector.id,sector.orbit].join('/') : ''
    if (hidden && identity!==key) {
      begin=s.passage?.at ?? t-2
      identity=key
      end=-1
    } else if(!hidden && present) {
      end=t
      identity=''
    }
    present=hidden
    const rising=!hidden && !calm && end>=0 && t-end<.86
    if ((!hidden && !rising) || !ship.visible || !body || s.self?.docked || s.self?.action==='cross') {
      clear()
      return lens.draw(scene,cam,source)
    }
    ship.updateWorldMatrix(true,true)
    let n=0
    body.traverseVisible((o)=>{
      if(!o.isMesh || !o.material?.isMeshStandardMaterial || !o.geometry?.attributes?.normal)return
      if(n===segments.length){
        const mesh=new T.Mesh(o.geometry,film)
        mesh.matrixAutoUpdate=false
        mesh.frustumCulled=false
        segments.push(mesh)
        layer.add(mesh)
      }
      const mesh=segments[n++]
      mesh.visible=true
      syncPlating(mesh, o)
      mesh.matrix.copy(o.matrixWorld)
      mesh.matrixWorldNeedsUpdate=true
    })
    for(let i=n;i<segments.length;i++)segments[i].visible=false
    if(!n) return lens.draw(scene,cam,source)
    mark(rising?'revealing':'hidden')
    u.toKeel.value.copy(ship.matrixWorld).invert()
    const pixels=canvas.height*cam.projectionMatrix.elements[5]*ship.scale.x*5/
      Math.max(.01,cam.position.distanceTo(ship.position))
    u.widthPx.value=Math.min(32,Math.max(1,pixels*.045))
    u.time.value=calm?0:t%3600
    u.age.value=calm?2:Math.min(2,Math.max(0,t-begin))
    u.lift.value=rising?(t-end)/.86:0
    // Draw the uncovered ship normally underneath an outgoing optical
    // front. At rest its lights, jets and meshes must all be absent.
    const before=ship.visible
    try {
      if(hidden)ship.visible=false
      lens.draw(scene,cam,source,pass)
    } finally {
      ship.visible=before
    }
  }
  return {render,clear}
}
