// Work at the actual geometry depth. A low-resolution integration of
// single scattering is guided back to full resolution by the unmodified
// logarithmic surface; never mix sky or a shaft into the cockpit glass.
import * as T from 'three'
import { yardLight } from './docklight.js'

const vertexShader = `
 varying vec2 at;
 void main(){at=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}
`

const mist = `
 varying vec2 at;
 uniform highp sampler2D distanceMap;
 uniform highp sampler2DShadow hillDepth;
 uniform highp sampler3D turbulence;
 ${yardLight}
 uniform mat4 unproject,viewToPort,hillView;
 uniform vec3 keyDir;
 uniform float eyeLog,seconds,hillDay,millSun,millFire,vapour,millLoad;
 float lightAt(vec3 view){
   if(hillDay<=.0)return 0.;
   vec3 p=(hillView*vec4(view,1.)).xyz;
   float edge=max(max(abs(p.x),abs(p.y)),abs(p.z));
   if(edge>=1.)return .73;
   return mix(texture(hillDepth,p*.5+vec3(.5,.5,.49994)),.73,smoothstep(.83,1.,edge));
 }

 // The small jet can be shorter than a single distant fog step. Refine
 // only the intersected segments, at the same physical depth as the mist.
 // Clipping at the first surface lets the mouth eclipse the far half of
 // the hot gas while the near half stays visible against the lining.
 vec4 flue(vec3 p,float light,float forward){
   float y=p.y-1281.;
   vec2 axis=vec2(abs(p.x)-1840.,p.z+2540.);
   float a=clamp(y/994.,0.,1.);
   vec2 wind=vec2(sign(p.x)*(132.*a*a+43.*a),-67.*a);
   float r=length(axis-wind);
   float core=clamp(103.+y*.283,51.,151.);
   if(r>max(core*1.37,179.+a*323.))return vec4(0.);
   vec3 flow=vec3(axis.x-wind.x,y,axis.y-wind.y);
   vec3 d=flow*vec3(.000187,.000132,.000187);
   d.y-=.0056*seconds;
   d.x+=sign(p.x)*.331;
   float f=texture(turbulence,d).r;
   f+=.48*texture(turbulence,d*2.38+vec3(.31,-.0013*seconds,.0)).r;
   f+=.21*texture(turbulence,d*5.16-.138).r;
   float heat=r/core;
   float flame=exp(-1.8*heat*heat)*smoothstep(-366.,-219.,y)*(1.-smoothstep(-78.,126.,y));
   float burn=flame*millFire*(.33+.91*f);
   float radius=76.+a*214.+29.*sin(y*.018-.33*seconds);
   float fold=(r+53.*(f-.77))/radius;
   float emission=exp(-1.88*fold*fold)*smoothstep(-47.,135.,y)*(1.-smoothstep(285.,954.,y));
   emission*=smoothstep(.37,1.25,f)*(.27+.73*millFire);
   float air=emission*.0063*vapour;
   float gas=burn*.0066;
   vec3 warm=mix(vec3(1.,.178,.021),vec3(1.,.742,.231),clamp(.78-heat*.61-y*.0014,.0,1.));
   vec3 rim=vec3(1.,.924,.79)*light*(.48+.97*pow(forward,9.));
   vec3 vapourLight=(vec3(.26,.341,.425)+rim)*(.049+millSun*.82);
   vapourLight+=vec3(.78,.232,.048)*millFire*exp(-max(y,0.)*.0097);
   return vec4(gas*warm*1.32+air*vapourLight,air+gas);
 }
 float mistCell(vec3 p){
   // Scale in metres, advect in the terminal tangent. The smaller
   // billows move upward, not with a head turn or a change of zoom.
   vec3 t=p*vec3(.000057,.000142,.000061);
   t+=vec3(-.00106,-.00037,.00031)*seconds;
   float n=texture(turbulence,t).r;
   n+=.51*texture(turbulence,2.74*t+vec3(0.,-.00041*seconds,.43)).r;
   n+=.206*texture(turbulence,9.14*t-.38).r;
   return smoothstep(.41,1.287,n);
 }
 void main(){
   vec3 viewRay=(unproject*vec4(at*2.-1.,1.,1.)).xyz;
   viewRay/=max(.001,-viewRay.z);
   float d=texture(distanceMap,at).r;
   float reach=min((exp2(d*eyeLog)-1.)*length(viewRay),8950.);
   if(reach<10.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
   vec3 v=normalize(viewRay);
   vec3 ray=mat3(viewToPort)*v;
   vec3 eye=viewToPort[3].xyz;
   float facing=clamp(dot(ray,keyDir),0.,1.);
   float phase=.184+.179*pow(facing,4.)+.498*pow(facing,19.);
   vec3 sky=vec3(.25,.411,.637)*(.013+.146*millSun);
   vec3 direct=vec3(1.,.926,.817)*phase*(.16+.85*millSun)*hillDay;
   // Nonuniform midpoints preserve near-ground wakes at long ranges.
   float through=1.;
   vec3 glow=vec3(0.);
   vec3 rnd=fract(vec3(gl_FragCoord.xyx)*vec3(.1031,.11369,.13787));
   rnd+=dot(rnd,rnd.zyx+17.17);
   float jitter=fract((rnd.x+rnd.y)*rnd.z);
   float end=0.;
   const int n=32;
   for(int i=0;i<n;i++){
     float k=(float(i)+1.)/float(n);
     float next=reach*k*(.36+.64*k);
     float lengthStep=next-end;
     float t=end+lengthStep*(.23+.54*jitter);
     end=next;
     vec3 p=eye+ray*t;
     float r=length(p.xz+vec2(0.,3260.));
     if(p.y>5900.||r>9260.)continue;
     float breeze=mistCell(p);
     float marine=exp(-.0028*max(0.,p.y));
     float haze=exp(-abs(p.y-173.-176.*(breeze-.5))*.0056);
     float cirrus=exp(-abs(p.y-1710.+377.*(breeze-.5))*.0041);
     float high=exp(-abs(p.y-3990.+620.*(breeze-.5))*.0023);
     float plant=1.-smoothstep(2400.,9260.,r);
     float rolls=breeze*breeze;
     float air=(.000017+.000036*marine+(.00041*haze+.00096*cirrus+.00147*high)*rolls*rolls);
     float atten=1.-exp(-lengthStep*air*vapour*plant*smoothstep(0.,370.,t));
     float light=lightAt(v*t);
     vec3 incoming=sky*(.76+.28*breeze)+direct*light;
     vec3 halo=yardIrradiance(p);
     incoming+=halo*(.19+1.76*(1.-millSun));
     float pool=texture(yardFlux,yardUV(p)).a;
     incoming+=vec3(.41,.73,1.)*pool*(.79+1.49*(1.-millSun));
     float heat=length((p-vec3(0.,763.,-3260.))*vec3(.00168,.0024,.00168));
     incoming+=vec3(1.,.303,.081)*millFire*max(0.,1.42-heat)*.9;
     glow+=through*atten*incoming;
     through*=1.-atten;

     vec3 proximity=abs(vec3(abs(p.x)-1840.,p.y-1554.,p.z+2540.));
     if(millLoad>.01&&all(lessThan(proximity,vec3(655.,732.,582.)+lengthStep))){
       int count=int(clamp(ceil(lengthStep/33.),1.,11.));
       float span=lengthStep/float(count);
       for(int j=0;j<count;j++){
         float q=next-lengthStep+span*(float(j)+.163+.674*jitter);
         vec4 plume=flue(eye+ray*q,light,facing);
         float extinct=1.-exp(-plume.a*span);
         glow+=through*plume.rgb*(extinct/max(.0000001,plume.a));
         through*=1.-extinct;
       }
     }
     if(through<.028)break;
   }
   gl_FragColor=vec4(sqrt(min(glow,vec3(1.))),through);
 }
`

