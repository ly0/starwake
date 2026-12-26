import * as T from 'three'
import { width, resolution, field } from './poolflow.js'

export function currents() {
  const bytes = Uint8Array.from(atob(field), (letter) => letter.charCodeAt(0))
  const tex = new T.DataTexture(bytes, resolution, resolution)
  tex.minFilter = tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

export const samplePool = `
 #ifdef BASIN
 uniform sampler2D pool;
 vec4 basinAt(vec2 d){
   vec4 current=texture(pool,d/${width.toFixed(1)}+.5);
   current.xy=(current.xy*255.-128.)/16.;
   return current;
 }
 #endif
`
export const poolVertex = `
   #ifdef BASIN
     vec2 d=position.xy;
     vec4 f=basinAt(d);
     // The breaking roughness follows the transported air. Tilt the
     // shoulders out of phase; a single pressure centre leaves hoops.
     float bend=sin(.27*d.x+.15*d.y+turn(age,28.));
     float twist=cos(dot(vec2(-.112,.414),d)-turn(age,17.)+1.1*bend);
     float crest=sin(dot(d,vec2(.85,.32))+twist+turn(age,68.))+
       .72*cos(d.y*1.24+f.x*.68+turn(age,121.))+.4*bend;
     float heave=(.246+.107*crest)*f.z+.086*f.w;
     // Reproject to the current lake chart, including its rebase blend.
     // The full wind waves can overtake a separate fixed-height sheet.
     vec3 local=(modelMatrix*vec4(d.x,0.,d.y+extent,1.)).xyz;
     vec3 p=(local-lakeMatrix[3].xyz)*mat3(lakeMatrix);
     vec2 post=p.xz*(worldR/(worldR+p.y))-seaCenter;
     float rise=wavePost(seaPhase,stoneAxes,post,seaCenter);
     if(formerWeight>0.)rise=mix(rise,wavePost(priorSeaPhase,formerAxes,post,seaCenter),formerWeight);
     point=vec3(d.x,.153+rise+heave,d.y+extent);
     detail=vec4(d,crest,f.w);
     alpha=1.-smoothstep(37.,51.,length(d));
   #endif
`

// Two staggered, short characteristic traces limit stretching at the
// vortices. At both reset points the corresponding weight and slope
// vanish. All four moving terms close after 128 seconds.
export const backtrace = `
 #ifdef BASIN
 vec2 carry(vec2 d, vec2 current, float cycle, vec2 flick){
   float delay=cycle*(128./54.);
   vec2 mid=d-.5*delay*current;
   vec2 speed=basinAt(mid).xy+flick*.67;
   return d-delay*speed;
 }
 vec2 ribbons(vec2 p,float sec,vec2 flow){
   vec2 swash=cells(vec3(p*.0083,sec*3.))-.5;
   vec2 tangent=flow/sqrt(.35+dot(flow,flow));
   vec2 bank=vec2(-tangent.y,tangent.x);
   vec2 q=p+swash*3.35+bank*swash.x*2.8;
   vec2 roll=cells(vec3(q*.018,sec*4.))-.5;
   vec2 twist=cells(vec3(q*.079+roll*.163,sec*7.))-.5;
   vec2 surge=q+roll*1.157+twist*.467;
   // Follow the boundaries between buoyant upwellings. A wider
   // rim of broken bubbles collects outside the narrow white cores.
   vec2 rim=cells(vec3(surge*.023+swash.yx*.11,sec*6.))-.5;
   vec2 fine=cells(vec3(surge*.23+rim*.12,sec*19.))-.5;
   vec2 channel=rim+.357*roll+.186*twist+.116*fine;
   vec2 wide=fwidth(channel)*.71;
   vec2 edge=1.-smoothstep(vec2(.0),vec2(.049,.036)+wide,abs(channel-vec2(.015,.05)));
   edge*=vec2(.049,.036)/(vec2(.049,.036)+wide);
   return vec2(.63*edge.x+.57*edge.y,.59*fine.r+.68*fine.g);
 }
 vec4 threads(vec2 p, float sec,vec2 flow){
   vec2 broad=cells(vec3(p*.013,sec*3.))-.5;
   vec2 axis=flow/sqrt(.21+dot(flow,flow));
   vec2 lateral=vec2(-axis.y,axis.x);
   vec2 q=p+.83*broad+1.52*lateral*broad.x;
   vec2 lace=cells(vec3(q*.043+broad.yx*.042,sec*9.))-.5;
   vec2 granule=cells(vec3(q*.15+lace*.093,sec*17.))-.5;
   vec2 beads=cells(vec3((p+.16*granule)*.464+lace*.18,sec*36.))-.5;
   return vec4(.68*broad.x+.53*broad.y+.49*lace.y,
         .6*lace.x+.41*lace.y+.38*granule.y,
         granule.x+.4*beads.y,beads.x);
 }
 #endif
`

export const poolFragment = `
   #ifdef BASIN
     vec2 d=detail.xy;
     float sec=age/128.;
     vec4 f=basinAt(d);
     vec2 whirl=cells(vec3(d*.011,sec*4.))-.5;
     vec2 curl=vec2(whirl.y,-whirl.x);
     float sector=sec*54.+.37*whirl.x+.24*whirl.y;
     float cycle=fract(sector);
     float w=.5-.5*cos(6.28318531*cycle);
     vec2 older=carry(d,f.xy,cycle,curl);
     vec2 newer=carry(d,f.xy,fract(sector+.5),curl);
     vec4 drift=mix(threads(newer,sec,f.xy),threads(older,sec,f.xy),w);
     vec2 froth=mix(ribbons(newer,sec,f.xy),ribbons(older,sec,f.xy),w);
     float roll=drift.x+.47*drift.y;
     float grit=drift.z+.36*drift.w;
     float tiny=1.-smoothstep(.16,.59,max(length(dFdx(d)),length(dFdy(d))));
     // Translucent bubble plumes under narrow, quickly breaking rafts.
     // Bound the texture frequencies in the long view.
     float swell=.81*f.z+.17*f.w;
     float plume=clamp(swell*(1.+.74*roll+.16*drift.z),0.,1.);
     float body=swell+.78*roll+.72*drift.y+.43*grit*tiny;
     float veining=smoothstep(.27,.79,body);
     float edge=1.-smoothstep(.043,.15,abs(body-.458));
     float filament=smoothstep(-.018,.24,drift.y+.75*drift.z+.34*drift.w*tiny);
     float lace=clamp(froth.x*(.85+.69*grit+.55*drift.x)*1.85,0.,1.);
     float raft=.77*veining+.42*edge*filament+.185*drift.z+.69*lace+.31*froth.y;
     float aerated=clamp(raft*(.33+.67*plume)+.36*plume,0.,1.);
     float wash=smoothstep(.047,.718,f.w+.48*f.z);
     alpha*=clamp(.29*plume+.53*wash*aerated+.37*edge*filament*wash+lace*(.65*wash+.09*plume),0.,.963);
     vec3 sheen=vec3(.024,.179,.217)*sky+light*vec3(.084,.256,.205)*sun;
     float fine=.19*drift.z+.25*drift.w*tiny+.18*lace+.18*froth.y;
     vec3 bubbles=foam*(.728+.123*veining+fine+.084*roll+.055*detail.z);
     color=mix(sheen,bubbles,smoothstep(.0,.92,aerated+.58*lace));
   #endif
`
