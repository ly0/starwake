import * as T from 'three'
import { gasField } from '../astralfog.js'
import { fireUniforms, reflectedFire } from '../battlelight.js'
import { V } from './course.js'
import { bayMarks } from './stencil.js'
import { skylight, occlusion } from './skylight.js'
import { pose } from './foundry.js'

// All texture projections use physical surface distance in kilometres
// before the rigid-body transform. No world-space texture swimming.
export async function alloys() {
  const loader = new T.TextureLoader()
  const maps = { stencil: { value: bayMarks() } }
  await Promise.all(
    ['belly', 'shielding', 'manifold', 'coating', 'windows', 'quarters'].map(async (name) => {
      const ext = name === 'windows' ? '.png' : '.webp'
      const map = await loader.loadAsync(new URL('../media/yards/' + name + ext, import.meta.url).href)
      map.wrapS = map.wrapT = T.RepeatWrapping
      map.anisotropy = 4
      maps[name] = { value: map }
    }),
  )
  return maps
}

const transform = `
  uniform sampler2D joints;
  attribute vec3 work;
  vec3 spin(vec4 q,vec3 v) {
    return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);
  }
  void placement(out vec4 q,out vec4 d,out vec3 rest,out vec3 p){
    int id=int(work.x+.5);
    q=texelFetch(joints,ivec2(0,id),0);
    d=texelFetch(joints,ivec2(1,id),0);
    rest=(instanceMatrix*vec4(position,1.)).xyz;
    p=spin(q,rest)+d.xyz;
  }
`
const shadow =
  transform +
  `
  void main(){
    vec4 q,d;
    vec3 rest,p;
    placement(q,d,rest,p);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }
`
const io = `
  centroid varying vec3 restPoint,localPoint,face,panel,panelNormal;
  centroid varying vec3 state,viewOffset,restNormal,plateCoord;
  flat varying vec4 ruptureA,ruptureB;
  flat varying vec2 radiance;
`
const vertex =
  transform +
  io +
  `
  void main(){
    vec4 q,d;
    placement(q,d,restPoint,localPoint);
    vec3 scale=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    plateCoord=position;
    panel=position*scale;
    panelNormal=normal;
    restNormal=normalize(mat3(instanceMatrix)*(normal/(scale*scale)));
    face=spin(q,restNormal);
    state=vec3(work.yz,d.w);
    ruptureA=texelFetch(joints,ivec2(2,int(work.x+.5)),0);
    ruptureB=texelFetch(joints,ivec2(3,int(work.x+.5)),0);
    radiance=texelFetch(joints,ivec2(4,int(work.x+.5)),0).xy;
    vec4 eye=modelViewMatrix*vec4(localPoint,1.);
    viewOffset=-eye.xyz;
    gl_Position=projectionMatrix*eye;
  }
`
const light = `
  uniform float clockTime,scaleKm,blackout;
  uniform mat3 toWorld;
  uniform vec3 keyLight;
  uniform mat4 shadowMatrix;
  uniform sampler2D depthMap;
  uniform float shadowStep;
  uniform sampler2D shielding,belly,coating,manifold,windows,quarters,stencil;
  uniform highp sampler3D gas;
  float visibility(vec3 n,float NoL){
    if(shadowStep<=0.||NoL<=0.)return 1.;
    vec3 occluder=(shadowMatrix*vec4(localPoint,1.)).xyz*.5+.5;
    if(max(max(abs(occluder.x-.5),abs(occluder.y-.5)),abs(occluder.z-.5))>.498)return 1.;
    float bias=(.17+.51*(1.-NoL))*shadowStep;
    float lit=0.;
    for(int x=-1;x<=1;x++){
      for(int y=-1;y<=1;y++){
        vec2 st=occluder.xy+vec2(float(x),float(y))*shadowStep*.94;
        float z=texture(depthMap,st).r;
        lit+=smoothstep(-.046,.074,(z-occluder.z+bias)/shadowStep);
      }
    }
    return lit/9.;
  }
  vec3 fresnel(vec3 F,float v){return F+(1.-F)*pow(1.-saturate(v),5.);}
  vec3 direct(vec3 light,vec3 view,vec3 normal,vec3 albedo,float metalness,float roughness){
    vec3 H=normalize(light+view);
    float nv=max(.001,dot(normal,view)),nl=max(.0,dot(normal,light));
    float nh=max(0.,dot(normal,H)),vh=max(0.,dot(view,H));
    vec3 F=fresnel(mix(vec3(.043),albedo,metalness),vh);
    float a2=pow(roughness,4.);
    float d=nh*nh*(a2-1.)+1.;
    float D=.31831*a2/max(.00001,d*d);
    float G=.5/max(.0001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
    return ((1.-F)*albedo*(1.-metalness)*.31831+min(D*G,28.)*F)*nl;
  }
  float salt(vec2 p) {
    vec3 a=fract(p.xyx*vec3(.1071,.11369,.1397));
    a+=dot(a,a.yzx+19.19);
    return fract((a.x+a.y)*a.z);
  }
  // Derivatives of height in km. Tangent reconstruction accounts for
  // non-uniformly scaled panels and projections on tilted faces.
  vec3 bump(vec3 n,float height) {
    vec3 a=dFdx(localPoint),b=dFdy(localPoint);
    vec3 x=cross(b,n),y=cross(n,a);
    float det=dot(a,x);
    vec3 slope=(x*dFdx(height)+y*dFdy(height))*sign(det)/max(1e-10,abs(det));
    slope/=max(1.,length(slope)*1.7);
    return normalize(n-slope);
  }
`

