import * as T from 'three'

// One fading exposure at the real point of handoff. A narrow, spatially
// resolved ribbon in the flight direction, a rippled wave around the
// physical axis and a short lens flare at the focus. These use depth
// testing and never enter the picking list.
const source = `
 uniform vec3 anchor, axis;
 uniform float age, size, incoming;
 varying vec2 q;
 varying float facing;
 void main(){
  if(age>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec3 sight=cameraPosition-anchor;
  float eye=max(.001,length(sight));
  vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
  vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vec3 wing=cross(sight,axis);
  vec3 side=length(wing)<.0001 ? right: normalize(wing);
  facing=abs(dot(axis,sight)/eye);
  float t=age;
  q=position.xy;
  #ifdef SHELL
   vec3 seed=abs(axis.y)<.96?vec3(0.,1.,0.):vec3(1.,0.,0.);
   vec3 X=normalize(cross(axis,seed));
   vec3 Y=cross(X,axis);
   float phi=uv.x*6.2831853;
   float progress=sqrt(t);
   float walk=phi+1.7*t;
   vec3 normal=X*cos(phi)+Y*sin(phi);
   float lobes=sin(5.*walk)*.53+sin(9.*phi+10.*t)*.26+sin(19.*phi-6.*t)*.17;
   float radius=.112+.625*progress+lobes*(.006+.036*t);
   float contour=position.y;
   float thickness=(.079+.105*t);
   float axial=.067+.3*t+.17*thickness*contour+.037*lobes*progress;
   float r=radius+thickness*contour;
   vec3 pt=anchor+(normal*r+axis*(axial-contour*contour*.087))*min(size,eye*.29);
   q=vec2(phi,contour);
  #elif defined(SPINE)
   // Both the departure tangent and reverse arrival tangent are straight
   // over these first few kilometres. The picture never spans orbital space.
   float travel=mix(min(1.,.007+t*t*2.85),pow(max(0.,1.-1.32*t),2.),incoming);
   float head=.012+(18.+size*5.)*travel;
   float u=uv.x*uv.x;
   float at=u*head;
   q.x=u;
   vec3 mid=anchor+axis*at;
   float d=distance(mid,cameraPosition);
   float radius=min(size*.12,max(.007*size,.0012*d));
   float w=radius*(2.8+1.9*u)*(1.+.51*min(1.,t*9.));
   vec3 pt=mid+side*q.y*w;
  #else
   float weight=min(.145*eye,.58*size);
   vec3 pt=anchor+(right*q.x*2.85+up*q.y)*weight;
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
 }
`
const light = `
 uniform float age, incoming;
 varying vec2 q;
 varying float facing;
 void main(){
  float t=age;
  float x=q.x,y=q.y;
  vec3 ice=vec3(.095,.56,1.);
  vec3 sea=vec3(.09,.86,.78);
  vec3 glint=mix(ice,sea,incoming);
  vec3 core=vec3(.74,.94,1.);
  float life=1.-smoothstep(.17,1.,t);
  float strength=life*life;
  #ifdef SHELL
   float ridge=sin(5.*x+11.*t)+.74*sin(11.*x-7.*t)+.3*cos(18.*x-22.*t);
   float broken=smoothstep(-1.,1.6,.77*sin(3.*x+5.*t)+ridge);
   float line=y-.035*ridge;
   float blur=.037+min(.45,.55*fwidth(line));
   float edge=exp(-line*line/(blur*blur));
   float vapor=exp(-8.*y*y)*(.5+.5*sin(47.*y+ridge*1.54-5.*t));
   float split=exp(-abs(y+.39-.042*ridge)*15.);
   vec3 c=glint*(edge*.81+vapor*.27)+vec3(.33,.215,.77)*split*.55+core*.4*edge;
   strength*= (.21+.79*broken)*(.4+.6*facing)*(1.-smoothstep(.075,.49,t));
  #elif defined(SPINE)
   float h=mix(.782,.048,incoming);
   float flare=exp(-100.*(x-h)*(x-h));
   float front=smoothstep(0.,.018,x)*(1.-smoothstep(.7,1.,x));
   float thin=exp(-163.*y*y);
   float outer=exp(-9.*y*y);
   float split=exp(-480.*pow(abs(abs(y)-.31+.15*x),2.));
   float wav=sin(64.*x-28.*t);
   float halo=outer*(.49+.12*wav+.5*flare);
   float v=mix(.52+1.07*x,1.38-x,incoming);
   vec3 c=(glint*(halo+split*.18)+core*thin*(.83+flare*1.94))*front*v;
   strength*=1.-.82*smoothstep(.88,.999,facing);
   strength*=mix(1.,1.-smoothstep(.4,.7,t),incoming);
  #else
   float r=length(vec2(x*2.85,y));
   float near=exp(-r*r*10.);
   float peak=exp(-r*r*159.);
   float n=abs(r-.405)*16.;
   float halo=exp(-n*n)*.054*(1.-smoothstep(.04,.4,t));
   float ray=exp(-abs(y)*89.-abs(x)*5.);
   float spark=exp(-abs(x+y*.21)*73.-abs(y)*7.);
   vec3 c=glint*(near*.79+ray*.67+spark*.38+halo)+core*(peak*2.+ray*.37);
   strength*= (1.-smoothstep(.10,.70,t))*(1.-smoothstep(.72,1.,abs(y)))*(1.-smoothstep(.7,1.,abs(x)));
  #endif
  gl_FragColor=vec4(c,strength);
 }
`
const ribbon = new T.PlaneGeometry(2, 2, 40, 1)
const plane = new T.PlaneGeometry(2, 2)
const shell = new T.PlaneGeometry(2, 2, 144, 10)