const finish = `
 varying vec2 at;
 uniform highp sampler2D screen,distanceMap,veil;
 uniform mat4 unproject,viewToPort;
 ${yardLight}
 uniform float eyeLog,amount,millSun;
 float portEnergy(vec3 c){return dot(c,vec3(.228,.69,.082));}
 void main(){
   vec3 source=texture(screen,at).rgb;
   float z=texture(distanceMap,at).r;
   float metres=exp2(z*eyeLog)-1.;
   if(metres<7.){gl_FragColor=vec4(source,1.);return;}
   // Bilateral upsample. Exact surface depth also protects antenna tips
   // and canopy posts far thinner than a single integration pixel.
   vec2 dims=vec2(textureSize(veil,0)),tc=at*dims-.5,base=floor(tc),f=fract(tc);
   vec4 sum=vec4(0.);
   float total=0.;
   for(int i=0;i<9;i++){
     vec2 off=vec2(i%3-1,i/3-1)+step(vec2(.5),f);
     vec2 q=(base+off+.5)/dims;
     vec2 d=off-f;
     float k=abs(z-texture(distanceMap,q).r);
     float w=exp(-.83*dot(d,d))/(1.+29700.*k*k);
     total+=w;
     sum+=texture(veil,q)*w;
   }
   vec4 fog=sum/max(total,.000001);
   fog=mix(vec4(0.,0.,0.,1.),fog,smoothstep(.014,.109,total)*smoothstep(8.,45.,metres));
   vec2 pixel=1./vec2(textureSize(screen,0));
   vec3 bloom=vec3(0.);
   float ao=0.;
   // Resolve short creases at screen scale. Depth differences from a
   // distant plane (or across a silhouette) cannot cast a contact shadow.
   vec2 stepDir=vec2(.998,.071);
   for(int i=0;i<8;i++){
     vec2 p=stepDir*pixel;
     vec2 q=at+p*float(1+(i%3)*2);
     float dz=(z-texture(distanceMap,q).r)*eyeLog;
     float k=smoothstep(.004,.029,dz)*(1.-smoothstep(.061,.243,dz));
     ao+=k;
     vec3 t=texture(screen,at+p*(i%2==0?3.43:8.21)).rgb;
     bloom+=t*t*smoothstep(.62,.98,portEnergy(t));
     stepDir=mat2(.7071,.7071,-.7071,.7071)*stepDir;
   }
   vec3 filtered=source*source*(1.-.052*ao);
   vec3 lit=filtered*fog.a+fog.rgb*fog.rgb;
   lit+=bloom*(.012+.054*(1.-millSun));
   if(metres<10200.){
     vec3 line=(unproject*vec4(at*2.-1.,1.,1.)).xyz;
     vec3 p=viewToPort[3].xyz+mat3(viewToPort)*line*(metres/max(.001,-line.z));
     vec3 glow=yardIrradiance(p);
     float pool=texture(yardFlux,yardUV(p)).a;
     // A dim diffuse floor for the apron and water directly under
     // the cranes. Keep the beams behind all foreground silhouettes.
     float mixLight=(1.-smoothstep(6800.,10200.,metres))*(1.-.92*millSun);
     lit+=(glow*.016+vec3(.12,.31,.55)*pool*.154)*mixLight*fog.a;
   }
   // An achromatic toe keeps rivet seams readable at low sun. Keep
   // beacon colours and reduce only the broad daylight saturation.
   vec3 c=sqrt(max(vec3(0.),lit));
   c=mix(c,vec3(portEnergy(c)),millSun*.143);
   c=clamp(c*1.189-.078,0.,1.);
   c+=vec3(-.008,.001,.019)*(1.-smoothstep(.06,.56,portEnergy(c)));
   gl_FragColor=vec4(mix(source,c,amount*smoothstep(7.,34.,metres)),1.);
 }
`
function sheet(geo, uniforms, fragmentShader) {
  const mat = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    blending: T.NoBlending,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  return mesh
}

