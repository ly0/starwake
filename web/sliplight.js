// A translucent shear layer surrounding the ship. Project rays onto
// coaxial cylinders, so a pan past either end reveals a different face
// and particles stream past the hull even when looking abeam. The lane
// colour and relative advance come from the actual trip.
export const transit = `
  varying vec3 ray;
  uniform sampler2D slipMap;
  uniform float fold,progress,linearOutput;
  uniform vec3 jumpAxis,star;
  uniform vec4 limbPass;
  uniform vec3 limbDye,limbNorth;
  uniform vec4 corridor;
  const float pi=3.14159265358979;
  float hash(vec2 p){
    vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float spark(float theta,float s,float time,float bins,float key) {
    float band=(theta/(2.*pi)+.5)*bins;
    float row=floor(band);
    float seed=hash(vec2(row,key));
    float side=fract(band)-.14-.72*hash(vec2(row,key+8.));
    float grain=abs(side)/max(.066,min(.64,.49*fwidth(band)));
    float x=s*(.067+.27*fract(seed*17.))+time*(.57+seed*.83)+seed*71.;
    float tail=fract(x);
    float streak=smoothstep(.008,.031,tail)*exp(-tail*(5.8+12.*seed));
    return exp(-grain*grain*1.45)*streak*smoothstep(.59,.97,seed);
  }
  float mist(float a,float z,float u) {
    vec2 uv=vec2(.5+.47*sin(a),.5+.45*sin(z+u));
    return dot(texture2D(slipMap,uv).rgb,vec3(.32,.46,.22));
  }
  void main() {
    vec3 d=normalize(ray);
    vec3 side=vec3(cos(corridor.w),0.,sin(corridor.w));
    vec3 up=cross(side,jumpAxis);
    float along=clamp(dot(d,jumpAxis),-1.,1.);
    float a=atan(dot(d,up)+.0000001,dot(d,side));
    float r=length(vec2(dot(d,up),dot(d,side)));
    float s=along*inversesqrt(.00034+r*r);
    float z=asinh(s);
    float time=corridor.x;
    float backwards=1.-smoothstep(-.3,.3,along);
    float wake=1.-smoothstep(.35,.97,r);
    float glow=exp(-r*6.);
    float origin=pow(max(0.,1.-r),11.);
    float weight=smoothstep(.015,.12,r);
    float c=a+corridor.y+z*.32+time*.07;
    // A cold current and a band lit by the local primary. Turbulence
    // flows down the axis, with angular structure wrapping at +/- pi.
    float stratum=mist(c+.64,z*.98+time*.32,.54);
    float storm=mist(c*2.+.12*stratum+.31,z*1.7+time*.53,.47*stratum);
    float sheet=mist(c*3.+.1*storm-.8,z*3.1+time*.91,stratum*.47);
    float bend=a+.088*sin(c*3.+time*.23)+.11*storm+.12*z-.26*stratum;
    float ribbon=sin(bend+corridor.y+.35);
    float cold=exp(-4.1*ribbon*ribbon);
    float dust=exp(-10.*abs(ribbon+.07*sheet));
    float hot=exp(-3.2*pow(abs(cos(bend-.5+z*.09)),2.));
    float flow=mist(bend*3.,z*1.26+time*.62,storm*.27);
    float depth=mix(.28,.92,wake)*(.13+stratum*.86+storm*.36);
    vec3 ice=mix(vec3(.062,.24,.52),vec3(.32,.92,1.04),smoothstep(.08,.94,storm));
    vec3 sun=mix(vec3(1.09,.39,.11),star*vec3(1.2,.87,.68),.62);
    vec3 lit=mix(ice,sun,.83*hot);
    vec3 sky=vec3(.003,.009,.021)+vec3(.008,.024,.045)*wake;
    vec3 wall=lit*depth*(.06+storm*.59)*(.28+cold*1.65+hot*.79);
    wall+=ice*(dust*.79+.22*cold)*flow*(.33+sheet);
    wall+=sun*hot*depth*flow*flow*(.16+.23*sin(bend*4.)+.28*stratum);
    // Tangential caustics seen through the near wall, with a white-hot
    // inner edge and several dimmer, wider ghosts.
    float wave=2.*bend+z*4.3+time*1.27+.51*stratum;
    float k=abs(sin(wave+sheet*.32));
    float rim=exp(-k*31.)+.25*exp(-k*6.);
    float fil=exp(-abs(sin(wave*3.+sheet*.81))*27.);
    float peak=depth*(.14+.84*storm)*(.33+.67*cold);
    wall+=(rim*.63+fil*.17)*peak*mix(lit,vec3(.65,.92,1.),.37);
    wall*=weight*smoothstep(0.,.64,fold);
    vec3 mouth=vec3(.039,.28,.51)*glow+vec3(.18,.79,1.0)*origin*.68;
    float caustic=exp(-abs(r-(.101+.008*sin(4.*c)+.026*(stratum-.48)))*80.);
    mouth+=vec3(.58,.9,1.)*caustic*.66*(.25+.9*stratum);
    float axis=exp(-abs(dot(up,d))*(260.+110.*r)) * exp(-6.*r);
    mouth+=vec3(.54,.82,1.)*(.68*axis+.82*exp(-r*99.));
    vec3 col=sky+wall+mouth*mix(1.,.62,backwards);
    float trails=spark(a,s,time,1069.,61.)+.77*spark(a,s*.57,time*1.8,1681.,89.);
    col+=mix(vec3(.56,.84,1.),vec3(1.,.86,.69),hot)*trails*mix(.74,1.91,smoothstep(.004,4.7,corridor.z))*weight;
    col+=lit*(.014+.08*flow)*wake;
    // The local sky remains optically present. A short moon transfer
    // leaves a clear window, an AU leg briefly wraps around the hull.
    float iris=smoothstep(.53,.95,progress);
    float hole=mix(-.28,1.39,iris*iris);
    float arc=length(d-jumpAxis);
    float veil=smoothstep(hole-.06,hole+.27,arc);
    col+=ice*exp(-abs(arc-hole)*21.)*iris*.46;
    // A perpendicular sight line has a shorter optical path through
    // the cylinder. Keep the region's own stars and nebula visible
    // through the near side, with small ripples along the axis.
    float sideOn=smoothstep(.55,.98,r);
    float wisps=mist(bend*7.+.031*sheet,z*.75+time*.15,.09*stratum);
    float filament=exp(-15.*abs(sin(c*8.+.38*wisps+z*.15)));
    vec3 scatter=mix(ice,sun,smoothstep(.1,.95,sheet))*(.018+wisps*.25);
    col+=sideOn*(scatter*(.38+stratum+.9*sheet)+ice*filament*(.035+.31*wisps));
    float optical=mix(1.,.48+.3*clamp(flow+storm,0.,1.),sideOn);
    float alpha=mix(.34,.994,smoothstep(.07,.94,fold))*fold*veil*optical;
    // A geometric transit closes the exterior aperture. Two fronts
    // travel from bow to stern. Their bright side points towards the
    // actual centre of the intersected body in the current camera.
    if(limbPass.x>.0) {
      float gain=limbPass.x;
      float q=limbPass.y;
      float impact=limbPass.z;
      float pole=dot(d,limbNorth)-along*dot(jumpAxis,limbNorth);
      float poleLight=clamp(.5+.5*pole*inversesqrt(.002+r*r),0.,1.);
      // Axial distance is the intersection of the optical ray with
      // the cylindrical surface. The front contracts for a skim.
      float f=z+q*1.18+.24*pole*impact;
      float curl=.16*(stratum-.48)+.09*storm+.034*sheet;
      float shoulder=1.55+.27*impact+.32*(.5-poleLight);
      float wave=abs(f-curl)-shoulder;
      float sideDensity=smoothstep(0.,.17,r);
      float aa=clamp(fwidth(wave),.003,.16);
      float rim=exp(-abs(wave)*4.4);
      float strand=exp(-abs(wave)/(.009+aa))*.012/(.008+aa);
      float tail=exp(-abs(wave-.069-.015*sheet)*35.);
      float ribbon2=exp(-abs(wave+.118+.054*storm)*20.);
      float knots=mist(3.*a-.21*z+.23*storm,1.74*z+q,.19*sheet);
      vec3 warm=mix(limbDye*limbDye,limbDye,poleLight);
      vec3 frost=mix(vec3(.19,.56,.88),vec3(.8,.98,1.),poleLight);
      vec3 pigment=mix(warm,frost,.14+.46*storm);
      vec3 inner=vec3(.004,.009,.022)+col*(.09+.18*storm);
      inner+=pigment*(.012+flow*stratum*.21)*sideDensity;
      inner+=warm*(.34+.61*knots)*rim*(.15+.46*poleLight);
      inner+=(frost*(.82*strand+.22*tail)+warm*.19*ribbon2)*(.41+.83*knots+.37*sheet);
      inner+=pigment*trails*sideDensity*(.48+knots);
      inner+=vec3(.78,.93,1.)*(.016+.15*axis)*glow;
      col=mix(col,inner,gain);
      alpha=mix(alpha,1.,gain);
    }
    if(alpha<.0001) discard;
    if(linearOutput>.5) col=sRGBTransferEOTF(vec4(col,1.)).rgb;
    gl_FragColor=vec4(col,alpha);
  }
`
