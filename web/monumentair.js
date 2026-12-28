// The wide pass resolves shafts cast by the actual decks. Thin waterfalls,
// glowing slag and exhaust get a second, higher-frequency march restricted
// to the projected nozzle volume. Both end at the same opaque depth.
import * as T from 'three'
import { seaImage } from './monumentsea.js'
import { sprayField } from './monumentparticles.js'
import { dockMist } from './yardmist.js'
import { turbulence } from './processheat.js'
import { worksLight } from './monumentpaint.js'

const mist = `
 varying vec2 at;
 uniform highp sampler2D distanceMap;
 uniform highp sampler2DShadow hillDepth;
 uniform highp sampler3D turbulence;
 uniform mat4 unproject,viewToPort,hillView;
 uniform vec3 keyDir,scatterColour;
 uniform float eyeLog,seconds,hillDay,millSun,vapour,millLoad,worksDust;
 ${worksLight}
 float sunAt(vec3 p){
  vec3 q=(hillView*vec4(p,1.)).xyz;
  vec3 a=abs(q);
  float edge=max(a.x,max(a.y,a.z));
  if(edge>=1.||hillDay==0.)return hillDay;
  vec3 hit=q*.5+vec3(.5,.5,.49997);
  if(textureSize(hillDepth,0).y>2048)hit.y*=.5;
  float l=texture(hillDepth,hit);
  return mix(l,.79,smoothstep(.82,1.,edge))*hillDay;
 }
 void main(){
  vec3 line=(unproject*vec4(at*2.-1.,1.,1.)).xyz;
  vec3 view=normalize(line);
  vec3 ray=mat3(viewToPort)*view,eye=viewToPort[3].xyz;
  float z=texture(distanceMap,at).r;
  float reach=min(11750.,(exp2(z*eyeLog)-1.)/max(.001,-view.z));
  float facing=max(0.,dot(ray,keyDir));
  float warm=1.-smoothstep(.048,.38,keyDir.y);
  vec3 tone=mix(vec3(.91,.938,1.),vec3(1.24,.591,.217),warm);
  float phase=.13+.33*pow(facing,5.)+.78*pow(facing,26.);
  vec3 sky=scatterColour*(.017+.142*millSun);
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec3 lit=vec3(0.);
  float through=1.;
  float end=0.;
  for(int i=0;i<36;i++){
   float v=(float(i)+1.)/36.;
   float next=reach*v*(.42+.58*v);
   float ds=next-end;
   float t=end+ds*(.21+.58*jitter);
   end=next;
   vec3 p=eye+ray*t;
   float r=length(p.xz);
   if(r>4890. || p.y>4260.)continue;
   float low=exp(-max(0.,p.y)*.00186);
   float plume=texture(turbulence,p*vec3(.000089,.000164,.000089)-seconds*vec3(.00065,.00041,.0002)).r;
   float sun=sunAt(view*t);
   float mist=.000039+.000098*low+.000082*low*plume;
   float gas=mist*vapour*(.44+1.04*plume)*(.84+worksDust*.76);
   vec3 flux=yardIrradiance(p)*millLoad;
   float energy=dot(flux,vec3(.23,.67,.1));
   float local=energy*(.000087+.000056*plume);
   float thickness=(gas+local)*(1.-smoothstep(2100.,4850.,r));
   float a=1.-exp(-thickness*ds);
   vec3 direct=tone*phase*sun*(.031+millSun*1.12);
   vec3 lamp=flux*(.31+plume*.51)*(.63+.45*low);
   lit+=through*a*(lamp+sky+direct);
   through*=1.-a;
  }
  gl_FragColor=vec4(sqrt(min(lit,vec3(1.))),through);
 }
`