const plate = `
  // Linear albedo, conductor fraction and perceptual roughness. The
  // painted pressure hull has a dielectric top coat over bare metal.
  void paint(int material,out vec3 dye,out float metal,out float rough) {
    dye=vec3(.222,.253,.286); metal=.67; rough=.437;
    if(material==0){dye=vec3(.081,.102,.134);rough=.573;}
    if(material==2){dye=vec3(.652,.618,.554);metal=.134;rough=.46;}
    if(material==3){dye=vec3(.528,.126,.027);metal=.237;rough=.478;}
    if(material==4){dye=vec3(.039,.048,.061);metal=.24;rough=.649;}
    if(material==5){dye=vec3(.415,.437,.442);metal=.814;rough=.331;}
    if(material==6){dye=vec3(.078,.088,.093);rough=.6;}
    if(material==7){dye=vec3(.139,.157,.179);metal=.537;rough=.481;}
    if(material==11){dye=vec3(.088,.112,.147);metal=.32;rough=.34;}
    if(material==12){dye=vec3(.024,.028,.031);metal=.19;rough=.781;}
    if(material==13){dye=vec3(.117,.097,.083);metal=.617;rough=.53;}
    if(material==15){dye=vec3(.463,.208,.101);metal=.83;rough=.387;}
    if(material==16){dye=vec3(.269,.255,.235);metal=.733;rough=.354;}
    if(material==17){dye=vec3(.413,.452,.474);metal=.183;rough=.446;}
  }
  vec3 corridors(vec2 km,vec2 footprint,float seed,float grid,out float recess) {
    // Readable lit decks at distance resolve into individual windows
    // and recessed service rooms on the approach.
    vec2 apron=km/(vec2(.264,.131)*grid)+vec2(seed,.14);
    vec2 fw=footprint/(vec2(.264,.131)*grid);
    vec2 c=abs(fract(apron)-.5);
    vec2 wall=1.-smoothstep(vec2(.4,.31)-fw*.47,vec2(.417,.324)+fw*.52,c);
    float open=salt(floor(apron)+seed);
    float section=mix(wall.x*wall.y*step(.264,open),.392,smoothstep(.45,1.2,max(fw.x,fw.y)));
    vec3 rooms=texture(windows,apron*vec2(.163,.104)).rgb;
    vec2 row=apron*vec2(3.,5.);
    vec2 thickness=fw*vec2(3.,5.);
    vec2 shutter=1.-smoothstep(vec2(.331,.089)-.5*thickness,vec2(.411,.158)+.5*thickness,abs(fract(row)-.5));
    shutter=mix(shutter,vec2(.724,.219),smoothstep(.411,1.,thickness));
    float tier=salt(floor(row)+17.);
    float grouped=shutter.x*shutter.y*smoothstep(.267,.436,tier);
    grouped=mix(grouped,.097,smoothstep(.41,1.1,min(thickness.x,thickness.y)));
    float cab=texture(quarters,km/vec2(.129,.146)+seed).r;
    float window=1.-smoothstep(.104,.296,cab);
    float zoom=1.-smoothstep(.002,.008,max(footprint.x,footprint.y));
    float luminance=mix(.095,grouped*1.48,smoothstep(.13,.66,open));
    luminance=mix(luminance,window*step(.51,tier),zoom);
    recess=section*(.61+.32*window);
    vec3 tint=mix(vec3(1.41,.763,.288),vec3(.358,.821,1.42),step(.364,open));
    return section*(tint*luminance+vec3(.392,.661,1.12)*rooms.b*.257)*.68;
  }
`

