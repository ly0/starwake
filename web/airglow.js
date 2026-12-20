// Engine wash, sensor fan and ion trail share the floating, metre-scale
// tangent scene. No interaction or survey completion is inferred here.
import * as T from 'three'
import { smooth, saturate, basis, jitter, tau } from './crust.js'
import { localPoint } from './terrainkit.js'
import { closestSpecies } from './flightcards.js'

const up = new T.Vector3(0, 1, 0),
  v3 = (x, y, z) => new T.Vector3(x, y, z)
function volume(body, color = 0x9cffed) {
  const m = new T.ShaderMaterial({
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      tone: { value: new T.Color(color) },
      cycle: { value: 0 },
      power: { value: 0 },
      clock: { value: 0 },
    },
    vertexShader: `
       #include <common>
       #include <logdepthbuf_pars_vertex>
       varying vec2 cell;
       void main(){
          cell=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          #include <logdepthbuf_vertex>
       }
    `,
    fragmentShader: `
       #include <common>
       #include <logdepthbuf_pars_fragment>
       varying vec2 cell;
       uniform float cycle,power,clock;
       uniform vec3 tone;
       void main(){
          #include <logdepthbuf_fragment>
          float alpha=.0;
          vec3 tint=tone;
          ${body}
          gl_FragColor=vec4(tint,max(0.,alpha)*power);
          #include <colorspace_fragment>
       }
    `,
  })
  m.forceSinglePass = true
  return m
}
const scanFan = `
  float s=cell.y;
  float line=pow(abs(cos(cell.x*87.96459)),96.);
  float sweep=1.-smoothstep(.0,.067,abs(fract(1.-s+cycle*3.)-.5));
  float rings=smoothstep(.91,1.,cos(s*81.-clock*6.));
  alpha=(.026+.067*line+.121*sweep+.025*rings)*(.51+.49*s);
  tint+=vec3(.243,.42,.6)*sweep;
`
const radiance = `
  vec2 p=(cell-.5)*2.;
  float r=length(p);
  float rim=abs(r-.89);
  float wave=1.-smoothstep(.0,.085,abs(r-fract(cycle*2.31)));
  float ray=cos(atan(p.y,p.x)*24.-clock*2.33);
  alpha=exp(-3710.*rim*rim)*(.83+.33*ray)+.53*wave+.14*(1.-smoothstep(.51,.78,r))+.23*exp(-17.*r*r);
`
const plasma = `
  float k=cell.y;
  float noise=.62+.15*cos(cell.x*18.84956+1.31*k)+.12*cos(cell.x*56.54867+3.*k-clock*2.);
  float comb=pow(.5+.5*cos(6.283*(41.*cell.x+sin(cell.x*12.566+clock*.35)+k*.51)),2.);
  float wake=cos(36.*k-clock*17.+cos(cell.x*6.283+clock));
  alpha=(.036+.154*comb+.013*wake)*noise*pow(1.-k,2.);
  tint=mix(tone,vec3(.135,.367,.97),smoothstep(.01,.9,k));
`
const dustVertex = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform float clock,level,power,scope,terrain;
  uniform vec2 breeze;
  varying float vTint,opacity;
  void main(){
     float a=position.x;
     float cycle=fract(clock*(.81+.44*position.y)+position.z);
     float whirl=a+cycle*(.352+position.y*.178);
     float radius=(5.+position.y*6.)+cycle*(24.+12.*position.z);
     vec2 d=vec2(sin(whirl),cos(whirl));
     vec2 p=radius*d+breeze*cycle;
     float lift=sin(cycle*3.14159);
     float y=level+.7+lift*(1.7+3.13*position.y)+sin(a*3.+6.*cycle)*.5;
     vec4 local=modelViewMatrix*vec4(p.x,y,p.y,1.);
     gl_Position=projectionMatrix*local;
     gl_PointSize=min(157.,(3.41+5.18*cycle)*scope/max(1.,-local.z));
     opacity=power*(.52+.48*position.y)*lift*lift*(.49+.44*position.z);
     vTint=position.z+cycle*.4;
     #include <logdepthbuf_vertex>
  }
`
const dustFragment = `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying float vTint,opacity;
  uniform vec3 tint;
  void main(){
     #include <logdepthbuf_fragment>
     vec2 uv=gl_PointCoord*2.-1.;
     float r2=dot(uv,uv);
     if(r2>=1.)discard;
     float v=exp(-3.72*r2);
     gl_FragColor=vec4(tint*(.84+.33*vTint),opacity*v);
  }
