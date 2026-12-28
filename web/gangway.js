// The two decks on the thrust pin. Work in engineering metres, including
// the drain and plate pitch, so a larger pier never stretches a tread.
// Derivatives come from the continuous position above the face selection.
export const gangwayFinish = `
  float stepRelief=0.;
  float deckLight=1.;
  float deckReflect=0.;
  // Three replaceable fins below the race. Oil collects at the
  // lapped edge of each cover. Keep the exposed shoulders clean.
  if(!hardware && abs(p.x)<24.512 && p.z>7.03 && p.z<15.011 && p.y< -63.44 && p.y> -72.961 && px<.311){
    float t=p.y+72.;
    float strip=t-clamp(floor(t/3.8+.5),0.,2.)*3.8;
    if(abs(strip)<.954 && (n.z>.99||n.y>.99)){
      float reveal=abs(fract((p.x+24.5)/7.+.5)-.5)*7.;
      float rim=abs(abs(strip)-.69);
      float lip=engraved(rim,.043,px);
      float gap=engraved(reveal,.042,px);
      float load=length(vec2(abs(reveal-.21),abs(strip)-.461));
      float bolt=engraved(load,.091,px);
      float groove=engraved(abs(fract((p.x+.45)*.71)-.5),.04,px*.61);
      float side=step(.97,n.z);
      float shade=(.58+.32*grain+.168*history)*exp2(-reveal*1.88);
      float soft=1.-smoothstep(.107,.311,px);
      vec3 cover=finish*(.89-.34*side-.45*gap-.57*shade-.31*groove*(1.-side));
      cover=mix(cover,vec3(.071,.035,.017),shade*.541);
      cover*=1.+.81*lip*side;
      cover=mix(cover,vec3(.198,.194,.171),bolt);
      finish=mix(finish,cover,soft);
      stepRelief+=soft*(.036*lip*side-.031*gap+.048*bolt-.021*groove*(1.-side));
      deckLight=mix(1.,.78-.36*shade-.23*gap,soft);
    }
  }
  bool accessLevel=p.y< -53.25 && p.y> -67.14 && p.z>14.95;
  if(accessLevel && px<.49 && channel<1.5){
    float v=p.y+(p.y> -61.5?57.:66.);
    float facing=p.y> -61.5?1.:0.;
    float mid=facing*52.;
    float width=mix(63.,70.,facing);
    float s=abs(p.x)-mid;
    float along=(mid==0.?p.x:s)+width*.5;
    float bay=width/mix(14.,16.,facing);
    float join=abs(fract(along/bay+.5)-.5)*bay;
    float panel=abs(fract(along*2./bay+.5)-.5)*bay*.5;
    float dz=23.65-p.z;
    float gateX=abs(abs(p.x)-27.23);
    float nearView=1.-smoothstep(.173,.479,px);
    float widthX=max(abs(dpdx.x)+abs(dpdy.x),.0025);
    float widthZ=max(abs(dpdx.z)+abs(dpdy.z),.0025);
    float fleck=clamp(.55+grain-.28*history,.0,1.);
    float scab=smoothstep(.351,.79,fleck);
    bool board=!hardware && abs(s)<width*.5+.01;
    vec3 iron=vec3(.095,.122,.141)*(.91+.341*grain+.19*history);
    vec3 enamel=vec3(.536,.274,.043);
    // Rolled tread plate between two darker channels. Interleave short
    // ribs turned through 90 degrees, fading them over their projected
    // width. At grazing incidence the zinc becomes a continuous sheen.
    if(board && forgeN.y>.97 && abs(v-.41)<.012 && dz>-.012){
      vec2 uv=vec2(along,dz);
      vec2 q=mat2(.707107,-.707107,.707107,.707107)*uv;
      vec2 line=mod(q+.09,.18)-.09;
      vec2 crossLine=abs(mod(q,.18)-.09);
      vec2 rectA=max(abs(line)-vec2(.048,.001),0.);
      vec2 rectB=max(crossLine-vec2(.001,.048),0.);
      float rib=min(length(rectA),length(rectB));
      float blur=.384*(widthX+widthZ);
      float frame=1.-smoothstep(.012,.052,panel);
      float renewed=fract(sin(floor(along*2./bay)+21.327*castingNo)*413.07);
      float tread=engraved(rib,.012,blur)*(1.-smoothstep(.018,.103,px))*(1.-frame);
      float smear=exp2(-15.*panel);
      float channelLine=engraved(abs(dz-2.97),.027,widthZ);
      float drain=abs(dz-.421);
      float grate=engraved(drain,.162,blur);
      float slot=abs(fract(along*9.)-.5)/9.;
      float holes=engraved(length(vec2(slot,max(0.,drain-.085))),.031,blur)*grate;
      float seam=engraved(panel,.018,widthX*.61);
      float fold=engraved(abs(panel-.054),.018,widthX*.52);
      float dotCross=abs(abs(dz-1.694)-.774);
      float screw=length(vec2(abs(panel-.116),dotCross));
      float seat=engraved(screw,.067,blur);
      float pin=engraved(screw,.032,blur);
      float stepOff=1.-smoothstep(.66,1.,gateX);
      float worn=1.-smoothstep(.162,.772,abs(dz-1.635+.135*sin(along*.831)+.17*history));
      float burnish=clamp(.9*worn+.71*stepOff,.0,1.);
      float stripe=engraved(abs(dz-.745),.076,blur)+engraved(abs(dz-2.657),.045,blur);
      // The outside edge of each opening is repainted more often.
      float hatch=step(.461,fract((uv.x-dz)*1.294))*(1.-smoothstep(.128,.388,px));
      float gateLine=engraved(abs(dz-.885),.197,blur)*stepOff;
      float paint=clamp(max(stripe*(1.-stepOff),gateLine*hatch),0.,1.)*scab;
      float rust=clamp(.29*history+.48*grain+.1,.0,.57)*(1.-burnish);
      vec3 deck=mix(iron*.431,vec3(.101,.048,.017),rust);
      float lip=1.-smoothstep(.032,.152,dz);
      float atPost=exp2(-4.11*join)*exp2(-3.2*abs(dz-.282));
      float drop=1.-smoothstep(.07,.27,abs(dotCross)+.831*panel);
      deck=mix(deck,vec3(.187,.197,.204),burnish*(.343+.313*tread));
      deck*=.73+.48*renewed;
      deck*=1.+.38*grain-.09*history;
      deck=mix(deck,vec3(.159,.062,.018),.43*smear*clamp(.55+.88*grain,.11,.86));
      deck=mix(deck,enamel,paint);
      deck*=1.+.569*tread-.69*seam+.31*fold-.207*channelLine;
      deck=mix(deck,iron*.674,grate);
      deck*=1.-.91*holes;
      deck=mix(deck,mix(.118*iron,vec3(.218),pin),seat);
      deck*=.13+.87*smoothstep(.105,.778,dz+.173*grain);
      float roller=max(.115,1.-.77*seam-.61*holes-.31*smear-.351*drop-.58*atPost-.53*channelLine);
      deckLight=mix(1.,(.57+.092*paint+.248*burnish+.254*tread+.08*grain+.197*pin+.124*lip)*roller,nearView);
      deckReflect=nearView*(.46+.54*burnish)*(1.-seam)*(.79+.31*grain);
      deck*=roller;
      stepRelief+=(.012*tread-.02*seam+.005*fold-.016*holes-.019*grate-.008*seat+.01*pin)*nearView;
      deck=mix(deck,vec3(.586,.386,.177),gate?ink:.0);
      finish=mix(finish,deck,nearView);
      rough=mix(rough,clamp(.571-.247*burnish+.14*grate+.129*paint+.133*grain,.264,.91),nearView);
      metal=mix(metal,.679+.129*burnish-.48*paint,nearView);
    }
    if(board && forgeN.z>.97 && abs(dz)<.014 && abs(v)<.43){
      // Rain runs down the web under every post. Only the shoulders of
      // the pressed channel hold a thin bright line.
      float web=1.-smoothstep(.222,.29,abs(v));
      float groove=engraved(abs(abs(v)-.236),.016,px);
      float seam=engraved(panel,.016,px);
      float ochre=exp2(-6.22*join)*clamp(.7+history*.44+grain,.1,1.);
      float wash=exp2(-14.*panel)*(.61+.38*grain);
      float bolt=length(vec2(abs(panel-.088),abs(v)-.187));
      float head=engraved(bolt,.041,px);
      float spot=exp2(-14.2*bolt);
      vec3 paint=mix(finish,iron,.38)*(.71+.238*web-.33*wash-.47*seam);
      paint=mix(paint,vec3(.085,.036,.016),clamp(ochre+.52*spot,.0,.913));
      paint=mix(paint,vec3(.28,.278,.258),head);
      finish=mix(finish,paint,nearView);
      stepRelief+=nearView*(.011*groove-.031*web-.018*seam+.026*head);
      deckLight=mix(1.,.87-.21*wash-.37*groove+.21*head,nearView);
    }
    // The old yellow enamel flakes at the joints. The grip surfaces
    // have polished through to steel.
    float stanchion=smoothstep(.042,.18,source.r-source.b)*step(23.115,p.z);
    if(hardware&&n.z>.99&&abs(p.z-23.747)<.019){
      float latch=abs(fract(along/bay)-.5)*bay;
      float black=engraved(abs(latch-.506),.02,px);
      float fastener=engraved(length(vec2(latch-.484,v+.664)),.053,px);
      finish=mix(finish,mix(iron*.393,vec3(.496,.316,.081),fastener),nearView);
      stepRelief+=nearView*(.034*fastener-.009*black);
    }
    float railLevel=min(abs(v-1.814),abs(v-.99));
    float grip=max(1.-smoothstep(.042,.092,railLevel),float(gateX<.51));
    float abrasion=clamp(.56-.67*grain-.28*history,.05,.93);
    float nick=smoothstep(.224,.51,grain-.31*history);
    float bareMark=clamp(.832*nick+grip*abrasion*.591,.0,.88);
    float mixRail=intercom?0.:nearView*stanchion;
    deckLight*=1.-mixRail*.16;
    finish=mix(finish,mix(finish*.624+.273*enamel,iron*1.216,bareMark),mixRail);
    metal=mix(metal,mix(.161,.832,bareMark),mixRail);
    rough=mix(rough,mix(.638,.277,bareMark),mixRail);
    stepRelief+=mixRail*(.0018*abrasion-.004*nick);
    // Stamped face of each intercom. A pressed lip, four captive
    // screws and a rain line below the bezel. The lens is a separate
    // emitter, so none of this finish is applied to its glass.
    if(intercom){
      vec2 face=vec2(box.x,p.y+(p.y< -60.?64.674:55.674));
      vec2 inset=vec2(.171,.363)-abs(face);
      float rivet=length(inset);
      float groove=engraved(abs(min(inset.x,inset.y)+.018),.006,px*.52);
      float washer=engraved(rivet,.024,px*.53);
      float head=engraved(rivet,.014,px*.35);
      float driver=engraved(abs(inset.x-inset.y),.004,px*.71)*head;
      float grille=engraved(abs(face.x),.147,px)*engraved(abs(face.y+.178),.141,px);
      float glint=engraved(abs(face.y+.014),.046,.014)*engraved(abs(face.x),.124,px);
      vec2 d=max(abs(face-vec2(0.,.214))-vec2(.128,.122),0.);
      float bezel=1.-smoothstep(.0,.056,length(d));
      vec3 panel=finish*(.89-.51*grille-.38*bezel-.55*groove+.21*glint);
      panel=mix(panel,mix(iron*.37,vec3(.421)*(.93-.77*driver),head),washer);
      panel=mix(panel,vec3(.946,.785,.569),ink);
      finish=mix(finish,panel,nearView);
      rough=mix(rough,.54-.126*head+.071*grain,nearView);
      metal=mix(metal,.195+.567*head,nearView);
      stepRelief+=nearView*(.006*head-.006*driver-.005*groove-.012*grille);
    }
    if(hardware && capX>31.59 && capX<32.18 && facing==0. && p.z<22.1){
      // Soft rubber, the rolled drum edge and a zinc spindle take
      // different highlights even in the same pool of work light.
      float radial=length(reel);
      float rubber=step(capX,31.91)*step(31.677,capX)*step(.371,radial);
      float wind=abs(fract((capX-31.686)*17.)-.5)/17.;
      float lap=engraved(wind,.008,px*.51)*rubber*step(radial,.436);
      float boss=1.-smoothstep(.145,.176,radial);
      float edgeR=engraved(abs(radial-.452),.012,px*.5);
      float hole=engraved(abs(radial-.337),.013,px*.5);
      float band=engraved(abs(radial-.283),.017,px*.5);
      float face=step(31.947,capX)*step(.99,n.x);
      float curve=clamp(.43+.68*grain-.29*history,.02,1.);
      finish*=1.+face*(.37*band-.58*hole+.16*edgeR)-.43*lap;
      finish=mix(finish,vec3(.212,.178,.129),face*edgeR*curve*.791);
      finish=mix(finish,vec3(.034,.029,.025),.74*lap);
      rough=mix(rough,.427+.229*rubber+.061*grain-.11*boss,nearView);
      metal=mix(metal,.18+.66*boss+.32*edgeR-.133*rubber,nearView);
      stepRelief+=nearView*(.009*edgeR-.006*lap-.012*hole+.006*band);
    }
    // Adjustable stops at the open end of the railing. Give the two
    // halves a real joint and washers at the through bolts.
    if(hardware && facing==1. && n.z>.994 && abs(p.z-24.767)<.003 && abs(gateX-.764)<.089 && abs(v-1.14)<.16){
      vec2 face=vec2(gateX-.764,v-1.14);
      float edge=min(.0885-abs(face.x),.158-abs(face.y));
      float opening=engraved(abs(face.y),.009,px*.559);
      float lip=engraved(abs(edge-.009),.009,px*.52);
      float sink=length(vec2(face.x,abs(face.y)-.081));
      float socket=engraved(sink,.046,px*.636);
      float bolt=engraved(sink,.03,px*.391);
      float cap=engraved(sink,.013,px*.28);
      vec3 brassCase=mix(finish,iron*.6,clamp(.32+.23*history+.09*grain,0.,1.));
      brassCase*=1.+.46*lip-.83*opening;
      finish=mix(finish,mix(brassCase,mix(iron*.22,vec3(.346)*(1.-.82*cap),bolt),socket),nearView);
      stepRelief+=nearView*(.009*lip-.012*opening-.006*socket+.017*bolt-.012*cap);
      metal=mix(metal,.31+.51*socket,nearView);
    }
    // The polished sleeve is clamped onto the upright tube. Two
    // small painted rings give the top and bottom a rolled shoulder.
    if(hardware && gateX<.49 && gateX>.311 && p.z>24.53 && p.z<24.704 && v>.53 && v<1.464){
      float rim=abs(abs(v-1.032)-.369);
      float lip=engraved(rim,.0135,px*.67);
      float kiss=engraved(abs(rim-.024),.006,px*.62);
      float polished=1.-smoothstep(.038,.413,abs(v-1.077+.174*grain));
      vec3 sleeve=mix(finish,vec3(.179,.199,.21)*(.827+grain*.316),.693*polished);
      finish=mix(finish,sleeve*(1.+.47*lip-.571*kiss),nearView);
      metal=mix(metal,.626+.24*polished,nearView);
      rough=mix(rough,.442-.176*polished+.042*grain,nearView);
      stepRelief+=nearView*(.006*lip-.007*kiss);
    }
  }
`

