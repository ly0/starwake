// Temperature is advected on the GPU lattice. Cross-fade two drifting
// coordinates half a period apart to avoid indefinitely stretching a
// piece of cooled skin against a stationary bank. Texture scales divide
// the district period exactly, including on the negative side of a rebase.
export const molten = `
@group(0) @binding(13) var basalt:texture_2d_array<f32>;
fn hotPlate(p:vec2f,vel:vec2f,lod:f32,band:i32,t:f32)->vec4f {
  let cycle=select(9.,4.,band==1);
  let freq=select(vec2f(.03125,.0625),vec2f(.125,.25),band==1);
  let a=fract(t/cycle);
  let b=fract(t/cycle+.5);
  let left=textureSampleLevel(basalt,wrap,(p-vel*((a-.5)*cycle))*freq,band,lod);
  let right=textureSampleLevel(basalt,wrap,(p-vel*((b-.5)*cycle))*freq,band,lod);
  return mix(left,right,smoothstep(.0,.5,abs(a-.5)));
}
// The boundary between the nearest two rafts is the tearing edge.
// Cell IDs wrap on the same period as the high precision CPU offset.
fn raftGap(p:vec2f)->vec2f{
  let grid=floor(p);
  let uv=fract(p);
  var first=5.;
  var second=6.;
  var age=.5;
  for(var y=-1;y<=1;y++){
    for(var x=-1;x<=1;x++){
      let shift=vec2f(f32(x),f32(y));
      let id=vec2u(vec2i(grid+shift)&vec2i(511,1023));
      var hash=id.x*1664525u+1013904223u+id.y*3266489917u;
      hash=(hash^(hash>>16u))*2246822519u;
      hash=(hash^(hash>>13u))*3266489917u;
      hash^=hash>>16u;
      let jitter=vec2f(f32(hash&2047u),f32((hash>>11u)&2047u))*(.811/2048.)+.0945;
      let diff=shift+jitter-uv;
      let d=dot(diff,diff);
      if(d<first){
         second=first;
         first=d;
         age=f32(hash>>22u)/1024.;
      }else{
         second=min(second,d);
      }
    }
  }
  return vec2f(sqrt(second)-sqrt(first),age);
}
fn incandescent(value:f32)->vec3f{
  let red=smoothstep(.025,.403,value);
  let green=smoothstep(.263,.966,value);
  let yellow=smoothstep(.719,1.08,value);
  return vec3f(red,green*.808+.068*red,yellow*.409+.033*green);
}
// Integrate incident radiance from the shallow and deep channels, in
// the district tangent. Sample the wet fraction in all eight directions
// around the receiver. A dry slope can receive light from the sides,
// but its upward-facing surfaces cannot see the lake beneath it.
fn heatTap(tile:vec2f,offset:vec2f,n:vec3f,h:f32)->f32{
  let q=(tile+offset)/1024.;
  let f0=textureSampleLevel(seaMap,wrap,q+.5,0,0.);
  let heat=smoothstep(.113,.62,f0.z);
  let plane=vec3f(offset,-h);
  let gain=clamp(dot(normalize(plane),n),0.,1.);
  return gain*heat*f0.w;
}
fn bankHeat(pixel:vec2i,eyeRay:vec3f,depth:f32,source:vec3f)->vec3f{
  let pointLocal=eyeRay*depth;
  let hit=pointLocal+f.eye.xyz;
  let h=hit.y+f.sky.w+dot(hit.xz,hit.xz)/max(1.,2.*f.planet.x);
  if(h>108. || h<.031){return vec3f(0.);}
  let tile=vec2f(dot(f.axis.xyz,hit)+f.axis.w,dot(f.crossAxis.xyz,hit)+f.crossAxis.w);
  let bound=max(abs(tile.x),abs(tile.y));
  if(bound>406.){return vec3f(0.);}
  let normal=slope(pixel,pointLocal);
  let n=vec3f(dot(normal,f.axis.xyz),dot(normal,f.crossAxis.xyz),normal.y);
  if(n.z>.917){return vec3f(0.);}
  let radius=11.+.48*h;
  let x=vec2f(radius,0.);
  let y=x.yx;
  let p=(x+y)*.943;
  let q=(x-y)*.943;
  let ring=heatTap(tile,x,n,h)+heatTap(tile,-x,n,h)+heatTap(tile,y,n,h)+heatTap(tile,-y,n,h)
       +heatTap(tile,p,n,h)+heatTap(tile,-p,n,h)+heatTap(tile,q,n,h)+heatTap(tile,-q,n,h);
  let r=2.16*x;
  let beyond=heatTap(tile,r,n,h)+heatTap(tile,-r,n,h)+heatTap(tile,r.yx,n,h)+heatTap(tile,-r.yx,n,h);
  let overhead=heatTap(tile,vec2f(0.),n,h);
  let energy=(.21*ring+.125*beyond+.163*overhead)*(.83+.17*max(.0,n.z));
  let vertical=(1.-smoothstep(15.,108.,h))*exp(-h*.026);
  let fade=1.-smoothstep(307.,406.,bound);
  let albedo=vec3f(.15)+source*source*1.825;
  return vec3f(1.24,.173,.021)*albedo*min(energy,1.)*vertical*fade;
}
fn magma(at:vec3f,spacing:f32,dist:f32,v:vec3f,radial:vec3f,gap:f32)->vec3f{
  let t=f.haze.w;
  let tile=vec2f(dot(f.axis.xyz,at)+f.axis.w,dot(f.crossAxis.xyz,at)+f.crossAxis.w);
  let q=tile+f.channel.yz;
  let basinUV=tile/1024.;
  let local=(1.-smoothstep(.33,.484,max(abs(basinUV.x),abs(basinUV.y))))*f.channel.w;
  let motion=textureSampleLevel(seaMap,wrap,basinUV+.5,0,0.);
  let confidence=local*motion.w;
  let vel=mix(vec2f(1.936,.126),motion.xy/max(.00001,motion.w),confidence);
  let flow=textureSampleLevel(micro,wrap,(q-t*vec2f(1.271,.082))*vec2f(.0009765625,.001953125),0.).rg;
  let rip=textureSampleLevel(micro,wrap,(q-t*vec2f(1.547,-.118))*.00390625+flow*.129,0.).rg;
  let med=textureSampleLevel(micro,wrap,(q-t*vec2f(1.941,.165))*.015625+rip*.071,log2(max(.5,spacing*4.))).rg;
  let tissue=textureSampleLevel(micro,wrap,(q-t*vec2f(1.543,.087))*.0625+med*.153,log2(max(.5,spacing*16.))).rg;
  let adv=clamp(.646+.25*(flow.y-.5)+.196*(rip.g-.5),.11,.92);
  let heat=mix(adv,motion.z/max(.00001,motion.w),confidence);
  let folds=q+8.*flow+1.928*rip+.31*med;
  let lod=log2(max(.501,spacing*58.));
  let skin=hotPlate(folds,vel,lod,0,t);
  let cells=hotPlate(q.yx+.711*rip+.372*med,vel.yx*.77,lod+2.,1,t);
  let near=1.-smoothstep(.23,2.78,spacing);
  let fine=1.-smoothstep(.046,.461,spacing);
  let detail=textureDimensions(basalt,0).x>1u;
  let plate=select(.21*med.g+.35*tissue.y,mix(.5,skin.r,.883)*.37+cells.r*.32+med.g*.16,detail);
  let channels=clamp(1.7*tissue.r+.79*med.x-1.,0.,1.);
  let rips=select(channels,clamp(.973*skin.a+.419*cells.a+.23*skin.g-.16,0.,1.),detail);
  let raft=raftGap((q-t*vec2f(1.618,.112)+26.*flow+9.86*rip+4.997*med+1.476*tissue)*vec2f(.03125,.0625));
  let activeEdge=1.-smoothstep(.31,3.94,spacing);
  let live=clamp(.477+1.295*(heat-.644)+.58*(flow.x-.5)+.59*(rip.y-.5)+.342*(med.g-.5)*near+.167*(raft.y-.5)*activeEdge,0.,1.);
  let shear=smoothstep(.344,.698,.5*med.x+.24*rip.x+.29*flow.y+.17*(tissue.x-.5));
  let width=.006+.057*live+.044*med.g+.074*(tissue.y-.5);
  let torn=1.-smoothstep(width*.16,width+.023+min(.133,spacing*.05),raft.x);
  let stream=mix(.15,torn*(.33+.88*shear)*(.514+.612*tissue.y),activeEdge)*(.254+.716*live);
  let seam=clamp(rips*1.67+.213*(rip.g-.5)+.15*(med.r-.5)*fine,0.,1.);
  let cold=mix(vec3f(.063,.054,.079),vec3f(.316,.286,.292),clamp(plate*2.56-.34,0.,1.));
  let film=smoothstep(.374,.906,live+.185*seam+.103*(skin.a-.5)+.083*(tissue.y-.5));
  let cracks=smoothstep(.127,.809,seam)*(.62+.38*live);
  let rim=1.-smoothstep(.036,1.48,gap);
  var spring=0.;
  for(var i=0;i<8;i++){
     let vent=f.valves[i];
     if(vent.w<.025){continue;}
     let to=at.xz-vent.xz;
     if(dot(to,to)<1960.){
        let radius=length(to+(.7+vent.w)*(med-.5)+1.34*(tissue-.5));
        let ring=.5+.5*sin(radius*1.383-5.41*t+1.45*tissue.y);
        let diffuse=1.-smoothstep(2.86*vent.w,22.6*vent.w,radius);
        let throat=1.-smoothstep(1.7*vent.w,5.46*vent.w,radius);
        spring=max(spring,(.343+.21*seam+.18*ring)*diffuse+.377*throat);
     }
  }
  let emission=clamp(spring+film*(.336+.24*live)+cracks*.735+.181*rim+stream*.968,0.,1.);
  let color=incandescent(emission);
  let crust=cold*(.416+.62*clamp(f.sun.w,0.,1.))*(.633+.533*rip.y+.383*med.r*fine);
  let grazing=pow(clamp(1.+dot(radial,v),0.,1.),3.);
  let spec=(.028+.261*grazing)*(.177+.77*plate);
  let light=mix(crust+spec*f.sky.xyz,color,smoothstep(.018,.228,emission));
  let glow=vec3f(.146,.024,.003)*clamp((.81*live+.98*skin.a-.372),0.,1.);
  let air=1.-exp(-dist*(.000113+.00023*f.planet.y));
  return mix(light+glow,f.haze.rgb,air);
}
`