`
function dust(c) {
  const color = [0xc4dee0, 0xaec5d8, 0xc39278, 0xd5efff, 0xbdb5aa, 0xe3b178, 0xb4c9cd, 0xb4a080][c.terrain]
  const material = new T.ShaderMaterial({
    uniforms: {
      tint: { value: new T.Color(color).convertLinearToSRGB() },
      level: { value: 0 },
      clock: { value: 0 },
      scope: { value: 720 },
      breeze: { value: new T.Vector2() },
      power: { value: 0 },
    },
    vertexShader: dustVertex,
    fragmentShader: dustFragment,
    transparent: true,
    depthWrite: false,
  })
  const points = []
  for (let i = 0; i < 471; i++)
    points.push(i * 2.39996, 0.5 + 0.5 * jitter(i + 104), 0.5 + 0.5 * jitter(i + 442))
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const p = new T.Points(g, material)
  p.frustumCulled = false
  return p
}
export function airglow(c, active) {
  const beam = volume(scanFan),
    hot = volume(radiance, 0x64e6fa),
    ion = volume(plasma, 0xff9838)
  const fan = new T.Mesh(new T.CylinderGeometry(1, 0.004, 1, 48, 1, true).translate(0, 0.5, 0), beam)
  const reading = new T.Mesh(new T.PlaneGeometry(2, 2), hot)
  const surge = new T.Mesh(new T.CylinderGeometry(1, 0.408, 1, 53, 1, true).translate(0, 0.5, 0), ion)
  const wash = dust(c)
  const root = new T.Group()
  root.add(fan, reading, surge, wash)
  const beamAxis = new T.Vector3()
  function update(state, cam, t, pixels, inspect) {
    const k = state.reading,
      s = state.phase
    const burning = s === 'entry' && c.chart.air > 0
    const low = state.skids ?? Infinity
    const down = s === 'lift' || s === 'settle' || s === 'air'
    const haze = down ? state.lift * (1 - smooth((low - 7) / 48)) * saturate(1 - state.groundSpeed / 82) : 0
    wash.visible = haze > 0.009 && !inspect
    if (wash.visible) {
      const u = wash.material.uniforms
      u.clock.value = t
      u.power.value = haze * (state.surface?.site >= 0 ? 0.176 : 0.31)
      u.level.value = state.surface.level - state.height
      u.scope.value = pixels * 0.92
      u.breeze.value.set(state.wind?.[0] || 0, -(state.wind?.[1] || 0))
    }
    const density = burning ? Math.sqrt(c.chart.air) * Math.exp(-Math.max(0, state.height) / 37700) : 0
    const force = state.boost
      ? 0.31
      : burning
        ? saturate((Math.abs(state.vs) + state.groundSpeed) / 11300) * Math.sqrt(density) * 1.68
        : 0
    surge.visible = force > 0.01 && !inspect
    if (surge.visible) {
      const flight = v3(
        -Math.sin(state.yaw) * state.groundSpeed,
        -state.vs,
        Math.cos(state.yaw) * state.groundSpeed,
      ).normalize()
      surge.quaternion.setFromUnitVectors(up, flight)
      surge.position.copy(flight).multiplyScalar(-11.8)
      surge.scale.set(32, 71 + 36 * force, 32)
      ion.uniforms.tone.value.set(burning ? 0xff862f : 0x76cbff)
      ion.uniforms.power.value = force
      ion.uniforms.clock.value = t
    }
    fan.visible = reading.visible = false
    if (!k || inspect) return
    const q =
      k < 8
        ? c.chart.signals[k - 3]
        : k < 13
          ? c.chart.samples[k - 8]
          : closestSpecies(c.chart, state, k - 13)
    if (!q) return
    const focus = v3(...localPoint(basis(state.at), c.R, q.at, q.height ?? q.h))
    focus.y += k < 8 ? -state.height : k < 13 ? 13 - state.height : 2.7 - state.height
    const own = active.node
    fan.position.set(0, 1.7, -12.4).applyQuaternion(own.quaternion)
    if (k < 8 && focus.length() < 22) {
      focus.set(0, 3.4, -64).applyQuaternion(own.quaternion)
    }
    const step = beamAxis.copy(focus).sub(fan.position),
      r = step.length()
    if (r < 2) return
    const pct = (state.pulse || 0) / 13
    const width = Math.min(k < 8 ? 34 : k < 13 ? 17 : 14, 2.7 + r * 0.058)
    const reach = width * (0.73 + 0.32 * smooth(pct * 4))
    fan.visible = reading.visible = true
    fan.quaternion.setFromUnitVectors(up, step.normalize())
    fan.scale.set(reach, r, reach)
    reading.quaternion.copy(cam.quaternion)
    reading.position.copy(focus)
    reading.scale.setScalar(Math.max(reach * 1.08, 0.019 * r))
    for (const m of [hot, beam]) {
      m.uniforms.power.value = 0.82 + smooth(pct * 5) * 0.34
      m.uniforms.cycle.value = pct
      m.uniforms.clock.value = t
    }
  }
  return {
    root,
    update,
    dispose() {
      for (const obj of root.children) {
        obj.geometry.dispose()
        obj.material.dispose()
      }
    },
  }
}
