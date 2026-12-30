import { side, pitch } from './cushion.js'
import { bankLight } from './thinwater.js'
import { waterAnalyzer } from './polarizer.js'
import { molten } from './meltlight.js'
export const waterOptics = `
${waterAnalyzer(true)}
@group(0) @binding(12) var cushion:texture_2d<f32>;
@group(0) @binding(5) var bedColour:texture_2d<f32>;
@group(0) @binding(6) var bedRange:texture_2d<f32>;
@group(0) @binding(7) var micro:texture_2d<f32>;
@group(0) @binding(8) var wrap:sampler;
@group(0) @binding(11) var<storage,read> rivers:array<vec4f>;
@group(0) @binding(17) var rockFlow:texture_2d<f32>;
@group(0) @binding(18) var shoreImage:texture_2d<f32>;

struct Current {
  uv:vec2f,
  path:vec2f,
  rise:vec2f,
  level:f32,
  inFlow:f32,
  rapid:f32,
  waterline:vec2f,
  travel:f32,
  launch:f32,
}
fn stream(at:vec3f)->Current{
  var out:Current;
  let altitude=f.sky.w+at.y+dot(at.xz,at.xz)/max(1.,2.*f.planet.x);
  let shrink=f.planet.x/(f.planet.x+altitude);
  var profile=f.channel;
  var normalAxis=f.crossAxis;
  var flowAxis=f.axis;
  if(f.branch.x>0.){
    let along=(dot(f.tributary.xyz,at)+f.tributary.w+f.branch.w)*shrink-f.branch.w;
    let across=(dot(f.bankSide.xyz,at)+f.bankSide.w)*shrink;
    let mid=rivers[i32(f.branch.y)+255].x;
    if(along>=0.&&along<=255.*f.branch.x&&abs(across-mid)<39.){
      profile=f.branch;normalAxis=f.bankSide;flowAxis=f.tributary;
    }
  }
  if(profile.x<=0.){return out;}
  let s=(dot(flowAxis.xyz,at)+flowAxis.w+profile.w)*shrink-profile.w;
  let span=profile.x*255.;
  if(s< -115.||s>span+115.){return out;}
  let u=clamp(s/profile.x,0.,255.);
  let i=min(i32(u),254);
  let k=u-f32(i);
  let row=i32(profile.y);
  let a=rivers[row+i];
  let b=rivers[row+i+1];
  let node=mix(a,b,k);
  let side=(dot(normalAxis.xyz,at)+normalAxis.w)*shrink-node.x;
  if(abs(side)>node.z*2.1+11.){return out;}
  let lo=rivers[row+max(0,i-1)];
  let hi=rivers[row+min(255,i+2)];
  let diff=mix((b-lo)/select(2.,1.,i==0),(hi-a)/select(2.,1.,i==254),k)/profile.x;
  let len=inverseSqrt(1.+diff.x*diff.x);
  let bank=abs(side)*len-node.z;
  let bound=1.-smoothstep(0.,9.,bank);
  let terminal=mix(1.,smoothstep(.02,4.7,node.y),profile.z);
  let extent=select(max(51.,2.2*node.z+12.),30.,row==768);
  let across=.5+.5*side/extent;
  if(s>1. && s<span-1. && across>.005 && across<.995){
    out.waterline=vec2f(s/span,profile.y/256.+across);
  }
  // At the break in slope the wet mesh turns under a transparent
  // sheet. End the depth reconstruction upstream of that edge. A
  // fragment there may sample dry rock one triangle past the last
  // surveyed cross-section, even when the ribbon completely covers it.
  if(row==768){out.launch=1.-smoothstep(2.,11.,span-s);}
  out.level=node.y;
  out.inFlow=terminal*bound;
  let fade=smoothstep(.01,37.,s)*(1.-smoothstep(span-39.,span+6.,s));
  out.path=normalize(flowAxis.xz+diff.x*normalAxis.xz);
  out.rise=flowAxis.xz*diff.y;
  out.rapid=smoothstep(.026,.15,-diff.y*len)*fade;
  out.uv=vec2f(node.w-f.haze.w,side*len);
  out.travel=node.w;
  return out;
}
// Keep profile lookup independent of the texture so flight instruments
// can query the river without loading any obstruction fields.
fn waterlineUV(uv:vec2f)->vec2f{
  let layers=f32(textureDimensions(rockFlow,0).y)/256.;
  if(layers<1. || uv.y>=layers){return vec2f(0.);}
  return vec2f(uv.x,uv.y/layers);
}
fn floorAt(p:vec2i)->f32{
  let bytes=textureLoad(bedRange,nearPixel(p),0).rgb;
  let d=dot(bytes,vec3f(16711680.,65280.,255.)/16777215.);
  return exp2(f.eye.w*d)-1.;
}
// Coordinates in metres modulo 2048. Integer cycles per tile prevent
// a phase change when a flight or a floating origin crosses a seam.
fn coast(at:vec3f)->vec3f{
  return f.origin.xyz+at.x*f.east.xyz+at.z*f.south.xyz+(f.sky.w+at.y)*f.pole.xyz;
}
fn ripple(uv:vec2f)->vec2f{
  return textureSampleLevel(micro,wrap,uv,0.).rg;
}
// Integrate short ripples over the pixel footprint projected onto the
// local water surface. Domain distortion should not create new aliases.
fn riffles(uv:vec2f,lod:f32)->vec2f{
  let wave=textureSampleLevel(micro,wrap,uv,clamp(lod,0.,6.)).rg;
  return mix(wave,vec2f(.5),smoothstep(5.5,7.5,lod));
}
fn oceanNoise(p:vec3f)->vec2f{
  let w=f.pole.xyz*f.pole.xyz;
  return w.x*ripple(p.yz)+w.y*ripple(p.zx)+w.z*ripple(p.xy);
}
fn fetchColor(field:texture_2d<f32>,pos:vec2f)->vec3f{
  let q=clamp(pos,vec2f(.5),f.extent.xy-.5);
  let c=textureSampleLevel(field,wrap,q/f.extent.xy,0.).rgb;
  return c*c;
}
@group(0) @binding(10) var surfaceMap:texture_2d<f32>;
@group(0) @binding(9) var seaMap:texture_2d_array<f32>;
// Three projections avoid the singular heading of a latitude/longitude
// tile at a pole. Convert both gradients to the local tangent frame.
fn oceanBand(m:vec3f,band:i32,lod:f32)->vec4f{
  let w=f.pole.xyz*f.pole.xyz;
  let q=m*select(1./64.,1./8.,band==1);
  let a=textureSampleLevel(seaMap,wrap,q.yz+vec2f(.34,.013),band,lod)*w.x;
  let b=textureSampleLevel(seaMap,wrap,q.zx-vec2f(.27,.57),band,lod)*w.y;
  let c=textureSampleLevel(seaMap,wrap,q.xy+vec2f(.056,.14),band,lod)*w.z;
  let gradient=vec3f(b.y+c.x,a.x+c.y,a.y+b.x);
  let norm=inverseSqrt(max(.28,dot(w,w)));
  return vec4f(dot(gradient,f.east.xyz),dot(gradient,f.south.xyz),a.zw+b.zw+c.zw)*norm;
}
fn waves(m:vec3f,spacing:f32)->vec4f{
  let lod=log2(max(.25,spacing*2.));
  let wide=oceanBand(m,0,max(0.,lod));
  let chop=oceanBand(m,1,max(0.,lod+3.));
  return wide+chop;
}
// Refraction squeezes each patch of light according to the local
// derivatives of the wave slopes. Approximate its area after tracing
// the ray back to the entry point on the moving wave field.
fn focus(m:vec3f,depth:f32,spacing:f32)->f32{
  let spread=.26*depth;
  let h=max(.096,spacing*.57);
  let ex=f.east.xyz*h;
  let ez=f.south.xyz*h;
  let base=waves(m,spacing).xy;
  let origin=m-(base.x*f.east.xyz+base.y*f.south.xyz)*spread;
  let dX=(waves(origin+ex,spacing)-waves(origin-ex,spacing)).xy*(.5*spread/h);
  let dZ=(waves(origin+ez,spacing)-waves(origin-ez,spacing)).xy*(.5*spread/h);
  let area=abs((1.+dX.x)*(1.+dZ.y)-dX.y*dZ.x);
  let caustic=min(3.6,inverseSqrt(.028+area*area));
  return (caustic-.92)*(1.-smoothstep(.08,.51,spacing))*smoothstep(0.,.72,depth)*(1.-smoothstep(10.,24.,depth));
}
fn skyLight(v:vec3f)->vec3f{
  let t=smoothstep(0.,.74,v.y);
  let u=v.xz/max(.051,v.y+.031);
  let cloud=smoothstep(.37,.68,ripple(u*.123+.00024*f.haze.w).x+.04*ripple(u*.77).y);
  let light=mix(f.haze.rgb,f.sky.rgb,t);
  let overcast=mix(light,vec3f(.83,.875,.915)*f.sun.w,t*cloud*.71);
  var color=mix(overcast*overcast,light*light,f.storm.y*.86);
  let q=project(v*112000.);
  if(!outside(q)&&depthAt(vec2i(q.xy))>108000.){
    color=mix(color,fetchColor(colorMap,q.xy),clearEdge(q.xy/f.extent.xy));
  }
  return color;
}
// Intersect a ray with either the real bottom or the visible scene.
// A crossing must survive a depth refinement and a material check.
// This rejects silhouettes of objects in front of the water and keeps
// distant sky out of the refracted image.
fn shoot(o:vec3f,d:vec3f,span:f32,under:bool,accurate:bool)->vec4f{
  var low=0.;
  var high=select(max(.24,.0031*span),clamp(span*.23,.08,4.),under);
  let count=select(select(16,24,accurate),select(8,11,accurate),under);
  let growth=select(select(1.654,1.426,accurate),1.615,under);
  for(var i=0;i<count;i++){
    var q=project(o+d*high);
    if(outside(q)||high>select(3600.,73.,under)){break;}
    var z=select(depthAt(vec2i(q.xy)),floorAt(vec2i(q.xy)),under);
    if(q.z>z+.008){
      let steps=select(3,5,accurate);
      for(var j=0;j<steps;j++){
        let mid=.5*(high+low);
        let p=project(o+d*mid);
        let midZ=select(depthAt(vec2i(p.xy)),floorAt(vec2i(p.xy)),under);
        if(p.z>midZ){high=mid;}else{low=mid;}
      }
      q=project(o+d*high);
      let p=vec2i(q.xy);
      let top=depthAt(p);
      let bed=floorAt(p);
      let margin=q.z-select(top,bed,under);
      let tolerance=.31+.026*high+.0015*q.z;
      let same=bed-top<max(.009,.000003*top);
      let found=select(same,!same,under);
      // Keep a ray at a submerged depth step in the refracted image.
      // Falling back to the original pixel would add a second outline.
      if(under && accurate && f.shoal.y>.001 && found && span<21. && q.z<558.){
        let edge=clearEdge(q.xy/f.extent.xy);
        if(margin<tolerance*.33){return vec4f(q.xy,high,edge);}
        let outer=project(o+d*low);
        let index=vec2i(outer.xy);
        let rear=floorAt(index);
        let water=depthAt(index);
        if(rear>water+max(.009,.000003*water) && rear<water+83. && rear>=bed){
          // At a silhouette the floor jumps from bed to branch. Retain
          // partial coverage on both sides of that pair of texel centres.
          let around=clamp(margin/max(.0001,margin+rear-outer.z),0.,1.);
          let coverage=smoothstep(.12,.88,around);
          let sample=mix(vec2f(p),vec2f(index),coverage)+.5;
          return vec4f(sample,mix(high,low,coverage),edge);
        }
      }
      if(found&&margin<=tolerance*1.7){
        let edge=clearEdge(q.xy/f.extent.xy);
        let weight=edge*(1.-smoothstep(tolerance*.35,tolerance*1.7,margin));
        return vec4f(q.xy,high,weight);
      }
      if(under||same){break;}
      high+=max(.4,high*.08);
    }
    low=high;
    high=high*growth+.066;
  }
  return vec4f(0.);
}
// Each visible ring can cross a cell boundary. Its maximum reach is
// half a cell, so the four adjacent cells around the nearest vertex
// contain all contributing sources, even at the edge of the chart.
fn sprayHash(v:vec3f)->vec3f{
  var s=fract(v*vec3f(.1031,.0919,.1113));
  s+=dot(s,s.yzx+33.33);
  return fract((s.xxy+s.yzz)*s.zyx);
}
fn impacts(uv:vec2f,clock:f32,intensity:f32,filterWidth:f32)->vec3f{
  var impulse=vec3f(0.);
  let start=floor(uv-.5);
  for(var i=0;i<4;i++){
    let box=start+vec2f(vec2i(i&1,i>>1));
    let key=box-256.*floor(box/256.);
    let interval=sprayHash(vec3f(key,177.31));
    let tick=clock+interval.x;
    let age=fract(tick);
    let noise=sprayHash(vec3f(key,fract(floor(tick)/137.)*137.));
    let pulse=age*(1.04+interval.z*.71);
    let amp=smoothstep(.0,.058,pulse)*(1.-smoothstep(.31,.89,pulse))
        *smoothstep(noise.z*1.26,noise.z*1.26+.09,intensity);
    let offset=uv-box-noise.xy;
    let d=length(offset);
    if(amp<=.003 || d>.492){continue;}
    let radius=.026+pulse*(.306+.132*interval.y);
    let scale=.013+.021*pulse+filterWidth;
    let q=(d-radius)/scale;
    let u=(d-radius+.069)/scale;
    let crest=q*exp2(-q*q*1.2);
    let wake=u*exp2(-u*u*1.74);
    let fade=amp*(1.-smoothstep(.401,.49,d))*(.032/scale)*(.45+interval.y);
    let gradient=(crest+.48*wake)*fade;
    let tip=exp2(-d*d*71.)*(1.-smoothstep(.01,.21,pulse));
    impulse+=vec3f(gradient*offset/max(.001,d),fade*tip);
  }
  return impulse;
}
fn raindrops(p:vec3f,spacing:f32)->vec3f{
  let a=abs(f.pole.xyz);
  let axis=select(select(2,0,a.x>a.z),1,a.y>=max(a.x,a.z));
  let uv=select(select(p.xy,p.yz,axis==0),p.xz,axis==1);
  let q=fract(uv/256.)*256.;
  let tilted=vec2f(3.*q.x+2.*q.y,-2.*q.x+3.*q.y);
  let d=impacts(q*2.,f.haze.w*1.19,f.storm.x,spacing*1.67);
  let h=impacts(tilted,f.haze.w*1.773,f.storm.x,spacing*3.);
  let dot2=d.xy+vec2f(h.x*3.-h.y*2.,h.x*2.+h.y*3.)*.205;
  let v=select(select(vec3f(dot2,0.),vec3f(0.,dot2),axis==0),vec3f(dot2.x,0.,dot2.y),axis==1);
  return vec3f(dot(f.east.xyz,v),dot(f.south.xyz,v),d.z+h.z*.8)*(1.-smoothstep(.012,.086,spacing));
}
${molten}
@group(0) @binding(15) var froth:texture_2d<f32>;
fn spindrift(uvw:vec3f,d:vec2f,lod:f32)->vec2f{
   let weight=f.pole.xyz*f.pole.xyz;
   return weight.x*textureSampleLevel(froth,wrap,uvw.yz+d,lod).rg
     +weight.y*textureSampleLevel(froth,wrap,uvw.zx+d,lod).rg
     +weight.z*textureSampleLevel(froth,wrap,uvw.xy+d,lod).rg;
}

// Resolve the broken lip, the receding foam and the small holes that
// open between patches. The advance slows as the water thins out.
fn swash(m:vec3f,t:f32,spacing:f32,depth:f32,sea:vec4f,a:vec2f,b:vec2f,grain:vec2f)->f32{
   let near=1.-smoothstep(.063,.593,spacing);
   let brine=sea.z+.31*(a.y-.5)+.132*(b.x-.5);
   let swell=sqrt(max(0.,depth+.08))-.287+.116*(a.x-.5)-brine*.511;
   let cut=smoothstep(.04,.43,-sea.w+.211*(a.y-.5));
   let surf=fract(swell*.429+t*.159+.056*(a.y-.5)+.032*(b.y-.5)+.43);
   let band=surf-.39;
   let v=grain-.5;
   let mist=oceanNoise((m*vec3f(245.,341.,382.)+vec3f(-31.,19.,28.)*t)/2048.+v.yxy*.062);
   let fault=(.121*v.x+.079*(mist.x-.5)+.077*(b.y-.5))*(.31+.69*near);
   let lip=1.-smoothstep(.005,.069+.021*cut,abs(band-fault));
   let fan=smoothstep(-.024,.09,band-fault)*(1.-smoothstep(.087,.383,band+fault));
   let thread=1.-smoothstep(.001,.032,abs(band-.247+fault));
   let shore=1.-smoothstep(.017,.196,abs(swell+.168*(v.y+mist.y-.5)-.067));
   let drift=vec2f(.097,-.049)*sin(t*.769)+vec2f(-.051,.036)*t;
   let churn=.016*sea.xy+.031*(b-.5)+.029*v+.004*(mist.x-.5);
   let prefilter=log2(max(.001,spacing*109.5));
   let pool=spindrift(m*vec3f(387.,443.,389.)/2048.,churn+drift,prefilter);
   let spray=spindrift(m*vec3f(-957.,1283.,913.)/2048.,churn*2.-drift*.83,prefilter+1.42);
   let tail=smoothstep(.02,.19,band+fault)*(1.-smoothstep(.291,.537,band));
   let cells=(.364*pool.y+.56*pool.x+.18*spray.y+.28*spray.x+.127*grain.x);
   let lace=mix(.29,clamp(cells-.163-.31*tail+.53*(mist.x-.43),0.,1.),near);
   let foam=lip*(.077+1.41*lace)+fan*lace*.762+thread*lace*.55+shore*(.046+.864*lace);
   let broken=smoothstep(.024,.96,.33*b.y+.467*a.x+.26*grain.y+.25*cut);
   return foam*broken*(1.-smoothstep(.51,2.28+1.38*a.x,depth));
}
// The first opaque pixel under the sheet can be a dorsal fin rather
// than the seabed. Keep shore breakers away from the moving silhouette.
fn swimming(at:vec3f,ray:vec3f,grain:vec2f,noise:f32,t:f32)->vec2f{
  var wake=0.;
  var mask=0.;
  for(var i=0;i<i32(f.shoal.x);i++){
     let line=f.swimmers[i*2];
     let speed=f.swimmers[i*2+1];
     let point=(at.xz-line.xy)/speed.x;
     let d2=dot(point,point);

     let y=dot(point,-line.zw);
     let x=dot(point,vec2f(line.w,-line.z));
     // A ray to a submerged flipper may enter the water many metres
     // in front of the animal. Project onto its oriented ellipsoid
     // along the same view ray instead of using a disk on the water.
     let lateral=vec2f(line.w,-line.z);
     let axis=vec3f(.213,.143,.364);
     let origin=vec3f(x,y,(at.y-speed.w)/speed.x)*axis;
     let direction=normalize(vec3f(dot(ray.xz,lateral),dot(ray.xz,-line.zw),ray.y)*axis);
     let nearest=length(origin-direction*min(0.,dot(origin,direction)));
     mask=max(mask,1.-smoothstep(.93,1.51,nearest));
     if(d2>1110.){continue;}
     if(y< -5.3||y>29.){continue;}
     let eddy=sin(3.29*y+1.33*x+2.71*t+1.13*noise);
     let pattern=.41*noise+.4*grain.r+.19*grain.g+.054*eddy;
     let run=max(0.,y+3.93);
     let off=abs(x)-.38-.272*run+.411*(noise-.5);
     let bow=(1.-smoothstep(.033,.28+run*.068,abs(off)))*
       smoothstep(-4.93,-1.78,y)*(1.-smoothstep(3.,17.,y));
     let drag=x-.731*speed.z-.554*(noise-.5);
     let tail=(1.-smoothstep(.21,1.069+run*.031,abs(drag)))*
       smoothstep(2.86,5.46,y)*(1.-smoothstep(6.19,24.,y));
     let shoulder=(1.-smoothstep(.24,.81,abs(abs(x)-.56)))*
       smoothstep(-4.7,-2.9,y)*(1.-smoothstep(-1.,3.1,y));
     let bubbles=smoothstep(.433,.697,pattern);
     wake=max(wake,speed.y*(.14+.86*bubbles)*(.85*bow+.62*tail+.45*shoulder));
  }
  return vec2f(mask,wake);
}
${bankLight}
fn freeWater(pixel:vec2i,limit:f32) ->bool{
  return floorAt(pixel)>limit &&
         min(min(floorAt(pixel+vec2i(-1,-1)),floorAt(pixel+vec2i(1,-1))),
             min(floorAt(pixel+vec2i(-1,1)),floorAt(pixel+vec2i(1,1))))>limit;
}
// The reflected camera reverses screen right. A point on a flat
// surface projects to exactly (1-u,v). Project the displaced point
// and a short segment of the reflected ray in the real camera frame.
// This keeps the distortion aligned when the lander banks or zooms.
fn shoreline(screen:vec2f,o:vec3f,at:vec3f,ray:vec3f,spacing:f32,altitude:f32)->vec4f{
  let d=length(o);
  if(f.waterPlane.y<=.001 || d>5800.){return vec4f(0.);}
  let slope=abs(altitude-f.waterPlane.x);
  let coverage=f.waterPlane.y*(1.-smoothstep(1.27,2.51,slope))*(1.-smoothstep(2930.,5750.,d));
  if(coverage<.001){return vec4f(0.);}
  let adjusted=o+vec3f(0.,2.*(f.waterPlane.x-f.sky.w-at.y),0.);
  let reflected=ray*vec3f(1.,-1.,1.);
  let halfRay=project(adjusted+reflected*d*.25);
  if(halfRay.z<.1){return vec4f(0.);}
  let offset=halfRay.xy-project(o).xy;
  let p=((screen+offset)/f.extent.xy-.5)/f.waterPlane.z+.5;
  let weight=coverage*clearEdge(p);
  if(weight<=.001){return vec4f(0.);}
  let uv=vec2f(1.-p.x,p.y);
  let dims=vec2f(textureDimensions(shoreImage));
  let pad=min(vec2f(.5),2.5/dims);
  let focus=clamp(uv,pad,1.-pad);
  var color=textureSampleLevel(shoreImage,wrap,focus,0.).rgb;
  if(f.right.w==1.){
    let size=(.53+1.32*smoothstep(.023,1.8,spacing)+.53*f.storm.x)/dims;
    let a=size*vec2f(.53,.96);
    let b=size*vec2f(-.74,.61);
    let cone=textureSampleLevel(shoreImage,wrap,focus+a,0.).rgb+
             textureSampleLevel(shoreImage,wrap,focus-a,0.).rgb+
             textureSampleLevel(shoreImage,wrap,focus+b,0.).rgb+
             textureSampleLevel(shoreImage,wrap,focus-b,0.).rgb;
    color=mix(color,.25*cone,.51);
  }
  return vec4f(color,weight);
}

fn water(screen:vec2f,z:f32,raw:vec3f)->vec4f{
  let pixel=vec2i(screen);
  let floorZ=floorAt(pixel);
  let gap=floorZ-z;
  let coastOrBank=f.planet.z==0.||f.planet.z==7.;
  if(gap<max(.002,.000002*z)){
    // An MSAA silhouette can contain both rock and water colour while
    // the winning depth sample still belongs to the dry foreground.
    // Only remove the residual film where the two captures disagree.
    if(coastOrBank && z<780. && abs(gap)<.009){
      let bed=textureLoad(bedColour,pixel,0).rgb;
      let delta=abs(raw-bed);
      if(max(max(delta.x,delta.y),delta.z)>.003){
        return vec4f(bed,f.forward.w*(1.-smoothstep(350.,780.,z)));
      }
    }
    return vec4f(0.);
  }
  let accurate=f.right.w==1.;
  let line=sight(screen);
  let o=line*z;
  let dist=length(o);
  let v=o/dist;
  let at=o+f.eye.xyz;
  let altitude=at.y+f.sky.w+dot(at.xz,at.xz)/max(1.,2.*f.planet.x);
  // A transparent object rendered after the sea must keep its own material.
  let river=stream(at);
  let surfaceError=min(abs(altitude),abs(altitude-river.level));
  if(surfaceError>1.65+dist*.0012){return vec4f(0.);}
  // Use a single transmitted image when a swimmer is near the camera.
  // Blending the unbent view back in would double every submerged feature.
  let observe=f.pole.w*(1.-smoothstep(12.,77.,dist));
  let blend=f.forward.w*(1.-smoothstep(3000.,9100.,dist))*(1.-smoothstep(2400.,5600.,f.sky.w));
  let optics=blend*(1.-river.launch);
  if(optics<.001){return vec4f(0.);}
  let t=f.haze.w;
  let m=coast(at);
  let radial=normalize(vec3f(at.x,f.planet.x+f.sky.w+at.y,at.z));
  let spacing=(2.*z*f.extent.w/f.extent.y)*inverseSqrt(max(.09,-dot(v,radial)));
  if(f.planet.z==2.){return vec4f(magma(at,spacing,dist,v,radial,gap),blend*smoothstep(.002,.023,gap));}
  let a=oceanNoise((m*vec3f(4.,6.,5.)+vec3f(7.,-2.,4.)*t)/2048.);
  let b=oceanNoise((m*vec3f(23.,37.,29.)+vec3f(-9.,13.,7.)*t)/2048.+a.xyx*.035);
  let grain=oceanNoise((m*vec3f(110.,168.,141.)+vec3f(23.,-17.,16.)*t)/2048.+b.yxy*.037);
  // Keep both parts of waves() for the transmission filter below.
  let waterLod=log2(max(.25,spacing*2.));
  let swellBand=oceanBand(m,0,max(0.,waterLod));
  let rippleBand=oceanBand(m,1,max(0.,waterLod+3.));
  let sea=swellBand+rippleBand;
  var tilt=sea.xy+.067*(a-.5)+.096*(b-.5)*(1.-smoothstep(.21,1.26,spacing))+.131*(grain-.5)*(1.-smoothstep(.044,.29,spacing));
  let windSlopes=tilt;
  // The two octaves are sampled in seconds down the thalweg and
  // metres across it. Thin bright streaks accelerate in the rapids.
  var whitewater=0.;
  var abutment=0.;
  let current=river.inFlow;
  if(current>.001){
    let riffle=river.rapid;
    var obstacle=vec4f(0.);
    let wetUV=waterlineUV(river.waterline);
    if(wetUV.x>0.){
      obstacle=textureSampleLevel(rockFlow,wrap,wetUV,0.);
      obstacle.g=(obstacle.g*255.-128.)/26.;
    }
    let spill=obstacle.r;
    let lee=obstacle.b;
    let rush=obstacle.a;
    abutment=current*smoothstep(.025,.63,spill+.28*rush);
    let q=river.uv-vec2f(0.,obstacle.g);
    let warp=oceanNoise(m*vec3f(46.,43.,61.)/2048.);
    let span=spacing*inverseSqrt(max(.21,-dot(v,radial)));
    let level=log2(max(.03125,span*256.));
    let chop=1.-smoothstep(.01,.25,span);
    let eddies=riffles(q*vec2f(.073,.036)+.32*warp+.088*(grain-.5)*chop,level-3.88);
    let jet=riffles(q*vec2f(.291,.14)+.21*eddies+.146*b,level-2.24);
    let streak=riffles(q*vec2f(.71,.34)+.22*jet+.14*b+.11*(grain-.5)*chop,level-1.);
    let curl=riffles(q*vec2f(1.317,.85)+.17*streak+.13*(grain-.5)*chop,level-.07);
    let streaks=(jet-.5)*.52+(streak-.5)*.74+(curl-.5)*.46;
    let crossFlow=vec2f(-river.path.y,river.path.x);
    let moving=(river.path*streaks.x+crossFlow*streaks.y)*(.105+.201*riffle)*(1.+rush*.691+spill*.77);
    let patterned=moving*(1.-smoothstep(.04,.51,spacing));
    let filtered=sea.xy+.057*(a-.5)+.071*(b-.5)*(1.-smoothstep(.15,.95,span))+.089*(grain-.5)*chop;
    // In a lee pocket the surface rolls back toward the rock. Keep
    // this phase in metres, independent of the main channel speed.
    // Advect in the channel's own coordinates. Integrating time along
    // a per-texel tangent stretches even a gentle turn into a comb.
    let pool=vec2f(river.travel*.3125+fract(t*.09375),river.uv.y*.142);
    let pocket=riffles(pool+.221*warp+vec2f(.119,-.084)*jet.g,level-2.61);
    let rolls=(.119*(pocket-.5)+.06*(warp-.5))*(1.-smoothstep(.05,.84,spacing));
    let crest=river.path*spill*(.11+.15*(curl.x-.5))+crossFlow*(.068*obstacle.g);
    tilt=mix(tilt,mix(filtered*(.55+riffle*.44)+patterned+crest,rolls,.827*lee),current);
    let shoal=smoothstep(.24,.68,.78*warp.g+.43*a.y-.22*warp.r);
    let seams=(1.-smoothstep(.14,1.,abs(eddies.x-.5)*4.))*shoal;
    let fizz=smoothstep(.43,.8,.16*jet.r+.38*streak.g+.27*curl.r+.19*grain.g);
    let tuft=.44*jet.r+.27*streak.g+.37*curl.x+.21*grain.x-.091;
    let air=smoothstep(.386,.669,tuft+spill*.126);
    var flecks=.54;
    if((spill+lee+rush)>.006 && span<.226){
      // Advection is in travel time along the bent channel. The two
      // bands use a single period in time even as the reach steepens.
      let d=vec2f(.036,-.047)*(pocket-.5)+.032*(jet-.5)+.018*(streak-.5);
      let contact=vec2f(river.travel-fract(t*.125)*8.,q.y);
      let churn=textureSampleLevel(froth,wrap,contact*vec2f(.5,.183)+d,level-1.1).rg;
      let burst=textureSampleLevel(froth,wrap,contact*vec2f(1.125,.448)-d*1.36,level+.17).rg;
      let fizzles=.52*churn.x+.65*churn.y+.37*burst.y+.24*burst.x;
      flecks=mix(clamp(fizzles-.24+.47*(grain.x-.42),.01,1.12),.54,smoothstep(.072,.226,span));
    }
    let crestFoam=spill*(.19+1.07*flecks)*(.094+.87*air+.31*fizz)*(.68+.378*riffle)+.19*rush*fizz*flecks;
    let trough=lee*smoothstep(.554,.81,.38*pocket.x+.41*pocket.y+.27*grain.x)*.249;
    whitewater=current*((1.-.863*lee)*mix(fizz,.33,smoothstep(.05,.42,span))*(.036+.95*seams)*(.011+.97*riffle)+(crestFoam+trough)*(1.-smoothstep(.54,1.53,span)));
  }
  var splash=0.;
  if(f.storm.x>.003 && spacing<.096){
    let drops=raindrops(m,spacing);
    tilt+=drops.xy*.211;
    let rim=dot(drops.xy,vec2f(.82,.57));
    splash=.397*drops.z+.32*rim+.218*abs(rim)+.105*length(drops.xy);
  }
  var blown=0.;
  if(f.impact.x<1000.){
    let toGrid=mat2x2f(f.impact.z,f.impact.w,-f.impact.w,f.impact.z);
    let offset=(a-.5)*2.71+(b-.5)*1.58+(grain-.5)*.36;
    let uv=vec2f(.5)+(f.impact.xy+toGrid*(at.xz+offset))/${(side * pitch).toFixed(3)};
    let cover=1.-smoothstep(.405,.485,max(abs(uv.x-.5),abs(uv.y-.5)));
    if(cover>.001){
       let dx=vec2f(1./${side}.,0.);
       let x0=textureSampleLevel(cushion,wrap,uv-dx.xy,0.).x;
       let x1=textureSampleLevel(cushion,wrap,uv+dx.xy,0.).x;
       let y0=textureSampleLevel(cushion,wrap,uv-dx.yx,0.).x;
       let y1=textureSampleLevel(cushion,wrap,uv+dx.yx,0.).x;
       let bend=transpose(toGrid)*vec2f(x1-x0,y1-y0)/${(pitch * 2).toFixed(4)};
       let wash=textureSampleLevel(cushion,wrap,uv,0.);
       let eddy=mix(b,grain,.71);
       let gust=cover*wash.w;
       tilt+=cover*bend+gust*(eddy-.5)*.49;
       let crest=smoothstep(.38,.695,.54*grain.x+.36*a.y+.42*b.x-.16+.37*wash.y-.19*(a.x-b.y));
       blown=cover*clamp(wash.z*.82+wash.w*.48,0.,1.)*(.072+.92*crest);
    }
  }
  let crest=slope(pixel,o);
  let swell=select(radial,crest,crest.y>.97&&dist<620.);
  let down=normalize(radial-vec3f(river.rise.x,0.,river.rise.y));
  let waterNormal=mix(swell,down,current*select(.91,.62,crest.y>.941&&dist<620.));
  let n=normalize(waterNormal+vec3f(-tilt.x,0.,-tilt.y));
  let noV=saturate(dot(-v,n));
  let f0=.02037;
  let fresnel=f0+(1.-f0)*pow(1.-noV,5.);
  // Use the change of height *relative to the local stage* along the
  // viewing ray. Looking uphill and downhill at the same thin layer
  // gives different ray lengths. Normalising would lose the grade.
  let contactNormal=radial-current*vec3f(river.rise.x,0.,river.rise.y);
  let incidence=clamp(dot(-v,contactNormal),.027,1.35);
  // Undo the vertical compression of the virtual seabed for absorption
  // and caustics. The ray still travels in metres through physical water.
  let k=clamp(.75*incidence*inverseSqrt(.4375+.5625*incidence*incidence),.26,.75);
  let bending=f.shoal.y*(1.-smoothstep(440.,940.,dist))*(1.-current);
  let flatten=mix(1.,k,bending);
  let visibleDepth=gap*length(line)*incidence;
  let depth=visibleDepth/flatten;
  let light=f.sun.xyz;
  let sun=smoothstep(-.017,.17,light.y);
  let lit=clamp(max(raw.g,raw.b)*1.89,.33,1.);
  let sky=f.sun.w;
  let bright=sun*lit*(1.-.921*f.storm.y)*cloudLight(at,altitude);
  let sunColor=mix(vec3f(1.,.38,.12),vec3f(1.,.91,.73),smoothstep(.016,.67,light.y));
  let ray=reflect(v,n);
  var mirror=skyLight(ray);
  // In a gorge, a grazing reflected ray that exits the viewport
  // sees dark banks below the skyline instead of a white horizon.
  mirror=mix(mirror,mirror*vec3f(.17,.256,.247),current*(1.-smoothstep(-.05,.38,ray.y)));
  let image=shoreline(screen,o,at,ray,spacing,altitude);
  if(image.w<.99 && dist<2800.&&ray.y>-.023){
    let hit=shoot(o+radial*.05,ray,z,false,accurate);
    if(hit.w>.001){
      var scene=fetchColor(colorMap,hit.xy);
      if(current>.02 && accurate){
        // A cone for unresolved facets. Keep a strong central ray so
        // the silhouette of an individual tree survives at the bank.
        let blur=min(4.,.55+hit.z*.022+spacing*4.);
        let d=blur*vec2f(.46,1.);
        let e=blur*vec2f(.75,-.66);
        let avg=.25*(fetchColor(colorMap,hit.xy+d)+fetchColor(colorMap,hit.xy-d)
                  +fetchColor(colorMap,hit.xy+e)+fetchColor(colorMap,hit.xy-e));
        scene=mix(scene,avg,current*(.44+.28*smoothstep(.01,.31,spacing)));
      }
      mirror=mix(mirror,scene,hit.w*(1.-smoothstep(1560.,2800.,dist)));
    }
  }
  mirror=mix(mirror,image.rgb,image.w);
  // The ellipsoid follows the real dive. Undo the compression of the
  // apparent image before testing it. Keep the calm layer around the
  // swimmer in the same space as the rest of the shallows.
  let swimmerRay=normalize(vec3f(v.x,v.y/flatten,v.z));
  var passage=vec2f(0.);
  if(dist<277. && f.shoal.x>.5){
     let small=ripple(m.xz*.544+sea.xy*.077+vec2f(.047,-.064)*t);
     passage=swimming(at,swimmerRay,grain.xy,small.x,t);
  }
  var school=0.;
  if(dist<173.&&accurate&&f.shoal.z>0.&&f.valves[2].x>0.&&bending>.01){
     let depthToLane=(1.89+altitude/flatten)/max(.13,-dot(swimmerRay,radial));
     let medium=vec4f(at+swimmerRay*depthToLane,1.);
     let place=vec2f(dot(f.valves[0],medium),dot(f.valves[1],medium))*f.valves[2].x;
     school=textureSampleLevel(basalt,wrap,place+.5,0,1.).r;
  }
  let calm=passage.x*(.61+.39*smoothstep(0.,.36,f.pole.w));
  // Reserve the sharpest slopes for specular glints. When the
  // shelf fills the lens, refracting every capillary wave at full
  // strength folds the image of the sand back on itself. Use the
  // existing bands, preserving the separate wake and rain terms.
  // The footprint must not jump at a silhouette in the bed image.
  let footprint=bending*(1.-smoothstep(.022,.156,spacing));
  var transmissionNormal=n;
  if(footprint>0.){
    let bandSlope=.4*swellBand.xy+.12*rippleBand.xy+.02*(windSlopes-sea.xy);
    let slope=bandSlope+(tilt-windSlopes);
    let facet=normalize(radial-vec3f(slope.x,0.,slope.y));
    transmissionNormal=normalize(mix(n,facet,footprint));
  }
  let through=normalize(mix(refract(v,transmissionNormal,.75),swimmerRay,.987*calm));
  var travel=depth/max(.111,-dot(through,radial));
  var spot=fetchColor(bedColour,screen);
  if(travel<45.&&dist<1750.){
    let virtualDirection=through+vec3f(0.,(flatten-1.)*through.y,0.);
    var hit=shoot(o,virtualDirection,travel,true,accurate);
    if(school>.05){
       // A pelagic swimmer is not a vertical column extending to the bed.
       // Test a shallow slice first, using a smoother normal for the short
       // path. Otherwise let the ray through to the original bottom.
       // A finite footprint at the shallow slice resolves the long
       // swell without aliasing the tiny capillary highlights on fins.
       let swellOnly=oceanBand(m,0,max(1.75,log2(max(.25,spacing*2.)))).xy;
       let facet=normalize(radial+vec3f(-swellOnly.x,0.,-swellOnly.y));
       let nearRay=normalize(mix(refract(v,normalize(mix(facet,n,.07)),.75),swimmerRay,.987*calm));
       let d=nearRay*vec3f(1.,flatten,1.);
       let entry=max(.06,-dot(d,radial));
       let vStep=max(dot(d,f.forward.xyz),.1);
       let nearLength=(altitude+1.89*flatten)/entry;
       let image=project(o+d*nearLength);
       let zNear=floorAt(vec2i(image.xy));
       let cutoff=z+(altitude+2.76*flatten)/entry*vStep;
       let lineLength=max(.08,dot(virtualDirection,f.forward.xyz));
       let wide=z+(altitude+2.76*flatten)/max(.06,-dot(virtualDirection,radial))*lineLength;

       if(!outside(image) && zNear>z+.03 && zNear<cutoff){
         hit=mix(hit,vec4f(image.xy,(zNear-z)/vStep,1.),school);
       } else if(!freeWater(vec2i(hit.xy),wide+.08) || (!freeWater(pixel,wide)&&hit.w<.997)){
         var t0=(altitude+5.5*flatten)/max(.08,-dot(virtualDirection,radial));
         var best=vec4f(0.);
         for(var j=0;j<4;j++){
           let bg=project(o+virtualDirection*t0);
           if(outside(bg)){break;}
           let behind=floorAt(vec2i(bg.xy));
           if(freeWater(vec2i(bg.xy),wide+.15)){
             best=vec4f(bg.xy,t0,1.);
             t0=(behind-z)/lineLength;
           }else{t0+=.75;}
         }
         if(best.w<.5){
           let missing=project(o+virtualDirection*t0);
           for(var k=0;k<8;k++){
             let angle=f32(k)*2.4;
             let uv=missing.xy+vec2f(cos(angle),sin(angle))*(4.+5.*f32(k));
             if(freeWater(vec2i(uv),wide+.15)){
               best=vec4f(uv,t0,1.);break;
             }
           }
         }
         if(best.w>.5){hit=mix(hit,best,school);}
       }
    }
    let weight=hit.w*(1.-smoothstep(28.,45.,travel))*(1.-smoothstep(1150.,1750.,dist));
    if(weight>.001){
      travel=mix(travel,hit.z,weight);
      var transmitted=fetchColor(bedColour,hit.xy);
      if (bending>.015 && accurate && dist<770.){
        // A subpixel footprint attenuates one-frame pinpricks between
        // branches without masking the outline of a large formation.
        let dx=vec2f(.55,.24);
        let dy=vec2f(-dx.y,dx.x);
        let cone=.25*(fetchColor(bedColour,hit.xy-dx)+fetchColor(bedColour,hit.xy+dx)
                     +fetchColor(bedColour,hit.xy-dy)+fetchColor(bedColour,hit.xy+dy));
        transmitted=mix(transmitted,cone,.58*bending);
      }
      spot=mix(spot,transmitted,weight);
    }
  }
  let vertical=travel*max(.111,-dot(through,radial));
  if(vertical<28.&&spacing<.71&&sun>0.){
    let beam=refract(-light,radial,.75);
    let entry=at+travel*through-beam*vertical/max(.14,-dot(beam,radial));
    let concentration=focus(coast(entry),vertical,spacing);
    spot+=sunColor*bright*concentration*(spot+.141)*.68*(1.-.61*calm);
  }
  let teal=exp(-vertical*.094);
  let ocean=mix(vec3f(.0025,.047,.083),vec3f(.029,.306,.235),teal);
  let glacial=mix(vec3f(.003,.036,.049),vec3f(.025,.193,.152),exp(-vertical*.158));
  let scatter=mix(ocean,glacial,current);
  let clearWater=(1.-smoothstep(7.,22.,vertical))*bending;
  let attenuation=mix(vec3f(.335,.129,.089),vec3f(.255,.110,.077),clearWater);
  let transmission=exp(-attenuation*travel*(1.-.716*observe));
  let internal=mix(scatter*sky*(.35+.65*lit),max(spot,vec3f(0.)),transmission);
  // Isotropic GGX distribution with a filtered roughness for long views.
  let halfway=normalize(light-v);
  var film=fresnel;
  var glint=fresnel;
  // The environment uses the wave normal. Only a facet half way
  // between the light and the eye can send the sun into the lens.
  if(f.shoal.w!=0.){
    film*=polarized(-v,n,f.up.xyz,f.shoal.w);
    glint*=polarized(-v,halfway,f.up.xyz,f.shoal.w);
  }
  var rgb=mix(internal,mirror*1.21,saturate(film));
  let noH=saturate(dot(n,halfway));
  let noL=saturate(dot(light,n));
  let alpha=.029+.059*f.storm.x+current*river.rapid*.049+.037*smoothstep(.05,1.56,spacing)+.019*a.x;
  let root=1.+noH*noH*(alpha*alpha-1.);
  let distribution=alpha*alpha/(3.14159*root*root);
  let specular=distribution*glint*noL*bright/(.192+2.1*noV);
  rgb+=sunColor*specular/(1.+.74*specular);
  // A colony intercepts transmitted light, but a wave breaks over the
  // underlying shelf. Fade the estimate where colonies meet wet sand.
  var surfDepth=mix(depth,vertical,bending);
  // Fins intercept the refracted ray. The shelf under this lane has
  // been sounded to at least 3.54 metres and cannot generate breakers.
  surfDepth=mix(surfDepth,max(surfDepth,3.54),school*bending);
  if(f.shoal.z>0. && bending>.001 && surfDepth<3.73){
     let coord=vec4f(at,1.);
     let disk=vec2f(dot(f.valves[0],coord),dot(f.valves[1],coord))*f.shoal.z;
     if(max(abs(disk.x),abs(disk.y))<.499){
       let base=textureSampleLevel(basalt,wrap,disk+.5,0,0.).r*(255./32.);
       surfDepth=mix(surfDepth,max(base,surfDepth),bending*smoothstep(.25,.55,surfDepth));
     }
  }
  let breaker=sin(surfDepth*4.1-t*2.3+a.y*3.9+sea.z*17.);
  let surge=surfDepth-1.52*sea.z-.29*breaker;
  let runup=1.-smoothstep(.17,1.32+1.6*(a.x-.5),surge);
  let bubbles=ripple(m.xz*vec2f(.625,.8125)+sea.xy*.12+vec2f(.12,-.14)*t);
  let foamPattern=.44*grain.x+.41*b.y+.39*(bubbles.x-.5)+.29*a.y-.14*sea.w;
  let wash=runup*smoothstep(.586,.806,foamPattern);
  var lather=wash*(.47+.29*current);
  if(f.planet.z==0.&&surfDepth<3.73&&dist<1350.&&current<1.){
    let lace=swash(m,t,spacing,surfDepth,sea,a,b,grain);
    lather=mix(lace,lather,max(current,smoothstep(639.,1350.,dist)));
  }
  var edge=1.;
  var broken=1.;
  if(f.planet.z==7. && depth<1.82 && dist<780.){
    let pockets=smoothstep(.235,.757,.37*b.y+.42*bubbles.g+.25*grain.y);
    let skin=bankSkin(depth,dist,t,river.travel,river.uv.y,a.x,b.x,grain.y,pockets,abutment);
    edge=skin.x;
    broken=skin.y;
    lather=mix(lather,.127*lather+.56*skin.z,skin.w);
  }
  let foam=blown+passage.y+broken*whitewater+(1.-.966*passage.x)*lather+smoothstep(.86,1.61,-sea.w)*smoothstep(.54,.81,b.x+.1*grain.y)*.26;
  rgb=mix(rgb,vec3f(.87,.96,.92)*sky*(.19+.81*lit),clamp(foam,0.,.87)*(1.-smoothstep(410.,1750.,dist)));
  let sheen=clamp(.184*f.storm.x+.088*f.storm.y,0.,1.);
  rgb=mix(rgb,mix(internal,mirror,.34),sheen);
  rgb+=vec3f(.123,.128,.136)*splash*sky;
  let air=1.-exp(-max(0.,dist-69.)*f.origin.w);
  if(edge<1.){
    rgb=mix(fetchColor(bedColour,screen),rgb,edge);
  }
  if(f.planet.z==0.&&depth<.24&&dist<520.){
    // Fade from the captured wet sand, not the raw lake pass, at the
    // exact screen-space contact. Never sample behind a foreground rock.
    let rim=smoothstep(.004,.093+.045*grain.x,depth);
    let coat=mix(rim,1.,smoothstep(271.,520.,dist));
    rgb=mix(fetchColor(bedColour,screen),rgb,coat);
  }
  let color=sqrt(max(rgb,vec3f(0.)));
  // At the waterline the depth fade above already resolves against
  // wet sand or rock. Fading the correction again here would expose a
  // strip of the coarse water pass in the last few centimetres.
  let wet=mix(smoothstep(.002,.028,gap),1.,select(0.,1.-smoothstep(350.,780.,dist),coastOrBank));
  return vec4f(mix(color,f.haze.xyz,air*f.planet.y),optics*wet);
}
`
