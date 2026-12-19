// The moving sheet is tris in the grid frame. There are no background
// quads: its ribs have depth and the rocks can occult them individually.
import * as T from 'three'
import { tideCasting } from './portcast.js'
import { moonChip, moonType, moonColor } from './moonore.js'
import { createBelt } from './belt.js'
import { protectSight } from './hullscreen.js'

const pattern = /-(reef|reefs|prism)-(\d+)$/
export function depositSeed(id) {
  const m = id.match(pattern)
  if (!m) return 42 + (Number(id.split('a').at(-1)) || 0)
  return (m[1] === 'prism' ? 260 : m[1] === 'reefs' ? 174 : 133) + Number(m[2])
}
const random = (seed) => () => {
  let t = (seed += 0x6d2b79f5)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const none = () => {}
const riverV = `
uniform float uClock;
uniform float uSide;
uniform float uLoom;
varying vec3 vLane;
void main(){
  float s=position.x;
  float a=position.y;
  float k=uSide;
  float t=uClock*.06;
  float drape=k*(.36+.25*sin(s*8.+t*.63)+.24*cos(s*18.+t));
  float f=sin(t+.43*s+1.1*k)*.12+cos(s*3.37+k*1.5)*.45;
  float wobble=(1.-.75*uLoom)*sin(18.*s+t*.36+1.25*k);
  float h=s*(8.+2.*f)+1.6*sin(s*7.+.16*t)+.22*wobble+1.83*drape;
  float breadth=(4.2+7.*abs(f))*(.85+.13*cos(s*24.+k));
  vec3 p=vec3(s*40.+a*4.*sin(s*2.+k),h+a*breadth, -1.81+8.3*sin(s*3.7)+4.2*drape+1.35*wobble-.3*a*a+3.6*a*cos(s*5.7+.24*t));
  vec4 eye=modelViewMatrix*vec4(p,1.);
  vLane=vec3(s,a,-eye.z);
  gl_Position=projectionMatrix*eye;
}`
const riverF = `
uniform float uClock;
uniform float uSide;
uniform float uLoom;
uniform float uGain;
varying vec3 vLane;
float salt(vec2 s){
  vec3 q=fract(s.xyx*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float sampleN(vec2 s){
 vec2 i=floor(s);vec2 u=fract(s);u=u*u*(3.-2.*u);
 return mix(mix(salt(i),salt(i+vec2(1.,0.)),u.x),mix(salt(i+vec2(0.,1.)),salt(i+vec2(1.)),u.x),u.y);
}
float weave(vec2 s){
 return sampleN(s)*.51+sampleN(s*2.21)*.256+sampleN(s*4.59)*.15+sampleN(s*9.6)*.08;
}
void main(){
 float t=uClock*.036;
 float x=vLane.x,y=vLane.y;
 float k=uSide;
 float size=(1.-smoothstep(.42,1.,abs(x)))*(1.-smoothstep(.54,1.,abs(y)))*smoothstep(1.1,5.2,vLane.z);
 if(size<.001)discard;
 float jet=weave(vec2(x*8.-t,3.2*k+y*.83+t))-.5;
 float band=y-(jet*.35+.028*sin(x*32.+t))*mix(1.,.56,uLoom)-.03*sin(x*11.+k*.67);
 float field=(weave(vec2(x*47.-t,y*2.5+k*13.7+t))+weave(vec2(x*270.+band*3.,k*6.2+.17*t)))*.55;
 float flake=sampleN(vec2(x*840.+y*4.-t,k*34.));
 float g=exp(-abs(band)*4.8);
 float dust=g*(.35+field*field*2.)+max(0.,band)*field;
 float focus=exp(-abs(band)*(34.+uLoom*17.));
 float line=exp(-abs(band+.032*jet)*245.);
 float pleat=pow(max(0.,1.-abs(band-.08-jet*.21)*3.2),4.);
 float split=exp(-abs(band-.25*jet+.06)*118.);
 float stripe=smoothstep(.3,.91,field*.66+.42*flake)*exp(-abs(band-.12)*2.);
 float mixU=smoothstep(-.03,.84,x*.59+.42+y*.34+field*.36-.1*k);
 vec3 cold=mix(vec3(.50,.17,.82),vec3(.035,.58,.97),mixU);
 vec3 rim=mix(vec3(.92,.45,.23),vec3(.12,1.,.86),mixU);
 cold=mix(cold,vec3(.1,.65,.57),uLoom*.74);
 rim=mix(rim,vec3(.94,.77,.38),uLoom*.8);
 vec3 base=(dust*.155+stripe*.44)*cold;
 base+=rim*(focus*.6+pleat*.18+split*.25)*(.2+field*field*1.62);
 base+=vec3(1.,.95,.81)*line*(.17+field*.34);
 float energy=.63+uLoom*.21+uGain*.22;
 gl_FragColor=vec4(base*energy*size*(1.-.45*abs(k)),1.);
}`

function trail(uniforms) {
  const geo = new T.PlaneGeometry(2, 2, 224, 12)
  const layer = new T.Group()
  for (const sign of [0, 1, -1]) {
    const m = new T.ShaderMaterial({
      uniforms: { ...uniforms, uSide: { value: sign } },
      vertexShader: riverV,
      fragmentShader: riverF,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
      transparent: true,
      toneMapped: false,
    })
    m.forceSinglePass = true
    const veil = new T.Mesh(geo, m)
    veil.frustumCulled = false
    veil.raycast = none
    veil.renderOrder = -10
    layer.add(veil)
  }
  return layer
}
const dustV = `
uniform float uClock;
uniform float uLoom;
uniform float uGain;
attribute vec4 scatter;
varying vec3 vTint;
void main(){
  float t=uClock*(.045+uLoom*.1);
  float phi=scatter.x+t*scatter.y;
  vec3 p=position;
  p.z+=cos(phi)*scatter.z;
  p.y+=sin(phi*.8)*scatter.z;
  p.x+=sin(phi*.56)*scatter.z;
  vec4 eye=modelViewMatrix*vec4(p,1.);
  float power=.63+.33*sin(phi*3.6+scatter.z*23.);
  float s=scatter.w*(.4+power)*33./max(1.,-eye.z);
  gl_PointSize=clamp(s,1.,8.);
  vTint=mix(vec3(.21,.67,1.),vec3(1.,.77,.49),scatter.w*.39+uLoom*.35)
       *smoothstep(.36,2.,-eye.z)*min(1.,s)*power*(.75+.52*uGain);
  gl_Position=projectionMatrix*eye;
}`
const dustF = `varying vec3 vTint;
void main() {
 vec2 q=gl_PointCoord-.5;
 float d=dot(q,q);
 gl_FragColor=vec4(vTint*(.64*exp(-20.*d)+.88*exp(-98.*d)),1.);
}`
function motes(uniforms, rng, n) {
  const geo = new T.BufferGeometry()
  const pos = new Float32Array(3 * n),
    sca = new Float32Array(4 * n)
  for (let i = 0; i < n; i++) {
    const x = (rng() - 0.5) * 2,
      g = rng() ** 1.7,
      w = 1.7 + g * 3
    pos.set(
      [
        x * 34,
        9 * x + 1.3 * Math.sin(7 * x) + w * (rng() - 0.5),
        -1.4 + 8 * Math.sin(x * 3.7) + 5 * (rng() - 0.5),
      ],
      3 * i,
    )
    sca.set([rng() * 6.28, 0.65 + rng() * 0.78, 0.35 + rng() ** 2 * 2.9, 0.11 + rng() ** 6 * 1.53], 4 * i)
  }
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setAttribute('scatter', new T.BufferAttribute(sca, 4))
  const object = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms,
      vertexShader: dustV,
      fragmentShader: dustF,
      depthWrite: false,
      blending: T.AdditiveBlending,
      transparent: true,
      toneMapped: false,
    }),
  )
  object.raycast = none
  return object
}

