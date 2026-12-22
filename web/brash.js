// Glacial deposits. All scales are in metres, including on the upright faces.
// The old and new tangent frames are evaluated independently on a rebase.
// Snow008A and Snow010A have little intrinsic chroma, while the connected
// white seams in Ice001 and the trapped bubbles in Ice002 are quite bright.
export const brash = `
#ifdef BEDROCK
Mineral frozenLayer(vec3 p, vec3 w, float snow, float clefts, float drift, float range){
  vec3 dx=dFdx(p)*mix(1.51,1.,alpineFine);
  vec3 dy=dFdy(p)*mix(1.51,1.,alpineFine);
  float nearWeight=1.-smoothstep(34.,239.,range);
  float wallWeight=1.-smoothstep(350.,2290.,range);
  // Stretch the broad plates across the direction of splitting. Set the
  // other fracture family at a different scale to avoid a grid of seams.
  vec3 s=vec3(.0209,.0739,.036);
  vec3 t=vec3(.107,.19,.082);
  Mineral deep=Mineral(vec3(1.),vec3(0.),.88);
  float clearIce=1.-snow;
  float slab=wallWeight*smoothstep(.0,.34,clearIce);
  addRock(deep,p*s,dx*s,dy*s,w,2.,slab*(.416+.355*clefts),vec3(.474,.527,.523));
  addRock(deep,p*t,dx*t,dy*t,w,3.,slab*mix(.656,.34,clefts),vec3(.389,.49,.448));
  float brine=clamp(.478+(deep.color.g-.96)*.573+.245*drift,0.,1.);
  float rim=smoothstep(.57,1.016,brine);
  vec3 lens=vec3(.018,.183,.297);
  vec3 veins=mix(vec3(.259,.537,.653),vec3(.636,.841,.934),rim);
  vec3 tint=mix(lens,veins,.12+.88*brine);
  tint*=clamp(vec3(.575)+.43*deep.color,.532,1.273);
  float smoothIce=clamp(.34+.54*(deep.rough-.214)*slab+.18*rim,.187,.682);
  Mineral powder=Mineral(vec3(1.),vec3(0.),.88);
  // Two different directions of packing along with sub-metre relief.
  vec3 bank=vec3(.0533,.091,.104);
  vec3 dust=vec3(.436,.376,.53);
  float veil=wallWeight*smoothstep(0.,.24,snow);
  addRock(powder,p*bank,dx*bank,dy*bank,w,0.,veil*(1.44+.36*drift),vec3(.848,.906,.957));
  addRock(powder,p*dust,dx*dust,dy*dust,w,1.,nearWeight*veil*1.32,vec3(.84,.9,.95));
  vec3 frost=clamp(powder.color,.56,1.076)*mix(vec3(.631,.708,.828),vec3(.867,.916,.964),drift);
  vec3 tilt=mix(deep.tilt*1.71,powder.tilt*.68,snow);
  return Mineral(mix(tint,frost,snow),tilt,mix(smoothIce,clamp(.84+(powder.rough-.676)*.434,.53,.928),snow));
}
#endif
`
export const snowBed = `
// Thin windward sheets leave strips of glass in the lee of a step.
// A low crest and a sharper leeward face share a phase. Filter them
// independently so sub-pixel ripples cannot turn into moving stripes.
struct Glacier { vec3 color; vec3 tilt; float rough; };
Glacier flowIce(vec3 p, vec3 n, vec3 cliff, float h, float slope,
  float line, float grit, float joint, float talus, float grain, float distanceToEye){
   const mat2 wind=mat2(.88235,.47059,-.47059,.88235);
   vec2 a=wind*p.xz;
   // Trace layers across a tilted face instead of dragging snow from
   // the summit vertically all the way down to the runout.
   float angle=1.-clamp(n.y,0.,1.);
   a+=vec2(.167,.49)*p.y;
   float folds=soil(a*vec2(.000248,.000621));
   float bands=soil(vec2(.000321*a.x,.00173*a.y+.0014*p.y+.29*folds));
   float grind=soil(a*vec2(.00177,.00382)+vec2(.071,.24)*folds);
   float chip=soil(a*vec2(.0072,.0177)+grind*.129);
   float gust=.65*grind+.35*chip;
   float spine=mix(folds,bands,.7);
   float split=smoothstep(.475,.735,.63*spine+.24*joint+.37*gust);
   float drift=smoothstep(.19,.78,.38*folds+.43*chip+.23*grain+.067*line);
   float belt=1.-smoothstep(.16,.61,slope-.08*grain);
   float spread=smoothstep(.026,.75,.44*folds+.27*grind+.26*chip);
   float level=.683-.191*split+.62*(gust-.48)+.47*(spine-.5)+.32*(grain-.49);
   level+=.613*(spread-.648)+.13*smoothstep(76.,440.,h)+.08*(grit-.55);
   float snow=smoothstep(.238,.57,level-.34*slope)*belt;
   float bare=smoothstep(.154,.43,max(slope,angle)+.2*talus+.14*(joint-.57));
   float steps=p.y*.723+a.y*.113+5.2*bands+2.1*grind+line*2.1;
   float layer=.43*reliefWave(steps)+.21*reliefWave(2.3*steps+.86*chip);
   vec3 blue=mix(vec3(.17,.409,.557),vec3(.502,.757,.861),drift);
   vec3 cover=mix(blue,vec3(.81,.909,.979),snow);
   vec3 tilt=vec3(0.);
   float rough=.46+.34*snow;
   #ifdef BEDROCK
  // Shear the scan coordinates in metres. Different wavelengths disturb
  // the square repeat on the shelf without making grain crawl on a turn.
  vec2 iceRun=p.xz+vec2(.36,-.49)*p.y;
  vec2 shear=texture2D(rockMap,iceRun*vec2(.00083,.00147)).rg-.5;
  vec2 curl=vec2(ridge(iceRun*.0537),ridge(iceRun.yx*.0297))-.5;
  vec3 scan=p;
  scan.xz+=vec2(4.66,3.12)*shear+vec2(1.17,2.27)*curl;
  scan.y+=shear.x*1.54+curl.y*.46;
     Mineral skin=frozenLayer(scan,cliff,snow,split,drift,distanceToEye);
     cover=mix(cover,skin.color,1.-smoothstep(1442.,4210.,distanceToEye));
     rough=skin.rough;
     tilt=skin.tilt;
   #endif
   // Discontinuous tongues of wind crust. The newer crests cross a
   // partly buried layer. Their silhouettes break down away from its lee.
   float gusts=ridge(a*vec2(.0238,.0467)+vec2(folds,chip));
   float wake=ridge(a*vec2(.0728,.15)+gusts*.37);
   float rib=a.y*1.43+a.x*.27+4.77*grind+2.97*chip+6.49*gusts+.99*wake;
   float old=a.y*.72-a.x*.354+4.27*bands+4.26*grind+1.51*gusts;
   float packed=smoothstep(.34,.71,.34*grind+.34*gusts+.32*wake);
   float drifts=packed*(reliefWave(rib)*.37+reliefWave(1.932*rib+.69)*.096)
                +(1.-packed)*reliefWave(old)*.147;
   float ripple=drifts*snow*(1.-smoothstep(58.,279.,distanceToEye));
   vec2 slip=transpose(wind)*vec2(mix(-.05,.016,packed),.111)*ripple;
   tilt.xz+=slip;
   cover*=.93+.195*drift+.102*ripple+.11*layer*(1.-snow);
   // Leave dark, tilted bands of exposed bedrock on steep ridges.
   vec3 rock=mix(vec3(.112,.159,.221),vec3(.405,.449,.476),talus);
   rock*=.804+.4*grain+.21*line+.28*layer;
   float ridge=bare*smoothstep(.173,.556,.45*joint+.41*gust+.205*split+.082*layer);
   cover=mix(cover,rock,ridge);
   return Glacier(cover,tilt,mix(rough,.86,ridge));
}
`
