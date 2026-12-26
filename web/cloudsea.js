// The weather belongs to the rotating planet frame. The approach beacon
// and the other survey sites provide fixed geographic references. Angular
// sizes, light direction and projected positions still depend on the eye.
import { offsetPoint, rangeBearing, unitPoint } from './geodesy.js'
import { eyewall } from './eyewall.js'

export const hasCloudSea = (c) => !c.broken && (c.terrain === 1 || c.terrain === 6)

// The two viewing instruments sample the same periodic noise volume.
// Store contiguous slices in R and G for a single bilinear lookup.
export function turbulenceBytes(seed) {
  const texels = new Uint8Array(256 * 256 * 4)
  let state = seed | 1
  for (let i = 0; i < texels.length; i += 4) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    texels[i] = state >>> 24
    texels[i + 2] = (state >>> 16) & 255
    texels[i + 3] = 255
  }
  for (let i = 0; i < 65536; i++) {
    const x = i & 255,
      y = i >> 8
    texels[i * 4 + 1] = texels[(((x + 37) & 255) + (((y + 17) & 255) << 8)) * 4]
  }
  return texels
}

// Conditional sun samples do not execute in all four fragment lanes.
// Fetch the underlying periodic noise explicitly at level zero. Screen
// footprints are applied by the caller, never by divergent derivatives.
export const weatherCell = `float cell(vec3 p){
 vec3 k=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 vec2 uv=k.xz+k.y*vec2(37.,17.)+f.xz;
 vec2 t=textureLod(grain,(uv+.5)/256.,0.).rg;
 return mix(t.r,t.g,f.y);
}`

export function cycloneField(chart) {
  const bands = new Float32Array(16)
  let bits = (chart.seed ^ 0xd13a3b47) >>> 0
  const next = () => {
    bits = (Math.imul(bits, 1664525) + 1013904223) >>> 0
    return bits / 4294967296
  }
  const signal = chart.samples?.[0]?.at
  const az = signal ? rangeBearing(chart.home, signal, chart.radius).az : 0
  const spin = chart.home[0] < 0 ? -1 : 1
  const heading = az + (next() < 0.5 ? 1 : -1) * (0.24 + 0.19 * next())
  function place(index, anchor, course, distance, size) {
    const at = offsetPoint(anchor, Math.sin(course) * distance, Math.cos(course) * distance, chart.radius)
    bands.set(unitPoint(at), index * 4)
    bands[index * 4 + 3] = size
  }
  const main = 830000 + next() * 330000
  place(0, chart.home, heading, main, spin * (265 + 125 * next()))
  place(1, chart.home, heading + 1.29 + next() * 1.1, 214000 + next() * 162000, -spin * (73 + 71 * next()))
  // A second system straddles the continuation of the first survey leg.
  const outpost = chart.signals?.[1]?.at ?? chart.sites?.[1]?.at ?? chart.home
  const outbound = rangeBearing(outpost, chart.home, chart.radius).az + Math.PI
  place(
    2,
    outpost,
    outbound + (next() - 0.5) * 0.96,
    576000 + 273000 * next(),
    (next() < 0.5 ? -1 : 1) * (214 + next() * 207),
  )
  place(
    3,
    chart.sites?.[2]?.at ?? chart.home,
    6.283 * next(),
    375000 + 475000 * next(),
    (next() < 0.5 ? -1 : 1) * (164 + next() * 331),
  )
  return { jetCores: { value: bands }, jetPhase: { value: next() * 96 } }
}