// Only four frontiers exist. Like their ordinary cluster counterparts
// their meshes, harmonics and authored crystal component are cached.
const cyan = new T.Color(0.19, 0.74, 1.23),
  gold = new T.Color(1.42, 0.97, 0.29)
export function orbitalDeposit(e) {
  const sample = moonType(e)
  const seed = sample ? 330 + sample : depositSeed(e.id)
  const root = protectSight(createBelt(seed, e.variant || 0))
  if (sample) {
    const grade = e.variant || 0
    const vein = new T.Group(),
      core = root.children[1]
    core.add(vein)
    vein.position.set(0.15, 0.43, -0.16)
    vein.scale.setScalar(0.58 + grade * 0.1)
    vein.rotation.set(-0.84, 1.52, -0.33)
    const glow = new T.Color(grade === 2 ? 0x72daff : moonColor(sample)).multiplyScalar(0.69 + grade * 0.33)
    root.userData.phaseGlow(glow, glow.clone().multiplyScalar(0.62))
    const cast = tideCasting(moonChip(sample), vein, new T.Object3D(), glow, shard)
    const animate = root.userData.animate
    root.userData.animate = (t) => {
      animate(t)
      cast.frame(t, glow)
    }
    root.userData.release = () => {
      cast.dispose()
      root.traverse((q) => {
        q.geometry?.dispose()
        q.material?.dispose()
        if (q.isInstancedMesh) q.dispose()
      })
    }
    return root
  }
  if (!e.id.includes('-prism-')) return root
  const core = root.children[1],
    quartz = new T.Group(),
    lab = new T.Group()
  const blind = new T.Object3D()
  core.add(quartz)
  quartz.position.set(0.04, 0.68, -0.07)
  quartz.scale.setScalar(0.74)
  quartz.rotation.set(-1.25, 0.25, 0.27)
  const cast = tideCasting(7135, quartz, blind, 0x85ffff, shard)
  const uniforms = { uClock: { value: 0 }, uLoom: { value: 0 }, uGain: { value: 0 } }
  const animate = root.userData.animate
  const wake = trail(uniforms)
  lab.add(wake, motes(uniforms, random(seed), 2500))
  lab.rotation.set(0.072, -0.11, 0.09)
  root.add(lab)
  const glow = new T.Color(),
    shade = new T.Color()
  let frozen = false
  root.userData.ion = (c, now, still) => {
    uniforms.uLoom.value = c?.stable > now ? 1 : 0
    uniforms.uGain.value = c?.charging > now ? Math.max(0, 1 - (c.charging - now) / 60) : 0
    frozen = still
    wake.children[2].visible = !still
  }
  root.userData.animate = (t) => {
    animate(t)
    uniforms.uClock.value = frozen ? 7 : t % 8192
    glow.copy(cyan).lerp(gold, uniforms.uLoom.value * 0.9 + uniforms.uGain.value * 0.5)
    root.userData.phaseGlow(glow, shade.copy(glow).multiplyScalar(0.47))
    cast.frame(t, glow)
  }
  return root
}

