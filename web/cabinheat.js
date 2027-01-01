import * as T from 'three'
import { cableOutlet, splitCovers } from './breakerfire.js'
import { plumeBackground, ventField, fps, frames, sampleGLSL, tilesGLSL } from './ventfield.js'

// Incident light travels from the same service bays as the sparks and
// flame volumes. The grid is local to the deck, including on a bank.
export const casualtyGLSL = `
uniform vec4 casualty;
uniform float incidentClock;
uniform vec4 hotBay[12];
vec3 distressLight(vec3 p,vec3 n,vec3 v,float gloss){
  vec3 reflection=reflect(-v,n);
  float sweep=dot(normalize(p+vec3(.00001)),vec3(sin(incidentClock*3.8),0.,cos(incidentClock*3.8)));
  float cone=smoothstep(.75,.975,sweep);
  vec3 alert=vec3(1.,.024,.003)*(casualty.z+cone*.37*casualty.x);
  float stripe=.36+.64*pow(abs(sin(1.18*p.z+.94*abs(p.x))),6.);
  vec3 spill=alert*(.091+.29*stripe)*(.75+.25*n.y);
  spill+=alert*gloss*pow(max(0.,dot(reflection,normalize(vec3(.7*sign(p.x),.7,.19)))),17.);
  if(casualty.y>.001){
    for(int k=0;k<12;k++){
      vec4 source=hotBay[k];
      vec3 delta=source.xyz-p;
      float distance2=dot(delta,delta);
      float weight=source.w/(.136*source.w+.0001+distance2);
      vec3 l=delta*inversesqrt(distance2+.0001);
      float lit=max(0.,dot(n,l));
      float shine=pow(max(0.,dot(reflection,l)),21.);
      float bounce=.092/(1.+distance2);
      spill+=vec3(1.,.218,.017)*weight*(bounce+.024+1.32*lit+6.54*gloss*shine)*casualty.y;
    }
  }
  return spill;
}
`

// Trace a slanted, rotating volume fixed to the broken housing. The
// distance along the ray is measured in the same space as the gas.
const column = `
  attribute vec4 outlet, axis, flow;
  attribute float oxygen;
  varying vec3 entry, origin;
  varying float air;
  varying vec2 depthMap;
  varying vec4 drive;
  ${tilesGLSL}
  void main(){
    drive=flow;
    air=oxygen;
    tile0=startAt(floor(flow.x));
    tile1=startAt(mod(floor(flow.x)+1.,${frames}.));
    float scale=outlet.w;
    mat2 turn=mat2(axis.x,-axis.y,axis.y,axis.x);
    entry=position+vec3(0.,.5,0.);
    entry*=vec3(1.,2.47,.647);
    vec3 p=entry;
    p.xz=turn*(entry.xz+axis.zw*entry.y);
    origin=-outlet.xyz/scale;
    origin.xz=transpose(turn)*origin.xz-axis.zw*origin.y;
    depthMap=vec2(projectionMatrix[2].z,projectionMatrix[3].z);
    gl_Position=projectionMatrix*viewMatrix*vec4(outlet.xyz+p*scale,1.);
  }`
