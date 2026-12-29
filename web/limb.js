import { surfaceLibrary } from './telescope.js'
import { ringLight } from './ringlight.js'
import { upperAir } from './twilight.js'
import { marineAir } from './marineair.js'
export { reach, dustBands } from './ringlight.js'

// Dust follows the equator of each giant. The core and its atmosphere
// share the exact tangent cone with the telescope. Rings have their own
// front and rear intersections, including when the eye is inside the
// outer band's radius. All intersections are in planet radii.
export const limb =
  surfaceLibrary +
  `
${ringLight}
${marineAir}
${upperAir}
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
  float sea=(kind==0.||kind==7.)?1.-smoothstep(.003,.013,aa):0.;
  float km=0.;
  if(sea>0.)km=rockRadius*max(length(dFdx(n)),length(dFdy(n)));
  float hot=kind==2.?1.:0.;
  if(r<1.){
    // Thin sunlit air. Ground lighting is shared with the observatory.
    body.rgb+=(1.-sea*.81)*primaryGain*airlight*(.08*ink+.54*twilight*ink);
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
      body.rgb+=(1.-sea)*air*ink*(.44*land*rimLight+.04*rimLight);
      if(sea>0.)body.rgb=mix(body.rgb,tradeWinds(body.rgb,land,n,sight,pole,km,illum),sea);
    }
  }
  float bloom=(1.-sea*.76)*airlight*(.067*exp(-abs(r-1.)*14.)+.36*rim+.64*pow(rim,4.));
  float blend=body.a+(1.-body.a)*min(bloom,1.);
  vec3 color=(body.a*body.rgb+pale*bloom*primaryGain)/max(.0001,blend);
  if(sea>0.){
    vec3 edge=vec3(.28,.54,.98)*airlight*primaryGain;
    color=mix(color,oceanExposure(color)+edge*.12*rim,sea);
  }
  vec4 apparent=vec4(color,blend);
  float amount=(cinema<1.5||gas>.5||air<.17)?0.:1.-smoothstep(.0022,.008,aa);
  if(amount>0.)apparent=mix(apparent,skyward(vec4(min(body.rgb,vec3(1.)),body.a),r,n,sight),amount);
  return apparent;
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
  if (kind<0. && cinema>1.5 && lightClass!=5.) {
    float mask=1.-smoothstep(1.-aa,1.+aa,r);
    float halo=exp(-max(0.,r-1.)*1.82);
    float power=1.+smoothstep(.001,.009,stellarAngle)*18.;
    color*=mix(1.,power,.72*mask+.28*halo);
    color+=vec3(1.,.79,.63)*mask*(power-1.)*.46;
  }
  gl_FragColor=vec4(color,mainDisk.a*density);
}`