// A waypoint in a wave of dust: the point labelled on arrival has no
// unload service or collision radius. Lines of light must not take clicks.
export function waveMark() {
  const shell = new T.Group(),
    group = new T.Group()
  const ring = new T.TorusGeometry(0.28, 0.0014, 4, 96)
  const rim = new T.MeshBasicMaterial({
    color: 0x87e4fb,
    blending: T.AdditiveBlending,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  })
  const pulse = new T.MeshBasicMaterial({
    color: 0xfbe4be,
    blending: T.AdditiveBlending,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  })
  const geo = new T.OctahedronGeometry(0.033, 0)
  const heart = new T.Mesh(geo, pulse)
  heart.scale.y = 3
  const rng = random(73305)
  const flecks = new T.InstancedMesh(geo, rim, 248)
  const frame = new T.Object3D()
  for (let j = 0; j < 248; j++) {
    const a = rng() * 6.283,
      r = 0.35 + 1.28 * rng() ** 2
    frame.position.set(Math.cos(a) * r, (rng() - 0.5) * r * 0.48, Math.sin(a) * r * 0.4)
    frame.scale.setScalar(0.045 + rng() ** 6 * 0.22)
    frame.rotation.set(0, a, a * 0.52)
    frame.updateMatrix()
    flecks.setMatrixAt(j, frame.matrix)
  }
  flecks.raycast = none
  group.add(flecks)
  for (let i = 0; i < 3; i++) {
    const edge = new T.Mesh(ring, i === 1 ? pulse : rim)
    edge.rotation.set(i * 0.7 + 0.58, 0.41 * i, 0.25)
    edge.scale.setScalar(0.46 + i * 0.15)
    edge.raycast = none
    group.add(edge)
  }
  shell.add(group, heart)
  const state = { uClock: { value: 0 }, uLoom: { value: 0 }, uGain: { value: 0 } }
  const arc = trail(state)
  arc.position.set(-1, 1, -15)
  arc.rotation.set(0.05, -0.84, -0.23)
  arc.scale.set(1.3, 0.75, 0.68)
  arc.children[1].visible = false
  shell.add(arc)
  shell.userData.ion = (c, now, quiet) => {
    state.uLoom.value = c?.stable > now ? 1 : 0
    state.uGain.value = c?.charging > now ? 0.6 : 0
    arc.children[2].visible = !quiet
  }
  let still = false
  shell.userData.read = (_, reduced) => {
    still = reduced
  }
  shell.userData.animate = (t) => {
    state.uClock.value = still ? 14 : t % 8192
    group.rotation.y = still ? 0.3 : t * 0.07
    group.rotation.z = still ? 0.2 : 0.35 * Math.sin(t * 0.24)
    pulse.opacity = still ? 0.62 : 0.51 + 0.28 * Math.cos(t * 1.7)
  }
  shell.userData.release = () => {
    arc.children[0].geometry.dispose()
    for (const m of arc.children) m.material.dispose()
    ring.dispose()
    geo.dispose()
    rim.dispose()
    pulse.dispose()
    flecks.dispose()
  }
  return shell
}