export function dockMist(renderer, shadow, turbulence, air, yardFlux) {
  const gl = renderer.getContext()
  const attrs = gl.getContextAttributes()
  if (!attrs || !shadow || !attrs.stencil || gl.getParameter(gl.DEPTH_BITS) !== 24 || air < 0.03) return
  const u = {
    screen: { value: null },
    yardFlux,
    distanceMap: { value: null },
    veil: { value: null },
    turbulence: { value: turbulence },
    unproject: { value: new T.Matrix4() },
    viewToPort: { value: new T.Matrix4() },
    keyDir: { value: new T.Vector3() },
    seconds: { value: 0 },
    eyeLog: { value: 0 },
    amount: { value: 0 },
    vapour: { value: Math.min(1, air * 1.54) },
    millSun: { value: 0 },
    millFire: { value: 0 },
    millLoad: { value: 0 },
    hillView: shadow.hillView,
    hillDay: shadow.hillDay,
    hillDepth: shadow.hillDepth,
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const scene = new T.Scene(),
    layer = new T.Scene()
  const material = sheet(geo, u, mist),
    transfer = sheet(geo, u, finish)
  scene.add(material)
  layer.add(transfer)
  let frame, veil
  function resize(w, h, fine) {
    if (!frame || frame.width !== w || frame.height !== h) {
      frame?.dispose()
      const depthTexture = new T.DepthTexture(
        w,
        h,
        T.UnsignedInt248Type,
        undefined,
        undefined,
        undefined,
        T.NearestFilter,
        T.NearestFilter,
        undefined,
        T.DepthStencilFormat,
      )
      frame = new T.WebGLRenderTarget(w, h, {
        stencilBuffer: true,
        format: attrs.alpha ? T.RGBAFormat : T.RGBFormat,
        depthTexture,
      })
      u.screen.value = frame.texture
      u.distanceMap.value = depthTexture
    }
    const k = Math.min(0.5, Math.sqrt((fine ? 170000 : 88000) / (w * h)))
    const a = Math.max(1, Math.round(w * k)),
      b = Math.max(1, Math.round(h * k))
    if (!veil || veil.width !== a || veil.height !== b) {
      veil?.dispose()
      veil = new T.WebGLRenderTarget(a, b, {
        depthBuffer: false,
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
      })
      u.veil.value = veil.texture
    }
  }
  return {
    opaque(amount, fine) {
      if (amount <= 0.001 || renderer.getRenderTarget() || gl.isContextLost()) return
      const w = gl.drawingBufferWidth,
        h = gl.drawingBufferHeight
      if (!w || !h) return
      resize(w, h, fine)
      // The volume shader uses the first visible surface. Capture only
      // depth here, and read colour after the cloud pass has finished.
      try {
        renderer.setRenderTarget(frame)
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST)
      } finally {
        renderer.setRenderTarget(null)
      }
      return frame.depthTexture
    },
    draw(cam, root, t, sun, load, amount) {
      if (!frame || amount <= 0.001 || renderer.getRenderTarget() || gl.isContextLost()) return
      const w = frame.width,
        h = frame.height
      u.seconds.value = t
      u.eyeLog.value = Math.log2(cam.far + 1)
      u.viewToPort.value.copy(root.matrix).invert()
      u.keyDir.value.copy(sun).transformDirection(u.viewToPort.value)
      u.viewToPort.value.multiply(cam.matrixWorld)
      u.unproject.value.copy(cam.projectionMatrixInverse)
      u.millSun.value = load.millSun.value
      u.millFire.value = load.millFire.value
      u.millLoad.value = load.millLoad.value
      u.amount.value = amount
      // Leave the original depth intact for rain and the WebGPU pass.
      try {
        renderer.setRenderTarget(frame)
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
        renderer.setRenderTarget(veil)
        renderer.render(scene, cam)
        renderer.setRenderTarget(null)
        renderer.render(layer, cam)
      } finally {
        renderer.setRenderTarget(null)
      }
    },
    dispose() {
      geo.dispose()
      material.material.dispose()
      transfer.material.dispose()
      veil?.dispose()
      frame?.dispose()
    },
  }
}