const vertex = `
 #include <common>
 #include <logdepthbuf_pars_vertex>
 attribute vec4 phase;
 attribute vec4 pigment;
 varying vec4 liquid,glow;
 varying vec3 entry,exitAt,rayScale;
 void main(){
  mat4 space=modelViewMatrix*instanceMatrix;
  exitAt=position;
  entry=inverse(space)[3].xyz;
  rayScale=vec3(length(space[0].xyz),length(space[1].xyz),length(space[2].xyz));
  liquid=phase;
  glow=pigment;
  gl_Position=projectionMatrix*space*vec4(position,1.);
  #include <logdepthbuf_vertex>
 }
`
const fragments = `
 #include <common>
 #include <logdepthbuf_pars_fragment>
 uniform highp sampler3D billow;
 uniform highp sampler2D limitMap;
 uniform float clockTime,sunlight,scaleLog,masked;
 uniform vec3 hazeTint;
 varying vec4 liquid,glow;
 varying vec3 entry,exitAt,rayScale;
 float cloud(vec3 p){
   return texture(billow,p).r*.588+texture(billow,p*2.48).r*.284+texture(billow,p*5.21).r*.128;
 }
 void main(){
  #include <logdepthbuf_fragment>
  vec3 delta=exitAt-entry;
  vec3 ray=delta/max(.001,length(delta*rayScale));
  vec3 safeRay=mix(vec3(1.e-7),ray,greaterThan(abs(ray),vec3(1.e-7)));
  vec3 lo=(-.5-entry)/safeRay,hi=(.5-entry)/safeRay;
  vec3 front=min(lo,hi);
  float a=max(max(max(front.x,front.y),front.z),.0);
  float b=length(delta*rayScale);
  if(masked>.5){
   float z=texelFetch(limitMap,ivec2(gl_FragCoord.xy),0).r;
   b=min(b,(exp2(z*scaleLog)-1.)*b*gl_FragCoord.w);
  }
  if(b<=a)discard;
  float type=liquid.x,seed=liquid.y;
  bool fall=type==0.||type==1.||type==8.;
  bool lava=type==1.;
  bool raylight=type==7.;
  float span=(b-a)/18.;
  float rand=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))));
  float time=clockTime*liquid.z*.023+seed*71.;
  float trans=1.;
  vec3 light=vec3(0.);
  for(int i=0;i<18;i++){
   vec3 q=entry+ray*(a+span*(float(i)+.187+.628*rand));
   float y=.5+q.y*liquid.w;
   float top=smoothstep(0.,.094,y);
   float rad=length(q.xz);
   float r=rad;
   float density=0.;
   float nd=0.;
   if(fall){
    float step=sqrt(max(.0,y));
    vec3 p=vec3(q.x*.86,step*.31-time,seed+q.z*.51);
    nd=cloud(p);
    float rib=texture(billow,p*vec3(2.47,.48,1.)).r;
    float trail=cloud(p*vec3(.49,.79,.33)+vec3(time*.017,0.,2.4));
    nd+=.42*(trail-.5);
    r=length(vec2(q.x*.37,q.z+sin(y*3.21)*.073+(nd-.5)*y*.19));
    float width=mix(.246,.419,smoothstep(.14,.9,y));
    float edge=(1.-smoothstep(width*.577,width+.034,abs(q.x+.087*(trail-.5)*y)))*(1.-smoothstep(.088,.259,r));
    density=smoothstep(.265+.197*y,.711,nd*.836+rib*.248)*edge;
    density*=mix(1.,.436,y);
    if(type==8.)density*=.32;
   }else if(raylight){
    r=length(q.xz*vec2(1.,.67));
    density=.052*exp(-r*r*19.)*(1.-smoothstep(.27,.68,y));
    nd=.5;
   }else{
    vec2 axis=q.xz;
    axis.x+=(type==3.?.013:.17)*y*y+.072*sin(5.*y-time*1.73)*y;
    axis.y+=.043*sin(time+3.8*y);
    vec3 p=vec3(axis.x*.324+seed,y*.416-time,axis.y*.34+time*.272);
    nd=cloud(p);
    float spread=.164+.223*y+.079*sin(y*5.);
    if(type==3.)spread=.361-.19*y;
    float border=length(axis)/spread;
    float core=1.-smoothstep(.32,1.271,border+.53*(.5-nd));
    density=smoothstep(.279,.759,nd+.131*core)*core;
    density*=.41+.59*(1.-y);
   }
   float fade=(1.-smoothstep(fall?.79:.54,1.,y))*(fall?1.:top);
   float k=1.-exp(-span*density*fade*glow.a/max(22.,min(rayScale.x,rayScale.z))*(fall?5.93:4.46));
   vec3 hue=glow.rgb*(.093+.235*nd+.881*sunlight);
   if(fall&&!lava)hue*=.27+.49*nd+.12*y;
   if(type==3.)hue*=.66;
   if(lava)hue=mix(vec3(.83,.108,.015),vec3(1.,.814,.29),smoothstep(.26,.72,nd))*(.84+nd*.45);
   if(raylight)hue=glow.rgb*1.83;
   if(type==5.)hue+=vec3(.65,.172,.029)*(1.-smoothstep(0.,.43,y));
   hue=mix(hue,hazeTint*(.11+.69*sunlight),smoothstep(1750.,10900.,a)*.67);
   light+=trans*k*hue;
   trans*=1.-k;
   if(trans<.026)break;
  }
  if(trans>.998)discard;
  gl_FragColor=vec4(light/max(.0001,1.-trans),1.-trans);
  #include <colorspace_fragment>
 }
`
const kinds = ['curtain', 'slag', 'stack', 'spray', 'jet', 'smoke', 'dust', 'shaft', 'drip']
function streams(rows, gas) {
  const selected = rows.filter((e) => kinds.includes(e.kind))
  if (selected.length === 0) return
  const geometry = new T.BoxGeometry(1, 1, 1)
  const phases = [],
    tints = []
  const u = {
    billow: { value: gas },
    limitMap: { value: null },
    scaleLog: { value: 0 },
    masked: { value: 0 },
    clockTime: { value: 0 },
    sunlight: { value: 0.5 },
    hazeTint: { value: new T.Color(0.238, 0.338, 0.489) },
  }
  const material = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragments,
    uniforms: u,
    depthWrite: false,
    transparent: true,
    side: T.BackSide,
  })
  const mesh = new T.InstancedMesh(geometry, material, selected.length)
  mesh.name = 'Works / condensing vapour'
  for (const [i, { kind, pos, rot, w, h, d, col, power }] of selected.entries()) {
    const index = kinds.indexOf(kind)
    const dir = index === 0 || index === 1 || index === 7 || index === 8 ? -1 : 1
    const x = new T.Matrix4().compose(pos, rot, new T.Vector3(w, h, d))
    mesh.setMatrixAt(i, x.multiply(new T.Matrix4().makeTranslation(0, 0.5 * dir, 0)))
    phases.push(index, (i * 0.517) % 1, index === 1 ? 0.73 : dir < 0 ? 1.37 : 0.58, dir)
    tints.push(...new T.Color(col).toArray(), power)
  }
  geometry.setAttribute('phase', new T.InstancedBufferAttribute(new Float32Array(phases), 4))
  geometry.setAttribute('pigment', new T.InstancedBufferAttribute(new Float32Array(tints), 4))
  return {
    mesh,
    draw(t, sun, depth, log) {
      u.clockTime.value = t
      u.sunlight.value = sun
      u.scaleLog.value = log
      u.limitMap.value = depth || null
      u.masked.value = +!!depth
      material.depthTest = !depth
    },
    dispose() {
      mesh.dispose()
      geometry.dispose()
      material.dispose()
    },
  }
}

