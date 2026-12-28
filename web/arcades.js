// Distances here are in the tangent plane of a single station face, in
// metres. The plate and the room behind it must stay put when the camera
// changes its field of view or switches to the scaled map.
export const arcadeTools = `
float stepAA(float edge,float px,float x){
  return smoothstep(edge-.52*px,edge+.52*px,x);
}
float score(float d,float w,float px){
  return (1.-stepAA(w,px,abs(d)))*min(1.,2.*w/px);
}
vec2 faceAxis(vec2 p,vec2 up){
  return vec2(dot(p,vec2(up.y,-up.x)),dot(p,up));
}
vec3 tangentRay(vec3 x,vec3 y,vec2 s,vec2 t,vec3 ray){
  vec3 u=x*t.y-y*s.y,v=y*s.x-x*t.x;
  vec2 proj=vec2(dot(u,ray),dot(v,ray));
  proj*=sign(s.x*t.y-s.y*t.x)*inversesqrt(max(vec2(dot(u,u),dot(v,v)),vec2(1.e-28)));
  return vec3(proj,sqrt(max(.004,1.-dot(proj,proj))));
}
// Signed distance to the lip. The roof and the two cut corners are
// continuous across the width of the opening.
float marginAt(vec2 local,vec2 halfSize,float cut){
  vec2 d=halfSize-abs(local);
  return min(min(d.x,d.y),.7071*(d.x+d.y-cut));
}
// First positive intersection of a ray with the four walls and the
// corner planes. A parallel ray may continue to the back of the room.
float reveal(vec2 local,vec2 halfSize,float cut,vec2 slope){
  vec2 d=(halfSize-sign(slope)*local)/max(abs(slope),vec2(.00001));
  vec2 diag=vec2(local.x+local.y,local.x-local.y);
  vec2 r=vec2(slope.x+slope.y,slope.x-slope.y);
  vec2 e=(halfSize.x+halfSize.y-cut-sign(r)*diag)/max(abs(r),vec2(.00001));
  return max(0.,min(min(d.x,d.y),min(e.x,e.y)));
}

struct Bay {
  vec3 metal;
  vec3 lamps;
  float height;
  float occlusion;
  float polish;
  float glass;
  float depth;
};
Bay visitBay(vec2 pos,vec2 span,vec2 fp,vec3 view,vec3 sun,float front,
             vec2 dx,vec2 dy,float serial,float occupied,vec3 paint,
             float shell,float casting,float grain,float micro){
  float px=max(.025,max(fp.x,fp.y));
  float visibleBand=1.-smoothstep(24.,82.,px);
  float closeUp=1.-smoothstep(1.6,8.4,px);
  vec2 course=mix(vec2(670.,347.),vec2(703.,196.),occupied);
  vec2 count=max(vec2(1.),floor(span/course+.51));
  vec2 pitch=span/count;
  vec2 unit=(pos+.5*span)/pitch;
  vec2 index=clamp(floor(unit),vec2(0.),count-1.);
  vec2 local=(unit-index-.5)*pitch;
  vec2 origin=index+floor(serial*209.)+vec2(0.,7.);
  float k=flightSalt(origin),row=flightSalt(vec2(origin.y,serial));
  float groupNo=flightSalt(floor(origin/vec2(4.,2.)));
  float stone=flightSalt(origin.yx+11.43);
  float rib=min(pitch.x,pitch.y);
  float scale=min(1.,rib/185.);
  vec2 extent=.5*pitch;
  vec2 border=extent-abs(local);
  float edge=min(border.x,border.y);
  float face=min((.5*span.x-abs(pos.x)),(.5*span.y-abs(pos.y)));
  float weight=smoothstep(16.,75.,rib);
  float cap=smoothstep(.09,.37,sheetLight(paint));
  float oxide=smoothstep(.035,.194,paint.r-paint.b);
  float welded=step(.67,k)*step(.61,groupNo);
  float white=step(.78,stone)*step(.51,row);
  float size=max(.35,scale);
  float slit=score(edge,1.31*size,px)*weight;
  float seam=score(edge,4.3*size,px)*weight;
  float lip=score(edge-5.6*size,.79*size,px)*weight;
  float bevel=score(face-1.4,1.34,px);
  // A single cladding cassette spans many smaller replacement panels.
  // Broad areas of enamel stay quiet, with exposed metal at the joins.
  float luma=sheetLight(paint);
  vec3 base=mix(paint,vec3(luma)*vec3(.78,.926,1.11),.345);
  base=mix(base,vec3(.054,.09,.148),.088+.43*oxide);
  base*=mix(vec3(1.),vec3(.965,.95,1.019),cap);
  vec3 zinc=mix(vec3(.275,.303,.358),vec3(.52,.508,.441),cap);
  base=mix(base,zinc,.653*white*weight);
  base*=.571+.421*groupNo+.476*k;
  base*=1.-.186*welded;
  float cut=clamp(.067*min(rib,219.),1.,19.);
  float joint=marginAt(local,extent-3.6*size,cut);
  float trim=score(joint-1.4,.54,px)*weight;
  float recess=clamp(1.-stepAA(1.,px,joint),0.,1.)*weight*visibleBand;
  float rowPlate=step(.815,groupNo)*step(.39,k)*weight;
  float label=stepAA(8.,fp.y,border.y)*(1.-stepAA(17.4,fp.y,border.y))*step(.0,local.y);
  float stencil=rowPlate*label*stepAA(13.,fp.x,border.x);
  float mark=score(border.x-14.4,1.8,fp.x)*step(.0,local.x)*step(.75,row);
  mark*=stepAA(21.,fp.y,border.y)*(1.-stepAA(85.,fp.y,border.y));
  vec3 red=mix(vec3(.402,.081,.031),vec3(.493,.27,.058),step(.56,k));
  base=mix(base,red,clamp(stencil+mark,0.,1.)*.86*visibleBand);
  float pitting=clamp(.958+grain*1.23+micro*.735,.276,1.29);
  float varnish=clamp(.368+.456*shell+.424*casting,.265,1.205);
  base*=pitting*varnish;
  base*=1.-.52*recess;
  base*=max(.078,1.-.53*slit-.279*seam);
  base+=vec3(.087,.095,.108)*(trim+.37*lip+1.12*bevel);
  float height=scale*(-3.6*recess-1.84*seam+.32*trim)+grain*.159+micro*.042;
  float finish=clamp(.035-.087*stone+.032*welded-.141*bevel-.094*trim-.16*micro,-.21,.13);
  Bay b=Bay(base,vec3(0.),height,1.-.36*seam,finish,0.,0.);
  // The long side of each load panel carries a return manifold. The
  // shield edge, the service pipe and the cable tray have three separate
  // offsets along the eye ray. Never slide paint over a fixed seam.
  float major=step(.52,row);
  float lineSpan=min(52.,rib*(.058+.13*stone));
  float arm=step(.14,k)*weight*visibleBand;
  float lidDistance=border.y-8.;
  float lid=step(.0,local.y)*stepAA(6.,fp.y,lidDistance);
  float leader=pitch.x*(.092+.27*row);
  float tail=pitch.x*(.041+.26*k);
  float y=lidDistance-lineSpan*.46-5.;
  float halfWidth=.47*lineSpan;
  vec2 mouth=vec2(local.x-.5*(leader-tail),y);
  vec2 slot=vec2(max(1.,.5*(pitch.x-leader-tail)),halfWidth);
  float gap=marginAt(mouth,slot,min(6.,halfWidth*.69));
  float chase=stepAA(0.,px,gap)*arm*lid;
  float gapLip=score(gap+2.1,1.21,px)*arm*lid;
  b.depth=chase;
  b.height+=.517*gapLip-2.716*chase;
  b.metal=mix(b.metal,zinc*1.24,gapLip);
  if(chase>.001){
    float depth=min(12.,lineSpan*.41);
    vec2 ray=-view.xy/view.z;
    float hit=reveal(mouth,slot,min(6.,halfWidth*.69),ray);
    vec2 back=pos+min(depth,hit)*ray;
    vec2 pitchPipe=vec2(119.,91.);
    vec3 kit=textureGrad(swBelly,back/pitchPipe+vec2(row,k),dx/pitchPipe,dy/pitchPipe).rgb;
    float rod=abs(y+depth*.37*ray.y);
    float cap=abs(fract((local.x+ray.x*depth*.3)/21.)-.5)*21.;
    float cable=score(rod-lineSpan*.183,1.15,fp.y);
    float clampRail=score(cap,2.2,fp.x);
    vec3 pipes=.008+kit*kit*1.18;
    vec3 feed=mix(vec3(.418,.193,.047),vec3(.511,.477,.404),step(.31,stone));
    pipes=mix(pipes,feed,cable*(.31+.51*step(.0,y)));
    pipes=mix(pipes,zinc*.49,clampRail);
    pipes*=.23+.77*stepAA(depth,px,hit);
    b.metal=mix(b.metal,pipes,chase);
    b.occlusion*=1.-.42*chase;
    float glow=score(rod-.79,.45,fp.y)*(1.-clampRail);
    float lit=step(.72,flightSalt(floor(vec2(back.x/26.,origin.y))));
    b.lamps+=glow*chase*lit*vec3(1.607,.683,.213);
  }
  // Staggered seams in the replaceable outer cassettes. Dust catches
  // on their leading edges. The width of a seal is less than a metre.
  vec2 smallPitch=vec2(63.+row*59.,25.+23.*stone);
  vec2 imprint=pos/smallPitch;
  imprint.x+=.486*floor(imprint.y);
  vec2 piece=floor(imprint);
  vec2 mm=(fract(imprint)-.5)*smallPitch;
  float part=flightSalt(piece+origin);
  float gauge=marginAt(mm,smallPitch*.5,1.32);
  float ink=score(gauge,.265,px);
  float rim=score(gauge-.57,.17,px);
  float tiny=1.-smoothstep(3.1,15.8,px);
  float blockTone=.781+.146*part+.24*flightSalt(floor(piece*vec2(.5,.32)));
  float strip=step(.739,part)*stepAA(6.,fp.x,.5*smallPitch.x-abs(mm.x));
  strip*=stepAA(1.3,fp.y,.5*smallPitch.y-abs(mm.y))*(1.-stepAA(3.6,fp.y,.5*smallPitch.y-abs(mm.y)));
  float repair=step(.894,part)*tiny*(1.-chase);
  float paintRun=step(.739,flightSalt(floor(piece/vec2(1.,5.))+origin));
  vec3 field=mix(base,mix(zinc*.73,base*.154,major),repair*.57);
  field*=blockTone*mix(1.,.78,paintRun);
  field*=max(.13,1.-.62*ink-.42*strip+.32*rim);
  b.metal=mix(b.metal,field,tiny*weight*(1.-chase));
  b.height+=tiny*(-.31*ink+.103*rim+.13*part);
  b.polish+=tiny*(-.072*part+.118*repair);
  float big=step(.604,part)*step(.711,stone);
  float plant=step(.534,flightSalt(floor(piece*vec2(.57,.44))+origin));
  float spill=score(mm.y-.35*smallPitch.y,.37,fp.y);
  float number=step(.61,fract(.079*mm.x));
  b.lamps+=tiny*spill*big*number*vec3(1.468,.78,.276)*plant*.591;
  // At a distance merge the little lights into a line. The source
  // of the light is still a window strip along the edge of a panel.
  float city=smoothstep(1.,16.,px);
  float breaks=step(.28,flightSalt(vec2(floor(pos.x/135.),origin.y)));
  float section=min(1.,1.-smoothstep(37.,112.,px)+.31*occupied);
  float edgeGlow=score(border.y-14.,2.3,fp.y);
  float cabinFloor=score(abs(fract((pos.y+74.*groupNo)/109.)-.5)*109.,3.23,fp.y);
  float bays=score(abs(fract((pos.x+3.*k)/38.)-.5)*38.,8.4,fp.x);
  vec3 color=mix(vec3(1.73,.81,.327),vec3(.541,1.04,1.548),step(.72,row));
  float level=city*weight*section*breaks*mix(.31,.68,occupied);
  float windowBank=flightSalt(floor(pos/vec2(191.,157.))+origin);
  float windows=smoothstep(.19,.74,windowBank);
  b.lamps+=color*level*(.49*edgeGlow+.613*cabinFloor)*bays*windows;
  float marker=step(.791,stone)*stepAA(25.,fp.y,border.y);
  marker*=score(border.x-11.,2.6,fp.x)*(1.-step(.0,local.x));
  b.lamps+=marker*weight*vec3(.155,.21,.26);
  // Only a fraction of the uninhabited plates open onto machinery.
  // The galleries on inhabited faces follow the local deck direction.
  float present=mix(step(.696,k),step(.159,k),occupied);
  float use=present*visibleBand*smoothstep(93.,179.,pitch.x)*smoothstep(48.,109.,pitch.y);
  vec2 halfSize=pitch*mix(vec2(.24+.167*stone,.111+.066*row),vec2(.289+.149*k,.131+.164*stone),occupied);
  vec2 offset=(extent-halfSize)*vec2(.79*(k-.5),1.15*(row-.5));
  vec2 p=local-offset;
  float corner=min(19.,halfSize.y*.42);
  float d=marginAt(p,halfSize,corner);
  float opening=use*stepAA(0.,px,d);
  float edgeRoll=use*(1.-stepAA(8.,px+8.,abs(d+3.)));
  float shadow=use*score(d+2.7,1.11,px);
  float rail=use*score(d+7.9,.973,px);
  float channel=use*score(d+12.3,.713,px);
  b.height+=1.684*edgeRoll-.942*shadow+.331*rail-.351*channel;
  b.metal*=1.-.73*shadow-.29*channel;
  b.metal=mix(b.metal,zinc,edgeRoll*.42+rail*.41);
  b.polish-=.146*edgeRoll;
  if(opening>.0001){
    // Stop the eye ray at the nearest reveal. From there trace back
    // toward the actual star. The lip shades the far wall as well as
    // the nearer returns. No screen-space depth buffer is required.
    vec2 slope=-view.xy/view.z;
    float deep=min(halfSize.y*1.25,33.+32.*stone);
    float hit=reveal(p,halfSize,corner,slope);
    float depth=min(hit,deep);
    vec2 point=p+slope*depth;
    float atBack=stepAA(deep,px,hit);
    float sunGap=marginAt(point+sun.xy*depth/max(.071,front),halfSize,corner);
    float solar=stepAA(1.6,px+5.,sunGap)*smoothstep(.0,.12,front);
    float behind=marginAt(point,halfSize,corner);
    float vault=smoothstep(.05,18.,behind);
    vec2 side=halfSize-abs(point);
    float roof=step(side.y,side.x);
    float axial=mix(point.y,point.x,roof);
    float across=abs(fract(axial/26.)-.5)*26.;
    float ribs=score(across,1.45,px)*closeUp;
    float cover=score(depth-5.,1.7,px)+score(depth-11.,.61,px);
    float sill=step(0.,-point.y)*roof;
    vec3 revealPaint=mix(vec3(.047,.056,.071),zinc,.27+.21*sill+.29*cover);
    revealPaint*=(.71+.27*casting+.37*micro)*(1.-.51*ribs);
    float latch=score(depth-9.2,.43,px)*closeUp*step(10.,across);
    vec3 sideLight=latch*vec3(.82,.41,.136);
    vec2 q=(point+offset);
    vec2 atlasPitch=vec2(137.2,132.6);
    vec2 atlasUV=q/atlasPitch+vec2(k,row);
    vec3 backing=vec3(.31);
    if(atBack>.0 && swSheets.y>.5)
      backing=textureGrad(swBelly,atlasUV,dx/atlasPitch,dy/atlasPitch).rgb;
    vec3 rear=backing*backing*1.73+.012;
    float tubes=score(abs(fract((point.y-2.)/9.)-.5)*9.,1.08,fp.y);
    float band=score(abs(fract((point.x+1.)/37.)-.5)*37.,2.71,fp.x);
    rear=mix(rear,vec3(.212,.213,.19),.471*tubes);
    rear*=1.-.73*band;
    vec3 light=vec3(.0);
    float glazing=0.;
    if(occupied>.5 && atBack>.0){
      vec3 quarter=textureGrad(swQuarters,atlasUV,dx/atlasPitch,dy/atlasPitch).rgb;
      vec2 spacing=vec2(7.7,5.6);
      vec2 floorXY=point/spacing+vec2(k,row);
      vec2 room=floor(floorXY);
      vec2 xy=(fract(floorXY)-.5)*spacing;
      float block=flightSalt(floor(room/vec2(7.,1.))+origin);
      float rowLamp=flightSalt(vec2(room.y,row));
      float spine=step(.837,flightSalt(vec2(floor((point.x+9.*k)/23.),row)));
      float plume=flightSalt(vec2(floor(point.x/47.),floor((point.y+room.y)/23.))+origin);
      float refuge=step(.32,plume)*step(.342,block)*step(.17,rowLamp);
      float openRoom=refuge*(1.-spine);
      float lit=openRoom*step(.477,flightSalt(room+serial));
      float high=step(.821,rowLamp);
      float mullion=score(xy.x,.179,fp.x);
      vec2 glassSize=vec2(2.83,1.03+.44*high);
      float inside=marginAt(xy,glassSize,.27);
      float fine=1.-smoothstep(1.29,4.96,px);
      float pane=stepAA(.0,px,inside)*(1.-.81*mullion)*openRoom;
      glazing=mix(.155*openRoom,pane,fine);
      float openDepth=reveal(xy,glassSize,.27,slope);
      float roomDepth=min(openDepth,4.86);
      vec2 interior=xy+roomDepth*slope;
      float screen=1.-stepAA(1.79,px,abs(interior.x+.89));
      float cill=stepAA(.5,px,interior.y);
      float lamps=stepAA(4.8,px,openDepth);
      float show=mix(.251,(.146+.81*lamps)*(.62-.51*screen+.831*cill),fine);
      float occluded=stepAA(4.,fp.x,side.x)*stepAA(1.4,fp.y,side.y);
      vec3 color=mix(vec3(1.891,1.053,.497),vec3(.64,1.05,1.318),step(.724,block));
      float pulse=mix(.25+.29*rowLamp,lit,.17+.83*closeUp);
      light+=color*pulse*glazing*show*occluded*1.35;
      rear=mix(rear,quarter*quarter*vec3(.286,.311,.391),.776);
      rear=mix(rear,vec3(.008,.026,.049),glazing);
      float ledge=score(abs(xy.y)-2.8,.46,fp.y)*fine;
      rear*=1.-ledge*.571;
    }
    float gantry=score(abs(fract((point.x+k*31.)/91.)-.5)*91.,2.89,fp.x);
    float conduit=score(side.y-3.,1.38,fp.y)*stepAA(14.,fp.x,side.x);
    float posts=score(abs(fract(point.x/17.)-.5)*17.,.73,fp.x);
    rear=mix(rear,zinc*(.23+.117*micro),gantry);
    rear*=1.-.68*posts*conduit;
    light*=1.-gantry;
    light+=conduit*(1.-posts)*(.11+.19*row)*vec3(1.27,.574,.182);
    float shade=.19+.81*solar;
    light+=vec3(.021,.038,.055)*(.98-.661*vault);
    vec3 result=mix(revealPaint,rear*(.43+.57*vault),atBack)*shade;
    b.metal=mix(b.metal,result,opening);
    b.lamps=mix(b.lamps,mix(sideLight,light,atBack)+.173*b.lamps*city,opening);
    b.glass=glazing*opening*atBack;
    b.occlusion=mix(b.occlusion,.28+.36*solar+.176*vault,opening);
    b.height=mix(b.height,-1.55+.064*micro,opening);
    b.polish=mix(b.polish,.12-.34*b.glass,opening);
    b.depth=max(b.depth,opening);
  }
  return b;
}
`
