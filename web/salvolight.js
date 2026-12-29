// Ribbons live in the same depth buffer as ships. Screen-space beam
// widths keep a nearby turret from painting a broad stripe over the HUD.
// The longitudinal coordinate is perspective-correct along the firing line.
import * as T from 'three'

const strip = new T.PlaneGeometry(1, 1, 18, 1)

// Travel here describes the short presentation of a confirmed server
// event. Missile tracks instead follow the emitter's actual tick history.
export function contactDelay(effect) {
  switch (effect) {
    case 'tide':
      return 0
    case 'supply':
    case 'link':
    case 'prism':
      return 0.028
    case 'miss':
    case 'shard':
      return 0.154
    default:
      return 0.232
  }
}

export function tracer() {
  const mesh = new T.Mesh(
    strip,
    new T.ShaderMaterial({
      transparent: true,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      forceSinglePass: true,
      depthWrite: false,
      uniforms: {
        a: { value: new T.Vector3() },
        b: { value: new T.Vector3() },
        width: { value: 1 },
        time: { value: 0 },
        type: { value: 0 },
        tint: { value: new T.Color() },
        transit: { value: 0 },
        hush: { value: 0 },
      },
      vertexShader: `uniform vec3 a,b;
      uniform float width;
      varying vec2 beam;
      void main(){
        vec3 start=(viewMatrix*vec4(a,1.)).xyz;
        vec3 end=(viewMatrix*vec4(b,1.)).xyz;
        vec3 path=end-start;
        vec3 plane=cross(path,-.5*(start+end));
        vec3 side=dot(plane,plane)<1.e-15 ? vec3(0.,1.,0.) : normalize(plane);
        vec3 here=mix(start,end,uv.x);
        float r=clamp(-here.z*width/projectionMatrix[1][1],.000042,.92);
        here+=side*r*(2.*uv.y-1.);
        beam=uv;
        gl_Position=projectionMatrix*vec4(here,1.);
      }`,
      fragmentShader: `varying vec2 beam;
      uniform float time,type,transit,hush;
      uniform vec3 tint;
      float peak(float x) {return exp2(-1.442695*x*x);}
      void main(){
        float along=clamp(beam.x,0.,1.);
        float d=beam.y*2.-1.;
        float tick=time*(1.-hush);
        float w=max(.015,.48*fwidth(d));
        float speed=max(.007,min(.17,fwidth(along)));
        float behind=time/transit-along;
        float guide=smoothstep(-speed,.017+speed,behind);
        float head=peak(behind/(.057+speed))*guide;
        float trail=max(0.,behind);
        float drive=0.;
        float hot=.73;
        float gauge=.067;
        float diffuse=.41;
        if(type<.5) {
          // Charged packet with a short bright tip and a cooling tail.
          drive=guide*(.27*exp(-trail*2.3)+.86*exp(-trail*7.9))+.71*head;
          drive*=1.-smoothstep(.31,.49,time);
          gauge+=.04*head;
          hot+=1.23*head;
        } else if(type<1.5) {
          // Salvage links, steady rather than ballistic.
          drive=.68+.21*cos(41.*along-24.*tick);
        } else if(type<2.5) {
          drive=smoothstep(0.,.93,along);
          gauge=.12;
          diffuse=.7;
        } else if(type<3.5) {
          // A prism holds an unbroken fine core after the leading edge.
          drive=guide*(.79+.13*cos(along*11.-tick*20.))*(1.-smoothstep(.269,.564,time));
          drive+=head*.59;
          float crest=peak((fract(along*1.25-tick*3.1)-.5)*5.);
          float swell=exp(-along*6.8)+.73*exp((along-1.)*8.4);
          gauge=.056+.039*crest+.061*swell;
          hot=1.261+1.365*swell+.37*crest;
          diffuse=.46+.34*swell;
        } else if(type<4.5){
          // Kinetic sliver. Only the orange ablation trail persists.
          drive=guide*(1.45*peak((trail-.039)/(.07+speed))+.34*exp(-trail*4.7));
          drive*=1.-smoothstep(.19,.34,time);
          gauge=.089;
          hot=1.48;
          diffuse=.24;
        } else {
          float arc=sin(along*18.-tick*19.)*.15+sin(along*54.-tick*37.)*.039;
          d+=arc;
          drive=guide*(1.04*exp(-trail*4.3)+.22*exp(-trail*1.8));
          diffuse=.62;
          hot=.52;
        }
        float core=peak(d/(gauge+w))*gauge/(gauge+w);
        float light=peak(d/.16)*.77+peak(d/.43)*diffuse+peak(d/.69)*.084;
        vec3 glow=tint*light+mix(vec3(1.),tint,.18)*hot*core;
        // Subtle, opposing spectral edges read as one hard axial
        // beam. Fine detail collapses to the original core at distance.
        if(type>2.5 && type<3.5 && hush<.5){
          float flow=sin(42.*along-53.*tick)*.032;
          float flank=peak((abs(d)-.24-flow)/(.038+w));
          glow+=flank*tint*.37*(1.-smoothstep(.026,.19,w));
        }
        gl_FragColor=vec4(glow,drive*(1.-smoothstep(.71,1.,abs(d)))*mix(1.,.62,hush));
      }`,
    }),
  )
  mesh.name = 'Fire path'
  mesh.frustumCulled = false
  mesh.renderOrder = 7
  return mesh
}

export function setTracer(mesh, a, b, tint, age, mode, pixels, calm, calibre = 0) {
  const u = mesh.material.uniforms
  u.a.value.copy(a)
  u.b.value.copy(b)
  u.tint.value.setHex(tint)
  u.time.value = age
  u.type.value = mode
  u.hush.value = +!!calm
  u.transit.value = contactDelay(mode === 3 ? 'prism' : mode === 4 ? 'shard' : 'pulse')
  const aperture = calm ? 0 : T.MathUtils.clamp((calibre - 4) / 9, 0, 1)
  const broad = mode === 3 ? 1.13 + 0.931 * aperture : mode === 4 ? 0.85 : mode === 0 ? 1 : 0.72
  u.width.value = (2 * broad * T.MathUtils.clamp(0.009 * pixels, 6, 17)) / pixels
}

const transverse = new T.Vector3()
// Only the server's explicit miss gets a fly-by. Offset the path all the
// way outside the target's bound. Continue past it instead of stopping at
// the centre with a false hit. The seed is the public event serial.
export function passBy(from, centre, extent, sequence, to) {
  to.subVectors(centre, from)
  const range = to.length()
  if (range <= 1.25 * extent) return false
  to.normalize()
  if (Math.abs(to.y) < 0.8) transverse.set(0, 1, 0)
  else transverse.set(0, 0, 1)
  transverse
    .cross(to)
    .normalize()
    .applyAxisAngle(to, (sequence % 37) * 2.39996)
  const slope = (1.1 * extent) / Math.sqrt(range * range - extent * extent)
  to.addScaledVector(transverse, Math.max(slope, 0.016))
    .multiplyScalar(range * 1.26 + extent)
    .add(from)
  return true
}
