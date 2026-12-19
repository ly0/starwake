// Local geological detail for resolved, airless or solid surfaces. Coordinates
// are attached to the body in kilometres. Derivatives of the same rock field
// supply both the normal perturbation and a scale-filtered mineral pattern.
// No displacement of the silhouette or change to measured radius.
export const microterrain = `
uniform float rockRadius;
vec4 stoneHash(uvec4 v){
  v ^= v>>16u;
  v *= 0x7feb352du;
  v ^= v>>15u;
  v *= 0x846ca68bu;
  v ^= v>>16u;
  return vec4(v)*(2./4294967295.)-1.;
}
vec4 stratum(vec3 p){
  uvec3 cell=uvec3(ivec3(floor(p)));
  uint seed=cell.x+cell.y*173713u+cell.z*12344621u;
  uvec4 start=seed+uvec4(0u,1u,173713u,173714u);
  vec4 a=stoneHash(start),b=stoneHash(start+12344621u);
  vec3 t=fract(p);
  vec3 u=t*t*(3.-2.*t);
  vec4 layer=mix(a,b,u.z);
  vec2 xy=mix(layer.xz,layer.yw,u.x);
  vec4 h=b-a;
  vec2 dz=mix(h.xz,h.yw,u.x);
  vec3 slope=vec3(mix(layer.y-layer.x,layer.w-layer.z,u.y),xy.y-xy.x,mix(dz.x,dz.y,u.y));
  return vec4(slope*(6.*t*(1.-t)),mix(xy.x,xy.y,u.y));
}
// Trace a shallow height field below the reference sphere. Depth is
// measured inward from the spherical datum. At grazing incidence a
// closer ridge can hide the ground behind it, never a ray above the limb.
// Work in local km to keep sub-km relief stable at large zoom ratios.
float trench(vec3 tile,float scaleKm){
  float low=stratum(tile).w;
  float edge=abs(stratum(tile*2.7+vec3(42.21,34.11,16.8)).w);
  float stones=stratum(tile*9.3+vec3(23.9,-7.5,12.3)).w;
  float d=clamp(.34+.38*edge+.33*low+.068*stones,.032,1.);
  return d*scaleKm;
}
vec3 contour(vec3 n,vec3 d,float seed,float altitude,float strength){
  float incidence=max(0.,-dot(n,d));
  float nearest=rockRadius*incidence;
  float scaleKm=min(altitude,.435*nearest*incidence);
  if(scaleKm<.004||strength<.001)return n;
  float span=(2.*scaleKm)/(incidence+sqrt(max(0.,incidence*incidence-2.*scaleKm/rockRadius)));
  vec3 tile=rockRadius*n*.116+vec3(31.25,46.38,89.24)*seed;
  vec3 along=d*.116;
  float inverse=.5/rockRadius;
  float left=0.,right=span;
  for(int k=1;k<=13;k++){
    float t=float(k)*(.076923077*span);
    float depth=t*(incidence-t*inverse);
    if(depth>=trench(tile+t*along,scaleKm)){right=t;break;}
    left=t;
  }
  for(int k=0;k<5;k++){
    float t=.5*(left+right);
    float depth=t*(incidence-t*inverse);
    if(depth>trench(tile+t*along,scaleKm))right=t;
    else left=t;
  }
  return normalize(n+d*(strength*(left+right)*inverse));
}
vec3 landscape(vec3 n,vec3 sun,vec3 base,float family,float seed,float strength,float stepKm){
  vec3 p=(n*rockRadius*.028+vec3(17.3,23.5,78.)*seed);
  // Octaves are rotated in body space to avoid meridian seams and
  // latitude-dependent resolution at the poles.
  const mat3 turn=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
  mat3 axes=mat3(1.);
  float scaleKm=35.714286;
  float weight=1.,height=0.,grain=0.,ridge=0.;
  vec3 slope=vec3(0.);
  for(int j=0;j<8;j++){
    float layer=1.-smoothstep(.095,.66,stepKm/scaleKm);
    if(layer<.001)break;
    vec4 q=stratum(p);
    float h=q.w;
    float crest=1.-abs(h);
    ridge+=layer*weight*crest*crest;
    height+=layer*weight*h;
    grain+=layer*h;
    slope+=layer*pow(weight,.32)*(q.xyz*axes)*mix(.46,-sign(h),.4+.24*crest);
    weight*=.61;
    axes=turn*axes;
    scaleKm/=2.26;
    p=turn*p*2.26+vec3(45.71,13.54,41.93);
  }
  slope-=n*dot(n,slope);
  float ice=1.-step(.5,abs(family-3.));
  float dunes=1.-step(.5,abs(family-5.));
  vec3 normal=normalize(n-slope*(.32-.05*ice-.06*dunes));
  float incidence=dot(n,sun);
  float broad=smoothstep(-.17,.44,incidence);
  float slopeLight=max(0.,dot(normal,sun));
  float direct=.39+.61*sqrt(slopeLight);
  float diffuse=.39+.61*sqrt(max(0.,incidence));
  float skyLight=smoothstep(-.64,.61,dot(normal,normalize(vec3(.77,.28,.57)-n*.23)));
  float shade=mix(.7+.43*skyLight,direct/diffuse,broad);
  vec3 surfacePoint=rockRadius*n*.116+vec3(31.25,46.38,89.24)*seed;
  vec4 layerA=stratum(surfacePoint);
  vec4 layerB=stratum(surfacePoint*2.7+vec3(42.21,34.11,16.8));
  vec4 striae=stratum(surfacePoint*9.3+vec3(23.9,-7.5,12.3));
  float filterWidth=1.-smoothstep(.035,.52,stepKm);
  vec4 chips=stratum(surfacePoint*24.97+vec3(2.9,27.3,-7.3))*filterWidth;
  vec3 ledge=layerA.xyz*.33+layerB.xyz*sign(layerB.w)*1.026+striae.xyz*.6324+chips.xyz*.405;
  ledge-=n*dot(n,ledge);
  float rockLight=max(0.,dot(normalize(n+.47*ledge),sun));
  float rind=1.-.25*striae.w-.21*chips.w;
  float cavity=(1.-.18*layerA.w-.245*abs(layerB.w))*rind;
  shade*=clamp(1.+broad*(rockLight-max(0.,incidence))*.82,.42,1.48)*cavity+.065;
  float tone=(.58+.27*ridge+.11*height+.078*grain);
  vec3 fine=mix(base,vec3(dot(base,vec3(.22,.67,.11))),.11);
  fine=(fine*.71+vec3(.12,.118,.129))*tone*shade;
  fine+=vec3(.35,.69,.88)*ice*max(0.,.25-tone*.34);
  return mix(base,clamp(fine,vec3(.018),vec3(.94)),strength);
}
`
