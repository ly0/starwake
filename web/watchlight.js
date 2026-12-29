import * as T from 'three'

// The room is in ship space. Keep the light vectors in this frame as
// the pilot turns to examine a display or looks up from the watch floor.
const vertex = `
attribute vec2 plate;
#ifdef CASTING
  attribute vec3 duty;
#endif
varying vec3 eyePos, nrm, tint, panel;
varying vec3 localPos,localNormal;
varying vec2 shape;
varying float variation;
uniform float time;
void main(){
  vec3 p=position;
  vec3 n=normal;
  variation=fract(float(gl_InstanceID)*.6548);
  shape=plate;
  #ifdef CASTING
    float offset=duty.x;
    bool visor=duty.z>.5;
    if(visor){
      float turn=.23*sin(.82*time+offset)*smoothstep(-.3,1.,sin(1.53*time+offset))+.05*cos(1.78*time-offset);
      float nod=.07*sin(1.47*time+offset)-.114*step(1.32,duty.y);
      mat2 yaw=mat2(cos(turn),-sin(turn),sin(turn),cos(turn));
      mat2 pitch=mat2(cos(nod),-sin(nod),sin(nod),cos(nod));
      p.xz=yaw*p.xz;
      p.yz=pitch*p.yz;
      n.xz=yaw*n.xz;
      n.yz=pitch*n.yz;
    }
    tint=color;
  #else
    tint=instanceColor;
  #endif
  mat3 basis=mat3(instanceMatrix);
  panel=vec3(length(basis[0]),length(basis[1]),length(basis[2]));
  eyePos=(instanceMatrix*vec4(p,1.)).xyz;
  localNormal=normal;
  localPos=position;
  #ifdef CASTING
    if(duty.y>.5){
      float t=time*.88+offset;
      float weight=visor ? 1. : smoothstep(duty.y-.54,duty.y-.04,p.y);
      vec3 breathe=vec3(.009*sin(t),.005*sin(t*1.74),.016*cos(t*.813));
      eyePos+=basis*(breathe*weight);
      if(!visor && duty.y<1.3 && p.z<-.28){
        float key=smoothstep(.46,.518,-p.z)*smoothstep(.73,.77,p.y);
        float tap=pow(max(0.,sin(time*6.8+offset+sign(p.x))),5.);
        eyePos.y+=.016*tap*key;
      }
      if(plate.x<1.)tint*=mix(vec3(.85,.94,1.),vec3(1.12,1.16,1.14),fract(offset*.31));
    }
  #endif
  nrm=normalize(basis*(n/panel));
  gl_Position=projectionMatrix*viewMatrix*vec4(eyePos,1.);
}`

