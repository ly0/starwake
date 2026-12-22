import * as T from 'three'

// Warm vapour and entrained seawater leave the two nasal valves together.
// Condensate slows in the air. Heavier drops follow a shorter ballistic arc.
// Particle ages are analytic, so a newly arrived observer sees the same
// instant in the plume as one who watched the entire dive.
const vertex = `
attribute vec4 jet,scatter;
uniform vec3 leftVent,rightVent;
uniform vec2 current,wind;
uniform float age,metric,ceiling,visible,gravity;
varying vec3 tone;
varying vec2 shade;
varying vec2 corner;
uniform vec3 daylight,mist;
void main(){
    float heavy=step(.44,scatter.w);
    float seconds=age-jet.x*(.961+.198*heavy);
    float lifetime=mix(.966+scatter.y*1.437,.634+scatter.y*.849,heavy);
    if(seconds<=0. || seconds>lifetime){gl_Position=vec4(3.,3.,3.,1.);return;}
    float p=seconds/lifetime;
    float scale=sqrt(metric);
    float angle=jet.z*6.2831853;
    float gust=1.-exp(-1.75*seconds);
    float rad=jet.y*jet.y*mix(.29+2.31*p,2.96,heavy);
    vec2 away=vec2(cos(angle),sin(angle))*rad;
    vec2 right=vec2(-current.y,current.x)/max(.1,length(current));
    float stream=sin(p*5.48+scatter.x*1.86+scatter.z*3.);
    vec3 pos=mix(leftVent,rightVent,step(.5,jet.w));
    vec2 ventJet=right*(jet.w-.5)*(2.63-.747*p);
    vec2 vapor=(away+ventJet+right*stream*.38)*seconds*scale;
    float speed=(5.31+scatter.x*5.04)*scale;
    float lift=  .768*speed*gust+(.64+scatter.z)*seconds;
    vec2 spray=(away+ventJet*.846)*.78*seconds*scale;
    float arc=(speed+.872)*seconds-.5*gravity*seconds*seconds;
    pos.y+=mix(lift,arc,heavy);
    pos.xz+=mix(vapor,spray,heavy);
    float slip=seconds-(1.-exp(-3.3*seconds))/3.3;
    pos.xz+=slip*mix(wind*.41-current*.967,wind*.154-current*.456,heavy);
    float f=smoothstep(ceiling-.081,ceiling+.24,pos.y);
    float a=(1.-smoothstep(.261,1.,p))*smoothstep(0.,.081,seconds);
    float diameter=mix((.41+2.96*pow(p,.89))*(.61+scatter.z*.69),.046+scatter.z*.084,heavy)*metric;
    vec4 loc=viewMatrix*vec4(pos,1.);
    float grazing=pow(max(0.,dot(normalize(pos-cameraPosition),daylight)),6.);
    float day=smoothstep(-.15,.421,daylight.y);
    tone=(vec3(.104,.174,.263)+.436*mist)*(.32+.66*day)+vec3(.811,.871,.856)*(.16+day*.64+.446*grazing+.441*heavy);
    tone*=mix(.535+.24*scatter.z,.841+.3*scatter.z,heavy);
    shade=vec2(f*a*mix(.107,.735,heavy)*visible,heavy);
    corner=position.xy;
    loc.xy+=corner*.5*diameter*vec2(1.,1.+heavy*.854);
    gl_Position=projectionMatrix*loc;
    #include <logdepthbuf_vertex>
}`
const fragment = `
varying vec3 tone;
varying vec2 shade;
varying vec2 corner;
void main(){
    float r=dot(corner,corner);
    if(r>=1. || shade.x<.001)discard;
    #include <logdepthbuf_fragment>
    float soft=1.-smoothstep(.018,1.,r);
    gl_FragColor=vec4(tone,shade.x*soft*mix(soft,1.,shade.y));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}`

function plume() {
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.instanceCount = 1040
  const jet = [],
    scatter = []
  let i = 517
  const rand = () => (i = (Math.imul(i, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let j = 0; j < g.instanceCount; j++) {
    jet.push(rand() ** 1.317, rand(), rand(), j % 2)
    scatter.push(rand(), rand(), rand(), rand())
  }
  g.setAttribute('jet', new T.InstancedBufferAttribute(new Float32Array(jet), 4))
  g.setAttribute('scatter', new T.InstancedBufferAttribute(new Float32Array(scatter), 4))
  return g
}

export function exhalation(parent, bones, sky, small, gravity) {
  const u = {
    leftVent: { value: new T.Vector3() },
    rightVent: { value: new T.Vector3() },
    metric: { value: small ? 0.59 : 1 },
    age: { value: 0 },
    ceiling: { value: 0 },
    visible: { value: 1 },
    gravity: { value: gravity },
    current: { value: new T.Vector2() },
    wind: { value: new T.Vector2() },
    daylight: sky.daylight,
    mist: sky.mist,
  }
  const g = plume()
  const material = new T.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\n' + vertex,
    fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\n' + fragment,
  })
  const mist = new T.Mesh(g, material)
  mist.visible = false
  mist.name = 'Sea breath'
  mist.frustumCulled = false
  // Compose after the transparent ocean pass so the colour capture
  // retains the suspended droplets as well as their background.
  mist.renderOrder = 64
  parent.add(mist)
  function update(v, d, observer) {
    const phase = v.breath
    mist.visible = Number.isFinite(phase) && phase > -0.126 && phase < 0.488 && d < 646
    if (!mist.visible) return
    const left = bones['vent-1'].getWorldPosition(u.leftVent.value)
    const right = bones.vent1.getWorldPosition(u.rightVent.value)
    const height = observer.height
    const above = (left.y + right.y) * 0.5 + height
    const factor = 1 - T.MathUtils.smoothstep(d, 422, 646)
    u.visible.value = factor * T.MathUtils.smoothstep(above, 0.03, 0.816 * u.metric.value)
    mist.visible = u.visible.value > 0.002
    u.age.value = (phase + 0.126) / 0.182
    u.ceiling.value = -height
    u.current.value.set(Math.sin(v.yaw) * v.speed, -Math.cos(v.yaw) * v.speed)
    u.wind.value.set(observer.wind?.[0] || 0, -(observer.wind?.[1] || 0))
  }
  return {
    update,
    dispose() {
      g.dispose()
      material.dispose()
    },
  }
}