const plume = `
  uniform highp sampler3D cells;
  uniform bool conserving;
  uniform sampler2D underFire;
  uniform highp sampler2D frontDepth;
  uniform vec2 stepUV;
  varying vec3 entry, origin;
  varying float air;
  varying vec2 depthMap;
  ${sampleGLSL}
  float eddy(vec3 q){
    return textureLod(cells,(q+.5)/64.,0.).r-.5;
  }
  vec2 exhaust(vec3 p, float t) {
    // Roll the resolved eddies into a series of smaller folds. The noise
    // follows the gas up the tray, instead of swimming across its edge.
    float y=p.y;
    vec3 f=p*vec3(10.,6.,9.)+vec3(1.1*t,-14.*t,t*.4);
    float a=eddy(f), b=eddy(f.yzx+vec3(41.7,24.,11.2));
    vec3 r=vec3(a,b,-a*.47+b*.83);
    float wisps=eddy(f*3.68+r*2.6);
    float heat=eddy(f*9.21+vec3(wisps,a,b)*4.);
    r+=vec3(wisps,-wisps,heat)*.49+vec3(heat)*.21;
    p+=r*(.029+.061*min(1.,y));
    p.y-=.407*max(0.,p.y-.536);
    if(fieldReady)return advected(p);
    // Analytic substitute while the simulation is streaming.
    float v=length(p.xz*vec2(2.9,6.3));
    float fuel=.94-v-y*.96+.8*a+.3*wisps;
    return clamp(vec2(fuel,(1.-y*.42-v*.76+.4*b)*smoothstep(.16,.51,y)),0.,1.);
  }
  void main(){
    if(drive.y<=.001) discard;
    vec3 ray=normalize(entry-origin);
    vec3 wall=vec3(0.,1.235,0.)+vec3(.5,1.235,.3235)*sign(ray);
    vec3 toWall=(wall-entry)/(ray+vec3(.000001));
    float span=min(toWall.x,min(toWall.y,toWall.z));
    float first=length(entry-origin);
    vec2 uv=gl_FragCoord.xy*stepUV;
    if(stepUV.x>0.){
      // Stop at the nearest opaque surface, in the ray's own units.
      float z=texture2D(frontDepth,uv).r;
      float eye=depthMap.y/(z*2.-1.+depthMap.x);
      span=min(span,first*(eye*gl_FragCoord.w-1.));
    }
    if(span<=.001)discard;
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float quality=clamp((.35+span)*37.,17.,41.);
    float steps=conserving?12.:floor(quality);
    float stepSize=span/steps;
    float jitter=.44+.12*grain;
    vec3 p=entry+ray*(stepSize*jitter);
    float clock=abs(drive.w);
    vec3 light=vec3(0.);
    float visibility=1.,surface=0.;
    for(int i=0;i<41;i++) {
      if(float(i)>=steps||visibility<.009)break;
      float h=max(p.y,0.);
      float gasHead=drive.z-h;
      if(gasHead>0.){
        vec2 gas=exhaust(p,clock);
        float edge=max(abs(p.x)*2.,abs(p.z)*3.1);
        float seal=(1.-smoothstep(.74,.99,edge))*(1.-smoothstep(1.63,2.41,h));
        seal*=smoothstep(0.,.167,gasHead)*drive.y;
        float f=gas.x*(.31+.69*drive.y)*min(1.04,air);
        f*=1.-smoothstep(.42+air*.29,1.27+air*.26,h);
        f=max(0.,f-.286*max(0.,.78-air));
        float burn=smoothstep(.048,.192,f);
        float coal=gas.y;
        float smoke=smoothstep(.058,.745,coal)*(.56+smoothstep(.283,.862,h))*(1.-burn);
        float density=burn*22.+smoke*(11.5-2.*min(air,1.));
        if(density>.003){
          float a=(1.-exp(-density*stepSize*seal))*visibility;
          // Thin luminous oxidation sheets give way to hotter yellow
          // interiors. Above the flame let soot extinguish the view.
          float shell=exp2(-30.*abs(f-.189));
          vec3 flame=vec3(2.81,.061,.0008)*smoothstep(.008,.16,f);
          flame+=vec3(3.5,.942,.067)*smoothstep(.18,.552,f);
          flame+=vec3(.94,2.41,1.61)*smoothstep(.428,.856,f);
          flame+=vec3(2.21,.38,.022)*shell;
          float pore=clamp(eddy(p*8.6-clock*vec3(.3,9.,.6))+.5,0.,1.);
          vec3 haze=mix(vec3(.13,.145,.178)*(.32+.68*pore),vec3(.001,.001,.002),smoothstep(.076,.512,coal));
          haze+=vec3(1.44,.251,.033)*exp(-h*5.4)*(.37+coal)*air;
          light+=mix(haze,flame,burn)*a;
          visibility-=a;
          if(surface==0. && visibility<.91)surface=length(p-origin)+stepSize*(.5-(.91-visibility)/a);
        }
      }
      p+=ray*stepSize;
    }
    float alpha=1.-visibility;
    if(alpha<.003)discard;
    float depth=stepUV.x>0.?first:max(first,surface>0.?surface:first+span*.39);
    float z=gl_FragCoord.w*first/depth;
    gl_FragDepth=.5+.5*(depthMap.y*z-depthMap.x);
    vec3 color=vec3(1.)-exp(-light/max(.003,alpha));
    if(stepUV.x>0. && !conserving && drive.w>0. && visibility>.02){
      // Gradients in the exhaust refract only the image behind the fire.
      // Reject offset samples from a nearer bezel or railing.
      vec3 lens=entry+ray*(span*.47);
      vec3 k=lens*vec3(11.,5.,14.)+clock*vec3(-.87,-9.,2.);
      vec2 shimmer=vec2(eddy(k),eddy(k*1.31+7.7))+.43*vec2(eddy(k*3.4),eddy(k.zyx*4.1));
      float mask=.85*smoothstep(.02,.41,alpha)*visibility;
      vec2 behind=uv+shimmer*min(.012,gl_FragCoord.w*.008)*vec2(stepUV.x/stepUV.y,1.);
      float front=texture2D(frontDepth,behind).r;
      if(front>gl_FragCoord.z){
        vec3 image=sRGBTransferEOTF(texture2D(underFire,behind)).rgb;
        color=mix(color,image,mask/(alpha+mask));
        alpha+=mask;
      }
    }
    gl_FragColor=vec4(color,alpha);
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
    bool coal=j>=44;
    bool mainJet=line<2 && abs(arc.w-sign(outlet.x))<.5;
    float period=1.08+1.19*rand(h+.32);
    float cycle=incidentClock/period+rand(h*3.+5.);
    float delay=fract(cycle)*period;
    float seed=floor(cycle);
    bool contact=arc.x>=0.&&arc.x<.65;
    float age=delay;
    if(coal){
      float life=1.02+rand(s)*.87;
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
    float life=coal?1.02+.87*rand(s):.196+.526*k;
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
      speed=(vec3(.0,1.24,.0)+scatter*vec3(.26,.45,.32))*size;
      g=vec3(-.13,-.38,.03)*size;
      float flutter=.047+.086*age;
      local.xz+=size*flutter*vec2(sin(s+age*5.4),cos(s*4.1+age*3.6));
      tail=.013+.029*rand(s+.93);
    }
    float end=max(0.,age-tail);
    vec3 head=local+speed*age+.5*g*age*age;
    vec3 rear=local+speed*end+.5*g*end*end;
    vec3 a=(viewMatrix*vec4(head,1.)).xyz;
    vec3 b=(viewMatrix*vec4(rear,1.)).xyz;
    vec2 path=a.xy/max(.04,-a.z)-b.xy/max(.04,-b.z);
    vec2 dir=normalize(path+vec2(.0000001,0.));
    float radius=max(.00106*sqrt(size),max(.02,-a.z)*2.26/max(1.,pixels));
    if(coal)radius*=.67+.448*k;
    vec3 p=mix(b,a,uv.x);
    p.xy+=radius*(dir*(uv.x-.5)*1.86+vec2(-dir.y,dir.x)*position.y*3.8);
    trail=uv;
    float brightness=(coal?casualty.y:1.)*(1.-smoothstep(.34,1.,age/life));
    if(!coal && !contact)brightness*=casualty.x;
    if(coal)brightness*=.69+.3*cos(24.*age+s);
    hot=vec4(mix(vec3(1.,.263,.039),vec3(1.,.937,.738),rand(s)*brightness),brightness);
    if(coal)hot.rgb=mix(vec3(1.,.19,.026),vec3(1.23,.64,.19),smoothstep(.41,1.,k))*vec3(1.,1.-age*.294,1.-age*.41);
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

// Optical scatter from the incandescent gas. Place it at the emission
// centroid, in metres, so the nearby console can occlude the far ones.
const flareVertex = `
  attribute vec4 centre;
  attribute vec4 outlet;
  varying vec2 lens;
  varying float watts;
  void main(){
    vec4 aim=viewMatrix*vec4(centre.xyz,1.);
    lens=position.xy*vec2(1.,.88);
    vec2 spread=position.xy*vec2(2.17,1.98)*outlet.w;
    aim.xy+=spread;
    gl_Position=projectionMatrix*aim;
    watts=centre.w;
  }`
const flareFragment = `
  varying vec2 lens;
  varying float watts;
  void main(){
    vec2 d=lens*vec2(1.,.87);
    float r=dot(d,d);
    float fog=.063*exp2(-r*18.)+.17*exp2(-r*73.);
    float halo=.19*exp2(-r*277.);
    float strip=.019*exp2(-r*16.-lens.y*lens.y*5480.);
    vec3 luminous=vec3(1.,.354,.076)*(fog+strip)+vec3(1.,.62,.19)*halo;
    gl_FragColor=vec4(luminous,watts*(1.-smoothstep(.295,.43,length(lens))));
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
    profiles = [],
    arcs = []
  function outlet(point, yaw, lean, air) {
    profiles.push({ yaw, lean, air })
    ducts.push(point)
  }
  // The four nearby faults also mark the paint of the pilot's console.
  for (const s of [-1, 1]) outlet(cableOutlet(at, s), -0.57 * s, s < 0 ? -0.23 : 0.35, s < 0 ? 1.09 : 0.814)
  for (const s of [-1, 1])
    outlet(
      [s * 0.917, at.y - 0.424, at.z - 0.496, s < 0 ? 0.311 : 0.349, -0.74 * s, 1.18, 0.26],
      -0.52 * s,
      -0.17 * s,
      s < 0 ? 0.74 : 0.95,
    )
  function nozzle(post, x, y, z, w, s) {
    const c = Math.cos(post.yaw),
      sn = Math.sin(post.yaw)
    return [post.x + c * x + sn * z, post.y + y, post.z + c * z - sn * x, w, -s * 0.71, 1.09, 0.32]
  }
  if (plan) {
    const { table, radius, floor } = plan
    // A damaged section of the table's segmented rim. Hot gas escapes
    // along its tangent. The opposite end of the circuit only arcs.
    const scale = Math.min(1, radius * 0.74)
    for (const [angle, size, air] of [
      [0.59, 1.38, 1.03],
      [0.34, 0.744, 0.79],
      [0.84, 0.61, 0.44],
    ]) {
      outlet(
        [
          radius * Math.sin(angle),
          floor + 0.046,
          -table + radius * Math.cos(angle),
          size * scale,
          -0.36,
          1.41,
          0.38,
        ],
        angle,
        -0.34,
        air,
      )
    }
    arcs.push([-0.91 * radius, floor + 0.156, -table + 0.413 * radius, 0.811, 0.28, 1.46, 0.35])
  }
  for (const s of [-1, 1]) {
    if (plan) {
      const { stations, wells, depth } = plan
      const rack = stations.find((p) => p.kind === 'avionics' && p.x * s > 0 && p.z < -4.6)
      if (rack)
        outlet(
          nozzle(rack, 0.236 * s, 1.28, 0.02, s > 0 ? 1.63 : 1.87, s),
          rack.yaw,
          -0.12 * s,
          s > 0 ? 0.62 : 1.1,
        )
      const panel = stations.find(
        (p) =>
          p.kind === 'console' &&
          s * p.x > 2 &&
          p.z < -5 &&
          p.z > -depth * 0.86 &&
          !stations.some((r) => r.kind === 'operator' && r.x === p.x && r.z === p.z),
      )
      if (panel)
        outlet(
          nozzle(panel, s * 0.516, 1.092, -0.789, s < 0 ? 1.45 : 1.21, s),
          panel.yaw,
          0.14 * s,
          s < 0 ? 0.41 : 1,
        )
      if (depth === 45)
        outlet(
          [s < 0 ? -8.22 : 5.16, 6.394, -17.616, s < 0 ? 0.92 : 1.71, -s * 0.76, 0.73, 0.57],
          0,
          0.28,
          s < 0 ? 0.57 : 0.98,
        )
      for (const w of wells) if (w.x * s > 0) arcs.push([w.x, w.y - 0.06, w.z, 1.85, -s * 1.11, -0.26, 0.63])
      if (depth === 45) arcs.push([s * 3.41, 6.075, -17.75, 2.26, -s * 0.5, -1.43, 0.56])
    } else {
      outlet(
        [s * 1.174, -0.405, -1.39, s < 0 ? 0.44 : 0.61, -s * 0.56, 1.13, 0.39],
        0,
        s * 0.14,
        s < 0 ? 0.38 : 0.88,
      )
      arcs.push(
        [s * 1.294, 0.495, -1.441, 0.64, -s * 0.76, -0.56, 0.79],
        [s * 0.788, 0.807, -1.51, 0.59, -s * 0.6, -0.74, 1],
      )
    }
  }
  return { ducts, profiles, outlets: ducts.concat(arcs) }
}

