// One draw with the cladding. The window reveals, glass and the four
// walls of each room stay fixed to the building. Follow the view through
// both layers of equipment until it meets a wall, the deck or the roof.
// The plates are the eight Blender sets in tools/ship/shiftroom.py.
export const shiftRooms = `
#ifndef SW_CASTING
  uniform sampler2D swRooms;
  uniform vec3 swCrew;

  float roomSeed(vec2 v){
    vec3 p=fract(vec3(v.xyx)*vec3(.13271,.16947,.15031));
    p+=dot(p,p.yzx+19.19);
    return fract((p.x+p.z)*p.y);
  }

  vec4 shiftTile(float cell, vec2 uv, float lod){
    // 4 x 8 cells. Leave the gutter clear even at the last mip.
    vec2 origin=vec2(mod(cell,4.),7.-floor(.25*cell));
    uv=clamp(uv,vec2(.021,.034),vec2(.979,.966));
    return textureLod(swRooms,(origin+uv)*vec2(.25,.125),lod);
  }

  vec3 bayInterior(vec2 surface, vec2 slope, vec2 radius, vec3 variant, float blur){
    vec2 reach=(radius-sign(slope)*surface)/max(abs(slope),vec2(.0001));
    float depth=mix(4.1,5.53,variant.y);
    float t=min(depth,min(reach.x,reach.y));
    float mirror=variant.z<.5?-1.:1.;
    vec2 wall=surface+t*slope;
    float index=floor(variant.x*8.);
    vec2 coord=wall*vec2(mirror,2.)/8.8+.5;
    if(t<depth){
      if(reach.x<reach.y){
        // The inside of the end wall has the opposite handedness.
        index=24.+floor(variant.z*6.);
        coord.x=.5+sign(slope.x)*(.5-t/depth)*.938;
      }else{
        index=slope.y>0.?30.:31.;
        coord.y=.5+sign(slope.y)*(.5-t/depth)*.924;
      }
    }
    vec4 rear=shiftTile(index,coord,blur);
    vec3 rgb=rear.rgb;
    float a=clamp(min(reach.x,reach.y)*.7,.30,1.);
    float shade=.81+.19*a;
    if(slope.y>0.&&reach.y<depth&&reach.y<reach.x)shade=.84;
    if(t>depth*.49){
      vec2 mid=surface+slope*depth*.49;
      vec4 machine=shiftTile(8.+floor(8.*variant.y),mid*vec2(mirror,2.)/8.8+.5,blur);
      rgb=mix(rgb,machine.rgb,machine.a);
    }
    if(t>.783){
      vec2 sill=surface+slope*.783;
      vec4 rail=shiftTile(16.+floor(8.*variant.z),sill*vec2(mirror,2.)/8.8+.5,blur);
      rgb=mix(rgb,rail.rgb,rail.a);
    }
    // The rendered atlas is display encoded. Recover a broad range for
    // the white ceiling strips and keep the backs of the cabinets quiet.
    return rgb*rgb*(.63+1.27*rgb*rgb)*shade;
  }

  // Integral of a periodic aperture, in metres. Average the opening
  // over the pixel footprint before it becomes smaller than a pixel.
  float stripArea(float u,float radius,float pitch){
    float count=floor(u/pitch+.5);
    return count*2.*radius+clamp(u-count*pitch+radius,0.,2.*radius);
  }
  float stripCover(float u,float radius,float pitch,float px){
    float w=max(px,.005);
    return clamp((stripArea(u+.5*w,radius,pitch)-stripArea(u-.5*w,radius,pitch))/w,0.,1.);
  }
  float windowEdge(vec2 p){
    vec2 e=abs(p)-vec2(1.497,.963);
    return min(max(e.x,e.y),0.)+length(max(e,0.))-.136;
  }
  float frameBand(float x, float radius, float aa){
    return 1.-smoothstep(radius-aa,radius+aa,abs(x));
  }
#endif
`