const fragment = `
varying vec3 eyePos, nrm, tint, panel;
varying vec3 localPos,localNormal;
varying vec2 shape;
varying float variation;
uniform float time;
uniform vec3 solar, irradiance;
uniform float span;
uniform int portCount;
uniform vec3 portAxis[3],portPower[3];
uniform vec3 table;
uniform highp sampler3D rough;
uniform sampler2D diffuseSky;
uniform bool lit;
float noiseAt(vec3 p){return texture(rough,p).r;}
float sq(float v){return v*v;}
float hash(vec2 p) {
  return fract(52.982*fract(dot(p,vec2(.06711,.005837))));
}
// Meter-scale instrument backs and crew displays. Filter the fine
// scan lines as the flight officer looks across the room.
vec3 status(vec3 pt){
  vec2 pane=pt.xy+vec2(.32,.54)*pt.z;
  vec2 uv=pane*vec2(2.331,3.822)+vec2(variation,.315);
  vec2 cell=fract(uv);
  float row=floor(uv.y*17.);
  float amount=hash(vec2(row,variation+floor(uv.x)));
  float alias=smoothstep(.009,.081,length(fwidth(uv)));
  float lamp=step(.953,amount);
  vec3 cyan=vec3(.083,.59,.93);
  vec3 white=vec3(.68,.861,.95);
  vec3 gold=vec3(1.,.296,.049);
  vec3 hue=mix(cyan,white,step(.74,amount));
  float mask=step(.037,cell.y)*step(.043,cell.x);
  float running=fract(time*.12+variation);
  float label=step(cell.x,.22)*step(fract(cell.x*45.),.691);
  float panel=step(.312,cell.x)*step(cell.x,.41+.545*amount);
  float div=step(.50,fract(cell.y*17.));
  vec3 bars=.78*hue*div*(panel*step(.17,fract(cell.x*34.))+label*.9);
  bars+=gold*lamp*(.22+.63*panel)*div;
  if(hash(floor(uv)+variation)>.54){
    vec2 q=cell-.5;
    q.x*=1.16;
    float rr=length(q);
    float ring=step(rr,.411)*smoothstep(.965,1.,cos(rr*54.));
    float vectors=step(.965,max(cos(cell.x*50.),cos(cell.y*50.)));
    float crosshair=max(0.,1.-57.*min(abs(q.x),abs(q.y)));
    bars=cyan*(ring*.81+vectors*.126+crosshair*.62);
    float pulse=abs(cell.y-.59-.071*sin(11.*uv.x+variation*7.)-.044*cos(uv.x*33.));
    bars+=gold*(1.-smoothstep(.008,.026,pulse));
  }
  float sweep= exp(-33.*abs(running-cell.y));
  bars+=cyan*(.085+sweep*.19+step(.94,cell.y)*.54);
  return mix(bars*mask,cyan*.248+white*.031,alias);
}
// A bevel width in metres, independent of the length of each girder.
vec3 surface(vec3 n,vec3 v){
  #ifndef CASTING
    float b=min(.023,.156*min(panel.x,min(panel.y,panel.z)));
    vec3 trim=(.5-abs(localPos))*panel;
    vec3 corner=sign(localPos)*max(vec3(0.),vec3(b)-trim);
    mat3 frame=mat3(dFdx(eyePos),dFdy(eyePos),n);
    vec3 sx=dFdx(localPos)*panel;
    vec3 sy=dFdy(localPos)*panel;
    vec2 g=vec2(dot(sx,corner),dot(sy,corner));
    vec3 along=cross(frame[1],n), across=cross(n,frame[0]);
    vec3 bevel=(along*g.x+across*g.y)/max(.0000001,abs(dot(frame[0],along)));
    n=normalize(n+bevel/max(.001,b));
  #endif
  return n;
}
#ifndef CASTING
// Machine the broad faces in their own metre scale. Narrow handrails
// and the sides of steps keep an uninterrupted section.
vec3 panelCoat(vec3 albedo, inout float polish) {
  vec3 normal=abs(localNormal);
  vec2 meter, size;
  if(normal.x>.8){meter=localPos.zy;size=panel.zy;}
  else if(normal.y>.8){meter=localPos.xz;size=panel.xz;}
  else {meter=localPos.xy;size=panel.xy;}
  vec2 cell=max(vec2(1.),floor(size/vec2(1.27,.86)+.5));
  vec2 extent=size/cell;
  vec2 q=(meter+.5)*cell;
  vec2 slot=fract(q);
  vec2 uv=(slot-.5)*extent;
  float px=max(.0003,length(fwidth(meter)*size)*.51);
  float wide=smoothstep(.108,.35,min(size.x,size.y));
  float vis=wide*(1.-smoothstep(.014,.06,px));
  if(vis<=0.)return albedo;
  float bay=hash(floor(q)+vec2(.7,variation));
  vec2 edge=(.5-abs(slot))*extent;
  float bevel=min(min(edge.x,edge.y),.7071*(edge.x+edge.y-.027));
  vec2 pad=edge-vec2(.044,.037);
  float bolt=length(pad);
  float joint=1.-smoothstep(.006-px,.006+px,bevel);
  float gasket=1.-smoothstep(.0025-px,.0025+px,abs(bevel-.022));
  float flange=1.-smoothstep(.004-px,.004+px,abs(bevel-.012));
  float rivet=(1.-smoothstep(.011-px,.011+px,bolt));
  float reflectance=(.91+.156*bay)*(1.-.84*joint-.49*gasket-.824*rivet);
  float head=(1.-smoothstep(.006-px,.006+px,bolt));
  float scuff=noiseAt(eyePos*34.);
  vec3 metal=albedo*reflectance+vec3(.072,.082,.096)*(flange*.58+head)*(.29+scuff);
  polish+=vis*(head*.21+flange*.1);
  if(extent.x>.49 && extent.y>.19 && bay>.475){
    // Countersunk cooling louvres and a brass maintenance mark.
    vec2 d=uv-vec2(-.23*extent.x,.014);
    float grate=max(abs(d.x)-.082,abs(d.y)-min(.063,extent.y*.22));
    float block=1.-smoothstep(-px,px,grate);
    float fin=mix(.39,.12+.63*smoothstep(.1,.8,fract(d.x*68.)),1.-smoothstep(.003,.007,px));
    metal*=mix(1.,fin,block);
    float tag=max(abs(uv.x-.319*extent.x)-.048,abs(uv.y+.016)-.016);
    float ink=1.-smoothstep(-px,px,tag);
    vec3 enamel=mix(vec3(.417,.193,.058),vec3(.39,.416,.44),step(.7,bay));
    metal=mix(metal,enamel,ink*(.39+scuff*.41));
  }
  return mix(albedo,metal,vis);
}
#endif
float opening(vec3 p,vec3 l){
  if(l.z>-.02)return 0.;
  vec3 hit=p-l*((span+p.z)/l.z);
  float edge=.66*span-abs(hit.x);
  float above=(span>40.?.542:.408)*span-hit.y;
  float below=hit.y+span*.136+1.2;
  float seal=min(min(above,below),min(edge,above+edge-.19*span));
  return smoothstep(-.4,.5,seal);
}
float sheen(vec3 n,vec3 v,vec3 l,float power) {
  return pow(clamp(dot(n,normalize(v+l)),.00001,1.),power);
}
vec3 area(vec3 origin,vec3 p,vec3 n,vec3 v,vec3 albedo,float gloss){
  vec3 ray=origin-p;
  float d2=dot(ray,ray);
  vec3 l=ray*inversesqrt(max(.002,d2));
  return max(0.,dot(n,l))*(albedo+gloss*sheen(n,v,l,51.)*.41)/(1.+.38*d2);
}
void main(){
  vec3 p=eyePos;
  vec3 v=normalize(-p);
  vec3 n=surface(normalize(nrm),v);
  float tag=shape.x;
  vec3 paint=tint;
  vec3 outLight;
  if(tag>3.5)outLight=status(localPos);
  else if(tag>1.5){
    float pulse=tag<2.5?1.:.42+.58*smoothstep(.16,.25,fract(variation*17.+time*.42));
    outLight=paint*1.14*pulse;
  }else{
    float d=length(p);
    float grain=noiseAt(.19*p);
    float wear=noiseAt(p*vec3(.408,2.26,.472));
    float bright=clamp(dot(paint,vec3(.77,1.2,.85)),0.,1.);
    float grazing=pow(clamp(1.-dot(n,v),0.,1.),3.);
    float gloss=.062+.45*bright+.49*grazing;
    float sky=smoothstep(-.23,1.,-n.z+.061);
    float polish=tag>.5?1.:0.;
    vec3 patina=paint*(.41+.22*grain+.113*wear);
    #ifndef CASTING
      patina=panelCoat(patina,gloss);
    #endif
    vec3 reflection=reflect(-v,n);
    float leftRight=p.x>0.?1.:-1.;
    float section=floor(-p.z/3.4)*3.4;
    vec3 soffit=vec3(leftRight*(1.83+section*.23),2.43+section*.353,-section-1.32);
    vec3 rail=vec3(leftRight*(1.38+section*.59),1.29+section*.057,-section-1.56);
    vec3 ambient=mix(vec3(.037,.044,.059),vec3(.076,.106,.163),n.y*.44+.48);
    float veil=opening(p,solar);
    vec3 sun=irradiance*veil*.69;
    float highlight=sheen(n,v,solar,76.);
    vec3 pool=area(soffit,p,n,v,patina,gloss)*vec3(1.9,3.05,4.12);
    pool+=area(rail,p,n,v,patina,gloss)*vec3(1.24,.549,.27);
    pool+=area(table,p,n,v,patina,gloss)*vec3(.218,1.94,3.25);
    vec3 illumination=ambient*.44+vec3(.203,.362,.583)*sky+max(0.,dot(n,solar))*sun;
    vec3 light=patina*illumination+pool;
    light+=sun*gloss*highlight;
    float a=reflection.x,b=reflection.y,c=-reflection.z;
    float strip=exp2(-72.*abs(b-.45*c))*smoothstep(.06,.75,c);
    float rim=exp2(-35.*abs(abs(a)-.7*c))*smoothstep(.05,.85,c);
    float amber=exp2(-44.*abs(b+.18*c))*smoothstep(.02,.56,c);
    vec3 highlights=vec3(.36,.69,1.)*(strip*.35+rim*.63)+vec3(1.,.52,.18)*amber*.55;
    highlights+=vec3(.18,.41,.71)*smoothstep(.55,.81,c)*(.16+.25*sky);
    light+=gloss*(.12+wear*.42)*highlights;
    // Incoming blasts use the same world-space sample as the pilot's console.
    vec3 transient=vec3(0.);
    for(int i=0;i<3;i++){
      if(i>=portCount)break;
      vec3 l=portAxis[i];
      float gated=.15+.73*opening(p,l);
      float spot=sheen(n,v,l,44.);
      transient+=portPower[i]*((patina*.44+.157*gloss*spot)*max(0.,dot(n,l))*gated+
        .016*gloss+.018*patina);
    }
    if(polish>.5 && n.y>.82){
      vec2 tile=p.xz/vec2(1.5,1.7);
      vec2 split=abs(fract(tile)-.5);
      float seam=smoothstep(.471,.494,max(split.x,split.y));
      light*=.512*(1.-.72*seam);
      float reflectionLight=exp(-abs(abs(p.x)-(.064*d+1.2))*1.138)*(.62+.41*grain);
      light+=vec3(.013,.087,.16)*reflectionLight;
    }
    if(lit) {
      vec2 angle=vec2(atan(-v.x,v.z)/6.2831853,asin(clamp(-v.y,-1.,1.))/3.14159265)+.5;
      vec3 bounce=texture(diffuseSky,angle).rgb;
      vec3 soft=texture(diffuseSky,angle,2.7).rgb;
      vec3 base=pow(bounce,vec3(1.28));
      vec3 ambientPath=base*(.051+patina*4.32)+soft*soft*(.014+.081*gloss);
      light=mix(ambientPath+gloss*highlights*.23+sun*patina*max(0.,dot(n,solar)),light,.25);
    }
    // The baked bounce is static. Add the current flash after mixing it.
    light+=transient*.79;
    light+=vec3(.027,.104,.155)*area(table,p,n,v,patina,gloss)*6.4;
    float falloff=smoothstep(1.6,7.4,abs(p.x));
    light*=mix(1.,.62,falloff);
    light*=mix(.618,1.,smoothstep(-.8,.1,n.y));
    // Retain display whites while leaving headroom for a breach outside.
    outLight=light/(1.+light*.63);
  }
  float haze=smoothstep(1.7,39.,length(p));
  outLight+=vec3(.006,.016,.036)*haze;
  gl_FragColor=vec4(outLight,1.);
  #include <colorspace_fragment>
}`

export function bridgeLighting(fire, plan, rough) {
  const uniforms = {
    ...fire,
    solar: { value: new T.Vector3(0, 1, 0) },
    irradiance: { value: new T.Color(0, 0, 0) },
    span: { value: plan.depth },
    table: { value: new T.Vector3(0, plan.floor + 0.85, -plan.table) },
    rough: { value: rough },
    lit: { value: false },
    diffuseSky: { value: null },
    time: { value: 0 },
  }
  const rotation = new T.Quaternion()
  function update(cam, seat, t, sun) {
    uniforms.time.value = t
    if (!sun) return
    rotation.copy(cam.quaternion).invert().premultiply(seat.head)
    uniforms.solar.value.copy(sun.position).normalize().applyQuaternion(rotation)
    uniforms.irradiance.value.copy(sun.color).multiplyScalar(sun.intensity)
  }
  function material(casting) {
    return new T.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader: fragment,
      defines: casting ? { CASTING: 1 } : {},
      vertexColors: casting,
      toneMapped: false,
    })
  }
  function bake(map) {
    map.wrapS = T.RepeatWrapping
    map.colorSpace = T.SRGBColorSpace
    uniforms.diffuseSky.value = map
    uniforms.lit.value = true
  }
  return { update, material, bake }
}
