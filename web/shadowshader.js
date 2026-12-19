// Projected lens of two finite spherical caps. The common chord divides
// it into one circular and one elliptical segment when viewed normal to
// the source. Use sines throughout so that the 18 km emitter works at AU
// distances. The uniforms are dimensionless; p is computed in radii of
// the receiver, after the axis offset was subtracted in double precision.
import { footprints } from './penumbra.js'

export function setShadow(u, field, q) {
  const entry =
    q.way >= 5 && q.radius && q.type !== 'stellar' ? footprints(q.host ?? field.id, q.way)[0] : null
  if (!entry) {
    u.shadowAxis.value.w = 0
    return
  }
  const { axis, impact, u: depth, r, radius, h, source } = entry
  u.shadowAxis.value.set(...axis, depth)
  u.shadowMiss.value.set(...impact, r / radius)
  u.shadowScale.value.set(radius / h, source / h)
}

export const shadowShader = `
uniform vec4 shadowAxis,shadowMiss;
uniform vec2 shadowScale;

float circularSegment(float k) {
  k=clamp(k,-1.,1.);
  // acos(1-eps) loses accuracy on some drivers. Use the equivalent
  // half-angle with the small-segment expansion near tangency.
  float h=1.-abs(k);
  if(h<.04){
    float a=1.88561808*h*sqrt(h)*(1.-.15*h-.013393*h*h);
    return k<0.?PI-a:a;
  }
  return acos(k)-k*sqrt(max(0.,1.-k*k));
}
float shadowLight(vec3 n) {
  if(shadowAxis.w<=0.)return 1.;
  float z=dot(n,shadowAxis.xyz);
  float p=length(shadowMiss.xyz+n-z*shadowAxis.xyz);
  float u=shadowAxis.w+z;
  float nearLen=length(vec2(u,p));
  float farLen=length(vec2(1.+shadowScale.x*u,p*shadowScale.x));
  float sa=shadowScale.y/farLen;
  float sb=shadowMiss.w/nearLen;
  float sd=(p/farLen)/nearLen;
  float cb=sqrt(max(0.,1.-sb*sb));
  float ca=sqrt(max(0.,1.-sa*sa));
  float cd=sqrt(max(0.,1.-sd*sd));
  float margin=(p/farLen-shadowMiss.w)/nearLen;
  float pen=sa*cb;
  float pixel=.50*fwidth(margin);
  float blur=smoothstep(.50,2.,pixel/pen);
  if(pixel>2.*pen) return smoothstep(-pixel,pixel,margin);

  float smoothed=smoothstep(-max(1.e-25,pixel),max(1.e-25,pixel),margin);
  if(sd>=sb*ca+sa*cb)return mix(1.,smoothed,blur);
  float ratio=sb/sa;
  if(sd<=abs(sb*ca-sa*cb)){
    float visible=sa<=sb?0.:1.-ratio*ratio*cd;
    return mix(visible,smoothed,blur);
  }
  // Rationalised spherical cosine law avoids cancellation. The value
  // margin is still measurable when the angular radii differ by 10^7.
  float a=(margin*(sd+sb)+sa*sa*cd*cd)/(sa*sd*(cb+ca*cd));
  float ell;
  if(ratio>12.){
    float t=sqrt(max(0.,1.-a*a));
    float small=t/ratio;
    ell=(2./3.)*cd*t*t*small*(1.+.30*small*small);
  }else{
    float b=((sd-sa)*(sd+sa)+sb*sb*cd*cd)/(sb*sd*(ca+cb*cd));
    ell=cd*ratio*ratio*circularSegment(b);
  }
  return mix(clamp(1.-(circularSegment(a)+ell)/PI,0.,1.),smoothed,blur);
}
`