function burnSites(ducts, profiles, geometry, halo, sources, scars, field) {
  const axes = new Float32Array(4 * ducts.length)
  const sequence = new T.InstancedBufferAttribute(new Float32Array(axes.length), 4).setUsage(
    T.DynamicDrawUsage,
  )
  const supply = new T.InstancedBufferAttribute(new Float32Array(ducts.length), 1).setUsage(
    T.DynamicDrawUsage,
  )
  geometry.setAttribute('oxygen', supply)
  const centers = new T.InstancedBufferAttribute(new Float32Array(axes.length), 4).setUsage(
    T.DynamicDrawUsage,
  )
  halo.setAttribute('centre', centers)
  const spot = new T.Vector4()
  const loci = ducts.map(([x, y, z, w], i) => {
    const s = Math.sign(x)
    const { yaw, lean: dx, air } = profiles[i]
    const c = Math.cos(yaw),
      sn = Math.sin(yaw)
    const dz = 0.107 * Math.cos(i * 5.17)
    axes.set([c, sn, dx, dz], 4 * i)
    const rate = (0.874 + 0.164 * Math.sin(i * 24.617 + 4.2)) / Math.sqrt(0.68 + w * 0.64)
    return { x, y, z, w, s, c, sn, dx, dz, air, rate, seed: i * 19.347 + 4.72 }
  })
  geometry.setAttribute('axis', new T.InstancedBufferAttribute(axes, 4))
  geometry.setAttribute('flow', sequence)
  // Prefer nearby fuses and railings to the distant rim of the chart.
  // Reserve two sources for the pilot. Rank the rest by angular size.
  const active = loci
    .slice(0, 2)
    .concat(
      loci
        .slice(2)
        .sort((a, b) => (b.w * b.air) / Math.hypot(b.x, b.z) - (a.w * a.air) / Math.hypot(a.x, a.z)),
    )
    .slice(0, sources.length)
  active.forEach((site, i) => (site.lamp = sources[i]))
  let first
  return function drive(shock, time, quiet) {
    const age = shock.age || 0
    if (first === undefined || age < first.last)
      first = { side: shock.side || -1, hot: shock.breach > 0.98 && age < 0.005 }
    first.last = age
    for (const [i, site] of loci.entries()) {
      const { x, y, z, w, s, c, sn, dx, dz, air, rate, seed, lamp } = site
      // Stagger independent cable runs. A sudden flash along the hit
      // bank is followed by the other outlets catching at different times.
      const lag = i < 2 ? (s === first.side ? 0 : 0.73) : 0.16 + 1.41 * (0.5 + 0.5 * Math.sin(i * 13.12))
      const t = quiet || first.hot || shock.stage !== 2 ? 8 : Math.max(0, age - lag)
      const rise = Math.min(1, t * (i < 2 ? 7 : 4))
      const strength = rise * (0.91 + 0.09 * Math.cos(time * rate * 8 + seed)) * shock.breach
      const front = Math.min(2.62, t * rate * 5.2)
      const clock = time * rate + seed
      const frame = ((clock + 0.044 * Math.sin(3.1 * clock)) * fps) % frames
      const oxygen = Math.max(
        0.12,
        air + 0.172 * Math.sin(2.16 * clock) + 0.112 * Math.cos(4.91 * clock + seed),
      )
      supply.setX(i, oxygen)
      sequence.setXYZW(i, frame, strength, front, quiet ? -clock : clock)
      field.light(frame, spot)
      const h = Math.min(spot.y, front * 0.45)
      const u = spot.x + dx * h,
        v = spot.z + dz * h
      const ax = x + w * (u * c + v * sn),
        ay = y + w * h,
        az = z + w * (v * c - u * sn)
      const flux = spot.w * strength * oxygen
      lamp?.set(ax, ay, az, w * w * flux * 0.71)
      centers.setXYZW(i, ax, ay, az, flux)
      if (i < 4) {
        const face = i < 2 ? 0.048 : 0
        scars[i].set(x + sn * face, y + face * 0.54, z + c * face, flux)
      }
    }
    sequence.needsUpdate = centers.needsUpdate = supply.needsUpdate = true
  }
}

