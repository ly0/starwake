// Shared by visible rock, forest and solar depth passes. Each mount
// follows the same height LOD and the same slope under every light.
import { morphLo, morphHi } from './heightfield.js'

export const mountFields = `
       uniform vec2 clipCenter;
       uniform float planRadius;
       attribute vec3 lowerRoot;
       attribute vec4 upperRoot;
`
export const mountBand = `
       float band(float v){
         return smoothstep(${morphLo}.0,${morphHi}.0,v);
       }
`
export const mountHeight = `
      vec3 mount=instanceMatrix[3].xyz;
      vec2 below=abs(mount.xz*(planRadius/(planRadius+mount.y))-clipCenter);
      float span=max(below.x,below.y)*.5;
      float h=mix(lowerRoot.x,lowerRoot.y,band(span));
      h=mix(h,lowerRoot.z,band(span*.5));
      h=mix(h,upperRoot.x,band(span*.25));
      h=mix(h,upperRoot.y,band(span*.125));
      h=mix(h,upperRoot.z,band(span*.0625));
      float lift=(h-mount.y)*length(vec3(mount.x,planRadius+mount.y,mount.z))/(planRadius+mount.y);
      float offsetY=lift/max(.01,length(instanceMatrix[1].xyz));
`
export const looseEdge = `
  float bandId=fragmentRoot.w;
  float extent=1.;
  if(bandId>0.5){
    float d=distanceToEye+143.*(bandId-floor(bandId+.5));
    extent=bandId>1.5?1.-smoothstep(146.,376.,d):1.-smoothstep(362.,803.,d);
    vec3 pivot=fragmentRoot.xyz;
    transformed+=(position-pivot)*(extent-1.);
  }
`
export const shrinkStone = `
 vec3 point=(modelMatrix*instanceMatrix[3]).xyz;
 float dim=instanceColor.r;
 float span=min(92.,698.*dim);
 transformed*=1.-smoothstep(span*.673,span,length(point));
`
