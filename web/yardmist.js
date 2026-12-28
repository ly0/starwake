// Work at the actual geometry depth. A low-resolution integration of
// single scattering is guided back to full resolution by the unmodified
// logarithmic surface; never mix sky or a shaft into the cockpit glass.
import * as T from 'three'
import { yardContact, readContact } from './yardcontact.js'
import { brightLamps, spreadLamps, readLamps } from './yardglare.js'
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
   vec3 hit=p*.5+vec3(.5,.5,.49994);
   if(textureSize(hillDepth,0).y>2048)hit.y*=.5;
   return mix(texture(hillDepth,hit),.73,smoothstep(.83,1.,edge));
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
 float mistCell(vec3 p,out float bank){
   // Scale in metres, advect in the terminal tangent. The smaller
   // billows move upward, not with a head turn or a change of zoom.
   vec3 t=p*vec3(.000057,.000142,.000061);
   t+=vec3(-.00106,-.00037,.00031)*seconds;
   float n=texture(turbulence,t).r;
   bank=n;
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
   float spread=pow(facing,9.);
   // At the bottom of the crossing most indirect light comes from
   // outside the plant. The horizon is warm, the occluded sea haze cool.
   float gilded=(1.-smoothstep(.019,.389,keyDir.y))*smoothstep(-.198,.0,keyDir.y);
   float lightWind=.68+.32*millSun;
   vec3 sky=mix(vec3(.236,.426,.68),vec3(.196,.334,.568),gilded)*(.006+.174*millSun);
   vec3 sunlight=mix(vec3(1.,.941,.839),vec3(1.1,.628,.334),gilded);
   vec3 direct=sunlight*phase*(.149+1.036*millSun)*hillDay;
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
     float bulkAir;
     float breeze=mistCell(p,bulkAir);
     float marine=exp(-.0028*max(0.,p.y));
     float haze=exp(-abs(p.y-173.-176.*(breeze-.5))*.0056);
     float cirrus=exp(-abs(p.y-1710.+377.*(breeze-.5))*.0041);
     float high=exp(-abs(p.y-3990.+620.*(breeze-.5))*.0023);
     float plant=1.-smoothstep(2400.,9260.,r);
     float rolls=breeze*breeze;
     float capped=1.-smoothstep(1800.,4120.,r);
     float curtain=exp(-abs(p.y-417.-210.*(breeze-.47))*.0086);
     float wake=exp(-abs(p.y-1276.-359.*(breeze-.5))*.0086);
     float mixing=.61*smoothstep(.23,.72,breeze)+.39*rolls;
     float air=.000015+.000058*marine+.000012*capped;
     air+=.000416*haze*mixing+.00074*cirrus*rolls+.00104*high*rolls;
     air+=capped*(.000421*curtain+.000269*wake)*mixing*lightWind;
     // Patchy advection fog over the outer service roads. A moist
     // updraft by the stack feeds the upper deck, with a much thinner
     // layer over the bridge. Keep the travelled openings clear nearby.
     float profile=p.y-1634.-259.*(bulkAir-.51);
     float lower=p.y-211.-131.*(bulkAir-.47);
     float lofty=p.y-4193.+667.*(bulkAir-.58);
     float softness=lengthStep*abs(ray.y);
     vec3 halfSpan=sqrt(vec3(89.*89.,164.*164.,191.*191.)+.174*softness*softness);
     vec3 vertical=vec3(lower,profile,lofty)/halfSpan;
     vec3 layers=exp2(-vertical*vertical)*vec3(89.,164.,191.)/halfSpan;
     float structure=bulkAir*.65+breeze*.35;
     float lift=smoothstep(.443,.834,structure);
     float skirt=smoothstep(541.,1622.,r);
     // Filter the vertical field over the ray step. A bank viewed
     // from above should keep its mass when it drops below one sample.
     float extra=dot(layers,vec3(.00112,.0036,.00431))*lift*(.129+.871*skirt);
     // In clear mid-day light keep the near face readable even with
     // the sun behind it. The outer gantries are still in the bank.
     extra*=(.71+.29*millLoad)*mix(.72+.28*gilded,1.,smoothstep(625.,2360.,t));
     float atten=1.-exp(-lengthStep*(air+extra)*vapour*plant*smoothstep(72.,575.,t));
     float light=lightAt(v*t);
     float low=.43+.43*max(0.,ray.y);
     vec3 incoming=sky*(.67+.351*breeze+.12*low)+direct*light;
     incoming+=vec3(.219,.341,.531)*gilded*millSun*.131*(1.-light);
     float cloudFraction=extra/max(.000001,air+extra);
     float grey=.51+.49*light;
     float lip=1.-.81*smoothstep(.492,.88,structure);
     float depthLight=light*lip;
     vec3 silver=sunlight*(depthLight*.397+light*spread*.701)*millSun*hillDay;
     vec3 reflected=vec3(.227,.329,.471)*(.061+.373*millSun);
     incoming+=cloudFraction*(silver+reflected*grey);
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
 ${readContact}
 ${readLamps}
 float portEnergy(vec3 c){return dot(c,vec3(.228,.69,.082));}
 void main(){
   vec3 source=texture(screen,at).rgb;
   float z=texture(distanceMap,at).r;
   float gradient=clamp(fwidth(z),.000071,.0017);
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
     stepDir=mat2(.7071,.7071,-.7071,.7071)*stepDir;
   }
   float gap=localCavity(at,z,gradient);
   float shield=exp2(-gap*3.9);
   vec3 ambient=mix(vec3(.13,.16,.22),vec3(1.),shield);
   ambient=mix(ambient,vec3(1.),smoothstep(.48,.92,portEnergy(source)));
   float e=portEnergy(source);
   float day=smoothstep(.07,.65,millSun);
   float dark=1.-smoothstep(.097,.61,e);
   vec3 diffuse=source*source*ambient*(1.-.038*ao);
   vec3 filtered=diffuse*mix(vec3(.919,1.018,1.146),vec3(1.),1.-dark);
   filtered+=vec3(.0016,.003,.0056)*dark*day;
   vec3 lit=filtered*fog.a+fog.rgb*fog.rgb;
   // Only spread the bright component. Preserve the centre of each
   // light and the surface detail behind the outer fringe.
   vec3 flare=diffusion(gl_FragCoord.xy);
   lit+=flare*(.159+.526*(1.-millSun))*max(vec3(0.),1.-lit);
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
   c=mix(c,vec3(portEnergy(c)),.066+millSun*.091);
   vec3 toe=clamp(c*1.193-.068,0.,1.);
   c=mix(toe,c*(.841+.101*day),.491*(1.-smoothstep(.07,.421,e)));
   c+=vec3(-.012,.002,.023)*(1.-smoothstep(.091,.474,portEnergy(c)));
   c+=vec3(.016,.011,-.003)*smoothstep(.53,.872,e);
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

export function dockMist(renderer, shadow, turbulence, air, yardFlux, profile) {
  const gl = renderer.getContext()
  const attrs = gl.getContextAttributes()
  if (
    !attrs ||
    !shadow ||
    !attrs.stencil ||
    gl.getParameter(gl.DEPTH_BITS) !== 24 ||
    (!profile && air < 0.03)
  )
    return
  const u = {
    ...profile?.uniforms,
    screen: { value: null },
    yardFlux,
    distanceMap: { value: null },
    veil: { value: null },
    lamp4: { value: null },
    lamp8: { value: null },
    lamp16: { value: null },
    lamp32: { value: null },
    lensWeights: { value: new T.Vector4() },
    contact: { value: null },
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
  const shade = new T.Scene(),
    scene = new T.Scene(),
    layer = new T.Scene()
  const horizon = sheet(geo, u, yardContact),
    material = sheet(geo, u, profile?.mist ?? mist),
    transfer = sheet(geo, u, profile ? finish.replace(yardLight, profile.light) : finish)
  shade.add(horizon)
  scene.add(material)
  layer.add(transfer)
  // A half-size light buffer followed by four progressively wider
  // lobes. sRGB attachments preserve dim tails in 8 bits and decode
  // before bilinear filtering. No float framebuffer extension needed.
  const bank = { value: null }
  const extract = sheet(geo, u, brightLamps)
  const blur = sheet(geo, { bank }, spreadLamps)
  const lamps = [null, u.lamp4, u.lamp8, u.lamp16, u.lamp32].map((output) => {
    const pass = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, colorSpace: T.SRGBColorSpace })
    if (output) output.value = pass.texture
    return pass
  })
  let frame, veil, contact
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
      let x = w, y = h
      for (const pass of lamps) {
        x = Math.ceil(x / 2)
        y = Math.ceil(y / 2)
        pass.setSize(x, y)
      }
      // Shift weight toward the wider lobes as pixel density rises.
      const scale = T.MathUtils.smoothstep(h, 512, 1936)
      u.lensWeights.value.set(.35 - .24 * scale, .34 - .16 * scale, .21 + .12 * scale, .10 + .28 * scale)
      u.screen.value = frame.texture
      u.distanceMap.value = depthTexture
    }
    const ratio = Math.min(0.5, Math.sqrt((fine ? 760000 : 450000) / (w * h)))
    const width = Math.max(1, Math.round(w * ratio)),
      height = Math.max(1, Math.round(h * ratio))
    if (!contact || width !== contact.width || height !== contact.height) {
      contact?.dispose()
      contact = new T.WebGLRenderTarget(width, height, { depthBuffer: false })
      u.contact.value = contact.texture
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
        for (let i = 0; i < lamps.length; i++) {
          renderer.setRenderTarget(lamps[i])
          if (i) bank.value = lamps[i - 1].texture
          renderer.render(i ? blur : extract, cam)
        }
        renderer.setRenderTarget(contact)
        renderer.render(shade, cam)
        renderer.setRenderTarget(veil)
        renderer.render(scene, cam)
        renderer.setRenderTarget(null)
        renderer.render(layer, cam)
      } finally {
        renderer.setRenderTarget(null)
      }
    },
    dispose() {
      for (const pass of lamps) pass.dispose()
      extract.material.dispose()
      blur.material.dispose()
      geo.dispose()
      material.material.dispose()
      horizon.material.dispose()
      contact?.dispose()
      transfer.material.dispose()
      veil?.dispose()
      frame?.dispose()
    },
  }
}