export function worksAir(gl, shade, c) {
  let gas, flux, pass, density, sea
  const scene = new T.Scene(),
    local = new T.Group()
  local.matrixAutoUpdate = false
  scene.add(local)
  function init() {
    gas = turbulence()
    sea = seaImage(gl, c, gas)
    flux = { value: null }
    const tint = [0xb7d7fa, 0, 0xb8887a, 0xc6e3fa, 0xada7a2, 0xfbc189, 0, 0xb3d9dd][c.terrain]
    pass = dockMist(gl, shade, gas, c.chart.air, flux, {
      light: worksLight,
      mist,
      uniforms: {
        scatterColour: { value: new T.Color(tint) },
        worksDust: { value: +(c.terrain === 5 || c.terrain === 2) },
      },
    })
  }
  return {
    prepare(site) {
      if (!gas) init()
      const stage = site.plan.stage
      if (stage === 3) site.streams = streams(site.effects, gas)
      if (stage === 3 || stage === 1) {
        const rows = stage === 1 ? site.effects.filter((s) => s.kind === 'weld') : site.effects
        site.spray = sprayField(rows, c.chart.gravity, c.chart.seed + site.plan.index * 23)
      }
    },
    opaque(site, fine) {
      density = 0
      if (!pass || !site) return
      density = 1 - T.MathUtils.smoothstep(site.range, 5010, 9260)
      return pass.opaque(density, fine)
    },
    draw(site, cam, t, day, depth, h) {
      if (!site) return
      const u = site.paint.uniforms
      sea?.draw(site, cam, t, h, depth, density)
      if (site.streams || site.spray) {
        local.matrix.copy(site.root.matrix)
        local.matrixWorldNeedsUpdate = true
        const limit = Math.log2(cam.far + 1)
        for (const effect of [site.streams, site.spray]) {
          if (!effect) continue
          local.add(effect.mesh)
          effect.draw(t, u.millSun.value, depth, limit, gl.domElement.height)
        }
        gl.render(scene, cam)
        local.clear()
      }
      if (!depth) return
      flux.value = u.yardFlux.value
      pass.draw(cam, site.root, t, day, u, density)
    },
    dispose() {
      pass?.dispose()
      sea?.dispose()
      gas?.dispose()
    },
  }
}