function shard(tone) {
  const material = new T.MeshStandardMaterial({ roughness: 0.31, metalness: 0.23 })
  material.customProgramCacheKey = () => 'ion-quartz-v1'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.latticeTint = tone
    shader.vertexShader =
      `attribute vec3 paint;
    attribute vec4 finish;
    varying vec3 vStone,vPaint;
    varying float vOcclusion;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vPaint=paint;
      vOcclusion=finish.w;
      vStone=position;
    `,
      )
    shader.fragmentShader =
      `varying vec3 vStone,vPaint;
      varying float vOcclusion;
      uniform vec3 latticeTint;
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      diffuseColor.rgb=mix(vec3(.02,.048,.070),vPaint,.74)*(.33+.67*vOcclusion);
    `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
      #include <emissivemap_fragment>
      float d=dot(vStone,vec3(-.47,.68,1.));
      float incidence=abs(dot(normalize(vNormal),normalize(vViewPosition)));
      float facet=pow(1.-incidence,3.4);
      float veins=smoothstep(.87,1.,.5+.5*sin(d*81.+sin(17.*d)*1.3+vStone.x*.72));
      float sheen=pow(.5+.5*cos(d*6.+incidence*4.3),4.);
      totalEmissiveRadiance+=vOcclusion*(.019+.16*facet+.17*sheen+.06*veins)*mix(latticeTint,vPaint,.54);
    `,
        )
  }
  return material
}
shard.prepare = protectSight
