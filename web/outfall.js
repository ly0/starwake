// A hanging stream in the valley's local east/up/north frame. Local X is
// across the rim and +Z points out over the lake. The water, airborne
// sheet and impact share a launch speed and regional gravity.
import * as T from 'three'
import { basis, dot3, nearSquared, offsetPoint, unitPoint } from './geodesy.js'
import { hillVertex, hillFragment } from './hillshade.js'
import { solarMask } from './skyprint.js'
import { bowShader, sprayLight } from './waterbow.js'
import { springCenter } from './overfall.js'

export function flightSpan(s, g) {
  const time = Math.sqrt((2 * s.rise) / g)
  return { time, reach: time * s.speed }
}
export function lipPoint(c) {
  const s = c.spring
  const [a, b] = s.axis,
    [x, n] = s.mouth
  const w = springCenter(0)
  const at = offsetPoint(c.chart.sites[s.site].at, x + a * s.lip + b * w, n + b * s.lip - a * w, c.R)
  const frame = basis(at)
  return [...at, Math.atan2(dot3(s.side, frame.n), dot3(s.side, frame.e))]
}

const common = `
 #include <common>
 uniform vec4 run;
 uniform float age,span,presence;
 varying vec3 sightLine;
 varying vec3 sprayRay,sprayOrigin,sprayEye,spraySun;
 varying vec4 detail;
 varying vec3 fallPose;
 varying float veil;
 // All time terms complete integer revolutions at the clock rollover.
 float turn(float t,float cycles){
    return 6.28318530718*t*(cycles/128.);
 }
`
const vertex =
  hillVertex +
  common +
  `
 uniform vec3 daylight;
 #include <logdepthbuf_pars_vertex>
 attribute vec4 stream;
 void main(){
   float high=run.x;
   float drop=run.y;
   float extent=run.z;
   vec3 point=vec3(0.);
   float alpha=1.;
   detail=vec4(0.);
   #ifdef SPILL
     float phase=position.y;
     float flight=clamp(phase,0.,1.05);
     float travel=phase*drop;
     float born=age-travel;
     float lane=position.x;
     float x=stream.x+lane*stream.y;
     float body=smoothstep(.03,.78,flight);
     float knot=.69*sin(x*1.17)+.46*cos(x*.57)+.26*cos(4.37*x+turn(born,113.));
     float pulse=.55*sin(x*1.33+turn(born,81.))+.79*cos(x*.42+turn(born,139.));
     float fan=stream.z+knot*.042+pulse*.027;
     point.z=extent*phase*mix(1.,fan,smoothstep(.0,.4,flight));
     point.x=x+flight*(sin(1.83*x+turn(born,31.))*.56+.61*cos(2.43*x)+x*.11)+
         body*(1.31*sin(.312*x+turn(born,51.))+.84*sin(phase*31.+turn(born,33.)));
     point.y=high*(1.-flight*flight)+.56-min(point.z,0.)*.109;
     // Transport intersecting ripples at the launch velocity. They
     // remain within the surveyed 24 cm envelope. An evenly pitched
     // standing wave would repeat its specular highlight across the rim.
     float fold=.118*sin(.69*x+1.56*knot+turn(born,48.))+
         .071*cos(1.39*x+.47*pulse+turn(born,107.)+12.*stream.z)+
         .035*sin(3.16*x+.63*knot+.22*pulse-turn(born,147.));
     point.y+=fold*mix(.68,1.,smoothstep(-.15,.09,phase));
     point.x+=pow(flight,1.79)*(.561*x+1.822*sin(x*.454)+1.434*sin(x*1.23+turn(born,29.))+2.73*cos(.719*x+turn(born,63.)));
     point.z+=body*(.72*sin(x*.92+turn(born,41.))+.91*cos(32.*phase+turn(born,83.)));
     detail=vec4(x,phase,lane,stream.z);
     alpha=stream.w*smoothstep(-.151,-.015,phase+.021*knot+.011*pulse);
   #endif
   #ifdef BASIN
     vec2 d=position.xy;
     float radius=length(d);
     float crest=sin(radius*1.87-turn(age,104.));
     point=vec3(d.x,.18+(.26+.12*crest)*(1.-smoothstep(15.,46.,radius)),d.y+extent);
     detail=vec4(d,crest,0.);
     alpha=1.-smoothstep(18.,47.,radius);
   #endif
   #ifdef JET
     float u=position.y;
     float wide=position.x;
     float hz=stream.w;
     float t=128./hz;
     float mag=.48+stream.z*.82;
     float swing=6.283185*stream.x;
     vec2 dir=vec2(cos(swing),sin(swing));
     vec2 crossFlow=vec2(-dir.y,dir.x);
     vec2 base=vec2(8.*stream.y,extent+4.63*sin(stream.y*33.));
     float adv=fract(age*(hz/128.)-u+.53*stream.y);
     float life=1.-smoothstep(.14,.49,adv);
     float misting=turn(age,71.)+7.*stream.z+3.*adv;
     float spread=(2.1+5.31*u)*wide;
     vec2 rise=dir*(7.4+3.*mag)*t*u;
     vec2 path=base+rise+crossFlow*(spread+1.2*sin(11.9*u+misting));
     float height=.5*run.w*t*t*u*(1.-u);
     point=vec3(path.x,height*(.77-.22*wide*wide+.19*sin(7.*wide+misting)),path.y);
     detail=vec4(wide,u,adv,stream.x);
     alpha=life*(1.-smoothstep(.17,.64,u))*.514;
   #endif
   #ifdef DROPS
     float phase=fract(stream.x+age*(abs(stream.w)/128.));
     float lane=stream.y;
     float part=stream.z;
     vec3 velocity;
     if(stream.w>0.){
       point.y=high*(1.-phase*phase);
       point.x=lane*(1.+phase*.26)+phase*part*1.38;
       point.z=extent*phase*(1.+.127*part+.038*sin(4.2*lane));
       point.x+=phase*(2.9*cos(turn(phase*128.,2.)+lane)+1.43*sin(lane*14.8));
       point.z+=phase*1.54*sin(turn(phase*128.,3.)+lane*2.4);
       velocity=vec3(0.,-2.*high*phase,extent);
       alpha=smoothstep(.06,.39,phase);
     }else{
       float t=-128./stream.w;
       vec2 axis=vec2(cos(part),sin(part));
       vec2 base=vec2(.75*lane,extent+4.2*sin(lane*3.41));
       vec2 sweep=axis*(phase*t*(6.+5.*sin(81.*lane)));
       float height=.5*run.w*t*t*phase*(1.-phase);
       point=vec3(base.x+sweep.x,height,base.y+sweep.y);
       velocity=vec3(axis.x*.51,.5-phase,axis.y*.51);
       alpha=.82*(1.-smoothstep(.44,1.,phase));
     }
     detail=vec4(position.xy,phase,min(1.5,part));
   #endif
   #ifdef CLOUDLET
     float p=fract(stream.x+age*(stream.w/128.));
     float tau=p*128./stream.w;
     float source=stream.y;
     float grain=stream.z;
     float id=stream.x;
     float r;
     vec2 axis=vec2(cos(id*987.),sin(id*987.));
     #ifdef SPINDRIFT
       // Scud lifts out of the splash fan and drifts down the valley.
       float radius=(.48+abs(grain)*.87);
       vec2 base=vec2(9.*source,extent+5.*grain);
       vec2 fan=axis*p*(14.+31.*radius);
       fan.x+=32.*p*p+2.*p;
       fan.y+=4.*p+12.*p*p;
       point=vec3(base.x+fan.x,-.42+p*(1.-.61*p)*(1.8+39.*radius)+p*p*21.*abs(source),base.y+fan.y);
       r=(.76+.61*radius)*mix(2.61,13.44,smoothstep(0.,.87,p));
       alpha=(1.-smoothstep(.21,1.,p))*smoothstep(.0,.037,p)*.117;
     #else
       // Secondary air entrainment and drag spread a spray envelope
       // down the column, while the dense central ribbons fall faster.
       point.y=high*(1.-p*p);
       point.z=extent*p*(.928+grain*.21+.072*sin(4.*source));
       point.x=source*(10.6+8.13*p*p)+4.*grain*p+4.51*sin(6.*id+p*5.)*p+3.85*p*p;
       r=(1.+.71*cos(id*103.))*(1.28+p*p*4.94);
       alpha=smoothstep(.048,.43,p)*(1.-smoothstep(.96,1.,p))*.207;
     #endif
     detail=vec4(position.xy,id,tau);
     fallPose=point;
   #endif
   vec4 mvPosition=modelViewMatrix*vec4(point,1.);
   float rangeToEye=length(mvPosition.xyz);
   float pixel=rangeToEye/max(1.,span);
   #ifdef DROPS
     // Displace a small fleck along its actual projected velocity.
     vec3 forward=mat3(modelViewMatrix)*normalize(velocity);
     vec2 st=forward.xy;
     vec2 axis=length(st)<.0001?vec2(0.,1.):normalize(st);
     float r=(.024+.022*min(2.,abs(part)))*(.76+phase);
     float width=max(r,pixel*.62);
     mvPosition.xy+=position.x*width*vec2(-axis.y,axis.x)+position.y*(width+(stream.w<0.?.19:.42*phase)*length(st))*axis;
     alpha*=r/width*(1.-smoothstep(.35,.94,pixel));
   #endif
   #ifdef CLOUDLET
     float footprint=rangeToEye/max(1.,span);
     float spin=33.*id+tau*grain*.41;
     vec2 corner=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*position.xy;
     #ifdef COLUMN
       vec3 drift=mat3(modelViewMatrix)*vec3(source*22.*p+7.1,-2.*high*p,extent);
       vec2 descent=drift.xy/(length(drift)+.0001);
       corner+=descent*dot(corner,descent)*(.51+min(1.,abs(grain))*1.26);
     #endif
     mvPosition.xy+=corner*r;
     alpha*=smoothstep(.25,1.36,rangeToEye/r)*smoothstep(.55,2.41,r/max(.001,footprint));
   #endif
   // Use each fragment's ray, including camera-facing billboard
   // offsets. Using only the particle centre gives coloured dots.
   sprayRay=mvPosition.xyz*mat3(viewMatrix);
   sprayEye=-sprayRay*mat3(modelMatrix);
   spraySun=daylight*mat3(modelMatrix);
   sprayOrigin=((cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix)-sprayEye-
       vec3(1.,8.,extent))*vec3(.064,.065,.085);
   fallPose=point;
   sightLine=(modelMatrix*vec4(point,1.)).xyz-cameraPosition;
   hillUV=(hillView*mvPosition).xyz;
   veil=presence*alpha*smoothstep(.35,2.,rangeToEye);
   gl_Position=projectionMatrix*mvPosition;
   #include <logdepthbuf_vertex>
 }
`

