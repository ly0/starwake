// Reflectance, occlusion and roughness share a BC3 block. Height
// keeps the independent alpha endpoints, especially on shallow pits.
// All coordinates below are in metres in the local surface frame.
export const regolith = `
#ifdef BEDROCK
// Intersect the short relief profile in the dominant projection.
// The upper and lower ends are 4.6 cm apart. Grazing rays stay
// inside the footprint of the chip instead of elongating at the horizon.
float moonShift(vec2 uv,vec2 slope,vec2 dx,vec2 dy){
   float upper=.5;
   float err=.501-textureGrad(alpineTiles,vec3(uv+slope*upper,0.),dx,dy).a+.5;
   for(int k=1;k<=7;k++){
      float lower=.5-float(k)/7.;
      float gap=lower+.5-textureGrad(alpineTiles,vec3(uv+slope*lower,0.),dx,dy).a;
      if(gap<=0.) return mix(upper,lower,err/max(.00001,err-gap));
      upper=lower;
      err=gap;
   }
   return -.5;
}
void dustSample(inout Mineral rock,vec3 p,vec3 dx,vec3 dy,vec3 weights,float layer,float amount,float strength){
   vec3 g;
   vec4 s=stoneTile(p,dx,dy,weights,layer,g);
   float centre=layer==2.?.765:layer==3.?.525:.511;
   float reflectance=layer==1.?.546:layer==2.?.515:layer==3.?.49:.494;
   float light=clamp(1.+1.64*(s.r-reflectance)+.24*(s.a-centre),.57,1.19);
   float occlusion=clamp(1.+1.26*(s.g-.93),.37,1.06);
   rock.color*=mix(vec3(1.),vec3(light*occlusion),amount);
   rock.tilt-=g*strength*amount;
   rock.rough+=amount*(s.b-.94);
}
Mineral lunarSoil(vec3 p,vec3 n,vec3 weights,vec3 eye,float chips,float rays,float weathered,float dist){
   vec3 dx=dFdx(p),dy=dFdy(p);
   float fine=1.-smoothstep(21.,174.,dist);
   float focus=alpineFine*(1.-smoothstep(3.3,13.5,dist))*smoothstep(.64,.91,n.y);
   vec3 ray=eye-n*dot(n,eye);
   ray*=.046*focus/max(.34,dot(n,eye));
   if(focus>.004) p+=ray*moonShift(p.xz*.319,ray.xz*.319,dx.xz*.319,dy.xz*.319);
   Mineral rock=Mineral(vec3(1.),vec3(0.),.926);
   // Irregular ejecta and two scales of powdered stone. Each sheet
   // has a distinct coverage function, so gaps do not repeat on a grid.
   float craters=smoothstep(.26,.75,rays+.13*chips);
   float talus=smoothstep(.16,.78,chips+.196*(1.-n.y));
   float band=1.-smoothstep(127.,824.,dist);
   if(band>.002){
      dustSample(rock,p*.0639,dx*.0639,dy*.0639,weights,3.,(.18+.76*craters)*band,1.83);
      dustSample(rock,p*.143,dx*.143,dy*.143,weights,2.,(.91-.49*talus)*band,2.12);
   }
   if(fine>.002){
      dustSample(rock,p*.319,dx*.319,dy*.319,weights,0.,(.47+.34*weathered)*fine,1.54);
      dustSample(rock,p*.781,dx*.781,dy*.781,weights,1.,(.19+.71*talus)*fine,1.37);
   }
   rock.rough=clamp(rock.rough,.74,.991);
   return rock;
}
#endif
`
