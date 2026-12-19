// Both packed formats carry interpolated corner normals. Never choose a UV
// axis per vertex on a long doubly curved face. Each projection has continuous
// derivatives for mip selection; interpolate coverage, not texture coordinates.
// The gradient of a rolled sheet is expressed in the part's axes first, then
// projected into its tangent plane once. It follows articulated pieces and
// works for mirrored details, nonuniform scales and turntable close-ups.
export const pressedMetal = `
  uniform mat3 normalMatrix;
  vec3 swCoverage(vec3 axis) {
    vec3 q=axis*axis;
    q*=q; q*=q;
    return q / max(dot(q,vec3(1.)),1.e-7);
  }
  vec4 swSheet(sampler2D atlas,vec3 p,vec3 weight) {
    return texture2D(atlas,p.zy)*weight.x+
      texture2D(atlas,p.xz)*weight.y+
      texture2D(atlas,p.xy)*weight.z;
  }
  vec2 swRoll(sampler2D atlas,vec3 p,vec3 weight,out vec3 slope) {
    vec4 x=texture2D(atlas,p.zy),y=texture2D(atlas,p.xz),z=texture2D(atlas,p.xy);
    vec2 zero=vec2(128./255.);
    vec2 dx=weight.x*(x.rg-zero),dy=weight.y*(y.rg-zero),dz=weight.z*(z.rg-zero);
    slope=vec3(dy.x+dz.x,dx.y+dz.y,dx.x+dy.y)*(255./126.);
    return x.ba*weight.x+y.ba*weight.y+z.ba*weight.z;
  }
  vec3 swEmboss(vec3 gradient,vec3 axis,vec3 baseNormal) {
    vec3 n=normalMatrix*axis;
    vec3 delta=normalMatrix*(gradient-axis*dot(gradient,axis));
    float side=dot(n,baseNormal)<0.?-1.:1.;
    return normalize(baseNormal+side*delta*inversesqrt(max(1.e-15,dot(n,n))));
  }
`