// Recessed pairs of fresnel lenses in the sill of each drum. The
// reflectors face the seaward approach. Keep the return and top dark.
export const apronLamps = `
      vec3 warningLight=vec3(0.);
      #ifndef SW_CASTING
      if(band>7.5&&size.x>21.&&side>.01){
        float units=max(5.,floor(size.x/3.89+.5));
        float pitch=size.x/units;
        float key=metre.x/pitch+.5*units;
        float aa=clamp(proximity*.65,.009,.94);
        vec2 mount=vec2((fract(key)-.5)*3.89,metre.y-.143);
        float slot=frameBand(mount.x,1.631,aa)*frameBand(mount.y,1.287,aa);
        float vent=frameBand(abs(mount.y)-.967,.138,aa)*frameBand(mount.x,1.33,aa);
        float bars=frameBand(fract(mount.x*5.136)-.5,.157,aa*5.13);
        float lip=frameBand(abs(mount.y)-1.543,.115,aa);
        float bolt=frameBand(length(abs(mount)-vec2(1.68,1.392)),.081,aa);
        vec2 p=vec2(abs(mount.x)-.722,mount.y);
        float r=length(p);
        float socket=frameBand(r,.713,aa);
        float gasket=frameBand(r-.581,.068,aa);
        float glass=frameBand(r,.381,aa);
        float lampDetail=1.-smoothstep(.31,1.52,proximity);
        float rings=frameBand(fract(r*13.)-.5,.16,aa*13.)*(1.-smoothstep(.025,.109,proximity));
        float core=1.-smoothstep(.078,.411,r);
        float flank=smoothstep(.079,.476,r);
        float lens=glass*(.39+core*1.13+.24*flank+.26*rings);
        float flash=exp(-9.1*abs(mount.y))*(1.-smoothstep(1.11,1.998,abs(mount.x)));
        float bank=step(1.5,mod(floor(key),5.));
        float pool=frameBand(mount.y,.593,aa);
        float flare=mix(.045*pool,(lens+.076*flash)*(.089+.911*bank),lampDetail);
        float duty=.45+.14*millLoad+.12*(1.-millSun);
        warningLight=vec3(1.,.537,.229)*flare*1.13*duty;
        warningLight+=vec3(.031,.013,.004)*slot*bank*lampDetail;
        vec3 carrier=vec3(.161,.19,.213)*(.71+.44*grain);
        vec3 finishCase=carrier*(.34+.79*lip+.72*bolt+.31*gasket);
        finishCase*=1.-.59*slot;
        finishCase*=1.-.74*vent*(1.-bars);
        finishCase=mix(finishCase,carrier*(.08+.471*gasket),socket);
        finish=mix(.38*finish+carrier*.111,finishCase,lampDetail*.82);
        windowBar+=lampDetail*(.24*bolt+.29*lip+.27*socket-.19*gasket-.14*slot-.15*vent);
      }
      #endif
`

