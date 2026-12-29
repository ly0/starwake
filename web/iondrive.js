// Several engine streams can overlap when viewed from astern.
// Integrate a finite, optically thin core in each nozzle's frame. Only
// the outer cylinder needs triangles, shared by all lobes of a plume.
import * as T from 'three'

const vertex = `
  attribute vec3 tube;
  attribute vec2 outlet;
  varying vec3 plume;
  varying vec3 direction;
  varying float span;
  varying float clockOffset;
  #ifdef FLIGHT_JET
    varying vec2 gateDepth;
    varying float frequency;
  #endif
  uniform float power, overdrive;
  void main() {
    clockOffset=outlet.y;
    #ifdef FLIGHT_JET
      // Keep the narrow auxiliary streams longer than a capital's
      // engine bank, with wider pressure cells at larger outlets.
      float radius=outlet.x*length(modelViewMatrix[0].xyz);
      // Reversed Z uses [0,1]. The same material can also be rendered
      // with the conventional [-1,1] projection in the very next draw.
      float stepZ=projectionMatrix[2][2]<0. ? .5 : 1.;
      gateDepth=stepZ*vec2(projectionMatrix[3][2],projectionMatrix[2][2]*radius);
      frequency=1.37+2.7*smoothstep(.16,.95,outlet.x);
      span=(1.18+31.*power+13.*overdrive)*(1.+.055*sin(clockOffset));
    #else
      span=(.54+17.1*power+8.7*overdrive)*(1.+.055*sin(clockOffset));
    #endif
    plume=vec3(tube.x*span,2.08*tube.yz);
    vec3 aft=vec3(-1.,1.,1.);
    vec4 v=modelViewMatrix * vec4(position+outlet.x*plume*aft,1.);
    vec3 ray=isOrthographic?vec3(0.,0.,-1.):v.xyz;
    // Project the view ray into a right-to-left exhaust axis. The flight
    // instance can be a hull in metres or a turntable in catalogue units.
    direction=aft*vec3(dot(ray,normalize(modelViewMatrix[0].xyz)),
                       dot(ray,normalize(modelViewMatrix[1].xyz)),
                       dot(ray,normalize(modelViewMatrix[2].xyz)));
    direction/=isOrthographic?.0001:max(.000000001,outlet.x*length(modelViewMatrix[0].xyz));
    gl_Position=projectionMatrix*v;
  }
`

