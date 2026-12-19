import * as T from 'three'

const vertex = `
  varying vec3 site;
  varying vec3 cameraRay;
  varying vec2 fabric;
  #ifdef VAULT
    varying vec3 radial;
  #else
    uniform float bend;
  #endif
  void main(){
    site=position;
    fabric=position.xy;
    #ifdef VAULT
      radial=normalMatrix*normal;
    #else
      // The two crossing sheets share a tessellation, with opposite
      // curvature except for the third angular harmonic.
      float r=length(fabric), a=atan(fabric.y,fabric.x);
      float h=r-.71;
      site.z=bend*(.058*sin(a*2.+.6+r*3.7)+.19*h*h-.027)+.049*sin(a*3.);
    #endif
    cameraRay=(modelViewMatrix*vec4(site,1.)).xyz;
    gl_Position=projectionMatrix*vec4(cameraRay,1.);
  }`

// Three-dimensional, wrapping value noise. Filtering happens in the GPU,
// so the far side has no longitude seam or singularity at either pole.
let field
export function gasField() {
  if (field) return field
  let bits = 671087
  const size = 64,
    values = new Uint8Array(size ** 3)
  for (let j = 0; j < values.length; j++) {
    bits = (Math.imul(1664525, bits) + 1013904223) >>> 0
    values[j] = bits >>> 24
  }
  field = new T.Data3DTexture(values, size, size, size)
  field.format = T.RedFormat
  field.minFilter = field.magFilter = T.LinearFilter
  field.wrapS = field.wrapT = field.wrapR = T.RepeatWrapping
  field.unpackAlignment = 1
  field.needsUpdate = true
  return field
}

const spectrum = `
  precision highp sampler3D;
  uniform sampler3D grains;
  uniform float clock, ignition, caution, hue;
  uniform vec3 spectrum;
  varying vec3 site;
  varying vec3 cameraRay;
  varying vec2 fabric;
  const vec3 pole=vec3(.3193,.943,-.061);
  const mat3 spin=mat3(.36,-.48,.8,.8,.6,0.,-.48,.64,.6);
  float fog(vec3 p){
    return texture(grains,(p+.5)/64.).x*2.-1.;
  }
  float octave(vec3 p){
    float t=.51*fog(p);
    p=spin*p*2.11+21.;
    t+=.26*fog(p);
    p=spin*p*2.14+11.;
    t+=.125*fog(p);
    p=spin*p*2.17+5.;
    t+=.065*fog(p);
    t+=.04*fog(spin*p*2.4);
    return t;
  }
  float fall(float x){return exp(-abs(x));}
`

// The haze is drawn on the rear wall only. It lies behind the actual
// array, and at the centre of the site a pilot looks OUT through it.
const vault = `
  varying vec3 radial;
  ${spectrum}
  void main(){
    vec3 p=normalize(site);
    float side=max(0.,dot(normalize(radial),normalize(cameraRay)));
    float dw=dot(p,pole);
    vec3 travel=cross(pole,p);
    vec3 u=p*3.25;
    float large=octave(u+travel*.055*clock+vec3(11.7,8.,34.1));
    vec3 churn=p*(5.1+.5*large)+travel*(3.*dw+large-.052*clock);
    float med=octave(churn);
    float sm=octave(churn*3.1+large+vec3(med,.44,.22));
    float fine=octave(churn*13.+sm*3.3);
    float latitude=dw+.12+.208*large+.13*med+.072*sm+.01*fine;
    float ribbons=fall(latitude*6.1);
    float core=fall((latitude+.008*sm)*26.);
    float cut=fall((latitude-.048+.13*med)*18.);
    float vapor=clamp(.45+.57*med+.64*large+.63*sm+.31*fine,0.,1.);
    float fractures=.48+.42*fog(p*234.+sm)+.1*fog(p*694.);
    float knots=pow(max(0.,.57+sm+.41*med+.32*fine),3.);
    float drift=fall((dw+.15-.57*med)*2.)*vapor;
    float edge=smoothstep(.1,.52,side);
    float hot=.53+.47*sin(3.8*p.x+1.3*p.z+.45+med*1.85);
    vec3 cold=mix(vec3(.036,.16,.375),spectrum,.34);
    vec3 warm=mix(vec3(.64,.177,.053),vec3(1.,.64,.26),hot*.6+.4*large);
    vec3 main=mix(cold,warm,smoothstep(.2,.86,hot));
    vec3 cloud=vec3(.055,.027,.155)*(.07+.76*drift+sm*.12);
    cloud+=main*(.18*drift+.075*knots+.32*ribbons*vapor);
    cloud+=mix(main,vec3(.97,.89,.79),.36)*core*(.05+.27*knots)*(.3+.7*fractures);
    float veins=fall((latitude+.018*fine-.051*sm)*265.);
    cloud+=mix(spectrum,vec3(.95,.54,.24),hot)*veins*(.08+.5*knots);
    cloud*=1.-cut*clamp(.34+.73*med+.6*sm+.3*fine,.0,1.);
    float stream=fall((dw-.11+.14*large+.06*sm)*47.)*(.09+knots);
    cloud+=vec3(.18,.57,.93)*stream*.065;
    float rays=fall((dw+.026*sm+.016*fine)*96.)*(.11+vapor*knots);
    cloud+=.031*rays*spectrum;
    cloud*=.86+ignition*.95;
    float fogDensity=(.56+.31*ribbons+.1*drift)*(.88+.1*ignition);
    gl_FragColor=vec4(max(vec3(.001,.002,.006),cloud),edge*fogDensity);
    #include <colorspace_fragment>
  }
`

