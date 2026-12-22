// A moving storm can cover the far side of the ridge while it stays dry
// here. Sample the recent weather at each site in the valley, not just
// at the current camera. Compress the distant part of the field to keep
// the small ridges near the aircraft in focus.
import * as T from 'three'
import { frontTerms, periods } from './rainfield.js'

const cells = 161
const step = 15
const taps = Array.from({ length: 16 }, (_, i) => {
  const age = i * step
  return [periods.map((n) => (age * Math.PI * 2) / n), Math.exp(-age / 85)]
})

export const powderField = `
uniform vec4 flurry;
uniform vec2 adhesion;
uniform sampler2D mantleMap;
float accretion(vec2 xz) {
  if (adhesion.x<=.001)return flurry.y;
  // Inverse of 1240*x+7200*x*x. Centre on texel 80 at the fix.
  vec2 uv=sign(xz)*(2.*abs(xz))/(1240.+sqrt(1537600.+28800.*abs(xz)));
  return mix(flurry.y,textureLod(mantleMap,vec2(.5)+uv*(80./161.),0.).r,adhesion.x);
}
`

const fragmentShader = `
uniform mat3 globalFrame;
uniform vec4 rainFront;
uniform float worldR;
uniform vec4 phases[16];
uniform float weights[16];
void main(){
  vec2 p=(gl_FragCoord.xy-80.5)/80.;
  vec2 xz=p*(1240.+7200.*abs(p));
  // Project onto the planet for the same height-independent pressure
  // phases as groundWeather, including the second-order drop at range.
  vec3 toPoint=vec3(xz.x,worldR,xz.y);
  float r=length(toPoint);
  vec3 delta=globalFrame*vec3(xz.x*worldR/r,-dot(xz,xz)*worldR/(r*(r+worldR)),xz.y*worldR/r);
  vec4 start=rainFront+vec4(
   dot(delta,vec3(${frontTerms[0]})),
   dot(delta,vec3(${frontTerms[1]})),
   dot(delta,vec3(${frontTerms[2]})),
   dot(delta,vec3(${frontTerms[3]})));
  float soak=0.;
  for(int i=0;i<16;i++){
    vec4 q=start+phases[i];
    float a=cos(q.w);
    float pressure=.474+.308*sin(q.x+.34*cos(q.y))+.179*cos(q.y-.31*sin(q.z))+.129*sin(q.z+.3*a)+.049*a;
    soak+=weights[i]*smoothstep(.59,.90,pressure);
  }
  gl_FragColor=vec4(1.-exp(-soak*.65),0.,0.,1.);
}
`
export function snowPack(u) {
  const sheet = new T.WebGLRenderTarget(cells, cells, { format: T.RedFormat, depthBuffer: false })
  u.mantleMap.value = sheet.texture
  const uniforms = {
    globalFrame: u.globalFrame,
    worldR: u.worldR,
    rainFront: u.rainFront,
    phases: { value: taps.map(([v]) => new T.Vector4(...v)) },
    weights: { value: taps.map(([, v]) => v) },
  }
  const geometry = new T.PlaneGeometry(2, 2)
  const mat = new T.ShaderMaterial({
    vertexShader: 'void main(){gl_Position=vec4(position.xy,1.,1.);}',
    uniforms,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    blending: T.NoBlending,
  })
  const plane = new T.Mesh(geometry, mat)
  plane.frustumCulled = false
  const scene = new T.Scene()
  scene.add(plane)
  return {
    update(gl, cam, weather, h) {
      u.adhesion.value.set(weather?.field ?? 0, 1 - (weather?.front ?? 0))
      if (!weather || h >= 8000 || weather.field <= 0.001) {
        u.adhesion.value.x = 0
        return
      }
      const saved = gl.getRenderTarget()
      gl.setRenderTarget(sheet)
      gl.render(scene, cam)
      gl.setRenderTarget(saved)
    },
    prepare(gl, cam) {
      return gl.compileAsync(scene, cam)
    },
    dispose() {
      u.mantleMap.value = null
      scene.clear()
      geometry.dispose()
      mat.dispose()
      sheet.dispose()
    },
  }
}
