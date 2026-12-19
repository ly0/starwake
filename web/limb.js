import { surfaceLibrary } from './telescope.js'
import { ringLight } from './ringlight.js'
export { reach, dustBands } from './ringlight.js'

// Dust follows the equator of each giant. The core and its atmosphere
// share the exact tangent cone with the telescope. Rings have their own
// front and rear intersections, including when the eye is inside the
// outer band's radius. All intersections are in planet radii.
export const limb =
  surfaceLibrary +
  `
${ringLight}
uniform float cinema;
vec4 planetLight(float r, vec3 n, vec3 sight, vec3 pole){
  vec4 body=planet(r,n,sight);
  if(cinema<.5){
    if(dust>0.)body.rgb*=shadeFromRings(n,pole);
    return body;
  }
  float illum=dot(n,toSun);
  float airlight=air*smoothstep(-.52,.44,illum);
  float rim=exp(-abs(r-1.)*54.);
  float twilight=pow(clamp(1.+dot(n,sight),0.,1.),3.);
  vec3 pale=mix(ink,vec3(.89,.94,1.),.32);
  body.rgb*=shadeFromRings(n,pole);
  float hot=kind==2.?1.:0.;
  if(r<1.){
    // Thin sunlit air. Ground lighting is shared with the observatory.
    body.rgb+=primaryGain*airlight*(.08*ink+.54*twilight*ink);
    body.rgb+=hot*body.r*vec3(.16,.058,.012)*(.86+.14*sin(1.62*stellarTime));
    float rimLight=primaryGain*smoothstep(-.72,.23,illum)*(.13+.87*twilight);
    if(gas>.5) {
      vec2 uv=lonlat(vec3(dot(n,vec3(pole.y,-pole.x,0.)),dot(n,pole),n.z))/vec2(2.*PI,PI)+vec2(spin,.5);
      vec3 bands=skin(uv);
      body.rgb+=ink*bands*rimLight*.42;
      body.rgb+=ink*rimLight*.129+ink*pow(clamp(1.+dot(n,sight),0.,1.),1.18)*.086;
    }
    if(kind==0.||kind==7.){
      vec2 uv=lonlat(vec3(dot(n,vec3(pole.y,-pole.x,0.)),dot(n,pole),n.z))/vec2(2.*PI,PI)+vec2(spin,.5);
      vec3 land=skin(uv);
      body.rgb+=air*ink*(.44*land*rimLight+.04*rimLight);
    }
  }
  float bloom=airlight*(.067*exp(-abs(r-1.)*14.)+.36*rim+.64*pow(rim,4.));
  float blend=body.a+(1.-body.a)*min(bloom,1.);
  return vec4((body.a*body.rgb+pale*bloom*primaryGain)/max(.0001,blend),blend);
}
void main(){
  vec3 ray=normalize(vec3((xy+sensorShift)*slope,1.));
  float cosine=dot(ray,center);
  vec3 contact=cross(ray,cross(ray,center))/radius;
  float r=length(contact);
  vec3 dir=toWorld*ray;
  vec3 pole=vec3(sin(tilt),cos(tilt),0.);
  vec4 mainDisk=vec4(0.);
  float depth=1.-r*r;
  if(cosine>0.&&r<(kind<0.?6.:1.32)+aa){
    float z=sqrt(max(0.,1.-r*r));
    vec3 n=toWorld*normalize(contact-ray*z);
    mainDisk=kind<0.?star(r,n,contact):planetLight(r,n,dir,pole);
  }
  if(dust>0.)mainDisk=overRings(mainDisk,dir,toWorld*contact,pole,cosine,depth);
  if(mainDisk.a<.0001)discard;
  vec3 color=clamp(mainDisk.rgb*boost,0.,1.);
  if(linearOutput>.5)color=sRGBTransferEOTF(vec4(color,1.)).rgb;
  gl_FragColor=vec4(color,mainDisk.a*density);
}`
