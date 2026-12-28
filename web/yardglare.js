// Work in linear energy. A moving lamp can cover just one input texel.
// Extract before averaging to keep the lamp visible at every phase of a
// two-pixel step. Skip the near cockpit and the distant sky background.
export const brightLamps = `
 varying vec2 at;
 uniform highp sampler2D screen,distanceMap;
 uniform float eyeLog;
 vec3 lamp(ivec2 p){
   vec3 c=texelFetch(screen,p,0).rgb;
   float d=texelFetch(distanceMap,p,0).r*eyeLog;
   float gate=smoothstep(3.,4.54,d)*(1.-smoothstep(13.3,15.4,d));
   float bright=dot(c,vec3(.228,.69,.082));
   float peak=max(c.r,max(c.g,c.b));
   float shoulder=smoothstep(.54,.944,mix(bright,peak,.402));
   return c*c*(gate*shoulder);
 }
 void main(){
   ivec2 limit=textureSize(screen,0)-1;
   ivec2 p=ivec2(gl_FragCoord.xy)*2;
   vec3 sum=lamp(p)+lamp(min(p+ivec2(1,0),limit))
           +lamp(min(p+ivec2(0,1),limit))+lamp(min(p+1,limit));
   gl_FragColor=vec4(sum*.25,1.);
 }
`

// Separable six-tap binomial at half phase. Each hardware lookup
// pairs two neighbours at their weighted centre. This approximates a
// round point spread without leaving distinct displaced lamp images.
export const spreadLamps = `
 varying vec2 at;
 uniform highp sampler2D bank;
 void main(){
   vec3 stride=vec3(1.66666667/vec2(textureSize(bank,0)),0.);
   vec2 centre=gl_FragCoord.xy*(2./vec2(textureSize(bank,0)));
   vec3 a=texture(bank,centre).rgb;
   vec3 b=texture(bank,centre+stride.xz).rgb+texture(bank,centre-stride.xz).rgb
         +texture(bank,centre+stride.zy).rgb+texture(bank,centre-stride.zy).rgb;
   vec3 c=texture(bank,centre+stride.xy).rgb+texture(bank,centre-stride.xy).rgb
         +texture(bank,centre+vec2(stride.x,-stride.y)).rgb
         +texture(bank,centre-vec2(stride.x,-stride.y)).rgb;
   gl_FragColor=vec4((a*400.+b*120.+c*36.)/1024.,1.);
 }
`

export const readLamps = `
 uniform highp sampler2D lamp4,lamp8,lamp16,lamp32;
 uniform vec4 lensWeights;
 vec3 diffusion(vec2 px){
   vec3 narrow=texture(lamp4,px/(4.*vec2(textureSize(lamp4,0)))).rgb;
   vec3 near=texture(lamp8,px/(8.*vec2(textureSize(lamp8,0)))).rgb;
   vec3 far=texture(lamp16,px/(16.*vec2(textureSize(lamp16,0)))).rgb;
   vec3 wide=texture(lamp32,px/(32.*vec2(textureSize(lamp32,0)))).rgb;
   return narrow*lensWeights.x + near*lensWeights.y + far*lensWeights.z + wide*lensWeights.w;
 }
`
