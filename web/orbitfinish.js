// Aerospace skins are measured on each flat or turned section of the hull.
// Coordinates are independent of the floating origin, camera and instance.
import { reliefPrint } from './surfacestock.js'

export const vacuumSkin =
  reliefPrint +
  `
uniform sampler2D swShield,swBelly;
uniform vec3 swSheets;
struct Shield {
  vec3 finish;
  float height;
  float rough;
  float foil;
  float well;
};
float flightSalt(vec2 cell){
  vec3 a=fract(cell.xyx*vec3(.1017,.1163,.0913));
  a+=dot(a,a.zyx+28.861);
  return fract((a.x+a.y)*a.z);
}
// Convert the view derivatives to metres, including in the reduced
// frame of the free-look camera and on the 1:16384 moving bogies.
vec3 hullGradient(vec3 n,vec3 position,vec3 local,float height){
  vec3 x=dFdx(position),y=dFdy(position);
  vec3 u=dFdx(local),v=dFdy(local);
  float scale=sqrt((dot(u,u)+dot(v,v))/max(1.e-23,dot(x,x)+dot(y,y)));
  return sheetGradient(n,x*scale,y*scale,height);
}

Shield thermalPanels(vec2 metres,float serial,float ceramic,float pitch){
  Shield cover=Shield(vec3(1.),0.,0.,0.,0.);
  if(swSheets.x+swSheets.y<.5)return cover;
  vec2 origin=vec2(3.93,7.23)*serial;
  vec2 span=vec2(1.323,.972)*pitch;
  vec2 panel=metres/span+origin;
  vec2 slopeX=dFdx(panel),slopeY=dFdy(panel);
  vec2 dd=max(abs(slopeX)+abs(slopeY),vec2(.00001));
  float pixel=max(dd.x,dd.y);
  float mid=1.-smoothstep(.059,.358,pixel);
  float fine=1.-smoothstep(.007,.054,pixel);
  vec2 cell=floor(panel);
  vec2 f=fract(panel);
  // Mirror, crop and reposition the equipment under each removable cover.
  // Use the undisturbed footprint to keep the mip level steady across a cut.
  vec2 key=cell+floor(serial*197.);
  float a=flightSalt(key),b=flightSalt(key.yx+37.4);
  float segment=flightSalt(floor(key*.38));
  vec2 size=vec2(.73+.24*b,.772+.226*a);
  if(a<.47)size.x*=-1.;
  vec2 bias=vec2(a,b)*.23;
  vec2 uv=(f-.5)*size+.387+bias;
  vec3 shell=mix(vec3(.581),textureGrad(swShield,uv,slopeX*size,slopeY*size).rgb,swSheets.x);
  vec2 service=vec2(.56+a*.23,.492+b*.34);
  vec2 lane=vec2(.094,.092)+service*f+vec2(.114*b,.06*a);
  vec3 rack=mix(vec3(.231),textureGrad(swBelly,lane,slopeX*service,slopeY*service).rgb,swSheets.y);
  float micro=0.;
  if(fine>0.&&swSheets.y>.5){
    vec3 rib=textureGrad(swBelly,panel.yx*4.727,slopeX.yx*4.727,slopeY.yx*4.727).rgb;
    micro=(sheetLight(rib)-.231)*fine;
  }
  float light=sheetLight(shell);
  float well=sheetLight(rack);
  float gap=1.-smoothstep(.117,.444,light);
  float connector=smoothstep(.282,.639,well);
  float plate=clamp(.157+.629*ceramic+.613*(segment-.5)+.331*(b-.5),.02,.974);
  float zone=max(.014,plate-gap*.12);
  vec2 seam=min(f,1.-f);
  vec2 split=1.-smoothstep(.0031-dd*.45,.0046+dd*.53,seam);
  float joint=max(split.x,split.y)*mid;
  float cold=gap*plate;
  float foil=smoothstep(.075,.237,(shell.r-shell.b)*plate+(rack.r-rack.b)*(1.-plate));
  float level=clamp((light-.581)*zone+(well-.231)*(1.-zone),-.38,.34);
  vec3 tint=mix(vec3(.855,.926,1.06),vec3(1.073,1.049,.978),zone);
  tint=mix(tint,vec3(1.62,.984,.442),foil*.936);
  float scale=.746+.376*segment+.183*a;
  float envelope=mix(1.,scale,mid);
  float mineral=level*2.764+.707*micro;
  float depth=(1.-.67*cold*mid)*(1.-.693*joint);
  cover.finish=tint*max(.113,1.+mineral)*envelope*depth;
  cover.finish+=vec3(.76,.866,.956)*connector*(1.-zone)*mid*.68;
  cover.height=pitch*mid*(.00236*level-.00217*joint-.00148*cold+.00059*micro);
  cover.rough=clamp(.061-.294*level-.249*connector-.18*foil+.113*gap-.08*a,-.29,.147);
  cover.foil=clamp(foil+.843*connector,0.,1.)*mid;
  cover.well=mid*clamp(.113+.92*cold-.48*connector+.36*joint,0.,1.);
  return cover;
}

// Four-and-a-half metre pressure decks. Some galleries are lit along
// their whole run; the adjoining pressure doors and rooms stay dark.
vec3 habitatBand(vec2 along,float number,float occupied,out float visor){
  vec2 room=along/vec2(7.82,4.57)+vec2(92.,43.)*number;
  vec2 footprint=max(fwidth(room),vec2(.0001));
  vec2 zone=floor(room);
  vec2 d=abs(fract(room)-.5);
  vec2 opening=1.-smoothstep(vec2(.365,.152)-.51*footprint,vec2(.365,.152)+.51*footprint,d);
  float area=opening.x*opening.y*(1.-smoothstep(.38,1.1,max(footprint.x,footprint.y)));
  float suite=flightSalt(floor(zone/vec2(13.,1.)));
  float use=flightSalt(floor(zone/vec2(3.,1.)));
  visor=occupied*area*smoothstep(.38,.57,suite);
  float cabin=visor*step(.223,use)*(.514+.646*flightSalt(zone+55.));
  return mix(vec3(1.66,.711,.219),vec3(.679,1.21,1.59),step(.635,suite))*cabin;
}

// Inspect the covers along the sweep, including the turned sections of
// the race. Each light has a dark housing, a rim and recessed emitters.
// Subpixel grids fade to their average transmittance at a distance.
float lampFace(vec4 face){
  vec2 size=max(vec2(1.),2.*face.zw);
  vec2 halfPanel=face.xy/size;
  vec2 wing=max(fwidth(halfPanel),vec2(1.e-5));
  vec2 trim=1.-smoothstep(vec2(.425)-wing*.5,vec2(.456)+wing*.5,abs(halfPanel));
  vec2 lights=halfPanel*clamp(floor(size/8.75+.5),vec2(1.),vec2(52.));
  vec2 aa=max(fwidth(lights),vec2(1.e-5));
  vec2 bars=abs(fract(lights+.5)-.5);
  vec2 lens=1.-smoothstep(vec2(.303)-.46*aa,vec2(.391)+.46*aa,bars);
  vec2 wire=mix(lens,vec2(.665),smoothstep(vec2(.29),vec2(.835),aa));
  float focus=.86+.17*(1.-dot(halfPanel,halfPanel)*2.);
  float solid=trim.x*trim.y;
  float glow=solid*(.091+.91*wire.x*wire.y)*focus;
  return mix(glow,.38,smoothstep(.18,.91,max(wing.x,wing.y)));
}

vec2 insideTray(vec2 skin,vec3 view,float depth){
  vec3 x=dFdx(-view),y=dFdy(-view);
  vec2 u=dFdx(skin),v=dFdy(skin);
  vec3 s=x*v.y-y*u.y, t=y*u.x-x*v.x;
  vec2 ray=vec2(dot(s,view),dot(t,view));
  ray*=inversesqrt(max(vec2(dot(s,s),dot(t,t)),vec2(1.e-28)));
  ray*=sign(u.x*v.y-u.y*v.x)/max(length(view),1.e-12);
  float theta=sqrt(max(.147,1.-dot(ray,ray)));
  return -ray*(depth/theta);
}

// Side wells, conduit runs and transverse splices have their own scale.
// Recess the equipment behind the leading edge, so a pipe passes behind
// the frame in the eye that is tracking the wall.
void raceTrays(inout Shield cover,vec4 face,float serial,vec3 view,out float strip){
  vec4 beam=face.w>face.z?face.yxwz:face;
  float extent=beam.w;
  vec2 uv=beam.xy;
  float halfStep=beam.z/max(1.,floor(beam.z/229.+.5));
  vec2 delta=max(fwidth(uv),vec2(.0001));
  float pixel=max(delta.y,.41*delta.x);
  float activeBand=smoothstep(22.,76.,extent)*(1.-smoothstep(.082,.31,pixel/extent));
  float along=uv.x/(2.*halfStep);
  float code=flightSalt(vec2(floor(along),floor(91.*serial)));
  float cuts=abs(fract(along)-.5)*halfStep*2.;
  float crossBeam=1.-smoothstep(.013*halfStep-delta.x*.5,.036*halfStep+delta.x*.5,halfStep-cuts);
  float lip=1.-smoothstep(.034*halfStep-delta.x*.5,.055*halfStep+delta.x*.5,halfStep-cuts);
  float side=serial<.5?-1.:1.;
  float rail=abs(uv.y)/extent;
  float inner=abs(uv.y*side/extent-.351);
  float soft=delta.y/extent*.5;
  float trench=(1.-smoothstep(.147-soft,.178+soft,inner))*(1.-lip);
  float flange=smoothstep(.726-soft,.767+soft,rail)*(1.-smoothstep(.812-soft,.841+soft,rail));
  float outside=1.-smoothstep(.182-soft,.223+soft,inner);
  float inset=outside*(1.-lip);
  float work=flightSalt(vec2(9.4,95.*serial));
  float dark=activeBand*smoothstep(.16,.48,work)*swSheets.y;
  float depth=min(14.,extent*.109);
  vec2 pos=uv+insideTray(uv,view,depth);
  vec2 pitch=vec2(clamp(extent*1.75,88.,268.),clamp(extent*1.52,95.,255.));
  vec2 dx=dFdx(uv)/pitch,dy=dFdy(uv)/pitch;
  float alongPipe=smoothstep(.846-soft,.89+soft,rail)*(1.-smoothstep(.933-soft,.954+soft,rail));
  float seal=smoothstep(.951-soft,.984+soft,rail);
  float lipEdge=max(0.,inset-trench);
  vec3 racks=vec3(.206);
  if(dark*trench>.001)racks=textureGrad(swBelly,pos/pitch+vec2(serial,.131),dx,dy).rgb;
  vec3 machined=.035+racks*racks*5.379;
  float leak=sheetLight(racks);
  float grooves=trench*dark;
  float join=clamp(flange+lip+seal,0.,1.);
  float rim=.55*crossBeam+.43*flange+.136*alongPipe;
  vec3 edge=mix(vec3(.271,.296,.323),vec3(.691,.776,.83),rim);
  cover.finish=mix(cover.finish,edge*(.872+.391*code),join*activeBand*.936);
  cover.finish*=1.-.6*dark*lipEdge;
  cover.finish*=1.-.412*activeBand*alongPipe;
  cover.finish=mix(cover.finish,machined,grooves);
  cover.height+=depth*(activeBand*(rim*.38+.33*flange)-.291*grooves+.11*grooves*leak);
  cover.rough+=.069*activeBand;
  cover.well=max(cover.well,.672*grooves);
  cover.foil=clamp(cover.foil*(1.-grooves)+smoothstep(.263,.47,leak)*grooves+.027*activeBand*flange,0.,1.);
  float mark=abs(uv.y*side/extent-.535);
  float led=(1.-smoothstep(.005,.018+soft,mark))*step(.627,code);
  strip=led*dark*smoothstep(.66,.887,cuts/halfStep)*(1.-lip)*min(1.,.012/max(.001,soft));
}
`
