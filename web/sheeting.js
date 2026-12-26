// Add one compressed slice to the *local* bedrock material. Keep the
// four shared source layers intact for other biomes and simultaneous views.
export function jointedStone([bed, cliff]) {
  if (!bed || !cliff) return bed
  return bed.map((chain, i) =>
    chain.map(({ width, height, data }, j) => {
      const upper = cliff[i][j]
      const next = new Uint8Array(data.length + upper.data.length)
      next.set(data)
      next.set(upper.data, data.length)
      return { width, height, data: next }
    }),
  )
}

export const sheeting = `
#ifdef SHEETING
// Heights refer to a 248 m granite face. Use the original footprint
// for every sample along the ray, even after the ray reaches a lip.
vec2 splitRock(vec2 uv,vec2 x,vec2 y,vec3 eye,float close){
  if(close<=.001)return uv;
  vec2 travel=eye.xy*(close*.013/max(.46,abs(eye.z)));
  float level=.5;
  float gap=level+.5-textureGrad(alpineTiles,vec3(uv+travel*level,4.),x,y).a;
  for(int i=1;i<=8;i++){
     float next=level-.125;
     float other=next+.5-textureGrad(alpineTiles,vec3(uv+travel*next,4.),x,y).a;
     if(other<=0.){
        level=mix(level,next,gap/max(.0001,gap-other));
        break;
     }
     gap=other;
     level=next;
  }
  return uv+level*travel;
}
void scar(inout vec3 pigment,inout vec2 rise,vec2 uv,vec2 x,vec2 y,vec3 eye,float amount,float close){
  if(amount<.004)return;
  uv=splitRock(uv,x,y,eye,close);
  vec3 tap=vec3(uv,4.);
  vec3 veins=textureGrad(alpineTiles,tap,x,y).rgb;
  vec2 cut=textureGrad(alpineSlope,tap,x,y).xy-128./255.;
  pigment+=amount*(veins*1.578-1.);
  rise+=cut*amount;
}
void readSheets(inout Mineral wall,vec3 p,vec3 n,vec3 cliff,mat3 axes,float len){
 vec3 rock=vec3(1.);
 vec3 tilt=vec3(0.);
 vec3 q=vec3(p.x+.207*p.z,p.y+dot(p.xz,vec2(.064,-.038)),p.z-.167*p.x);
 q+=vec3(.91*bed.y+1.41*bed.z,1.36*bed.w-.97*bed.y,.8*bed.z-2.1*bed.y);
 q*=vec3(1./239.,1./211.,1./289.);
 vec3 dx=dFdx(q),dy=dFdy(q);
 float wallWeight=smoothstep(.133,.50,1.-n.y)*(1.-smoothstep(1620.,5180.,len));
 if(wallWeight<.001)return;
 vec3 eye=axes*normalize((vec4(vViewPosition,0.)*viewMatrix).xyz);
 vec2 split=cliff.zx/max(cliff.z+cliff.x,.003);
 float close=alpineFine*(1.-smoothstep(68.,281.,len));
 scar(rock,tilt.xy,q.xy,dx.xy,dy.xy,eye.xyz,split.x,close);
 scar(rock,tilt.zy,q.zy+vec2(.573,.345),dx.zy,dy.zy,eye.zyx,split.y,close);
 wall.color*=mix(vec3(1.),rock,wallWeight*.91);
 wall.tilt+=tilt*mix(1.47,3.2,smoothstep(90.,840.,len))*wallWeight;
 wall.rough-=wallWeight*clamp(.072+(1.-rock.g)*.32,0.,.245);
}
#endif
`
