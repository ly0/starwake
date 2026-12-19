import * as T from 'three'

// An incoming passage is a measurement at the fixed aperture. It has
// no source vector at the receiving end. Project a transient current
// around the actual coils, never a line to a guessed arrival position.
// A single toroidal surface is shared by simultaneous handoffs.
const vertex = `
uniform float phase;
uniform float density;
varying vec4 band;
const float tau = 6.28318530718;
void main() {
  float theta = tau*uv.x;
  float phi = tau*uv.y;
  float t = phase;
  float q = 1.-pow(1.-t,1.72);
  float a = theta+.10*q;
  float z = .62*sin(5.*a+q*3.)+.24*sin(11.*a-q*4.)+.12*sin(19.*a-2.*q);
  float offset = (24.+82.*q)*z;
  float span = (57.+236.*q)*(.92+.13*density);
  float front = 511.+1470.*q+offset;
  float radial = front+span*cos(phi);
  float depth = span*(.59*sin(phi)+.16*sin(8.*a+1.8*t)+.08*cos(13.*a-3.*t));
  vec3 at = vec3(radial*vec2(cos(theta),sin(theta)), depth);
  gl_Position = projectionMatrix*modelViewMatrix*vec4(at,1.);
  band = vec4(theta,phi,t,z);
}`
const fragment = `
uniform float density;
uniform vec3 light;
varying vec4 band;
float wire(float x,float blur) {
  float px = fwidth(x);
  return exp(-abs(x)/max(.0001,blur+.31*px))*blur/(blur+.23*px);
}
void main(){
  float a=band.x, p=band.y, t=band.z, n=band.w;
  float radial=cos(p);
  float sheets=sin(p);
  float arc=.13*sin(11.*a-3.1*t)+.085*sin(5.*a+6.*t);
  float drift=.046*sin(43.*a+6.*t)+.024*sin(59.*a-5.*t);
  float d=radial-.31-arc-drift;
  float crest=wire(d,.043);
  float echo=wire(d+.33+.14*n,.031)+.44*wire(d+.65+.18*n,.021);
  float grain=.5+.5*sin(77.*a+12.*n+.21*sin(31.*a)+sheets*3.1);
  float curl=sin(12.*a+6.*t+3.*sheets+4.*n);
  float strands=wire(sin(d*23.+1.8*curl+6.*n),.19);
  float fringe=pow(.5+.5*sin(a*23.+6.*t+3.*n),5.);
  float fog=exp(-abs(d)*2.7)*(.12+.17*grain+.19*fringe+.28*strands);
  float jets=wire(sin(12.*a+1.74*n+t),.12)*wire(d+.2,.46);
  float falloff=smoothstep(.005,.12,t)*(1.-smoothstep(.22,1.,t));
  float aperture=1.-smoothstep(.65,1.,abs(radial));
  float glow=(crest+.33*echo+.45*fog+.61*jets)*(.57+.55*grain+.16*curl);
  vec3 tip=mix(light,vec3(.66,.92,1.),.54+.31*crest);
  vec3 tint=mix(vec3(.21,.38,.86),tip,.38+.62*smoothstep(-.4,.1,d));
  float alpha=falloff*glow*aperture*(.79+.26*density);
  gl_FragColor=vec4(tint,clamp(alpha,0.,.95));
}`

export function receiveWave(canvas) {
  let wave
  function clear() {
    if (!wave?.parent) return
    wave.removeFromParent()
    delete canvas.dataset.receiverWave
  }
  function draw(disk, age, count) {
    if (!disk || age < 0 || age >= 1 || !count) return clear()
    if (!wave) {
      const uniforms = {
        phase: { value: 0 },
        density: { value: 0 },
        light: { value: new T.Color() },
      }
      const material = new T.ShaderMaterial({
        vertexShader: vertex, fragmentShader: fragment,
        uniforms, side:T.DoubleSide, transparent:true, depthWrite:false,
        blending:T.AdditiveBlending,
      })
      material.forceSinglePass=true
      wave = new T.Mesh(new T.PlaneGeometry(1, 1, 184, 44), material)
      wave.frustumCulled = false
      wave.raycast = () => {}
      wave.renderOrder = 2
    }
    const u=wave.material.uniforms
    if (disk !== wave.parent) {
      disk.add(wave)
      u.light.value.copy(disk.material.uniforms.tone.value)
      canvas.dataset.receiverWave='true'
    }
    u.phase.value = age
    u.density.value = Math.min(1,Math.log2(count)/4)
  }
  return {draw,clear}
}
