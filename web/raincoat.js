// Distances for the beads are in the rest pose, so the same hairs
// stay together when a shoulder flexes or the camera turns.
export const waterOnFur = `
uniform vec4 coatStorm;

vec4 beadRelief(vec3 at,float footprint) {
  vec3 q=at*18.3+vec3(.53,-.30,.21)*life.z;
  vec3 p=fract(floor(q)*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yxz+33.33);
  vec4 sampleSite=fract((p.xxyz+p.yzzx)*p.zyxz);
  vec3 d=fract(q)-(.267+.466*sampleSite.xyz);
  float r=.079+.156*sampleSite.w;
  // Blur the cap over a pixel while keeping it inside this cell.
  // The radius grows, but the integrated highlight stays bounded.
  float width=footprint*18.3;
  float spread=min(.26*.26,r*r+.30*width*width);
  float a=max(0.,1.-dot(d,d)/spread);
  // Differentiate this cap in the original fibre coordinates.
  // Adjacent pixels may be on different drops, or different body parts.
  // The cap and its slope both vanish before reaching a cell boundary.
  float visible=(1.-smoothstep(.46,1.73,width/r))*(r*r/spread);
  vec3 slope=d*(-2.*18.3*r/spread*a*(4.-3.*a));
  return vec4(slope,r*a*a*(2.-a))*visible;
}
`

export const wetNap = (group) => `
float wetFur=0.;
float coatBead=0.;
if(coatStorm.z>0.){
  float coatMask=1.-step(.00002,abs(camber.x-${group}));
  float top=inverseTransformDirection(nonPerturbedNormal,viewMatrix).y;
  float comb=smoothstep(-.23,.15,fibre+.32*(poresAt.g-.5));
  float rainLine=.35+.65*smoothstep(-.41,.61,top);
  wetFur=clamp(coatStorm.z*(.85+.37*comb)*rainLine,0.,1.)*coatMask;
  // A film of water joins the fine strands. Preserve the underlying
  // shoulder normal and add the larger drops above that layer.
  normal=normalize(mix(normal,nonPerturbedNormal,.95*wetFur));
  vec3 sx=dFdx(bindSite),sy=dFdy(bindSite);
  vec4 bead=beadRelief(bindSite,max(length(sx),length(sy)));
  coatBead=bead.w*wetFur*5.65;
  vec3 tilt=sign(basisDet)*(dot(sx,bead.xyz)*nx+dot(sy,bead.xyz)*ny);
  normal=normalize(normal-.0088*wetFur*tilt/max(.0000001,abs(basisDet)));
  diffuseColor.rgb*=1.-wetFur*vec3(.46,.52,.54);
  roughnessFactor=mix(roughnessFactor,.38+.103*comb,wetFur);
  roughnessFactor=mix(roughnessFactor,.295,min(1.,coatBead));
}
`
export const coatReflection = `
float waterEdge=pow(1.-clamp(dot(eye,normal),0.,1.),5.);
float fresnel=.020+.980*waterEdge;
totalEmissiveRadiance+=glint*(wetFur*(.023+.24*fresnel)+coatBead*(.49+.56*fresnel));
`
