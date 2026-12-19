// Angular momentum lives in stellar coordinates so a change of heading
// or focal length cannot rotate the disc around its own silhouette.
import * as T from 'three'
import { arcs, bands, stride, critical, rays, diskAxes } from './bentlight.js'
let atlas
export function installLens(u, id) {
  if (!atlas) {
    atlas = new T.DataTexture(rays(), stride, arcs + 2, T.RedFormat, T.FloatType)
    atlas.minFilter = atlas.magFilter = T.NearestFilter
    atlas.generateMipmaps = false
    atlas.needsUpdate = true
  }
  if (u.holeTrace.value === atlas && u.holeAxes.primary === id) return
  const { right, up, pole } = diskAxes(id)
  u.holeTrace.value = atlas
  u.holeAxes.value.set(...right, ...up, ...pole)
  u.holeAxes.primary = id
}
export const torus = `
 uniform highp sampler2D holeTrace;
 uniform mat3 holeAxes;
 #ifdef STARWAKE_BEAM
 uniform float spectrum;
 #endif
 const float pathPi=3.141592653589793;
 const float shadowUnit=${critical};
 const int radialBands=${bands};
 const int arcSteps=${arcs};
 // Interpolate R32F explicitly. No floating-point filtering extension.
 float rayX(float b){
   float s=clamp(b,0.,9.)-1.;
   return (1.+sign(s)*pow(abs(s),1./3.))*float(radialBands);
 }
 float alongX(float x,int y){
   int i=min(int(x),3*radialBands-1);
   return mix(texelFetch(holeTrace,ivec2(i,y),0).r,texelFetch(holeTrace,ivec2(i+1,y),0).r,x-float(i));
 }
 float pathEnd(float x,float b){
   return b>1.?alongX(max(float(radialBands),x),arcSteps+1)-log(max(1.e-8,b-1.)):0.;
 }
 float gasInverse(float x,float b,float phi){
   float y=clamp(phi/(pathPi*clamp(b,.00001,1.)),0.,1.)*float(arcSteps);
   int i=min(int(y),arcSteps-1);
   return mix(alongX(x,i),alongX(x,i+1),y-float(i));
 }

 // Compressed radiance for a thin, orbiting sheet. The inner edge is
 // 3 Rs. The heat law peaks just outside it. In this colour treatment
 // hot approaching gas whites out before the amber scattering halo.
 vec3 radiance(float e,float heat){
   vec3 low=vec3(.86,.14,.046);
   vec3 high=vec3(1.,.63,.31);
   vec3 source=mix(low,high,smoothstep(.35,1.09,heat));
   source=mix(source,vec3(.74,.87,1.),smoothstep(1.08,1.67,heat));
   return e*source;
 }
 float frequencyRatio(float u,float gArm){
   float omega=u*sqrt(.5*u);
   return sqrt(max(.25,1.-1.5*u))/max(.4,1.-gArm*omega);
 }
 vec4 lightSheet(float u, float gArm, float phi, vec3 v, vec3 p, float t, sampler2D noiseMap,float soft){
   if(u<.044||u>.334)return vec4(0.);
   vec3 position=v*cos(phi)+p*sin(phi);
   float theta=atan(position.y,position.x+1.e-8);
   float z=3.*u;
   float radial=-log(z);
   float blue=frequencyRatio(u,gArm);
   float heat=pow(max(.0,17.65*z*z*z*(1.-sqrt(z))),.25);
   float edge=smoothstep(.045,.079,u)*(1.-smoothstep(.302,.33333,u));
   float spiral=theta*.1591549431;
   float twist=radial*1.877;
   // Sample smooth spiral channels with three distinct pattern speeds.
   // Periodic longitude and an analytic time phase avoid a meridian seam.
   float tide=sin(theta+twist-.24*t)*.35+sin(theta*2.-twist*2.-.41*t)*.18;
   vec2 swirl=textureLod(noiseMap,vec2(spiral-.041*t+.055*radial,.17+.32*radial),5.7).rg;
   float curl=2.9*(swirl.x-swirl.y-.21)+tide;
   float warp=radial+.036*curl;
   float lod=clamp(soft,0.,6.5);
   vec2 small=vec2(spiral-.058*t-.126*twist,.5+.419*sin(3.68*warp-.13*curl));
   vec2 large=vec2(2.*spiral-.039*t+twist*.27,.5+.412*sin(14.*warp-.41*curl));
   vec3 lanes=textureLod(noiseMap,small,lod).rgb;
   vec3 filaments=textureLod(noiseMap,large,min(8.,.74+lod)).rgb;
   float whorl=max(.18,1.16*lanes.r+1.76*lanes.g+1.13*filaments.g-.28);
   float braid=sin(55.*warp+48.*warp*warp-3.*theta+2.73*lanes.r+1.85*curl+.78*t);
   float ridge=sin(191.*warp-4.*theta-1.74*filaments.r+1.97*curl+1.67*t);
   float ripple=1.+(.142*braid+.121*ridge)*(1.-smoothstep(1.8,4.6,lod));
   float hot=pow(max(.0,cos(theta+3.7*radial-.36*t)),8.);
   float tongues=sin(22.*warp+6.*theta+3.2*lanes.g-.8*t);
   float turbulence=whorl*ripple*(.89+.36*hot+.211*curl+.15*tongues);
   float amplitude=heat*heat*heat*pow(blue,2.33);
   float energy=(.124+1.67*turbulence)*amplitude*edge;
   vec3 gas=radiance(energy,heat*blue);
   #ifdef STARWAKE_BEAM
    if(spectrum==1.){
      vec3 cooler=vec3(1.,.105,.04);
      vec3 hotter=vec3(.025,.37,1.23);
      vec3 shifted=mix(cooler,hotter,smoothstep(.965,1.035,blue));
      gas=mix(vec3(.74),shifted,smoothstep(.006,.129,abs(blue-1.)))*edge*(.39+.41*turbulence);
    }
   #endif
   return vec4(gas,edge*clamp(.59+.33*whorl,.34,.97));
 }
 // In the plane of a light ray, crossings of the equator occur exactly
 // pi apart. Only the first and last crossing can reach the luminous
 // radii. All intermediate ones lie inside the inner edge of the disc.
 vec4 sheetCrossings(float b,vec3 v,vec3 p){
   float x=rayX(b),end=pathEnd(x,b);
   // At an exactly edge-on view, transforming through both bases
   // leaves a few float ulps on either side. Match the CPU convention.
   float phase=atan(max(.006,abs(v.z)),-p.z*(v.z< -1.e-6?-1.:1.));
   float last=phase+pathPi*floor(max(0.,end-phase)/pathPi);
   float first=gasInverse(x,b,b>1.?min(phase,end-phase):phase);
   float farU=last>phase+.5?gasInverse(x,b,end-last):0.;
   return vec4(phase,first,last,farU);
 }
 float projectedArm(float b,vec3 v,vec3 p){
   return shadowUnit*b*(p.x*v.y-p.y*v.x);
 }
 vec4 traceSheet(float b,vec3 observer,vec3 image,float tick,sampler2D noiseMap,float footprint){
   vec3 v=normalize(holeAxes*observer);
   vec3 p=holeAxes*image;
   p-=v*dot(v,p);
   if(dot(p,p)<1.e-17||b<.00005)return vec4(0.,0.,0.,1.);
   p=normalize(p);
   vec4 hit=sheetCrossings(b,v,p);
   float arm=projectedArm(b,v,p);
   float edge=abs(1.-b);
   float softness=log2(max(.25,220.*footprint*(1.+.12/max(edge,.001))));
   vec4 first=lightSheet(hit.y,arm,hit.x,v,p,tick,noiseMap,softness);
   vec4 behind=lightSheet(hit.w,arm,hit.z,v,p,tick,noiseMap,softness+1.);
   float visibility=smoothstep(1.-footprint,1.+footprint,b);
   float alpha=1.-visibility*(1.-first.a)*(1.-behind.a);
   vec3 light=first.rgb+behind.rgb*(1.-first.a)*.92;
   // Account for subpixel, higher-order structure at the critical curve.
   float band=max(.003,footprint*.85);
   float curve=exp(-edge/band)*min(1.,.009/band);
   float veil=.079*exp(-edge*3.7)+.21*exp(-edge*46.);
   float az=clamp(1.+arm*.23,.41,1.74);
   light+=radiance(az*(1.31*curve+1.28*veil),.88*az);
   // Thin haze above a disk seen edge-on. The gas itself remains at
   // the calculated crossings. Keep the shadow dark inside the ring.
   float h=abs(p.z*b);
   float side=exp(-3.7*h)*exp(-.16*b)*smoothstep(.55,1.34,b);
   light+=vec3(.23,.067,.012)*side*az;
   #ifdef STARWAKE_BEAM
    if(spectrum==2.){
      light=.056*first.rgb+vec3(.11,.85,1.)*(behind.r+.6*behind.g)*1.18+vec3(.16,.31,.42)*curve;
      alpha=max(alpha,.23);
    }
   #endif
   vec3 glow=1.-exp(-1.42*light);
   return vec4(glow,alpha);
 }
`
export const horizon = `
 uniform float spectral,shadowSize;
 ${torus}
 // The exterior camera magnifies the system's compact primary. Use a
 // tangent projection that preserves the apparent critical circle.
 float orbitImpact(vec3 d){
   float z=dot(d,sun);
   return length(d-sun*z)*sqrt(1.-shadowSize*shadowSize)/(max(.0001,z)*shadowSize);
 }
 vec3 deflect(vec3 d){
   float z=dot(d,sun);
   if(z<.01)return d;
   float b=orbitImpact(d);
   if(b<=1.||b>=9.)return d;
   float bend=(pathEnd(rayX(b),b)-pathPi)*(1.-smoothstep(5.,9.,b));
   return d*cos(bend)+normalize(sun-d*z)*sin(bend);
 }
 vec3 accretion(vec3 d,vec3 background){
   float b=orbitImpact(d);
   float fp=clamp(fwidth(b)*.65,.0006,.14);
   if(dot(sun,d)<.01||b>9.)return background;
   vec4 gas=traceSheet(b,skyBasis*(-sun),skyBasis*d,clock,solarMap,fp);
   vec3 result=background*(1.-gas.a)+gas.rgb*(1.+.18*solarEnergy);
   return mix(result,background,smoothstep(7.,9.,b));
 }
    vec3 pulsar(vec3 d) {
      vec3 east=normalize(cross(sun,vec3(0.,1.,0.)));
      vec3 pole=normalize(cross(east,sun)+.412*east);
      float z=dot(sun,d);
      if(z<.36)return vec3(0.);
      float y=abs(dot(d,pole));
      float x=abs(dot(d,normalize(cross(sun,pole)))-.008*sin(y*4.-clock*.78));
      float flow=.52+.26*cos(24.*y-clock*3.5)+.22*sin(71.*y-clock*5.);
      float thread=exp(-x/(.002+y*.04));
      float veil=exp(-x/(.014+y*.091));
      return (thread*.83+veil*.22)*vec3(.49,.92,1.)*(flow+.52)*exp(-2.89*y);
    }
`
