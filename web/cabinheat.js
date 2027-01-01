import * as T from 'three'

// Incident light travels from the same service bays as the sparks and
// flame volumes. The grid is local to the deck, including on a bank.
export const casualtyGLSL = `
uniform vec4 casualty;
uniform float incidentClock;
uniform vec4 hotBay[8];
vec3 distressLight(vec3 p,vec3 n,vec3 v,float gloss){
  vec3 reflection=reflect(-v,n);
  float sweep=dot(normalize(p+vec3(.00001)),vec3(sin(incidentClock*3.8),0.,cos(incidentClock*3.8)));
  float cone=smoothstep(.75,.975,sweep);
  vec3 alert=vec3(1.,.024,.003)*(casualty.z+cone*.37*casualty.x);
  float stripe=.36+.64*pow(abs(sin(1.18*p.z+.94*abs(p.x))),6.);
  vec3 spill=alert*(.091+.29*stripe)*(.75+.25*n.y);
  spill+=alert*gloss*pow(max(0.,dot(reflection,normalize(vec3(.7*sign(p.x),.7,.19)))),17.);
  if(casualty.y>.001){
    for(int k=0;k<8;k++){
      vec4 source=hotBay[k];
      vec3 delta=source.xyz-p;
      float distance2=dot(delta,delta);
      float weight=source.w/(source.w+.003+distance2);
      vec3 l=delta*inversesqrt(distance2+.0001);
      float lit=max(0.,dot(n,l));
      float shine=pow(max(0.,dot(reflection,l)),13.);
      spill+=vec3(1.,.218,.027)*weight*(.24+1.15*lit+2.9*gloss*shine)*casualty.y;
    }
  }
  return spill;
}
`

// A finite volume per fault. Trace the viewing ray through the oriented
// box in metres instead of turning a sheet of fire towards the camera.
const column = `
  attribute vec4 outlet;
  varying vec3 entry, origin;
  varying vec2 depthMap;
  varying float phase;
  void main(){
    vec3 scale=vec3(1.02,1.473,1.02)*outlet.w;
    entry=position+vec3(0.,.472,0.);
    origin=-outlet.xyz/scale;
    depthMap=vec2(projectionMatrix[2].z,projectionMatrix[3].z);
    phase=float(gl_InstanceID)*3.197;
    gl_Position=projectionMatrix*viewMatrix*vec4(outlet.xyz+entry*scale,1.);
  }`
