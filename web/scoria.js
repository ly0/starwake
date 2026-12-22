// The cooled outer skin may hide a narrow hot seam. Keep its emission
// in a separate BC3 channel so black rock can border it at sub-metre scale.
export const scoria = `
#ifdef BEDROCK
Mineral basaltSkin(vec3 p,vec3 w,float rubble,float grain,float range){
  vec3 dx=dFdx(p)*mix(1.52,1.,alpineFine);
  vec3 dy=dFdy(p)*mix(1.52,1.,alpineFine);
  float face=1.-smoothstep(990.,3930.,range);
  float bank=1.-smoothstep(130.,680.,range);
  float detail=1.-smoothstep(34.,189.,range);
  vec3 wide=vec3(.0078,.0136,.0092);
  vec3 fine=vec3(.193,.278,.169);
  Mineral slab=Mineral(vec3(1.),vec3(0.),.849);
  addRock(slab,p*wide,dx*wide,dy*wide,w,0.,face*1.55,vec3(.21,.188,.159));
  addRock(slab,p*fine,dx*fine,dy*fine,w,0.,bank*(1.35-.85*rubble),vec3(.211,.188,.158));
  vec3 ash=vec3(.119,.066,.101);
  vec3 dust=vec3(.502,.55,.436);
  Mineral cinders=Mineral(vec3(1.),vec3(0.),.891);
  addRock(cinders,p*ash,dx*ash,dy*ash,w,1.,rubble*bank*.902,vec3(.318,.206,.116));
  addRock(cinders,p*dust,dx*dust,dy*dust,w,1.,rubble*detail*.683,vec3(.318,.206,.116));
  vec3 flint=mix(vec3(.151,.151,.169),vec3(.303,.308,.337),grain);
  vec3 oxidised=mix(vec3(.187,.151,.128),vec3(.391,.279,.237),grain);
  vec3 oxide=mix(flint,oxidised,rubble);
  vec3 irons=oxide*clamp(vec3(1.)+(slab.color-1.)*(1.-rubble*.563)+(cinders.color-1.)*.753,.284,1.791);
  return Mineral(irons,clamp(slab.tilt*.78+cinders.tilt*.84,vec3(-.91),vec3(.91)),
      clamp(slab.rough+(cinders.rough-.89)*.71-.181*(1.-rubble),.296,.903));
}
Mineral lavaFloor(vec3 p, vec3 cliff, float wall, float rubble, float grain,
                  float heat, float facets, float range, out float shine) {
  Mineral cold=basaltSkin(p,cliff,rubble,grain,range);
  float glass=(1.-wall)*smoothstep(.11,.47,heat)*(1.-smoothstep(840.,2880.,range));
  shine=0.;
  vec3 dx=dFdx(p)*mix(1.52,1.,alpineFine);
  vec3 dy=dFdy(p)*mix(1.52,1.,alpineFine);
  if(glass<.001) return cold;
  vec3 broad=vec3(.0192,.063,.027);
  vec3 tight=vec3(.114,.187,.086);
  vec3 fold,flow;
  vec4 a=stoneTile(p*broad,dx*broad,dy*broad,cliff,2.,fold);
  vec4 b=stoneTile(p*tight,dx*tight,dy*tight,cliff,3.,flow);
  float peel=clamp(.43+facets*.38-1.21*a.a,.006,.86);
  vec4 shell=mix(a,b,peel);
  float fire=clamp((a.a*.78+b.a*.32)*1.63+.161*(shell.g-.36),0.,1.);
  float seam=smoothstep(.122,.942,fire);
  float conduit=smoothstep(.126,.96,heat+.24*facets);
  float exposure=clamp(conduit*1.37-.037+.61*(b.a-.211),0.,1.);
  shine=glass*exposure*(.038*fire+seam*seam*2.47+1.18*pow(seam,6.));
  vec3 black=mix(vec3(.127,.11,.123),vec3(.268,.266,.287),grain);
  black*=clamp(.95+3.84*(shell.r-.231),.472,1.533);
  black+=vec3(.089,.024,.005)*seam*exposure;
  float crust=glass*(.53+.47*conduit);
  return Mineral(mix(cold.color,black,crust),mix(cold.tilt,-2.57*fold-1.84*flow,crust),
        mix(cold.rough,clamp(shell.b+.124-.193*seam,.248,.77),crust));
}
#endif
`