export const shiftCladding = `
  float glazing=0., windowBar=0., windowMask=0.;
  vec3 roomLight=vec3(0.),wetSill=vec3(0.);
  #ifndef SW_CASTING
  if(office>.001){
    // Count full bays before taking the fractional coordinate. Both
    // sides of a drum meet on a pier at the UV seam.
    vec2 pitch=size/max(vec2(1.),floor(size/vec2(8.41,4.79)+.5));
    vec2 grid=(metre+.5*size)/pitch;
    vec2 cell=floor(grid);
    vec2 bay=(fract(grid)-.5)*vec2(8.41,4.79);
    vec2 pane=bay-vec2(bay.x<0.?-1.928:1.928,-.126);
    vec2 footprint=(abs(dx)+abs(dy))*vec2(8.41,4.79)/pitch;
    float floorKey=floor(serial*119.);
    float shift=roomSeed(vec2(floor(cell.x/5.),cell.y+floorKey));
    float line=roomSeed(vec2(floor(cell.y*.46),floor(serial*211.)));
    float key=floor(serial*587.+.5)/587.;
    vec3 variant=vec3(roomSeed(cell+37.*key),roomSeed(cell.yx+31.+key),
                      roomSeed(cell+79.+key));
    float aa=clamp(proximity*.62,.008,1.9);
    float slit=windowEdge(pane);
    float border=frameBand(slit-.119,.137,aa);
    float outer=frameBand(slit-.283,.045,aa);
    float mullion=frameBand(pane.x,.042,aa)*(1.-smoothstep(1.08-aa,1.08+aa,abs(pane.y)));
    float visor=(1.-smoothstep(-aa,aa,slit))*(1.-mullion);
    float screenX=stripCover(pane.x,1.624,4.205,footprint.x)
                 -stripCover(pane.x,.042,4.205,footprint.x);
    float screenY=stripCover(pane.y,1.081,4.79,footprint.y);
    visor=mix(visor,max(.0,screenX)*screenY,smoothstep(.16,.49,proximity));
    float opens=office*(1.-smoothstep(1.88,4.92,proximity));
    float slat=frameBand(bay.y+1.559,.109,aa);
    float sill=frameBand(bay.y+1.71,.039,aa);
    float drip=frameBand(bay.y-1.519,.199,aa);
    float brace=frameBand(abs(bay.x)-4.19,.189,aa);
    float bank=smoothstep(.12,.29,line);
    float operating=smoothstep(.19,.45,shift)*smoothstep(.111,.359,variant.x)*bank;
    float closed=1.-smoothstep(.129,.224,variant.z+.223*operating);
    float tint=mix(.24,1.,roomSeed(floor(cell/vec2(8.,4.))+key));
    vec3 light=mix(vec3(1.,.631,.312),vec3(.486,.762,1.),smoothstep(.657,.826,line));
    float shiftLight=operating*(.312+.688*tint)*(.51+millLoad*1.17)*(1.-.51*millSun);
    float fine=opens*(1.-smoothstep(.46,1.24,proximity));
    float cutout=1.-closed;
    float depth=0.;
    float shine=0.;
    float rim=0.;
    vec2 slope=vec2(0.);
    vec2 behind=bay;
    if(fine>.001){
      vec3 bx=(dx.x*bX+dy.x*bY)*orient;
      vec3 by=(dx.y*bX+dy.y*bY)*orient;
      slope=-vec2(dot(bx,eye),dot(by,eye))/max(.088,dot(outN,eye));
      slope*=vec2(8.41,4.79)/pitch;
      vec2 walk=slope*.221;
      behind+=walk;
      float lip=windowEdge(pane+walk);
      depth=smoothstep(-aa,aa,lip);
      rim=frameBand(lip+.052,.051,aa);
      shine=smoothstep(-.77,.84,normalize(vec3(pane,1.)).y)*.69+.31;
      float blade=frameBand(fract((pane.y+walk.y)*4.84)-.5,.049,aa*4.84);
      vec3 trimLight=vec3(.089,.114,.142)*(.33+.67*millSun);
      vec3 plateTone=vec3(.184,.201,.207)*(.7+.73*grain);
      float shadow=smoothstep(-1.51,-1.09,bay.y)*(1.-smoothstep(1.35,1.68,bay.y));
      float rib=frameBand(bay.y-1.736,.053,aa);
      float lipLight=frameBand(slit-.186,.043,aa);
      float gum=frameBand(slit-.033,.052,aa);
      float joint=frameBand(bay.x,.052,aa);
      float seam=frameBand(abs(bay.x)-3.912,.035,aa);
      float nail=frameBand(length(abs(pane)-vec2(1.697,1.196)),.043,aa);
      float sillTop=frameBand(bay.y+1.461,.052,aa);
      float upper=frameBand(bay.y+1.87,.154,aa);
      finish=mix(finish,.35*finish+plateTone*mix(.341,.151,shadow)*(.78+.41*variant.y),fine);
      finish*=1.-.411*fine*upper;
      finish=mix(finish,plateTone,fine*clamp(.33*border+.39*slat+.49*brace+.42*drip,0.,1.));
      finish=mix(finish,plateTone*.116,fine*clamp(.96*outer+.79*mullion+.94*sill,0.,1.));
      finish=mix(finish,trimLight*(.41+.61*shine-.35*blade*closed),fine*visor);
      float lipSteel=visor*mix(1.,.62,closed)*(.13+.533*shine)*depth;
      finish+=plateTone*fine*(lipSteel+.44*rim*visor+.189*sill);
      finish+=fine*plateTone*(.37*nail+.19*rib+.23*sillTop);
      finish*=1.-fine*min(.97,.71*gum+.49*joint+.58*seam);
      windowBar=fine*(.36*border+.17*lipLight+.128*mullion-.226*outer+.357*drip
                      +.636*slat+.31*brace+.17*nail+.24*rib-.159*seam-.17*gum);
      float apron=1.-.958*smoothstep(1.273,2.126,abs(pane.x));
      float warmEdge=(.071*sillTop+.019*slat)*apron+.053*rim*visor+.014*lipLight;
      float lowerPad=1.-smoothstep(.0,.51,abs(bay.y+1.528));
      float below=(1.-smoothstep(1.48,2.169,abs(pane.x)))*lowerPad;
      wetSill=light*(fine*shiftLight*cutout*(warmEdge+.024*below))*(1.+.42*film);
      wetSill+=vec3(.65,.811,.92)*fine*(.31+.69*millSun)*(.014*nail+.012*rib+.008*sillTop);
    }
    glazing=opens*visor*cutout*(1.-fine*depth);
    windowMask=glazing*(.46+.54*operating);
    finish=mix(finish,vec3(.007,.014,.019),glazing*.95);
    float resolveRoom=1.-smoothstep(.22,1.13,proximity);
    float lowBand=1.-smoothstep(-.32,.62,pane.y);
    vec3 mean=light*(shiftLight*(.203+.336*variant.y)*(.978-.36*lowBand*resolveRoom));
    roomLight=mean;
    if(resolveRoom*glazing>.001&&swCrew.x>.5){
      float lod=clamp(log2(max(.021,proximity)*58.),0.,3.45);
      vec3 tone=bayInterior(behind,slope,vec2(4.14,2.04),variant,lod);
      vec3 tube=mix(light,vec3(1.),.411);
      float power=.019+.033*millSun+1.927*shiftLight;
      vec3 inside=tone*tube*power;
      inside+=vec3(.034,.074,.098)*smoothstep(.27,.68,tone.b-tone.r)*(.84+.54*shiftLight);
      inside*=1.-.55*rim;
      inside/=1.+.46*max(inside.r,max(inside.g,inside.b));
      inside*=1.-.44*smoothstep(.45,2.464,length(slope));
      roomLight=mix(mean,inside,resolveRoom);
    }
    roomLight*=glazing;
  }
  #endif
`