// Bottom strip of the pin's registration sheet, packed alongside
// the cover numbers. The reel label is read from the shoreward end.
export function servicePrint(pen) {
  pen.save()
  pen.translate(128, 640)
  const arc = (word, start, increment) => {
    pen.save()
    pen.rotate(start)
    for (const c of word) {
      pen.fillText(c, 0, -98)
      pen.rotate(increment)
    }
    pen.restore()
  }
  pen.font = 'bold 18px sans-serif'
  arc('FIRE HOSE', -0.462, 0.1155)
  pen.font = 'bold 15px sans-serif'
  arc('P 16   /   20 M', Math.PI - 0.637, 0.091)
  for (let j = 0; j < 2; j++) {
    pen.rotate(Math.PI)
    pen.beginPath()
    pen.arc(0, 0, 110, -0.66, 0.55)
    pen.lineWidth = 4
    pen.strokeStyle = '#fff'
    pen.stroke()
    pen.save()
    pen.rotate(0.55)
    pen.beginPath()
    pen.moveTo(100, -2)
    pen.lineTo(119, -2)
    pen.lineTo(110, 19)
    pen.fill()
    pen.restore()
  }
  pen.restore()
  pen.save()
  pen.translate(384, 640)
  pen.font = '900 27px sans-serif'
  pen.fillText('CALL', 0, 9)
  pen.font = 'bold 18px sans-serif'
  pen.fillText('CH   /   16', 0, 105)
  for (const s of [-1, 1]) {
    pen.fillRect(81 * s - 3, -47, 6, 75)
    pen.fillRect(81 * s - 3, 41, 6, 24)
  }
  pen.restore()
  pen.font = '900 100px sans-serif'
  pen.fillText('P16', 767, 633)
  pen.clearRect(627, 590, 282, 6)
  pen.font = 'bold 29px sans-serif'
  pen.fillText('KEEP   CLEAR', 767, 688)
  for (const x of [545, 974]) {
    pen.fillRect(x, 552, 15, 149)
    pen.fillRect(x, 708, 15, 17)
  }
}
