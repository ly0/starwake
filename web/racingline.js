import * as T from 'three'
import { lineState } from './racepath.js'

const twoPi = 2 * Math.PI
function fence() {
  const pieces = 512,
    xyz = [],
    uv = [],
    triangles = []
  // A cylinder on the movement plane. Angles and height, including the
  // discontinuity at 2π, are interpolated before drawing the cadence marks.
  for (let i = 0; i <= pieces; i++) {
    const angle = (i * twoPi) / pieces
    for (const dy of [-1, 1]) {
      xyz.push(Math.cos(angle), dy, Math.sin(angle))
      uv.push(i / pieces, dy)
    }
    const j = i * 2
    if (i < pieces) triangles.push(j, j + 2, j + 3, j, j + 3, j + 1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(triangles)
  const shader = new T.ShaderMaterial({
    uniforms: { clock: { value: 0 }, tint: { value: new T.Color() }, intensity: { value: 0 } },
    side: T.DoubleSide,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
    vertexShader: `
     varying vec2 tap;
     varying float range;
     void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        range=length(p.xyz);
        tap=uv;
        gl_Position=projectionMatrix*p;
     }
    `,
    fragmentShader: `
     varying vec2 tap;
     varying float range;
     uniform float clock,intensity;
     uniform vec3 tint;
     float ticks(float turn,float w){
        float edge=clamp(fwidth(turn),.0002,.25);
        return 1.-smoothstep(w-edge,w+edge,abs(fract(turn+.5)-.5));
     }
     void main(){
        float a=tap.x, y=abs(tap.y);
        float v=abs(fwidth(tap.y));
        float axis=max(.031,v*.75);
        float ring=(1.-smoothstep(.0,axis,y))*min(1.,.095/axis);
        float fade=smoothstep(.25,2.75,range);
        float sweep=ticks(a*6.-clock*.33,.048);
        float major=ticks(a*24.,.012);
        float small=ticks(a*144.,.04);
        float stems=major*(1.-smoothstep(.57,.95,y))+small*(1.-smoothstep(.14,.27,y));
        float haze=.085*exp(-7.*y)+.13*sweep*exp(-4.*y);
        float gain=intensity*fade*(haze+.47*stems+ring*(.55+.68*ticks(a*96.,.32)+sweep));
        gl_FragColor=vec4(tint,gain);
     }
    `,
  })
  shader.forceSinglePass = true
  const ring = new T.Mesh(geo, shader)
  ring.renderOrder = 1
  return ring
}
export function finishLine(scene, canvas) {
  let halo = null
  return function draw(s, time, still) {
    const q = lineState(s)
    if (!q || document.body.classList.contains('cinema') || s.trueSky || s.finder?.active()) {
      if (halo?.visible) {
        halo.visible = false
        delete canvas.dataset.line
      }
      return
    }
    if (!halo) {
      halo = fence()
      scene.add(halo)
    }
    halo.position.set(q.x, 0, -q.y)
    halo.scale.set(q.radius, 0.42, q.radius)
    halo.visible = true
    const u = halo.material.uniforms
    u.clock.value = still ? 0 : time
    u.tint.value.set(q.passed ? 0x64ffe3 : q.armed ? 0x82dfff : 0xffbc62)
    u.intensity.value = q.alpha * (q.passed ? 1.4 : 0.95)
    const tag = (q.passed ? 'crossed' : q.armed ? 'start' : 'line') + ' ' + q.id + ' ' + q.radius
    if (canvas.dataset.line !== tag) canvas.dataset.line = tag
  }
}