// Distances below are kilometres. Use a full three-dimensional velocity
// field around each vortex, avoiding seams on the meridian and pole.
export const jetBands = `
uniform vec4 jetCores[4];
uniform float jetPhase, jetSpark;
float drift(vec3 p, float span){
  float n=cell(p);
  return mix(n,.5,smoothstep(.33,1.33,span));
}
mat2 sweepJet(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
${eyewall}

vec3 shear(vec3 point,vec3 up,float pixel,out vec4 stormData){
  vec3 p=point;
  float eye=0.,banding=0.,edge=0.,turn=0.;
  for(int i=0;i<4;i++){
    vec4 iris=jetCores[i];
    vec3 delta=(up-iris.xyz)*(worldR*.001);
    float size=abs(iris.w);
    if(dot(delta,delta)>size*size*8.)continue;
    // Project the flow into a fixed basis on the planet, never the
    // camera. Fall back to another tangent at an exact pole.
    vec3 east=vec3(iris.z,0.,-iris.x);
    east=dot(east,east)<.00000001?vec3(1.,0.,0.):normalize(east);
    vec3 north=cross(iris.xyz,east);
    vec2 v=vec2(dot(delta,east),dot(delta,north)*1.49)/size;
    float r0=length(v);
    vec2 unit=v/max(.001,r0);
    float wobble=.19+float(i)*2.7+.00033*starTime;
    vec2 theta=sweepJet(wobble)*unit;
    // A lopsided eye and a pair of travelling waves in the outer wall.
    float wave=theta.y*(3.-4.*theta.y*theta.y);
    float eddy=drift(point*.0066,pixel*.007)-.5;
    float ripple=drift(point*.0235+eddy*.74,pixel*.027)-.5;
    float warp=.215*eddy+.076*ripple+.097*wave-.081*theta.x;
    float r=max(0.,r0+warp*smoothstep(.18,1.23,r0));
    float reach=(1.-smoothstep(.59,2.48,r))*(1.-smoothstep(2.2,2.73,r0));
    float spin=sign(iris.w);
    // The core turns as a body. Its outer skirt winds at a lower rate.
    float twist=spin*(.24+.33*sin(.00094*starTime+float(i))+6.5/(1.+3.2*r*r));
    vec2 arm=sweepJet(twist*reach)*v;
    float ridge=arm.y/max(.001,r0);
    vec2 w=arm-v;
    p+=(east*w.x+north*w.y*.67)*size;
    float arc=abs(r-.625-.19*ridge);
    eye=max(eye,1.-smoothstep(.095,.462,r+.069*ridge));
    banding=max(banding,(1.-smoothstep(.139,.39,arc))*(.77+.23*ridge)*reach);
    edge=max(edge,reach);
    turn+=spin*reach;
  }
  stormData=vec4(eye,banding,edge,turn);
  return p;
}

vec3 cloudDeckColour(vec3 g,vec3 p,vec3 sun,float pixel,vec3 paint){
  vec3 jet=vec3(g.z,0.,-g.x);
  vec3 pole=cross(g,jet);
  vec4 eye;
  vec3 v=shear(p,g,pixel,eye);
  // Broad bands run along parallels. Counter-rotating storms wind both
  // their colour and the smaller folds around a shared pressure centre.
  float longitude=.017*dot(v-p,jet);
  float belt=drift(v*.00131,pixel*.00131);
  float eddy=drift(v*.0049+jet*belt,pixel*.0049);
  float shearY=v.y+77.*(belt-.5)+37.*(eddy-.5);
  float zone=.42+.39*sin(.0047*shearY+jetPhase)+.17*sin(.019*shearY+2.53*eddy);
  float wind=sin(.015*shearY+jetPhase);
  float time=starTime*.0016;
  float bend=1.-.63*eye.z;
  vec3 flow=v+jet*((belt-.5)*258.+41.*wind+29.*sin(time+1.74*wind+eye.w))*bend;
  float plume=drift(flow*.0095+eddy*.71,pixel*.014);
  float hook=drift(flow*.022+plume*.81,pixel*.027);
  vec3 loose=p+vec3(21.,37.,19.)*plume+jet*(4.*sin(time*.92));
  float roll=drift(loose*.028,pixel*.04);
  vec3 sweep=jet*cos(eye.w*1.18)-pole*sin(eye.w*1.18);
  vec3 weave=flow+pole*((plume-.5)*24.+(hook-.5)*9.)+sweep*(26.*hook+16.*plume);
  weave+=vec3(6.,4.,-7.)*(roll-.5)*(1.+.88*eye.z);
  float ribbon=.5+.5*sin(.122*weave.y+plume*9.+wind+longitude);
  ribbon=mix(ribbon,.5,smoothstep(1.6,8.,pixel));
  // Widen the footprint across sheared bands. Differentiating the
  // warped texture itself makes the result depend on quad alignment.
  pixel*=1.49+.89*eye.z+.39*eye.y+.25*abs(wind);
  float grainy=drift(weave*.061+hook,pixel*.091);
  float curl=drift(weave*.145+grainy*.64,pixel*.22);
  float lace=drift(weave*.317+curl*.58,pixel*.45);
  float fleck=drift(weave*.739+lace*.88,pixel*1.13);
  float ice=drift(weave*1.762+grainy*1.1,pixel*2.);
  float core=.095*eddy+.184*plume+.19*hook+.183*grainy+.11*curl+.077*lace+.052*fleck+.109*roll;
  float lift=core+.078*(ribbon-.5)+.062*(zone-.5)+eye.y*.064-eye.x*.103;
  float fair=smoothstep(.336,.692,lift);
  float flare=1.-smoothstep(.023,.27,abs(.62-lift));
  float warm=smoothstep(.27,.83,zone*.63+.37*eddy+.37*eye.z);
  vec3 deep=kind==1.?vec3(.104,.169,.261):vec3(.031,.125,.181);
  vec3 ridges=kind==1.?vec3(.449,.63,.77):vec3(.136,.504,.587);
  vec3 amber=kind==1.?vec3(.829,.486,.264):vec3(.373,.383,.688);
  vec3 pale=kind==1.?vec3(1.,.943,.82):vec3(.809,.977,1.);
  vec3 body=mix(deep,mix(ridges,amber,warm),smoothstep(.26,.561,lift));
  body=mix(body,pale,smoothstep(.512,.705,lift));
  body*=.839+.221*paint+.072*fair;
  // Look a fixed physical distance toward the light for banked folds.
  // Screen derivatives of the finest wisps cause a two-pixel crawl on
  // small camera turns. Keep those derivatives for footprint selection.
  vec3 sunward=sun-g*dot(sun,g);
  float crest=drift(weave*.145+grainy*.64+sunward*.41,pixel*.22);
  float breaker=drift(weave*.317+curl*.58+sunward*.61,pixel*.45);
  float ridge=drift(weave*.739+lace*.88+sunward*.49,pixel*1.13);
  float diffuse=clamp((curl-crest)*.52+(lace-breaker)*.9+(fleck-ridge)*.91,-.81,.51);
  float velvet=.913+.244*diffuse+.228*(lace-.5)+.13*(fleck-.5)+.144*(ice-.5);
  body*=mix(1.,velvet,1.-smoothstep(4.,23.,pixel));
  body+=pale*(.068*flare+.092*eye.y)*smoothstep(.44,.63,plume);
#ifdef WEATHER_MAP
  return windFront(nearestEye(g,vec3(0.)),sun,body,pixel);
#else
  return body;
#endif
}

`

