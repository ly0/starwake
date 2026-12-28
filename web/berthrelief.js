// Local self-shadowing of hardware much smaller than a station's
// whole-hull depth texel. The turntable is indexed in its rest pose.
// Rotate just that part of the relief, never the floor under the bearing.
export const berthRelief = `
  uniform sampler2D swMechanism;
  uniform vec3 swToolReady;
  vec2 armCoord(vec2 p,vec2 tile,vec2 angle){
    vec2 radial=p+vec2(72.,0.);
    if(tile.y>.5 && tile.x<.5 && dot(radial,radial)<8064.){
      p=vec2(dot(radial,angle),dot(radial,vec2(-angle.y,angle.x)))-vec2(72.,0.);
    }
    return .25+.5*tile+p/vec2(896.,592.);
  }
  // Interpolate visibility rather than blurring depths across a large
  // discontinuity. A bright blade in front of a dark well should leave
  // a subpixel penumbra on the backplate when the pilot draws near.
  float coverAt(vec2 uv,float z,float softness){
    vec2 size=vec2(textureSize(swMechanism,0));
    vec2 pixel=uv*size-.5;
    ivec2 at=ivec2(floor(pixel));
    vec4 h=vec4(
      texelFetch(swMechanism,at,0).r,
      texelFetch(swMechanism,at+ivec2(1,0),0).r,
      texelFetch(swMechanism,at+ivec2(0,1),0).r,
      texelFetch(swMechanism,at+ivec2(1),0).r);
    vec4 v=smoothstep(vec4(.18),vec4(softness),48.*(h-1.)-z);
    vec2 u=fract(pixel);
    vec2 pair=mix(v.xz,v.yw,u.x);
    return mix(pair.x,pair.y,u.y);
  }
  vec3 localRelief(vec3 point,vec3 ray,vec2 turn,float bank) {
    float cover=max(fwidth(point.x),fwidth(point.y));
    float weight=swToolReady.x*(1.-smoothstep(1.4,8.4,cover));
    if(bank<-.5||bank>4.5||weight<.001)return vec3(1.,0.,0.);
    float tileId=bank<.5?2.:bank-1.;
    vec2 tile=vec2(mod(tileId,2.),floor(tileId*.5));
    if(bank<.5){
      mat2 rotation=mat2(turn.x,turn.y,-turn.y,turn.x);
      point.xy=rotation*point.xy-vec2(72.,0.);
      ray.xy=rotation*ray.xy;
    }
    vec2 coord=armCoord(point.xy,tile,turn);
    vec3 profile=textureLod(swMechanism,coord,max(0.,log2(max(.1,cover)*1.67))).rgb;
    float depth=(profile.r-1.)*48.-point.z;
    float crevice=smoothstep(.173,1.025,profile.g)*(1.-.77*smoothstep(.35,6.,depth));
    float trim=profile.b*(1.-smoothstep(.24,2.,abs(depth)));
    float shadow=0.;
    if (ray.z>.00001 && point.z<-.3) {
      // March a ray in the local mill's frame. Nonuniform scaling of the
      // rolled arm is included in the transformed direction. Keep more
      // samples close to the receiver to retain the thin cable shadows.
      vec3 dir=ray/max(.000001,length(ray.xy));
      float t=.68;
      for(int i=0;i<15;i++) {
        vec3 p=point+dir*t;
        if(p.z>=0.||shadow>=.998)break;
        bool wall=abs(p.x)>216.||abs(p.y)>140.;
        vec2 uv=armCoord(p.xy,tile,turn);
        float penumbra=.69+.041*t+.24*cover;
        float amount;
        if(wall)amount=smoothstep(.18,penumbra,-p.z);
        else if(cover<1.36)amount=coverAt(uv,p.z,penumbra);
        else amount=smoothstep(.18,penumbra,48.*(textureLod(swMechanism,uv,0.).r-1.)-p.z);
        shadow=max(shadow,amount);
        t=t*1.262+.566;
      }
    }
    return vec3(mix(1.,.295+.705*crevice,weight),trim*weight,shadow*weight);
  }
`