function emitter(scene) {
  const group = new T.Group()
  const u = {
    anchor: { value: new T.Vector3() },
    axis: { value: new T.Vector3() },
    age: { value: 0 },
    incoming: { value: 0 },
    size: { value: 0.2 },
  }
  for (const geometry of [ribbon, plane, shell]) {
    const material = new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      blending: T.AdditiveBlending,
      defines: geometry === ribbon ? { SPINE: 1 } : geometry === shell ? { SHELL: 1 } : {},
      vertexShader: source,
      fragmentShader: light,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.renderOrder = 24
    group.add(mesh)
  }
  scene.add(group)
  group.visible = false
  return { group, u }
}

export function wakefield(scene, canvas) {
  const pool = [emitter(scene)]
  let prepared = false
  function draw(s, t, quiet) {
    let count = 0,
      incoming = 0
    if (!quiet)
      for (const q of s.foldWatch?.events() || []) {
        if (q.quiet || t < q.at || t >= q.until) continue
        const { group, u } = pool[count] ?? (pool[count] = emitter(scene))
        group.visible = true
        u.anchor.value.fromArray(q.anchor)
        u.axis.value.fromArray(q.axis)
        const km = (s.catalog?.hulls?.[q.hull]?.length || 164) * 0.001
        u.size.value = 0.42 * Math.sqrt(km / 0.164)
        u.incoming.value = +q.arriving
        u.age.value = (t - q.at) / (q.until - q.at)
        if (q.arriving) incoming++
        if (++count === 16) break
      }
    for (let j = count; j < pool.length; j++) pool[j].group.visible = false
    // On a cold pipeline even a parallel link can defer work until the
    // first submitted draw. Start out clipped during scene initialization.
    if (!prepared && !s.saver) {
      prepared = true
      if (!count) {
        pool[0].u.age.value = 1
        pool[0].group.visible = true
      }
    }
    if (count) {
      const state = count - incoming + ' ' + incoming
      if (canvas.dataset.foldLight !== state) canvas.dataset.foldLight = state
    } else if (canvas.dataset.foldLight) delete canvas.dataset.foldLight
  }
  return draw
}