const plume = `
  uniform highp sampler3D cells;
  uniform float incidentClock;
  uniform vec4 casualty;
  uniform bool conserving;
  varying vec3 entry, origin;
  varying vec2 depthMap;
  varying float phase;
  float curl(vec3 p){
    return textureLod(cells,(p+.5)/64.,0.).r-.5;
  }
  void main(){
    vec3 ray=normalize(entry-origin);
    vec3 wall=vec3(0.,.472,0.)+.5*sign(ray);
    vec3 dt=(wall-entry)/(ray+vec3(.000001));
    float span=min(dt.x,min(dt.y,dt.z));
    if(span<=.001)discard;
    float time=phase+incidentClock*(1.19+.31*cos(phase*13.2));
    float speckle=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float stepSize=span/(conserving?8.:15.);
    vec3 q=entry+ray*(stepSize*(.34+.32*speckle));
    vec3 light=vec3(0.);
    float opacity=0.,surface=0.;
    // The feed seam runs across the top of the box. Material fed from
    // the same slit shares a coherent vertical eddy along its length.
    vec2 along=normalize(-origin.xz);
    mat2 orient=mat2(along.y,along.x,-along.x,along.y);
    vec2 tilt=vec2(sin(phase*32.)*.16,cos(phase)*.08);
    for(int i=0;i<15;i++){
      if((conserving&&i>=8)||opacity>.992)break;
      float y=max(q.y,0.);
      vec2 r=orient*q.xz-tilt*y;
      vec3 field=vec3(r.x*7.48+phase,y*3.76-time*2.94,r.y*2.78);
      float roll=curl(field*vec3(.68,.817,.59));
      float stretch=curl(field*1.42+vec3(roll*1.7,roll,.35*time));
      vec2 drift=vec2(roll+.64*stretch,stretch-.31*roll)*(.105+.26*y);
      r+=drift;
      vec3 ribbon=vec3(21.7*r.x,8.6*y-time*5.61,4.48*r.y+phase);
      float eddy=curl(ribbon);
      float tear=curl(2.31*ribbon+vec3(3.65*eddy,roll*1.23,.12*time));
      float strands=eddy*.742+tear*.419+stretch*.77;
      float plume=length(r*vec2(.92,1.613));
      float strength=.677*casualty.y+.098*sin(5.7*time+roll*3.);
      // Fuel-rich jet cores, folding incandescent boundaries and
      // entrained soot have different absorption and light emission.
      float f=strength-y*1.21-plume*2.55+strands*(.53+.6*y);
      float core=smoothstep(.14,.77,f);
      float foot=smoothstep(-.028,.025,q.y);
      float outline=1.-smoothstep(.344,.495,length(q.xz));
      float front=smoothstep(.003,.075,f)*(1.-smoothstep(.57,.8,y));
      float overlap=1.-smoothstep(.55,.96,y);
      float smoke=smoothstep(-.28,.124,.136-length(r)+.24*strands+.23*roll);
      smoke*=smoothstep(.19,.61,y)*overlap;
      float density=front*(4.87+12.2*core)+smoke*4.39;
      density*=foot*outline*overlap*casualty.y;
      float a=1.-exp(-density*stepSize);
      vec3 ash=vec3(.007,.006,.009)+vec3(.081,.077,.076)*max(.04,.43+.57*strands+roll);
      ash+=vec3(.331,.059,.006)*overlap*overlap*exp(-4.88*plume);
      float rim=exp2(-13.*abs(f-.109))*.493;
      vec3 heat=vec3(2.61,.089,.002)*smoothstep(-.046,.14,f+rim*.36);
      heat+=vec3(1.43,.717,.047)*smoothstep(.12,.63,f);
      heat+=vec3(.76,.71,.94)*smoothstep(.493,.91,f);
      heat*=1.+rim;
      light+=(1.-opacity)*a*mix(ash,heat,front);
      // Occlude at the first optically significant gas, not the face
      // of the bounding box in front of a railing or instrument.
      if(surface==0. && opacity+(1.-opacity)*a>.12)surface=length(q-origin);
      opacity+=(1.-opacity)*a;
      q+=ray*stepSize;
    }
    if(opacity<.003)discard;
    // At the nozzle the jet wraps around the lip. Bound depth by its
    // near shoulder so a jittered march cannot slice a dial through it.
    float first=length(entry-origin);
    float shoulder=length(origin)-.159;
    float depth=max(first,min(shoulder,surface>0.?surface-.09:shoulder));
    float z=gl_FragCoord.w*first/depth;
    gl_FragDepth=.5+.5*(depthMap.y*z-depthMap.x);
    gl_FragColor=vec4(light/max(.001,opacity),opacity);
    #include <colorspace_fragment>
  }`

// A continuous trail over a short exposure. Compute both endpoints in
// the deck frame. Sparks inherit the orientation of a broken conduit,
// lose vertical speed and fall under the deck's artificial gravity.
const shower = `
  attribute vec4 outlet;
  attribute vec3 escape;
  uniform vec4 casualty, arc;
  uniform float incidentClock, pixels;
  uniform bool conserving;
  varying vec4 hot;
  varying vec2 trail;
  float rand(float v){ return fract(sin(v*81.176+22.994)*4193.597); }
  void main(){
    int j=gl_InstanceID%64;
    int line=gl_InstanceID/64;
    float h=float(line);
    float s=float(gl_InstanceID)+.57;
    bool coal=j>=47;
    bool mainJet=line<2 && abs(arc.w-sign(outlet.x))<.5;
    float period=1.08+1.19*rand(h+.32);
    float cycle=incidentClock/period+rand(h*3.+5.);
    float delay=fract(cycle)*period;
    float seed=floor(cycle);
    bool contact=arc.x>=0.&&arc.x<.65;
    float age=delay;
    if(coal){
      float life=1.32+rand(s);
      age=fract(incidentClock/life+rand(s+32.8))*life;
      if(casualty.y<.06)age=-1.;
      seed=floor(incidentClock/life+rand(s+32.8));
    }else if(contact && (mainJet || (arc.y>.5 && rand(h+arc.z*14.)<.67))){
      age=arc.x-.132*rand(h+.7);
      seed=arc.z*134.;
      if(arc.y<.5 && (!mainJet || j>13))age=-1.;
    }else if(casualty.x<.15 || (line<2 && rand(h+seed)>.54))age=-1.;
    s+=seed*4.65;
    if(!coal)age-=rand(s+8.2)*(contact ? .139 : .386);
    float k=rand(s+2.3);
    float life=coal?1.35+.9*rand(s):.196+.526*k;
    if(age<0.||age>life||(conserving && j%3!=0)){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    float size=outlet.w;
    vec3 scatter=vec3(rand(s),rand(.76+s),rand(1.19+s))*2.-1.;
    vec3 local=outlet.xyz+scatter*size*.031;
    vec3 speed=(escape+scatter*vec3(.83,.83,.81))*(.79+1.49*rand(s+.23))*sqrt(size);
    vec3 g=vec3(0.,-9.81,0.);
    float tail=.011+.029*rand(s+.61);
    if(coal){
      speed=(vec3(.0,.79,.0)+scatter*vec3(.25,.36,.27))*size;
      g=vec3(.073,.07,.01)*size;
      local.x+=.12*size*sin(s+age*4.1);
      tail=.011+.032*rand(s+.93);
    }
    float end=max(0.,age-tail);
    vec3 head=local+speed*age+.5*g*age*age;
    vec3 rear=local+speed*end+.5*g*end*end;
    vec3 a=(viewMatrix*vec4(head,1.)).xyz;
    vec3 b=(viewMatrix*vec4(rear,1.)).xyz;
    vec2 path=a.xy/max(.04,-a.z)-b.xy/max(.04,-b.z);
    vec2 dir=normalize(path+vec2(.0000001,0.));
    float radius=max(.00106*sqrt(size),max(.02,-a.z)*2.26/max(1.,pixels));
    if(coal)radius*=.619+.279*k;
    vec3 p=mix(b,a,uv.x);
    p.xy+=radius*(dir*(uv.x-.5)*1.86+vec2(-dir.y,dir.x)*position.y*3.8);
    trail=uv;
    float brightness=(coal?casualty.y:1.)*(1.-smoothstep(.34,1.,age/life));
    if(!coal && !contact)brightness*=casualty.x;
    if(coal)brightness*=.62+.37*cos(24.*age+s);
    hot=vec4(mix(vec3(1.,.263,.039),vec3(1.,.937,.738),rand(s)*brightness),brightness);
    gl_Position=projectionMatrix*vec4(p,1.);
  }`
