// The wind direction and layers live in the same metre grid as the
// landing apron. No screen-space noise. Split the silicate faces from the
// flat alluvium, where steep projection would smear the salt polygons.
export const playa = `
vec2 panPoint(vec2 key){
  // Fold the integer key before hashing to retain low-order differences
  // out at the far side of a large flight district.
  vec3 p=fract(vec3(mod(key,2377.).xyx)*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return .18+.64*fract((p.xx+p.yz)*p.zy);
}
// Signed bisector of the two closest nuclei. The clay shrinks along
// their shared edge; a lip of salt turns up on both sides of the gap.
vec3 mudCell(vec2 q,float width){
  if(width>.42)return vec3(0.);
  vec2 key=floor(q),p=fract(q),one=vec2(1.),two=one;
  float nearSq=100.,nextSq=100.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 offset=vec2(x,y);
    vec2 d=offset+panPoint(key+offset)-p;
    float r=dot(d,d);
    if(r<nearSq){
       nextSq=nearSq;
       two=one;
       nearSq=r;
       one=d;
    }else if(r<nextSq){
       nextSq=r;
       two=d;
    }
  }
  vec2 edge=two-one;
  float f=inversesqrt(max(dot(edge,edge),.00001));
  float d=(nextSq-nearSq)*.5*f;
  float edgeSize=.017+width*.64;
  float furrow=1.-smoothstep(.002,edgeSize,d);
  float ridge=exp2(-380.*(d-.027)*(d-.027));
  float strength=(1.-smoothstep(.11,.42,width))*.019/edgeSize;
  return vec3((.17*ridge-.63*furrow),edge*f*(.47*ridge-.82*furrow))*strength;
}
struct SaltFlat {
  vec3 tint;
  vec3 tilt;
  float rough;
  float mesa;
  float alluvium;
};
// Sloping beds crop out in steps. Keep their height in the sphere's
// altitude coordinate so the layers meet on opposite walls of a wash.
SaltFlat panSurface(vec3 p,vec3 n,float grade,float height,float tear,float scatter,
                    vec3 dirt,float w,float broad,float veins,float silt,float jag){
  vec2 st=p.xz;
  float len=length(vViewPosition);
  float wind=dot(st,vec2(.731,.682));
  float drift=dot(st,vec2(-.682,.731));
  // Each channel of the noise map is an independent set of sediment
  // samples along elevation. Slow changes along strike break up the
  // beds where a gully has covered the lower slope in red debris.
  float fold=height+dot(st,vec2(.0261,-.0134))+8.12*bed.w+3.64*bed.z+(broad-.5)*2.06;
  float cut=dot(st,vec2(.00083,-.00121));
  float worn=dot(st,vec2(-.00433,.0037))+3.*bed.y;
  vec3 broadBed=texture2D(grain,vec2(fold*.0091,45.+cut)/256.).rgb;
  vec3 lensBed=texture2D(grain,vec2(fold*.0416+broadBed.b,worn*.45+11.)/256.).rgb;
  vec3 thinBed=texture2D(grain,vec2(fold*.224+.65*lensBed.r+.11*scatter,worn+173.)/256.).rgb;
  float bend=broadBed.r*2.-1.;
  float lens=lensBed.r*2.-1.;
  float shale=(thinBed.r*2.-1.)*(.68+.41*broadBed.b);
  float tape=reliefWave(fold*2.12+4.31*dirt.b+2.75*lens+1.37*shale);
  float strata=.43*bend+.28*lens+.13*shale+.055*tape;
  float mesa=smoothstep(.019,.249,grade+.09*(dirt.b-.47)+.053*bed.w+.048*tear);
  float scree=smoothstep(.007,.092,grade+.063*bed.z+.119*(w-.56)+.076*(dirt.b-.45));
  float amber=smoothstep(.28,.73,.436*broad+.26*dirt.b+.26*w+.13*bed.z+.075*bend);
  float oxide=smoothstep(-.51,.52,strata+.127*bed.w+.38*(scatter-.52)+.32*(w-.47));
  float bleached=.36*broadBed.b+.33*lensBed.g+.157*thinBed.g+.131*scatter+.14*jag;
  float cap=smoothstep(.24,.85,n.y)*smoothstep(125.,498.,height-51.*bed.w);
  float marl=smoothstep(.578,.714,bleached+.31*cap+.089*(dirt.r-.5));
  vec3 red=mix(vec3(.396,.209,.177),vec3(.731,.391,.263),oxide);
  vec3 shelf=mix(red,vec3(.813,.721,.631),marl*.91);
  float cutFace=smoothstep(.048,.61,grade);
  float runoff=texture2D(rockMap,vec2(dot(st,vec2(.0087,.0091)),fold*.0014)).b;
  float stain=1.-.38*cutFace*smoothstep(.47,.836,.79*runoff+.199*bed.z+.124*dirt.r+.181*tear);
  shelf*=stain*clamp(.881+.25*w+.087*shale+.047*tape-.39*tear+.19*jag+.116*strata,.52,1.19);
  float scarp=smoothstep(.22,.86,n.y);
  shelf=mix(shelf,vec3(.294,.173,.153)*(.82+.46*dirt.r),.42*(1.-scarp)*tear);
  vec2 action=vec2(wind*.054,drift*.017)+bed.zw*.71+vec2(broad,veins)*1.27;
  float hill=(ridge(action)-.5)*1.63;
  float leeward=smoothstep(-.37,.29,dot(n.xz,vec2(.731,.682))+.104*hill);
  vec3 sand=mix(vec3(.615,.385,.292),vec3(.876,.68,.476),amber)*(.896+.12*leeward+.061*hill);
  float floorDust=smoothstep(.18,.82,.416*broad+.31*dirt.b+.26*veins-.11*bed.y+.17*hill);
  float chips=(1.-mesa)*smoothstep(.26,.673,.71*scree+.28*silt+.34*floorDust+.127*jag-.15);
  // Recessed basins bleach from the centre. A drying edge breaks into
  // smaller cells at the transition to the red sand.
  float alkali=1.-smoothstep(-5.,24.,height+13.4*bed.y+18.63*(w-.46)+6.*(broad-.5));
  float salt=alkali*(1.-smoothstep(.0007,.053,grade+bed.w*.012+.009*(dirt.b-.5)));
  vec3 gravel=mix(vec3(.445,.266,.195),vec3(.685,.571,.413),w*.51+scatter*.49);
  vec3 dust=mix(sand,gravel,chips*.78);
  vec3 shell=mix(vec3(.694,.548,.429),vec3(.969,.914,.824),smoothstep(.36,.826,.51*alkali+.4*veins+.126*bed.w+.095*scatter));
  dust=mix(dust,shell,salt);
  vec2 crown=st*.899+vec2(.47*dirt.b+.17*w,.294*veins+.103*dirt.r);
  float width=max(length(dFdx(crown)),length(dFdy(crown)));
  float skin=(1.-mesa)*smoothstep(.13,.87,salt+.72*(1.-floorDust)*(1.-chips));
  vec3 seam=skin>.002?mudCell(crown,width)*skin:vec3(0.);
  float line=wind*9.44+5.13*reliefWave(drift*.71+veins*2.8)+7.89*veins+2.4*w+bed.w*7.;
  float bedform=reliefWave(line)+.31*reliefWave(line*2.+.93);
  float wave=reliefWave(line*.79+wind*23.83+1.63*reliefWave(drift*.24)+1.62*dirt.r);
  float fine=reliefWave(line*3.77+wind*17.86+2.63*broad);
  float face=(1.-salt)*(1.-mesa)*(1.-chips*.87)*(.27+.73*floorDust)*(1.-smoothstep(65.,198.,len));
  float rib=(.152*bedform+.084*wave+.079*fine)*face;
  dust*=1.+seam.x+rib*.372;
  vec2 slope=seam.yz+vec2(.731,.682)*rib;
  vec3 tilt=vec3(slope.x,(.165*shale+.074*tape)*mesa,slope.y);
  float rough=clamp(.932-.26*salt-.079*mesa-.064*chips+seam.x*.15,.55,.98);
  return SaltFlat(mix(dust,shelf,mesa),tilt,rough,mesa,chips);
}
#ifdef BEDROCK
// Project each pebble patch from three nearby, independently shifted
// samples of the dry gravel bed. Barycentric weights reach zero with
// zero slope at either side of the common edge, even in a long bank.
void gravelFan(inout Mineral material,vec3 p,vec3 dx,vec3 dy,float amount) {
  if(amount<.001)return;
  vec2 triangular=vec2(p.x-.57735027*p.z,1.15470054*p.z)*1.742;
  vec2 cell=floor(triangular),uv=fract(triangular);
  float a=1.-uv.x-uv.y;
  vec3 weights=a>0.?vec3(a,uv):vec3(-a,1.-uv.y,1.-uv.x);
  weights*=weights;
  weights/=dot(weights,vec3(1.));
  vec3 tint=vec3(.396,.314,.220);
  float strength=amount*min(1.42,inversesqrt(dot(weights,weights)));
  for(int i=0;i<3;i++){
    vec2 key=cell+(i==0?vec2(a>0.?0.:1.):(i==1?vec2(1.,0.):vec2(0.,1.)));
    vec2 delta=panPoint(key);
    vec2 rot=normalize(delta-.499913);
    mat2 m=mat2(rot.x,rot.y,-rot.y,rot.x);
    vec3 sampleAt=vec3(m*(p.xz-vec2(key.x+.5*key.y,.8660254*key.y)/1.742)+delta,2.);
    vec4 stone=textureGrad(alpineTiles,sampleAt,m*dx.xz,m*dy.xz);
    vec2 slope=textureGrad(alpineSlope,sampleAt,m*dx.xz,m*dy.xz).rg-vec2(.50196);
    vec3 rgb=stone.rgb/tint;
    float grey=dot(rgb,vec3(.26,.605,.135));
    material.color+=strength*weights[i]*(mix(vec3(grey),rgb,.38)-1.);
    material.tilt.xz-=strength*weights[i]*(transpose(m)*slope)*2.;
    material.rough+=amount*weights[i]*(stone.a-.88);
  }
}
Mineral saltBed(vec3 p,vec3 weights,SaltFlat flatland,float len){
  float mesa=flatland.mesa;
  float gravel=flatland.alluvium;
  float close=1.-smoothstep(46.,259.,len);
  float wide=1.-smoothstep(266.,1587.,len);
  vec3 seam=vec3(bed.y*.137,bed.w*.056,bed.z*.18);
  vec3 plate=p*vec3(.0067,.0195,.0067)+seam;
  plate.y+=dot(p.xz,vec2(.001,-.0005));
  vec3 face=p*vec3(.0435,.0563,.0435)+seam*.31;
  vec3 grain=p*.486;
  // The ground scans carry directional structure. Rotate the sample
  // frames and their slopes together, then combine them at dissimilar scales.
  const mat2 rotatePan=mat2(.866,.5,-.5,.866);
  vec3 gravelUV=p*.159;
  vec3 pan=p*.0621+seam*.38;
  pan.xz=rotatePan*pan.xz;
  vec3 clay=p*.407;
  float bias=mix(1.63,1.0,alpineFine);
  vec3 ax=dFdx(plate)*bias,ay=dFdy(plate)*bias;
  vec3 bx=dFdx(face)*bias,by=dFdy(face)*bias;
  vec3 cx=dFdx(grain)*bias,cy=dFdy(grain)*bias;
  vec3 ex=dFdx(gravelUV)*bias,ey=dFdy(gravelUV)*bias;
  vec3 fx=dFdx(pan)*bias,fy=dFdy(pan)*bias;
  vec3 gx=dFdx(clay)*bias,gy=dFdy(clay)*bias;
  Mineral sampleRock=Mineral(vec3(1.),vec3(0.),.88);
  vec3 axis=vec3(0.,1.,0.);
  vec3 fractured=vec3(.596,.569,.533);
  vec3 mud=vec3(.361,.267,.188);
  addRock(sampleRock,plate,ax,ay,weights,0.,mesa*1.48,fractured);
  addRock(sampleRock,face,bx,by,weights,0.,mesa*wide*1.04,fractured);
  addRock(sampleRock,grain,cx,cy,weights,1.,mesa*close*1.12,vec3(.631,.588,.529));
  float shingle=(.149*(1.-mesa)+gravel*.69)*(1.-smoothstep(42.,211.,len));
  gravelFan(sampleRock,gravelUV,ex,ey,shingle);
  vec2 baseTilt=sampleRock.tilt.xz;
  addRock(sampleRock,pan,fx,fy,axis,3.,(1.-mesa)*.47,mud);
  sampleRock.tilt.xz=baseTilt+transpose(rotatePan)*(sampleRock.tilt.xz-baseTilt);
  addRock(sampleRock,clay,gx,gy,axis,3.,(1.-mesa)*close*.89,mud);
  sampleRock.color=clamp(sampleRock.color,vec3(.24),vec3(2.46));
  sampleRock.rough=clamp(flatland.rough+.49*(sampleRock.rough-.88),.43,.988);
  return sampleRock;
}
#endif
`