const fragment =
  hillFragment +
  solarMask +
  common +
  `
 #include <logdepthbuf_pars_fragment>
 uniform vec3 daylight,mist;
 uniform float dust,baseLight,hasCells;
 uniform vec4 storm;
 uniform highp sampler3D cloudBody;
 ${bowShader}
 vec2 cells(vec3 st){
    if(hasCells>.5)return texture(cloudBody,st).rg;
    vec3 v=6.28318530718*st;
    return vec2(.5)+.168*sin(v.xy*11.+2.*sin(v.yz*4.))+.097*cos(v.zx*21.+v.yz*6.);
 }
 void main(){
   #include <logdepthbuf_fragment>
   float alpha=veil;
   float warmth=smoothstep(-.07,.32,daylight.y);
   float sun=sunOnSlope(.45)*throughCloud()*(1.-.82*storm.y)*smoothstep(-.07,.11,daylight.y);
   vec3 light=mix(vec3(1.,.57,.33),vec3(1.,.953,.903),warmth);
   vec3 view=normalize(sightLine);
   vec3 color=vec3(.0);
   float sky=sqrt(max(.01,baseLight));
   vec3 foam=sky*vec3(.49,.573,.681)+light*(sun*.426);
   #ifdef SPILL
     float x=detail.x,f=detail.y;
     float phase=(age-f*run.y)/128.;
     float bend=smoothstep(.0,.32,f);
     vec3 uv=vec3(.015*x,7.*phase,.8*detail.w);
     vec2 wave=cells(uv);
     vec2 fold=cells(uv.zyx*vec3(1.4,2.,3.5)+vec3(wave.x*.021,wave.y*.014,x*.006));
     vec2 salt=cells(uv*vec3(12.,7.,4.7)+vec3(fold*.043,wave.x*.037));
     float textureValue=(wave.r-.5)*1.52+fold.y-.5+.61*(salt.y-.5);
     vec2 knots=cells(vec3(uv.x*3.1,phase*6.,.38+.062*wave.y));
     float channel=.073*sin(2.04*x+fold.y*6.41)+.086*cos(1.16*x+4.1*knots.x)+.22*(knots.y-.5);
     float depth=pow(abs(detail.z),3.);
     float core=1.-smoothstep(.53,1.,abs(detail.z)+.23*textureValue);
     float veillet=.78+.53*channel-depth*.29+textureValue*mix(.18,.74,bend)-.26*bend;
     float opening=smoothstep(.08,.71,veillet);
     alpha*=mix(.88,.51,bend)*opening*(1.-.88*depth)*mix(.86,core+.13,bend);
     float churn=smoothstep(-.5,.41,textureValue+.29*bend+.32*channel);
     float downstream=smoothstep(.012,.19,f);
     float lip=smoothstep(-.138,.047,f+.069*textureValue+.17*channel);
     float grains=smoothstep(.107,.63,textureValue+.293*salt.y-.172+channel);
     float spray=mix((.18+.82*grains)*lip,smoothstep(-.11,.26,f+.19*textureValue+.15*channel),downstream);
     alpha*=mix(.28+.72*lip,1.,downstream);
     vec3 normal=normalize(cross(dFdx(sightLine),dFdy(sightLine)));
     float through=abs(dot(normal,daylight));
     vec3 water=vec3(.198,.429,.414)*sky+light*sun*(.14+.29*through);
     water+=vec3(.229,.248,.252)*churn*sky;
     vec3 runnel=vec3(.106,.246,.227)*sky+vec3(.137,.19,.246)*sun*through;
     water=mix(runnel,water,smoothstep(-.06,.15,f));
     float sparkle=pow(max(.0,dot(reflect(view,normal),daylight)),19.);
     float tone=.64+.241*churn+.082*through+.246*(salt.x-.5);
     // Dense translucent water keeps the receding wet mesh behind it.
     // Stretch entrained air along launch time and disrupt the upstream
     // edge of each patch independently of the larger sheet folds.
     float soaked=smoothstep(-.149,-.042,f+channel*.037+.031*textureValue)*
         (1.-smoothstep(-.013,.104,f))*smoothstep(.03,.89,core);
     alpha=mix(alpha,.86*veil,soaked);
     vec2 spume=cells(vec3(x*.153+fold.x*.046,phase*62.+.08*salt.y,detail.w*5.7+wave.y*.113));
     vec2 flake=cells(vec3(x*.456,phase*236.,13.*detail.w)+vec3(spume.yx*.039,fold.x*.152));
     float grit=(spume.x-.5)+.59*(flake.y-.5);
     float fleck=smoothstep(.02,.51,grit+.28*channel+.31*textureValue);
     float bubbles=spray+churn*mix(.087,.31,downstream)+
           (.071*grit+fleck*(.13+.37*lip))*(1.-downstream);
     float glint=mix(.095,.6,downstream)*mix(.17,1.,salt.x);
     color=mix(water,foam*tone,clamp(bubbles,0.,1.))+sun*light*glint*sparkle;
   #endif
   #ifdef BASIN
     vec2 d=detail.xy;
     float radius=length(d*vec2(.798,1.));
     vec2 ray=d/max(length(d),.1);
     float swing=radius*.013-age*(7./128.);
     vec2 wave=cells(vec3(ray*.17,swing));
     vec2 spray=cells(vec3(d*.047+wave*.067,swing*3.));
     vec2 foamBits=cells(vec3(d*.21+spray*.13,swing*6.));
     float crest=wave.g*.64+spray.x*.51+foamBits.y*.24;
     float lace=smoothstep(.49,.88,crest);
     float rim=sin(radius*1.76+1.9*spray.g-turn(age,104.));
     float speck=1.-smoothstep(.0,.62,abs(crest-.512));
     alpha*=clamp(.72*(1.-smoothstep(4.,20.,radius))+.41*lace+.136*rim*speck,0.,.95);
     color=foam*(.57+.4*lace+.126*spray.y)+vec3(.044,.132,.146)*sky*(1.-lace);
   #endif
   #ifdef DROPS
     float edge=dot(detail.xy,detail.xy);
     alpha*=.38*(1.-smoothstep(.06,1.,edge));
     color=foam*(1.+.45*sun+.12*detail.w);
     color=radianceOfSpray(color,light,sun,.21);
   #endif
   #ifdef CLOUDLET
     vec2 uv=detail.xy;
     float rad=dot(uv,uv);
     if(rad>1.)discard;
     float id=detail.z;
     float tick=detail.w;
     float nz=sqrt(1.-rad);
     vec3 p=vec3(uv,nz);
     vec3 coord=vec3(21.2,42.41,9.117)*id+vec3(.074*uv,.042*nz-.041*tick);
     vec2 m=cells(coord);
     vec2 n=cells(coord*3.1+vec3(.02*m,.13*m.g));
     vec2 f=cells(coord*8.6+vec3(n*.05,m.r*.014));
     float curl=.84*(m.r-.49)+.49*(n.y-.5)+.33*(f.x-.5);
     float scatter=clamp(.75+.33*uv.y-.24*uv.x+curl,0.,1.);
     float optical=max(0.,nz-.33*rad+curl*1.24);
     float clump=smoothstep(-.12,.61,1.-rad+curl*1.5);
     alpha*=nz*optical*clump*smoothstep(0.,.42,nz);
     vec3 vapor=sky*vec3(.535,.606,.694)+light*sun*(.063+.267*scatter);
     color=vapor*(.95+.18*curl);
     float grain=.51+2.14*id+.59*rad;
     #ifdef SPINDRIFT
       grain+=2.44*smoothstep(7.,34.,fallPose.y);
     #endif
     color=radianceOfSpray(color,light,sun,grain);
   #endif
   #ifdef JET
     vec2 pulse=cells(vec3(detail.x*.081,detail.z*.42,detail.w));
     vec2 beads=cells(vec3(detail.x*.17,pulse.x*.15+detail.w,detail.z*1.42));
     float motes=smoothstep(.24,.85,1.37*pulse.x+.55*beads.x-.25);
     alpha*=motes*(1.-smoothstep(.06,1.,abs(detail.x)));
     color=foam*(.82+.14*motes+.21*beads.g);
     color=radianceOfSpray(color,light,sun,.48+.85*detail.y);
   #endif
   if(alpha<.003)discard;
   float a=length(sightLine)*dust;
   gl_FragColor=vec4(mix(color,mist,min(.975,1.-exp(-a*a))),clamp(alpha,0.,1.));
 }
`

