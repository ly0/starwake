// One linear RGBA8 angular table for all of the water in free flight.
// The table is built offline from refracted, internally reflected rays.
// Only a waterfall uses it. Keep ownership with that waterfall.
import * as T from 'three'
import { angles, bounds, levels, bins } from './prismtable.js'

export function sprayLight() {
  const bytes = Uint8Array.from(atob(angles), (c) => c.charCodeAt(0))
  const t = new T.DataTexture(bytes, bins, levels, T.RGBAFormat, T.UnsignedByteType)
  t.name = 'Sunlit water spray'
  t.minFilter = t.magFilter = T.LinearFilter
  t.generateMipmaps = false
  t.needsUpdate = true
  return t
}

export const bowShader = `
#if defined(CLOUDLET) || defined(JET) || defined(DROPS)
 uniform sampler2D scattering;
 // Integrate a parabolic density along a ray out of the impact
 // cloud. Repeated scattering in its core dilutes the bow. The
 // intersected chord depends on both lighting and viewing direction.
 float sprayPath(vec3 origin,vec3 direction){
   vec3 ray=direction*vec3(.064,.065,.085);
   float a=max(1.e-6,dot(ray,ray));
   float mid=-dot(origin,ray)/a;
   float closest2=dot(origin,origin)-mid*mid*a;
   float halfChord=sqrt(max(0.,(1.-closest2)/a));
   float b=clamp(-mid,-halfChord,halfChord);
   return max(0.,a*(.666667*halfChord*halfChord*halfChord
        -b*(halfChord*halfChord-.333333*b*b)));
 }
 vec3 radianceOfSpray(vec3 color, vec3 light, float sun, float grain) {
   // Looking directly away from the star gives mu=1. The primary
   // and secondary arcs have opposite colour order in this coordinate.
   float mu=dot(-normalize(sprayRay),daylight);
   float u=(mu-${bounds[0]})/(${bounds[1]}-${bounds[0]});
   float edge=smoothstep(.0,.12,u)*(1.-smoothstep(.9,1.,u));
   float filterWidth=abs(dFdx(mu))+abs(dFdy(mu));
   if(edge*sun<.001)return color;
   // Filter over a pixel as well as the local mixture of droplet sizes.
   // Fine airborne mist broadens into a pale bow. Larger beads retain
   // the narrow, dispersed band. Centres of opacity stay unchanged.
   float path=sprayPath(sprayOrigin,spraySun)+sprayPath(sprayOrigin,normalize(sprayEye));
   float transmission=exp(-.073*path);
   float level=max(grain+.83*(1.-transmission)+.24,log2(max(1.,filterWidth*193.))*1.62);
   float row=(clamp(level,0.,${levels - 1}.)+.5)/${levels}.;
   vec3 ray=textureLod(scattering,vec2(u,row),0.).rgb;
   float energy=max(ray.x,max(ray.y,ray.z));
   float scatter=edge*sun*smoothstep(.0,.125,daylight.y)*(.105+.558*transmission);
   vec3 group=light*(ray*.868+.055*energy);
   return color+scatter*(group-color*energy*.664);
 }
#endif
`