const fragment = `
  varying vec3 plume;
  varying vec3 direction;
  varying float span;
  varying float clockOffset;
  #ifdef FLIGHT_JET
    varying vec2 gateDepth;
    varying float frequency;
  #endif
  uniform float pulse, power, stream, overdrive;
  uniform vec3 jetColor;

  // Smooth approximation of the error function to bound a Gaussian
  // between its two intersections with the physical nozzle volume.
  float gate(float x){
    float a=abs(x);
    float f=1.+a*(.278393+a*(.230389+a*(.000972+.078108*a)));
    f*=f;
    return sign(x)*(1.-1./(f*f));
  }
  float optical(vec3 p,vec3 ray,float depth,float centre,float width,float radius){
    vec3 shape=1./vec3(span*width,radius,radius);
    vec3 q=(p-vec3(span*centre,0.,0.))*shape;
    vec3 slope=ray*shape;
    float scale=inversesqrt(dot(slope,slope));
    vec3 unit=slope*scale;
    float u=-dot(q,unit);
    vec3 closest=q+u*unit;
    float integral=.5*(gate(u)+gate(depth/scale-u));
    return exp(-dot(closest,closest))*integral*scale/radius;
  }
  void main(){
    // Trace from the exit face toward the eye. This also works with
    // the camera inside a plume or just across its front clipping plane.
    vec3 v=-normalize(direction);
    vec3 p=plume;
    // Side wall and the opposite cap are both finite. The radius in
    // this quadratic lies just inside the circumscribed triangle fan.
    float a=max(.000001,dot(v.yz,v.yz));
    float b=dot(v.yz,p.yz);
    float delta=b*b+a*(4.-dot(p.yz,p.yz));
    float side=(sqrt(max(0.,delta))-b)/a;
    float cap=abs(v.x)<.00001?1.e5:((v.x<0.?0.:span)-p.x)/v.x;
    float depth=max(0.,min(length(direction),min(side,cap)));
    float lateral=1.-abs(v.x);
    float closest=clamp(-b/a,0.,depth);
    vec3 centre=p+closest*v;
    float s=centre.x/span;
    #ifdef FLIGHT_JET
    // The proxy's exit face can lie inside the ship even when a
    // foreground column is visible. Test against the front of the gas.
    // The opaque scene still owns the depth buffer.
    float advance=isOrthographic ? gateDepth.y*depth
      : gateDepth.x*gl_FragCoord.w*depth/max(.00001,length(direction)-depth);
    gl_FragDepth=clamp(gl_FragCoord.z+advance,0.,1.);
    float r=length(centre.yz);
    // The phase advances by whole turns of stream. Integrate out
    // the fine structure for distant ships and axial views.
    float wave=centre.x*frequency+clockOffset-stream;
    float detail=smoothstep(.003,.14,lateral)*(1.-smoothstep(.43,1.92,fwidth(wave)));
    float phase=1.42*wave+.42*(stream-clockOffset)+sin(wave*.58-.42*stream)*.38;
    float cone=.76*cos(phase-3.7*r)+.24*cos(phase+4.8*r);
    float crest=pow(max(.0,.5+.5*cone),2.);
    float neck=cos(phase);
    float ripples=(.5-.5*cos(phase+4.1*r))*(.5+.5*cos(wave-1.57*r));
    float pop=detail*(.135+.58*smoothstep(.24,.74,power));
    float warmth=optical(p,v,depth,.04,.105,.216);
    float spine=optical(p,v,depth,.259,.317,.122-.057*neck*pop);
    float gas=optical(p,v,depth,.12,.349,.355+.14*pop*neck);
    float mist=optical(p,v,depth,.377,.343,.948);
    float apron=optical(p,v,depth,.051,.14,.71);
    // A thin expanding layer breaks up the otherwise smooth envelope.
    float flowLine=r*(1.-s*.61)-.37-.11*ripples;
    float filament=exp(-94.*flowLine*flowLine-2.62*s)*pop*ripples;
    float angle=.122+.81*smoothstep(.014,.57,lateral);
    float flow=(.022+.964*smoothstep(.0,.8,power))*angle;
    vec3 hue=mix(jetColor,vec3(.26,.59,1.),.26*overdrive);
    vec3 hot=mix(hue,vec3(1.),.78);
    vec3 cold=mix(hue,vec3(.039,.058,1.),.31+.38*smoothstep(.09,.68,s));
    float diamonds=mix(.445,.165+1.35*crest,pop);
    vec3 energy=hot*(.46*warmth+spine*diamonds)+
      hue*(gas*(.27+.29*pop*cone)+apron*.28+.245*filament)+cold*(mist*(.114+.194*pop*ripples)+gas*.214);
    energy*=flow*(1.-smoothstep(.71,1.,s)*lateral);
    energy+=hue*(.08+.18*power)*apron/(1.+5.*abs(v.x));
    energy*=smoothstep(0.,.21,depth);
    vec2 mouth=p.yz-v.yz*p.x/max(.001,v.x);
    energy+=hue*smoothstep(.0,.48,v.x)*exp(-1.45*dot(mouth,mouth))*(.133+.295*power);
    #else
    float wave=centre.x*1.9-3.1*length(centre.yz)-stream+clockOffset;
    float details=smoothstep(.035,.5,lateral)*(1.-smoothstep(.4,2.,fwidth(wave)));
    float knots=cos(wave)*(.54+.46*cos(wave*.62-.38*stream+.38*clockOffset));
    float braid=details*(.5+.5*knots)*power;
    float warm=optical(p,v,depth,.063,.172,.257);
    float spine=optical(p,v,depth,.208,.337,.164+.036*braid);
    float gas=optical(p,v,depth,.17,.346,.44+.032*braid);
    float mist=optical(p,v,depth,.27,.384,.88);
    float apron=optical(p,v,depth,.042,.073,.63);
    // Thin vanes remain visible down the axis. A long line of sight
    // through the same ions must not turn every engine into a white disc.
    float angle=.064+.635*smoothstep(.014,.61,lateral);
    float flow=(.036+.964*power)*angle;
    vec3 hue=mix(jetColor,vec3(.26,.59,1.),.26*overdrive);
    vec3 hot=mix(hue,vec3(1.),.69);
    vec3 energy=hot*(.57*warm+.34*spine*(.77+braid))+
      hue*(gas*(.48+.19*braid)+mist*.155+apron*.31+overdrive*(spine*.49+gas*.22));
    energy*=flow*(1.-smoothstep(.75,1.,s)*lateral);
    energy+=hue*(.092+.17*power)*apron/(1.+7.*abs(v.x));
    energy*=smoothstep(0.,.21,depth);
    float face=smoothstep(0.,.48,v.x);
    vec2 mouth=p.yz-v.yz*p.x/max(.001,v.x);
    energy+=hue*face*exp(-2.35*dot(mouth,mouth))*(.19-.161*power);
    #endif
    energy=max(vec3(0.),energy*pulse);
    vec3 rgb=energy/(1.+energy*.62);
    float alpha=max(max(rgb.r,rgb.g),rgb.b);
    gl_FragColor=vec4(rgb/max(.00001,alpha),min(1.,alpha));
  }
`

export function ionDrive(drives, tint, narrow = false) {
  const sides = 16
  const geometry = new T.BufferGeometry(),
    position = [],
    tube = [],
    outlet = [],
    indices = []
  for (const [i, [x, y, z, r]] of drives.entries()) {
    const base = position.length / 3
    const point = (s, a, b) => {
      position.push(x, y, z)
      tube.push(s, a, b)
      outlet.push(r, (i + 1) * 2.399963)
    }
    point(0, 0, 0)
    point(1, 0, 0)
    for (let k = 0; k < sides; k++) {
      const angle = (k * 2 * Math.PI) / sides
      const a = Math.cos(angle),
        b = Math.sin(angle)
      point(0, a, b)
      point(1, a, b)
      const j = base + 2 + 2 * k,
        next = base + 2 + 2 * ((k + 1) % sides)
      indices.push(base, j, next, base + 1, next + 1, j + 1, j, j + 1, next, next, j + 1, next + 1)
    }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('tube', new T.Float32BufferAttribute(tube, 3))
  geometry.setAttribute('outlet', new T.Float32BufferAttribute(outlet, 2))
  geometry.setIndex(indices)
  const material = new T.ShaderMaterial({
    defines: narrow ? { FLIGHT_JET: 1 } : {},
    uniforms: {
      power: { value: 0.1 },
      overdrive: { value: 0 },
      pulse: { value: 1 },
      stream: { value: 0 },
      jetColor: { value: new T.Color(tint) },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const jet = new T.Mesh(geometry, material)
  jet.frustumCulled = false
  return jet
}