const plasma = `
  ${spectrum}
  uniform float bend;
  void main(){
    vec2 xy=fabric;
    float r=length(xy);
    float a=atan(xy.y,xy.x);
    float rotate=a+2.85*(r-.52)-clock*(.036+.07*(1.-r))*bend;
    vec3 track=vec3(cos(rotate),sin(rotate),r);
    float peel=octave(track*vec3(3.5,3.5,7.)+17.88);
    float spoke=octave(track*vec3(5.2,5.2,27.)+peel*1.34);
    float salt=octave(track*vec3(12.,12.,105.)+2.*spoke+.94*peel);
    float orbit=r+.031*peel+.011*spoke+.003*salt+.044*sin(3.*a-.12*clock);
    float radial=orbit-(.651+.084*bend);
    float knots=clamp(.68+.78*peel+.34*spoke+.27*salt,.04,1.);
    float ray=pow(.5+.5*sin(5.*a+r*13.+spoke+clock*.13),3.);
    float vortex=smoothstep(.22,.39,r)*(1.-smoothstep(.82,1.23,r));
    float strands=pow(.5+.5*cos(orbit*230.+3.*spoke+1.6*salt),3.);
    float loop=fall(radial*41.);
    float lens=fall(radial*410.);
    float halo=fall(radial*6.4);
    float road=fall((radial-.22+.043*spoke)*68.);
    float crack=fall((radial+.138-peel*.084)*215.);
    float gate=smoothstep(-.14,.46,sin(a*2.+3.*r+bend*1.45)+peel);
    vec3 color=mix(vec3(1.,.22,.052),spectrum,.5-.5*bend);
    float pressure=exp(-52.*abs(orbit-.33-hue*.72));
    vec3 white=mix(color,vec3(1.,.96,.9),.74);
    vec3 light=color*(.38*halo*knots+halo*strands*(.13+.47*ray)+.19*road+.75*loop);
    light+=white*(lens*1.4+crack*.5+loop*ray*.68+.33*pressure);
    light*=knots*(.45+gate)*(.37+.8*ignition);
    float fog=smoothstep(.08,.72,length(cameraRay));
    gl_FragColor=vec4(light*vortex*fog,1.);
    #include <colorspace_fragment>
  }`
function surface(geom, uniforms, fragmentShader, settings = {}) {
  const shell = fragmentShader === vault
  const m = new T.ShaderMaterial({
    uniforms,
    defines: shell ? { VAULT: 1 } : {},
    vertexShader: vertex,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    ...settings,
  })
  const sheet = new T.Mesh(geom, m)
  sheet.renderOrder = shell ? -12 : -9
  return sheet
}

export function wakeCloud(group, base) {
  const uniforms = { ...base, grains: { value: gasField() } }
  const shell = surface(new T.SphereGeometry(1.58, 68, 44), uniforms, vault, {
    blending: T.NormalBlending,
    side: T.BackSide,
  })
  // |z| < .188 across [0.19, 1.24]. Include the vertex displacement
  // in the common frustum bound so the outer edge cannot blink out.
  const ring = new T.RingGeometry(0.19, 1.24, 160, 36)
  ring.boundingSphere = new T.Sphere(new T.Vector3(), 1.26)
  const wings = []
  for (const direction of [1, -1]) {
    const wing = surface(ring, { ...uniforms, bend: { value: direction } }, plasma)
    const tilt = direction > 0 ? [0.142, 0.832, 0.533] : [-0.37, 0.746, -0.558]
    wing.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(...tilt).normalize())
    wings.push(wing)
  }
  group.add(shell, ...wings)
  return {
    frame(d, saver) {
      shell.visible = !saver && d < 69
      wings[1].visible = !saver && d < 38
    },
    dispose() {
      for (const v of [shell, ...wings]) {
        v.removeFromParent()
        v.material.dispose()
      }
      shell.geometry.dispose()
      ring.dispose()
    },
  }
}