const fragment =
  io +
  `
  #define saturate(a) clamp(a,0.,1.)
` +
  light +
  plate +
  occlusion +
  `
  #ifdef ABLATION
    uniform sampler2D contactSheet;
    uniform vec3 gun,track,perpendicular,first;
    uniform float altitude;
    uniform vec4 strikeSpot;
    uniform float cutPower;
    vec2 scar(float grain){
      vec3 delta=restPoint-gun;
      float h=dot(delta,perpendicular);
      float k=dot(delta*(altitude/max(.01,h))-first,track);
      int count=textureSize(contactSheet,0).x;
      int column=int(floor(.5+k*float(count-1)));
      float scorch=0.,hot=0.;
      for(int i=-1;i<=1;i++){
        vec4 contact=texelFetch(contactSheet,ivec2(clamp(column+i,0,count-1),0),0);
        float age=clockTime-contact.w;
        if(age<0.||contact.w<0.)continue;
        float dist=length(restPoint-contact.xyz)/(.034+.049*grain);
        float core=exp2(-1.81*dist*dist);
        float lip=exp2(-.402*dist*dist);
        scorch=max(scorch,exp2(-.066*dist*dist));
        hot=max(hot,(core+.144*lip)*exp(-age*1.493));
      }
      return vec2(scorch,hot);
    }
  #endif
  void main(){
    float seed=state.y;
    int type=int(state.x+.5);
    vec3 axis=abs(panelNormal);
    vec2 metres=axis.z>max(axis.x,axis.y)?panel.xy:axis.x>axis.y?panel.yz:panel.xz;
    vec2 px=max(fwidth(metres),vec2(.000001));
    vec2 shift=fract(vec2(1.943,5.773)*seed);
    float grid=scaleKm;
    float zoom=1.-smoothstep(.048,.214,max(px.x,px.y)/grid);
    vec2 uv=metres/(vec2(.777,.557)*grid)+shift;
    vec2 repair=metres/(vec2(.221,.147)*sqrt(grid))+shift;
    vec3 sheet=texture(shielding,uv).rgb;
    vec3 chassis=texture(belly,uv*1.473).rgb;
    vec3 pipes=texture(manifold,uv.yx).rgb;
    vec3 grain=texture(coating,repair).rgb;
    float gasket=smoothstep(.341,.62,sheet.r);
    float inset=1.-smoothstep(.051,.22,chassis.g);
    float panelID=clamp((sheet.g-.623)*1.67+.71,.07,1.26);
    float roll=clamp(chassis.g*3.764+.113,.076,1.89);
    float profile=(type==7||type==6||type==13)?clamp(pipes.g*3.41,.126,1.481):roll;
    bool ceramic=type==17||type==2||type==3;
    float pattern=ceramic?panelID:profile;
    float gap=ceramic?1.-gasket:inset;
    float tool=clamp((grain.g-.547)*2.,-.76,.46);
    float scratch=smoothstep(.328,.607,tool);
    vec3 albedo;
    float metal,rough;
    paint(type,albedo,metal,rough);
    float ribs=1.-smoothstep(.195,.402,abs(fract(uv.y*57.)-.5));
    float vent=type==6?mix(1.,.38+.81*ribs,zoom):1.;
    // Chipped paint follows service panels and their rolled shoulders.
    // Suppress scratches below a pixel so the highlights travel smoothly.
    vec2 key=metres/vec2(.131,.043)+shift;
    float fine=1.-smoothstep(.005,.021,max(px.x,px.y));
    float keyed=texture(belly,key).g;
    float scuff=smoothstep(.324,.471,keyed)*fine;
    float bevel=1.-smoothstep(.9,.996,max(axis.x,max(axis.y,axis.z)));
    float seam=smoothstep(.453,.477,min(max(abs(plateCoord.x),abs(plateCoord.y)),abs(plateCoord.z)));
    float chip=clamp((.097+.49*scuff)*bevel+.113*scuff*seam+.51*scratch,0.,1.);
    float relief=.00167*(.707*pattern-.504*gap+.433*tool+.461*vent+.381*scuff)*sqrt(grid);
    vec3 base=normalize(face);
    vec3 local=bump(base,relief);
    vec3 N=normalize(toWorld*local);
    vec3 V=normalize(viewOffset*mat3(viewMatrix));
    float nv=clamp(dot(N,V),0.,1.);
    vec3 pos=toWorld*localPoint;
    float ash=texture(gas,restPoint*(.043/grid)+vec3(seed*.123)).r;
    float stains=texture(gas,restPoint*(.316/grid)+vec3(.1,seed,.6)).r;
    float noise=ash*.601+stains*.399;
    float cavity=ambient(normalize(restNormal),state.z);
    float occlusion=mix(.96,1.-.51*gap,zoom);
    float soot=(1.-cavity)*clamp(.19+stains*.32,.0,.51);
    albedo*=1.-soot;
    albedo*=mix(.811,1.197,seed)*(.742+.444*noise);
    albedo*=mix(.941,pattern,zoom*.83)*vent*max(.328,1.+tool*.45);
    albedo=mix(albedo,vec3(.371,.345,.319),.512*chip);
    if(type>=32&&panelNormal.z>.984){
      vec2 faceUV=plateCoord.xy+vec2(.5);
      int k=(type-32)%32;
      vec2 st=(vec2(k%8,k/8)+faceUV)/vec2(8.,4.);
      vec3 marks=texture(stencil,st).rgb;
      float worn=clamp(.506+.181*profile+.241*stains-.43*chip,.118,1.);
      float clearance=1.-smoothstep(.0,.151,min(min(faceUV.x,faceUV.y),min(1.-faceUV.x,1.-faceUV.y)));
      if(type>=64){
        float repeat=13.*faceUV.x+1.57*faceUV.y;
        float apron=1.-smoothstep(.058,.218,fwidth(repeat));
        marks=vec3(0.,step(.51,fract(repeat))*apron*(1.-clearance),0.);
      }
      albedo=albedo*.414*profile;
      albedo=mix(albedo,vec3(.61,.586,.511),worn*marks.r);
      albedo=mix(albedo,vec3(.531,.199,.041),worn*marks.g);
      albedo+=vec3(.317,.326,.349)*marks.b;
      metal*=1.-.69*max(marks.r,marks.g);
    }
    rough=clamp(rough+.127*gap-.104*chip+.202*(.541-noise)-.17*tool,.218,.815);
    metal=clamp(metal+.341*chip-.21*gap,0.,.964);

    vec3 lamps=vec3(0.);
    float power=1.-smoothstep(0.,.077+.51*seed,state.z);
    if(type==8)lamps=vec3(.361,1.181,2.02);
    if(type==9)lamps=vec3(2.241,1.004,.277);
    if(type==10)lamps=vec3(2.224,.102,.057)*(.611+.387*sin(4.71*clockTime+seed));
    if(type==14)lamps=vec3(.57,1.97,3.14);
    float recess;
    vec3 gallery=corridors(metres,px,seed,sqrt(grid),recess);
    if(type==11) {
      lamps=gallery;
      albedo*=1.-.743*recess;
    }else if(type==7||type==0)lamps=gallery*.094*inset;

    if(blackout>.5){
      power=0.;
      albedo*=vec3(.38,.421,.456);
      rough=mix(rough,.82,.48);
      metal*=.72;
    }
    // Residual heat stays on the exposed faces, in rest coordinates.
    float d1=length(restPoint-ruptureA.xyz)/max(.001,ruptureA.w);
    float d2=length(restPoint-ruptureB.xyz)/max(.001,ruptureB.w);
    float radius=min(d1,d2);
    float embers=0.;
    if(radius<2.4){
      // Keep a continuous temperature field across adjacent panels.
      // Groove lips and service pipes remain hotter than ceramic skins.
      vec3 coord=restPoint/grid;
      float sootField=textureLod(gas,coord*.149+.019*ash,0.).r;
      float fleck=textureLod(gas,coord*.683+.064*sootField,0.).r;
      float scorch=.63*sootField+.37*fleck;
      float warped=radius+.741*(.48-scorch)+.127*(.5-scratch);
      float blister=1.-smoothstep(.45,1.88,warped);
      float edge=1.-smoothstep(.026,.131,abs(scorch-.551));
      float crack=smoothstep(.377,.791,scorch+.077*scratch+.201*gap);
      float seamHeat=.093+gap*.283+seam*.256+.334*edge;
      float exposed=type==13?.968:(type==15||type==16?.428:.044)+.71*seamHeat;
      embers=(d1<d2?radiance.x:radiance.y)*exposed*crack*(1.-smoothstep(.276,1.55,warped));
      albedo*=1.-blister*(.166+.427*smoothstep(.32,.628,scorch));
      rough=mix(rough,.83,blister*.46);
    }
    float heat=0.;
    #ifdef ABLATION
    if(clockTime>64.&&clockTime<82.){
      vec2 trackState=scar(stains*.68+scratch*.117+.258*profile);
      albedo*=1.-.91*trackState.x;
      rough+=.12*trackState.x;
      heat=trackState.y;
    }
    #endif
    float NoL=max(0.,dot(N,keyLight));
    float sunlit=visibility(base,NoL);
    vec3 sun=direct(keyLight,V,N,albedo,metal,rough)*vec3(4.41,3.419,2.462)*sunlit;
    vec3 cold=normalize(vec3(-.39,.29,.83));
    vec3 rim=direct(cold,V,N,albedo,metal,rough)*vec3(.357,.556,.972);
    vec3 reflected=reflect(-V,N);
    float planet=smoothstep(-.791,.51,dot(reflected,normalize(vec3(.36,-.858,-.419))));
    float horizon=exp2(-6.71*abs(reflected.y+.291));
    float back=pow(max(.0001,dot(reflected,keyLight)),5.);
    vec3 haze=vec3(.037,.053,.091)+vec3(.052,.098,.237)*planet+vec3(.116,.199,.396)*horizon;
    haze+=vec3(.311,.151,.061)*back;
    vec3 bounce=(vec3(.134,.161,.211)+vec3(.051,.107,.168)*max(0.,-N.y))*albedo*(1.-.524*metal);
    bounce+=haze*fresnel(mix(vec3(.047),albedo,metal),nv)*(1.114-.944*rough);
    vec3 outgoingLight=sun*sqrt(occlusion)+(bounce*mix(.18,.923,cavity)+rim*cavity)*occlusion+lamps*power;
    vec3 normal=normalize(mat3(viewMatrix)*N);
    vec3 vViewPosition=viewOffset;
    vec3 look=normalize(vViewPosition);
    float glancing=pow(1.-nv,3.);
    vec4 diffuseColor=vec4(albedo,1.);
    float roughnessFactor=rough,metalnessFactor=metal;
    ${reflectedFire}
    #ifdef ABLATION
    if(cutPower>0.){
      vec3 q=toWorld*(strikeSpot.xyz-localPoint);
      float r2=dot(q,q);
      vec3 l=q*inversesqrt(.000001+r2);
      float intensity=cutPower*(1.-smoothstep(.14,12.,r2))/(.056+r2);
      outgoingLight+=vec3(2.92,.797,.241)*direct(l,V,N,albedo,metal,rough)*intensity;
    }
    #endif
    // Cavity faces glow through ruptured seams. Cold exterior plates
    // retain their directional illumination as they tumble.
    outgoingLight+=vec3(2.43,.173,.003)*embers+vec3(4.59,1.43,.194)*embers*embers;
    outgoingLight+=heat*vec3(1.497,.037,.002)+heat*heat*vec3(6.111,1.394,.123);
    float depthKm=length(viewOffset);
    float veil=1.-exp2(-.0036*max(0.,depthKm-31.));
    float facing=max(0.,-dot(V,keyLight));
    vec3 dust=mix(vec3(.011,.023,.042),vec3(.071,.033,.018),pow(facing,6.));
    outgoingLight=mix(outgoingLight,dust,veil*.74);
    gl_FragColor=vec4(outgoingLight,1.);
  }
`