export function pourGeometry(kind) {
  let nx = 1,
    ny = 1,
    x = 1,
    lo = -1,
    hi = 1
  if (kind === 'SPILL') {
    nx = 64
    ny = 132
    lo = -0.22
    hi = 1.028
  }
  if (kind === 'JET') {
    nx = 5
    ny = 15
    lo = 0
    hi = 0.643
  }
  if (kind === 'BASIN') {
    nx = 72
    ny = 72
    x = 48
    lo = -48
    hi = 48
  }
  const grid = new T.PlaneGeometry(2 * x, hi - lo, nx, ny)
  grid.translate(0, (hi + lo) * 0.5, 0)
  const geom = new T.InstancedBufferGeometry()
  geom.setIndex(grid.index)
  geom.setAttribute('position', grid.attributes.position)
  let layers = [0, 0, 0, 1]
  if (kind === 'SPILL') {
    layers = [
      -2.8, 7.5, 0.917, 0.813, 5.1, 5.63, 0.955, 0.672, -0.7, 11.4, 1.006, 0.92, -5.65, 4.94, 1.09, 0.652,
      2.2, 4.92, 1.099, 0.86, 8.55, 1.91, 1.131, 0.86, -1.8, 3.81, 1.154, 0.389,
    ]
  }
  if (kind === 'JET' || kind === 'DROPS' || kind === 'SCUD' || kind === 'COLUMN') {
    let key = 0x981a4ec
    function rand() {
      key ^= key << 13
      key ^= key >>> 17
      key ^= key << 5
      return (key >>> 0) * 2 ** -32
    }
    layers = []
    if (kind === 'JET') {
      for (let i = 0; i < 154; i++) layers.push(rand(), 2 * rand() - 1, rand(), 39 + Math.floor(57 * rand()))
    } else if (kind !== 'DROPS') {
      const erupt = kind === 'SCUD'
      const size = erupt ? 416 : 840
      for (let i = 0; i < size; i++)
        layers.push(
          rand(),
          2 * rand() - 1,
          (rand() + rand() - 1) * 1.52,
          (erupt ? 16 : 22) + Math.floor((erupt ? 19 : 5) * rand()),
        )
    } else {
      for (let i = 0; i < 6810; i++)
        layers.push(rand(), (rand() - 0.5) * 23.1, rand() * 2 * Math.PI, -35 - Math.floor(57 * rand()))
    }
    if (kind === 'DROPS')
      for (let i = 0; i < 9840; i++)
        layers.push(rand(), (rand() - 0.5) * 23.1, (rand() + rand() - 1) * 2.37, 25 + Math.floor(5 * rand()))
  }
  geom.setAttribute('stream', new T.InstancedBufferAttribute(new Float32Array(layers), 4))
  geom.instanceCount = layers.length / 4
  return geom
}
export function outfall(c, U, shade, chartMatrix) {
  if (!c.spring || !shade) return
  const s = c.spring
  const scene = new T.Scene()
  const root = new T.Group()
  root.matrixAutoUpdate = false
  scene.add(root)
  const lip = lipPoint(c)
  const top = unitPoint(lip, c.R)
  const { time, reach } = flightSpan(s, c.chart.gravity)
  const uniforms = {
    ...shade.uniforms,
    daylight: U.daylight,
    scattering: { value: sprayLight() },
    storm: U.storm,
    mist: U.mist,
    baseLight: U.baseLight,
    dust: U.dust,
    cloudBody: U.cloudBody,
    hasCells: U.hasCells,
    run: { value: new T.Vector4(s.rise, time, reach, c.chart.gravity) },
    age: { value: 0 },
    span: { value: 0 },
    presence: { value: 1 },
  }
  function layer(kind, order) {
    const material = new T.ShaderMaterial({
      uniforms,
      defines: {
        [kind]: 1,
        ...(kind === 'SCUD' ? { CLOUDLET: 1, SPINDRIFT: 1 } : kind === 'COLUMN' ? { CLOUDLET: 1 } : {}),
      },
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    })
    const mesh = new T.Mesh(pourGeometry(kind), material)
    mesh.renderOrder = order
    mesh.frustumCulled = false
    root.add(mesh)
    return mesh
  }
  layer('BASIN', 1)
  layer('SPILL', 2)
  layer('COLUMN', 3)
  layer('JET', 3.5)
  layer('SCUD', 5)
  const beads = layer('DROPS', 4)
  const center = new T.Vector3()
  const bounds = new T.Sphere(center, 185)
  const frustum = new T.Frustum()
  const clip = new T.Matrix4()
  function update(at, h, cam, height, t) {
    root.visible = false
    if (nearSquared(top, ...unitPoint(at, c.R)) > 9600 ** 2) return false
    chartMatrix(root.matrix, c, at, lip, h)
    root.matrixWorldNeedsUpdate = true
    center.set(0, s.rise * 0.5, reach * 0.652).applyMatrix4(root.matrix)
    const dist = Math.max(0.01, center.distanceTo(cam.position) - bounds.radius)
    const focal = height * 0.5 * cam.projectionMatrix.elements[5]
    if (dist > 8740 || dist > 18 * focal) return false
    clip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    if (!frustum.setFromProjectionMatrix(clip).intersectsSphere(bounds)) return false
    uniforms.age.value = t % 128
    uniforms.span.value = focal
    uniforms.presence.value = 1 - T.MathUtils.smoothstep(dist, 5740, 8740)
    beads.visible = dist < focal * 0.95
    root.visible = true
    return true
  }
  return {
    scene,
    update,
    dispose() {
      uniforms.scattering.value.dispose()
      for (const mesh of root.children) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    },
  }
}