const filament = `
  varying vec4 hot;
  varying vec2 trail;
  void main(){
    vec2 d=vec2((trail.x-.5)*1.74,(trail.y-.5)*5.4);
    float streak=exp2(-dot(d,d))*(.28+1.6*trail.x);
    vec3 color=hot.rgb*mix(vec3(1.,.34,.07),vec3(1.55,1.19,.89),streak);
    gl_FragColor=vec4(color,hot.a*streak);
  }`

function faultMesh(scene, name, shape, outlets, uniforms, vertexShader, fragmentShader, additive) {
  const geometry = new T.InstancedBufferGeometry()
  geometry.index = shape.index
  for (const key of ['position', 'uv']) geometry.setAttribute(key, shape.attributes[key])
  const repeat = additive ? 64 : 1
  const axis = new Float32Array(outlets.length * 3)
  const location = new Float32Array(outlets.length * 4)
  for (const [i, e] of outlets.entries()) {
    location.set(e.slice(0, 4), i * 4)
    axis.set(e.slice(4), i * 3)
  }
  geometry.setAttribute('outlet', new T.InstancedBufferAttribute(location, 4, false, repeat))
  if (additive) geometry.setAttribute('escape', new T.InstancedBufferAttribute(axis, 3, false, repeat))
  geometry.instanceCount = outlets.length * repeat
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
    blending: additive ? T.AdditiveBlending : T.NormalBlending,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = name
  mesh.frustumCulled = false
  mesh.raycast = () => {}
  mesh.renderOrder = additive ? 6 : 5
  mesh.visible = false
  scene.add(mesh)
  return mesh
}