export const gasClouds = `
#ifdef CLOUD_SEA
${jetBands}
// A lower deck and a raised population of ice towers share the planet
// frame. At grazing incidence the same tower is seen from the side.
float summit(vec3 p,float pixel){
  if(hasCells<.5)return .6*cell(p*.019)+.4*cell(p*.043);
  float lod=max(0.,log2(max(.001,pixel*.34)));
  vec2 lobes=textureLod(cloudBody,p*.0037,lod).rg;
  vec2 banks=textureLod(cloudBody,p.yzx*.00127+lobes.g*.052,lod).rg;
  float bank=cell(p*.008+lobes.r*.35);
  float q=.273*lobes.r+.12*lobes.g+.262*banks.r+.102*banks.g+.243*bank;
  if(q<.395)return q;
  vec2 tuft=textureLod(cloudBody,p.zxy*.0131+lobes.g*.087,lod+.12).rg;
  q+=.2*(tuft.x-.49)+.09*(tuft.y-.49);
  if(q<.446)return q;
  vec2 brush=textureLod(cloudBody,p.yxz*.043+tuft.x*.131,lod+.92).rg;
  return q+.098*(brush.x-.5)+.051*(brush.y-.5);
}
float raised(vec3 p,float h,float px,Storm b,vec2 xy){
  float support=smoothstep(1.2,9.,h)*(1.-smoothstep(31.,57.,h));
  vec3 v=p+vec3(11.8,-2.6,5.4)*sin(.0033*starTime+jetPhase);
  float wall=wallProfile(b,xy,h);
  if(wall<-.487)return 0.;
  float q=summit(v,px)+wall;
  if(q<.46)return 0.;
  if(b.radius<2.24){
    vec3 c=vec3(xy,h);
    c+=vec3(2.5,4.,-2.)*cell(c*.18+b.phase);
    float lobe=.075*(drift(c*.438+b.phase,px*.479)-.5)+.046*(drift(c*1.127+b.phase,px*1.33)-.5);
    q+=lobe*b.weight;
  }
  return support*smoothstep(.513,.613,q-.09*sq(h/52.));
}
// Diffuse intracloud discharges behind the top layer. Two overlapping
// three-dimensional grids keep flashes on the same bank in a banked turn.
// A soft envelope makes a distant illuminated patch, never a full-screen bolt.
float sheetFlash(vec3 p,float seed){
  vec3 q=p+jetPhase+seed;
  vec3 id=floor(q);
  vec3 v=fract(q)-.5;
  float feather=1.-smoothstep(.29,.49,max(abs(v.x),max(abs(v.y),abs(v.z))));
  vec3 h=fract(id*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);
  vec3 r=fract((h.xxy+h.yzz)*h.zyx);
  float phase=fract(starTime/(5.4+r.y*5.7)+r.x);
  float life=(1.-smoothstep(.011,.074,abs(phase-.079)));
  vec3 emitter=(r.zxy-.5)*.31;
  float d=dot(v-emitter,v-emitter);
  return life*feather*(.58*exp(-d*84.)+.42*exp(-d*25.));
}
vec3 nightWeather(vec3 p,vec3 ray,float radius,float facing,float pixel,vec3 low){
   float luma=dot(low,vec3(.24,.56,.2));
   vec3 night=vec3(.079,.132,.213)*luma+vec3(.036,.042,.06)*low;
   if(jetSpark>.5&&pixel<6.&&facing>.042){
     float shaft=radius*facing;
     float top=21.*(2.*radius+21.);
     vec3 at=p-ray*(top/(sqrt(shaft*shaft+top)+shaft));
     float spark=sheetFlash(at*.0083,.39)+sheetFlash(at.yzx*.0127,1.71);
     if(spark>.0001){
       float veil=smoothstep(.291,.595,summit(at,pixel));
       vec3 white=vec3(.548,.717,1.);
       night+=white*((.42+.64*veil)*spark)*(1.-smoothstep(1.8,6.,pixel))*smoothstep(.042,.13,facing);
     }
   }
   return night;
}
vec2 weatherGradient(vec3 g,vec3 d){
  float rr=max(1.e-10,dot(g.xz,g.xz));
  return vec2((g.z*d.x-g.x*d.z)*(.15915494309/rr),-.31830988618*d.y*inversesqrt(rr));
}
vec3 gasDeck(vec3 ray,vec3 g,vec3 sun,float depth,float facing){
  float R=worldR*.001;
  vec3 p=g*R;
  // Intersect the ray differential with the local tangent plane. Two
  // adjacent absolute positions have already lost too many low bits
  // for a stable sub-kilometre footprint through the 16x telescope.
  vec3 ax=globalFrame*lookRay[0]*skyPixel.x;
  vec3 ay=globalFrame*lookRay[1]*skyPixel.y;
  float projection=depth*.001;
  ax+=ray*(dot(ax,g)/max(.000001,facing));
  ay+=ray*(dot(ay,g)/max(.000001,facing));
  float pixel=max(length(ax),length(ay))*projection;
  vec3 paint=textureGrad(planetPaint,sphereUV(g),weatherGradient(g,ax*(projection/R)),
                         weatherGradient(g,ay*(projection/R))).rgb;
  float key=dot(g,sun);
  float noon=smoothstep(-.119,.13,key);
  vec3 low=cloudDeckColour(g,p,sun,pixel,paint);
  vec3 local=globalFrame*vec3(cameraPosition.x,heightEye,cameraPosition.z)*.001+ray*(depth*.001);
  Storm weather=nearestEye(g,local);
    low=windFront(weather,sun,low,pixel);
  float farDeck=smoothstep(.016,.148,depth/worldR);
  low=mix(low,paint,farDeck);
  float body=smoothstep(.025,.135,facing)*(1.-smoothstep(3.,14.,pixel));
  if(body>0.&&heightEye>57000.){
    // Project the upper cloud field onto the lower clouds along the
    // starlight. The distance is in kilometres along the sun ray.
    float slope=max(.167,key);
    vec2 look=horizontal(weather,ray);
    vec2 lightXY=horizontal(weather,sun);
    low=behindTower(weather,look,lightXY,low,facing,key,pixel);
    float shadow=0.;
    for(int j=0;j<5;j++){
      float h=6.+float(j)*9.;
      shadow+=raised(p+sun*h/slope,h,max(1.,pixel),weather,weather.at+lightXY*h/slope);
    }
    vec3 bed=low*mix(vec3(1.),vec3(.37,.442,.59),1.-exp(-.57*shadow/slope));
    float shaft=R*facing;
    float top=56.*(2.*R+56.);
    float span=top/(sqrt(shaft*shaft+top)+shaft);
    float stepKm=span/42.;
    // When a ray skims the upper deck a single sample spans kilometres.
    // Limit turbulence to wavelengths that this step can follow.
    float footprint=max(pixel,stepKm*.32);
    // Attach the sampling phase to the atmosphere. The same ray then
    // sees the same sample locations after an integer-pixel camera move.
    float jitter=mix(.5,cell(.206*p),.18);
    float clear=1.;
    vec3 lit=vec3(0.);
    for(int j=0;j<42;j++){
      float d=span-(float(j)+jitter)*stepKm;
      float h=d*(2.*shaft+d)/(2.*R);
      vec3 at=p-ray*d;
      vec2 xy=weather.at-look*d;
      float rho=raised(at,h,footprint,weather,xy);
      if(rho>.001){
        float fill=1.-exp(-.177*rho*stepKm);
        float k=raised(at+sun*4.2,h+4.2*key,footprint,weather,xy+lightXY*4.2);
        k+=.72*raised(at+sun*13.7,h+13.7*key,footprint,weather,xy+lightXY*13.7);
        float bevel=exp(-k*1.52);
        float light=clamp(.072+h*.012+.605*bevel,.0,1.);
        vec3 topCol=mix(vec3(.283,.377,.524),vec3(.985,.958,.876),light);
        lit+=clear*fill*topCol*(.95+.12*bevel);
        clear*=1.-fill;
        if(clear<.008)break;
      }
    }
    low=mix(low,bed*clear+lit,body);
  }
  float day=smoothstep(-.153,.096,key);
  vec3 night=day<1.?nightWeather(p,ray,R,facing,pixel,low):vec3(0.);
  vec3 albedo=mix(night,low*(.132+.929*sqrt(max(.0,key))),day);
  float amber=1.-smoothstep(.006,.126,abs(key-.009));
  albedo+=vec3(.337,.152,.063)*amber*low;
  float rim=pow(1.-facing,5.);
  albedo+=(1.-day)*vec3(.036,.137,.22)*(rim*.59+.64*pow(1.-facing,17.));
  float sunset=smoothstep(-.09,.04,key)*(1.-smoothstep(.04,.42,key));
  vec3 haze=mix(vec3(.479,.641,.876),vec3(.986,.595,.351),sunset);
  albedo=mix(albedo,haze,.658*rim*noon);
  albedo+=vec3(.144,.341,.594)*pow(1.-facing,14.)*noon;
  return albedo;
}
#endif
`
