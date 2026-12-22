// Resolve two kinds of air in front of the first solid. Use the
// temperature lattice for the low sheet. Trace a second, tapering volume
// above each physical vent where hot gas rises through the cooler air.
export const eddies = `
@group(0) @binding(8) var meltField:texture_2d_array<f32>;
@group(0) @binding(9) var updraft:texture_storage_2d<rgba16float,write>;

fn smokeAt(vent:vec4f,ray:vec3f,limit:f32)->vec2f {
   let wind=vec3f(.216,1.,-.084);
   let offset=vent.xyz-f.eye.xyz;
   let local=offset.xz-wind.xz*offset.y;
   let slope=ray.xz-wind.xz*ray.y;
   let band=dot(slope,slope);
   let projection=dot(slope,local);
   let strength=clamp(vent.w,.237,1.83);
   let height=65.+strength*56.;
   let range=min(limit,1150.);
   let nearest=clamp(projection/max(.000001,band),0.,range);
   let separation=local-slope*nearest;
   if(dot(separation,separation)>67.*67.){return vec2f(0.);}
   // Intersect a slanted cylinder and trim the two ends against its
   // foot and cap. The broad phase also works for a vertical view.
   let bound=62.;
   let disc=projection*projection-band*(dot(local,local)-bound*bound);
   if(disc<0.){return vec2f(0.);}
   var a=0.;
   var b=range;
   if(band>.00001){
     let halfChord=sqrt(disc);
     a=max(a,(projection-halfChord)/band);
     b=min(b,(projection+halfChord)/band);
   }
   if(abs(ray.y)>.000001){
     let low=offset.y/ray.y;
     let high=(offset.y+height)/ray.y;
     a=max(a,min(low,high));b=min(b,max(low,high));
   }
   if(b<=a){return vec2f(0.);}
   let march=(b-a)/13.;
   let t=f.haze.w;
   var smoke=0.;
   var heat=0.;
   for(var i=0;i<13;i++){
      let dist=a+(f32(i)+.5)*march;
      let p=ray*dist-offset;
      let h=p.y;
      let rel=clamp(h/height,0.,1.);
      let u=p.xz-h*wind.xz;
      let wav=vec2f(h*.69-t*3.2,h*.75-t*4.);
      let billow=textureSampleLevel(weather,linearRepeat,(u+wav)*.009765625,0.).rg;
      let away=u-(billow-.5)*(14.+rel*53.);
      let r=7.9+4.16*strength+h*.242;
      let x=dot(away,away)/(r*r);
      let shape=(1.-smoothstep(.01,1.155,x))*(1.-smoothstep(.59,1.,rel))*smoothstep(-.25,5.,h);
      let fragments=textureSampleLevel(weather,linearRepeat,(u+vec2f(h*.38,-h*.752+t*5.32))*.029296875+billow*.114,0.).rg;
      let pockets=smoothstep(.268,.66,.56*billow.x+.444*fragments.y+.216*(fragments.x-.5));
      let amount=shape*(.083+.92*pockets)*(.31+strength*.87);
      let depth=amount*march;
      smoke+=depth;
      heat+=depth*exp(-h*.09);
   }
   return vec2f(heat,smoke)*(1.-smoothstep(700.,965.,length(offset)));
}
`
export const currents = `
fn convection(ray:vec3f,limit:f32)->vec3f {
   let h=f.sky.w+f.eye.y;
   let stop=min(limit,442.);
   let t=f.haze.w;
   var first=0.;
   var last=stop;
   if(abs(ray.y)>.000001){
      let ceiling=(35.-h)/ray.y;
      let foot=-h/ray.y;
      first=max(0.,min(ceiling,foot));
      last=min(stop,max(ceiling,foot));
   }
   var distortion=0.;
   var glow=0.;
   if(last>first && h<480.){
      let march=(last-first)/12.;
      for(var i=0;i<12;i++){
         let s=first+(f32(i)+.5)*march;
         let sampleAt=f.eye.xyz+ray*s;
         let above=max(0.,sampleAt.y+f.sky.w);
         let local=vec2f(dot(f.axis.xyz,sampleAt)+f.axis.w,dot(f.crossAxis.xyz,sampleAt)+f.crossAxis.w);
         let bath=textureSampleLevel(meltField,linearRepeat,local/1024.+.5,0,0.);
         let fade=1.-smoothstep(330.,456.,max(abs(local.x),abs(local.y)));
         let film=exp(-above*.109)*fade*smoothstep(.226,.68,bath.z)*bath.w;
         let addr=f.channel.yz+local;
         let airFlow=textureSampleLevel(weather,linearRepeat,addr*.0078125+vec2f(t*-.017,above*.021-t*.074),0.).rg;
         let twist=textureSampleLevel(weather,linearRepeat,addr*.0625+vec2f(above*.17-t*.57,above*.015-t*.066)+airFlow*.089,0.).rg;
         let delta=film*march*(.85+.52*airFlow.y);
         glow+=delta;
         distortion+=delta*(twist.y-.5)*smoothstep(4.,43.,s);
      }
   }
   var plume=vec2f(0.);
   for(var j=0;j<8;j++){
      if(f.valves[j].w>.0001){
         plume+=smokeAt(f.valves[j],ray,limit);
      }
   }
   let rho=f.planet.y;
   return vec3f(clamp(distortion*.338,-3.7,3.7),1.-exp(-glow*.004-plume.x*.037),1.-exp(-plume.y*.026))*rho;
}
`
