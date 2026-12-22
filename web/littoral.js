// Four separate shore scans. The BC3 alpha is the surface profile.
// Scales are in metres in the district frame, independent of the mesh
// origin and of the angle between the terrain grid and the beach.
export const littoral = `
#ifdef LITTORAL
struct Grain {
  vec3 rgb;
  vec2 tilt;
  float rough;
  float height;
};
// Solve a short ray against the displacement profile. Use the same
// gradients at every probe to avoid changing LOD at a depth crossing.
float sandOffset(vec3 q,vec2 dx,vec2 dy,vec2 ray){
  float top=.5;
  float gap=1.-textureGrad(siltColor,q+vec3(top*ray,0.),dx,dy).a;
  for(int i=1;i<=6;++i){
     float next=.5-float(i)/6.;
     float d=next+.5-textureGrad(siltColor,q+vec3(next*ray,0.),dx,dy).a;
     if(d<=0.) return mix(top,next,gap/max(.00001,gap-d));
     top=next;
     gap=d;
  }
  return top;
}
Grain beachSample(float layer,vec2 p,vec2 dx,vec2 dy,mat2 rot,float width,vec2 parallax,float scale){
  vec3 q=vec3(rot*(p/width),layer);
  dx=rot*(dx/width);
  dy=rot*(dy/width);
  if(scale>0.0002){
     vec2 ray=rot*(parallax*scale/width);
     q.xy+=ray*sandOffset(q,dx,dy,ray);
  }
  vec4 shade=textureGrad(siltColor,q,dx,dy);
  vec2 grad=textureGrad(siltSlope,q,dx,dy).rg-.50196;
  vec2 tilt=((grad*vec2(-1.,1.))*rot);
  float amber=(shade.g-83./255.)*.595238;
  vec3 rgb=max(vec3(.015),shade.r+amber*vec3(.548,.021,-.452));
  return Grain(rgb,tilt,shade.b,shade.a);
}
Grain bankBlend(Grain a,Grain b,float t){
  // High shell fragments and coral heads survive the upper layer of sand.
  float edge=smoothstep(.12,.91,t+clamp(b.height-a.height,-.54,.54)*.483);
  return Grain(mix(a.rgb,b.rgb,edge),mix(a.tilt,b.tilt,edge),mix(a.rough,b.rough,edge),mix(a.height,b.height,edge));
}
#endif
`