export function cabinHeat(scene, grain) {
  const scars = Array.from({ length: 4 }, () => new T.Vector4())
  const sources = Array.from({ length: 12 }, () => new T.Vector4(0, 0, 0, 0))
  const fault = new T.Vector4(0, 0, 0, 0)
  const uniforms = {
    casualty: { value: fault },
    incidentClock: { value: 0 },
    hotBay: { value: sources },
    scars: { value: scars },
    burnNoise: { value: grain },
  }
  const field = ventField()
  const view = plumeBackground()
  const thermal = {
    burningGas: field.volume,
    fieldReady: field.ready,
    ...uniforms,
    ...view.uniforms,
    cells: { value: grain },
    arc: { value: new T.Vector4(-1, 0, 0, 0) },
    pixels: { value: 1 },
    conserving: { value: false },
  }
  let jets, sparks, glare, burnt
  let drive
  function install(plan, at) {
    const { ducts, profiles, outlets } = serviceBays(plan, at)
    const hazards = new T.Group()
    hazards.name = 'Damage control'
    scene.add(hazards)
    jets = faultMesh(hazards, 'Burning conduits', new T.BoxGeometry(), ducts, thermal, column, plume, false)
    jets.onBeforeRender = view.capture
    glare = faultMesh(
      hazards,
      'Hot air scatter',
      new T.PlaneGeometry(),
      ducts,
      thermal,
      flareVertex,
      flareFragment,
      false,
    )
    glare.material.blending = T.AdditiveBlending
    glare.renderOrder = 6
    burnt = splitCovers(hazards, at, thermal)
    drive = burnSites(ducts, profiles, jets.geometry, glare.geometry, sources, scars, field)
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
    burnt.visible = glare.visible = jets.visible
    if (!jets.visible) view.clear()
    if (jets.visible) drive(shock, time, quiet)
    sparks.visible = !quiet && (alarm > 0.14 || span < 0.65)
    if (sparks.visible) thermal.arc.value.set(Math.min(2, span), shock.arc, shock.seed, shock.side)
  }
  return {
    uniforms,
    install,
    update,
    prepare: field.prepare,
    dispose() {
      view.clear()
      field.dispose()
    },
  }
}
