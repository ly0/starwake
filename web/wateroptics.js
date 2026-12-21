export const waterOptics = `
@group(0) @binding(5) var bedColour:texture_2d<f32>;
@group(0) @binding(6) var bedRange:texture_2d<f32>;
@group(0) @binding(7) var micro:texture_2d<f32>;
@group(0) @binding(8) var wrap:sampler;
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
  var color=overcast*overcast;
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
fn water(screen:vec2f,z:f32,raw:vec3f)->vec4f{
  let pixel=vec2i(screen);
  let floorZ=floorAt(pixel);
  let gap=floorZ-z;
  if(gap<max(.002,.000002*z)){return vec4f(0.);}
  let accurate=f.right.w==1.;
  let line=sight(screen);
  let o=line*z;
  let dist=length(o);
  let v=o/dist;
  let at=o+f.eye.xyz;
  let altitude=at.y+f.sky.w+dot(at.xz,at.xz)/max(1.,2.*f.planet.x);
  // A transparent object rendered after the sea must keep its own material.
  if(abs(altitude)>1.65+dist*.0012){return vec4f(0.);}
  // Keep the near-camera transparency and wake of a tracked swimmer.
  let observe=f.pole.w*(1.-smoothstep(12.,77.,dist));
  let blend=f.forward.w*(1.-1.93*observe)*(1.-smoothstep(3000.,9100.,dist))*(1.-smoothstep(2400.,5600.,f.sky.w));
  if(blend<.001){return vec4f(0.);}
  let t=f.haze.w;
  let m=coast(at);
  let radial=normalize(vec3f(at.x,f.planet.x+f.sky.w+at.y,at.z));
  let spacing=(2.*z*f.extent.w/f.extent.y)*inverseSqrt(max(.09,-dot(v,radial)));
  let a=oceanNoise((m*vec3f(4.,6.,5.)+vec3f(7.,-2.,4.)*t)/2048.);
  let b=oceanNoise((m*vec3f(23.,37.,29.)+vec3f(-9.,13.,7.)*t)/2048.+a.xyx*.035);
  let grain=oceanNoise((m*vec3f(110.,168.,141.)+vec3f(23.,-17.,16.)*t)/2048.+b.yxy*.037);
  let sea=waves(m,spacing);
  var tilt=sea.xy+.067*(a-.5)+.096*(b-.5)*(1.-smoothstep(.21,1.26,spacing))+.131*(grain-.5)*(1.-smoothstep(.044,.29,spacing));
  let crest=slope(pixel,o);
  let swell=select(radial,crest,crest.y>.97&&dist<620.);
  let n=normalize(swell+vec3f(-tilt.x,0.,-tilt.y));
  let noV=saturate(dot(-v,n));
  let f0=.02037;
  let fresnel=f0+(1.-f0)*pow(1.-noV,5.);
  let incidence=clamp(dot(-v,radial),.027,1.);
  let depth=gap*length(line)*incidence;
  let light=f.sun.xyz;
  let sun=smoothstep(-.017,.17,light.y);
  let lit=clamp(max(raw.g,raw.b)*1.89,.33,1.);
  let sky=f.sun.w;
  let bright=sun*lit;
  let sunColor=mix(vec3f(1.,.38,.12),vec3f(1.,.91,.73),smoothstep(.016,.67,light.y));
  let ray=reflect(v,n);
  var mirror=skyLight(ray);
  if(dist<2800.&&ray.y>-.023){
    let hit=shoot(o+radial*.05,ray,z,false,accurate);
    if(hit.w>.001){
      let scene=fetchColor(colorMap,hit.xy);
      mirror=mix(mirror,scene,hit.w*(1.-smoothstep(1560.,2800.,dist)));
    }
  }
  let through=refract(v,n,.75);
  var travel=depth/max(.111,-dot(through,radial));
  var spot=fetchColor(bedColour,screen);
  if(travel<45.&&dist<1750.){
    let hit=shoot(o,through,travel,true,accurate);
    let weight=hit.w*(1.-smoothstep(28.,45.,travel))*(1.-smoothstep(1150.,1750.,dist));
    if(weight>.001){
      travel=mix(travel,hit.z,weight);
      spot=mix(spot,fetchColor(bedColour,hit.xy),weight);
    }
  }
  let vertical=travel*max(.111,-dot(through,radial));
  if(vertical<28.&&spacing<.71&&sun>0.){
    let beam=refract(-light,radial,.75);
    let entry=at+travel*through-beam*vertical/max(.14,-dot(beam,radial));
    let concentration=focus(coast(entry),vertical,spacing);
    spot+=sunColor*bright*concentration*(spot+.141)*.68;
  }
  let teal=exp(-vertical*.094);
  let scatter=mix(vec3f(.0025,.047,.083),vec3f(.029,.306,.235),teal);
  let transmission=exp(-vec3f(.335,.129,.089)*travel);
  let internal=mix(scatter*sky*(.35+.65*lit),max(spot,vec3f(0.)),transmission);
  var rgb=mix(internal,mirror*1.21,fresnel);
  // Isotropic GGX distribution with a filtered roughness for long views.
  let halfway=normalize(light-v);
  let noH=saturate(dot(n,halfway));
  let noL=saturate(dot(light,n));
  let alpha=.029+.037*smoothstep(.05,1.56,spacing)+.019*a.x;
  let root=1.+noH*noH*(alpha*alpha-1.);
  let distribution=alpha*alpha/(3.14159*root*root);
  let specular=distribution*fresnel*noL*bright/(.192+2.1*noV);
  rgb+=sunColor*specular/(1.+.74*specular);
  // Shallow foam is broken by each wave, fading towards the open lake.
  let breaker=sin(depth*4.1-t*2.3+a.y*3.9+sea.z*17.);
  let surge=depth-1.52*sea.z-.29*breaker;
  let runup=1.-smoothstep(.17,1.32+1.6*(a.x-.5),surge);
  let bubbles=ripple(m.xz*vec2f(.625,.8125)+sea.xy*.12+vec2f(.12,-.14)*t);
  let foamPattern=.44*grain.x+.41*b.y+.39*(bubbles.x-.5)+.29*a.y-.14*sea.w;
  let wash=runup*smoothstep(.586,.806,foamPattern);
  let foam=wash*.47+smoothstep(.86,1.61,-sea.w)*smoothstep(.54,.81,b.x+.1*grain.y)*.26;
  rgb=mix(rgb,vec3f(.87,.96,.92)*sky*(.19+.81*lit),clamp(foam,0.,.87)*(1.-smoothstep(410.,1750.,dist)));
  let air=1.-exp(-max(0.,dist-69.)*f.origin.w);
  let color=sqrt(max(rgb,vec3f(0.)));
  return vec4f(mix(color,f.haze.xyz,air*f.planet.y),blend*smoothstep(.002,.028,gap));
}
`