// Render a station's own depth from the star. The same joint texture
// drives the beauty and shadow passes. Cache static maps across frames.
export function foundryLight(grid, maps, angle, extent, scale, incision) {
  const bodies = [...grid.sections, ...grid.fittings]
  const data = new Float32Array(bodies.length * 20)
  const joints = new T.DataTexture(data, 5, bodies.length, T.RGBAFormat, T.FloatType)
  const key = V(0.771, 0.205, -0.61).normalize()
  const resolution = 2048
  const camera = new T.OrthographicCamera(-extent, extent, extent, -extent, 0.001, 4 * extent)
  camera.position
    .copy(key)
    .applyQuaternion(angle.clone().invert())
    .multiplyScalar(2 * extent)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  const scene = new T.Scene()
  const shadowMatrix = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const target = new T.WebGLRenderTarget(resolution, resolution, {
    depthTexture: new T.DepthTexture(resolution, resolution, T.UnsignedIntType),
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    format: T.RedFormat,
  })
  const sky = skylight(extent)
  const uniforms = {
    ...maps,
    ...sky.uniforms,
    ...incision?.uniforms,
    gas: { value: gasField() },
    joints: { value: joints },
    clockTime: { value: 0 },
    blackout: { value: 0 },
    scaleKm: { value: scale },
    keyLight: { value: key },
    toWorld: { value: new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(angle)) },
    shadowMatrix: { value: shadowMatrix },
    depthMap: { value: target.depthTexture },
    shadowStep: { value: 0 },
  }
  const shadows = {
    scene,
    material: new T.ShaderMaterial({
      uniforms: { joints: uniforms.joints },
      vertexShader: shadow,
      fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
      colorWrite: false,
    }),
  }
  const metal = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms,
    defines: incision ? { ABLATION: 1 } : {},
  })
  const fire = fireUniforms()
  fire.wire(metal)
  metal.onBeforeRender = (_, s) => fire.use(s)
  const begin = Math.min(...grid.sections.map((s) => s.at))
  let previous
  function update(t, renderer, high, ruined) {
    uniforms.clockTime.value = t
    uniforms.blackout.value = ruined ? 1 : 0
    if (high && !sky.isReady()) {
      data.fill(0)
      for (const part of bodies) data[20 * part.id + 3] = 1
      joints.needsUpdate = true
      sky.bake(renderer, scene)
    }
    for (const part of bodies) {
      const k = part.id * 20
      pose(part, t)
      part.rotation.toArray(data, k)
      part.offset.toArray(data, k + 4)
      data[k + 7] = Math.max(-1, t - part.at)
    }
    // Both lips of a split can be visible from an oblique angle.
    for (const site of grid.marks) {
      if (site.cold) continue
      const k = site.part * 20 + 8 + site.slot
      const age = Math.max(0, t - site.at)
      const source = site.surface || site.p
      source.toArray(data, k)
      data[k + 3] = site.radius * T.MathUtils.smoothstep(age, 0, 0.246)
      data[site.part * 20 + 16 + site.slot / 4] = age > 0 ? Math.exp(-age * (scale > 2 ? 0.117 : 0.186)) : 0
    }
    joints.needsUpdate = true
    uniforms.shadowStep.value = high ? 1 / resolution : 0
    if (!high) return
    const frame = Math.max(begin, t)
    if (previous === frame) return
    previous = frame
    const save = renderer.getRenderTarget()
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(save)
  }
  return { metal, shadows, update }
}