function serviceBays(plan, at) {
  const ducts = [],
    arcs = []
  for (const side of [-1, 1]) {
    ducts.push([side * 0.692, at.y - 0.3, at.z - 0.93, side < 0 ? 0.493 : 0.382, -side * 0.73, 1.48, 0.27])
  }
  function nozzle(post, x, y, z, w, s) {
    const c = Math.cos(post.yaw),
      sn = Math.sin(post.yaw)
    return [post.x + c * x + sn * z, post.y + y, post.z + c * z - sn * x, w, -s * 0.71, 1.09, 0.32]
  }
  for (const s of [-1, 1]) {
    ducts.push([s * 0.917, at.y - 0.422, at.z - 0.496, s < 0 ? 0.37 : 0.472, -0.74 * s, 1.18, 0.26])
    if (plan) {
      // The chart rim, breaker cabinets and overhead maintenance run
      // are taken from this hull's actual floor plan.
      const { table, radius, floor, stations, wells, depth } = plan
      const angle = s < 0 ? 1.14 : 0.63
      ducts.push([
        s * radius * Math.sin(angle),
        floor + 0.06,
        -table + radius * Math.cos(angle),
        s < 0 ? 1.07 : 1.74,
        -s * 0.29,
        1.66,
        0.65,
      ])
      const rack = stations.find((p) => p.kind === 'avionics' && p.x * s > 0 && p.z < -4.6)
      if (rack) ducts.push(nozzle(rack, 0.236 * s, 1.28, 0.02, s > 0 ? 1.78 : 2.18, s))
      const panel = stations.find(
        (p) =>
          p.kind === 'console' &&
          s * p.x > 2 &&
          p.z < -5 &&
          p.z > -depth * 0.86 &&
          !stations.some((r) => r.kind === 'operator' && r.x === p.x && r.z === p.z),
      )
      if (panel) ducts.push(nozzle(panel, s * 0.516, 1.092, -0.789, s < 0 ? 1.583 : 1.258, s))
      if (depth === 45) ducts.push([s * 6.82, 6.26, -17.84, s < 0 ? 1.51 : 2.49, -s * 0.76, 0.73, 0.57])
      for (const w of wells) if (w.x * s > 0) arcs.push([w.x, w.y - 0.06, w.z, 1.85, -s * 1.11, -0.26, 0.63])
      if (depth === 45) arcs.push([s * 3.41, 6.075, -17.75, 2.26, -s * 0.5, -1.43, 0.56])
    } else {
      ducts.push([s * 1.174, -0.405, -1.39, s < 0 ? 0.44 : 0.74, -s * 0.56, 1.13, 0.39])
      arcs.push(
        [s * 1.294, 0.495, -1.441, 0.64, -s * 0.76, -0.56, 0.79],
        [s * 0.788, 0.807, -1.51, 0.59, -s * 0.6, -0.74, 1],
      )
    }
  }
  return { ducts, outlets: ducts.concat(arcs) }
}

export function cabinHeat(scene, grain) {
  const sources = Array.from({ length: 8 }, () => new T.Vector4(0, 0, 0, 0))
  const fault = new T.Vector4(0, 0, 0, 0)
  const uniforms = {
    casualty: { value: fault },
    incidentClock: { value: 0 },
    hotBay: { value: sources },
  }
  const thermal = {
    ...uniforms,
    cells: { value: grain },
    arc: { value: new T.Vector4(-1, 0, 0, 0) },
    pixels: { value: 1 },
    conserving: { value: false },
  }
  let jets, sparks
  const flux = new Float32Array(sources.length)
  function install(plan, at) {
    const { ducts, outlets } = serviceBays(plan, at)
    // Light both banks. Give the podium and the long galleries their
    // own reach without treating every cinder as a point light.
    const chosen = [
      ...ducts.slice(0, 2),
      ...ducts
        .slice(2)
        .filter((p) => p[0] < 0)
        .slice(0, 3),
      ...ducts
        .slice(2)
        .filter((p) => p[0] > 0)
        .slice(0, 3),
    ]
    chosen.forEach(([x, y, z, w], i) => {
      sources[i].set(x, y + w * 0.28, z, w * w * 0.52)
      flux[i] = sources[i].w
    })
    const hazards = new T.Group()
    hazards.name = 'Damage control'
    scene.add(hazards)
    jets = faultMesh(hazards, 'Burning conduits', new T.BoxGeometry(), ducts, thermal, column, plume, false)
    sparks = faultMesh(
      hazards,
      'Arc showers',
      new T.PlaneGeometry(),
      outlets,
      thermal,
      shower,
      filament,
      true,
    )
  }
  function update(shock, t, saver, pixels) {
    const quiet = !!shock?.quiet
    const time = quiet ? 0 : t % 4096
    const span = shock ? t - shock.arcAt : Infinity
    uniforms.incidentClock.value = time
    thermal.conserving.value = !!saver
    thermal.pixels.value = pixels
    const alarm = shock?.alarm || 0,
      breach = shock?.breach || 0
    fault.set(alarm, breach, shock?.lamp || 0, shock?.impact || 0)
    jets.visible = breach > 0.015
    if (jets.visible)
      for (let i = 0; i < sources.length; i++) {
        const phase = time * 6.8 + i * 3.57
        sources[i].w = flux[i] * (0.94 + 0.19 * Math.sin(phase) + 0.21 * Math.sin(phase * 2.46))
      }
    sparks.visible = !quiet && (alarm > 0.14 || span < 0.65)
    if (sparks.visible) thermal.arc.value.set(Math.min(2, span), shock.arc, shock.seed, shock.side)
  }
  return { uniforms, install, update }
}
