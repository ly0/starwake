// Local horizons in a repeating four-pixel pattern. The broad static
// field handles the hidden streets. Here the real depth buffer supplies
// small contact shadows for ledges, moving freight and open trusses.
// Store log distance next to the result for reconstruction at the original
// depth. No world-space radius is inferred from the window dimensions.
export const yardContact = `
 varying vec2 at;
 uniform highp sampler2D distanceMap;
 uniform mat4 unproject;
 uniform mat4 viewToPort;
 uniform float eyeLog;
 vec3 tapPoint(ivec2 here,vec2 uv,vec3 centre,vec2 scale,ivec2 delta){
   ivec2 coord=clamp(here+delta,ivec2(0),textureSize(distanceMap,0)-1);
   float z=texelFetch(distanceMap,coord,0).r;
   float d=exp2(z*eyeLog)-1.;
   vec2 offset=vec2(coord-here)*scale;
   return vec3(offset*d+uv*(d+centre.z),-d-centre.z);
 }

 vec3 axis(vec3 a,vec3 b){
   // The shorter tangent stays on this sheet at a depth discontinuity.
   return abs(a.z)<abs(b.z)?a:-b;
 }

 void main(){
   ivec2 size=textureSize(distanceMap,0),here=ivec2(at*vec2(size));
   float logZ=texelFetch(distanceMap,here,0).r;
   float depth=exp2(logZ*eyeLog)-1.;
   vec2 pixel=1./vec2(size);
   vec2 halfScreen=vec2(unproject[0][0],unproject[1][1]);
   vec2 scale=2.*pixel*halfScreen;
   vec2 uv=(vec2(here)+.5)*scale-halfScreen;
   vec3 p=vec3(uv,-1.)*depth;
   vec3 local=viewToPort[3].xyz+mat3(viewToPort)*p;
   float r=length(local.xz+vec2(0.,3260.));
   float range=(1.-smoothstep(4220.,6020.,r))*(1.-smoothstep(4720.,5590.,local.y));
   range*=smoothstep(10.,38.,depth)*(1.-smoothstep(4490.,8150.,depth));
   float v=logZ*255.;
   gl_FragColor=vec4(0.,floor(v)/255.,fract(v),1.);
   if(range<=.0)return;
   vec3 ax=axis(tapPoint(here,uv,p,scale,ivec2(1,0)),tapPoint(here,uv,p,scale,ivec2(-1,0)));
   vec3 ay=axis(tapPoint(here,uv,p,scale,ivec2(0,1)),tapPoint(here,uv,p,scale,ivec2(0,-1)));
   vec3 norm=cross(ax,ay);
   vec3 n=norm*inversesqrt(max(dot(norm,norm),1.e-16));
   float pixelSpan=scale.y*depth;
   float radius=clamp(depth*.196,24.,68.);
   float steps=min(87.,radius/pixelSpan);
   // Interleaved azimuths stay stable at rest without a frame index.
   vec2 cell=mod(floor(gl_FragCoord.xy),2.);
   float seed=dot(cell,vec2(.5,.25));
   float phi=1.04719755*(.19+seed);
   vec2 dir=vec2(cos(phi),sin(phi));
   float sum=0.;
   for(int i=0;i<6;i++){
     float horizon=0.;
     for(int j=0;j<4;j++){
       float f=(float(j)+.45+.34*fract(seed*3.+float(i)*.414))*.25;
       ivec2 delta=ivec2(round(dir*(1.76+steps*f*f)));
       vec3 d=tapPoint(here,uv,p,scale,delta);
       float rr=dot(d,d);
       float slope=dot(d,n)*inversesqrt(max(1.e-8,rr));
       float falloff=1.-smoothstep(.0,radius*radius,rr);
       float shadow=max(0.,slope-.059)*falloff;
       horizon=max(horizon,shadow);
     }
     sum+=horizon;
     dir=mat2(.5,.8660254,-.8660254,.5)*dir;
   }
   gl_FragColor.r=min(1.,sum*.214)*range;
 }
`

export const readContact = `
 uniform sampler2D contact;
 float localCavity(vec2 uv,float depth,float slope){
   ivec2 size=textureSize(contact,0);
   vec2 here=uv*vec2(size)-.5;
   ivec2 nearest=ivec2(round(here));
   float sum=0.,total=.00001;
   float tolerance=.00032+slope*2.5;
   for(int i=0;i<9;i++){
     ivec2 cell=nearest+ivec2(i%3-1,i/3-1);
     vec2 dd=vec2(cell)-here;
     vec3 t=texelFetch(contact,clamp(cell,ivec2(0),size-1),0).rgb;
     float dz=(t.g+t.b/255.-depth)/tolerance;
     float weight=max(0.,1.-dot(dd,dd)*.287)/(1.+dz*dz);
     sum+=t.r*weight;
     total+=weight;
   }
   return sum/total;
 }
`
