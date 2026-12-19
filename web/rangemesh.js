import * as T from 'three'
import { fireColors } from './firebands.js'

// The disc lives in the same depth buffer as ships and dock structures.
// Derivative widths keep kilometre rings legible at grazing angles.
const vertexShader = `
varying vec2 ground;
void main() {
  ground=position.xy;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,0.0,-position.y,1.0);
}`
const fragmentShader = `
uniform float fade, stepKM, outer, sensor, aim, focus, cut, service;
uniform vec2 foot;
uniform float fire, fall;
uniform vec3 charge;
varying vec2 ground;
float pen(float d, float scale, float thickness) {
  return 1.0-smoothstep(thickness*.5-.4,thickness*.5+.6,abs(d)/scale);
}
float repeatline(float turns, float width, float thick) {
  return pen(fract(turns+0.5)-0.5,max(.00001,width),thick);
}
void main() {
  vec2 p=ground*outer;
  float r=length(p);
  float a=atan(p.x,p.y);
  float t=a/6.2831853;
  float fw=max(fwidth(r),.00001);
  float turn=max(length(fwidth(p)),.00001)/(6.2831853*max(r,.002));
  float q=length(p-foot);
  float dw=max(fwidth(q),.00001);
  if(r>outer+fw*2.)discard;
  float normal=r/outer;
  float soft=smoothstep(.03,.21,normal);
  float chart=1.-smoothstep(.78,1.,normal);
  float ring=repeatline(r/stepKM,fw/stepKM,1.0);
  float mid=repeatline(2.*r/stepKM,2.*fw/stepKM,.8);
  float dash=step(.28,fract(94.*t));
  float spine=repeatline(t*4.,turn*4.,1.1);
  float spoke=repeatline(t*12.,turn*12.,.75);
  float mainTick=repeatline(t*36.,turn*36.,1.25)*smoothstep(.943,.948,normal);
  float subTick=repeatline(t*180.,turn*180.,.8)*smoothstep(.973,.977,normal);
  float rim=pen(r-outer,fw,1.25);
  float grid=max(rim*.71,max(mainTick*.78,subTick*.43));
  grid=max(grid,soft*max(ring*.46,max(mid*dash*.16,max(spine*.34,spoke*.18))));
  vec3 film=vec3(.001,.015,.035);
  float alpha=(.22+chart*.33)+grid*.43;
  vec3 ink=mix(film,vec3(.25,.68,.89),grid);
  // Keep the lock boundary visible when an optimal coincides with it.
  float track=pen(r-sensor,fw,2.35)*step(.53,fract(t*86.))*step(.001,sensor);
  float edge=pen(r-fire,fw,1.85)*step(.001,fire);
  float tail=pen(r-fall,fw,1.5)*step(.32,fract(t*56.))*step(.001,fall);
  float filterKM=max(.0001,fw*10.);
  float beam=(1.-smoothstep(.0,filterKM,abs(r-fire)))*step(.001,fire);
  float zone=1.-smoothstep(fire-max(fw,fire*.18),fire+fw,r);
  float strength=step(.001,fire)*(.048*zone+.066*smoothstep(.25,1.,r/max(.001,fire))*zone);
  if(fall>fire) {
    float u=clamp((r-fire)/max(.0001,fall-fire),.0,1.);
    float sector=step(fire,r)*step(r,fall);
    strength+=sector*mix(.172,.032,u);
  }
  float halo=max(edge,max(.85*tail,.32*beam));
  ink=mix(ink,charge,max(halo,strength));
  alpha=max(alpha+strength*.48,max(.98*edge,.88*tail));
  float fan=1.-smoothstep(.002,.114,abs(sin(a-aim)));
  float ray=pen(r*sin(a-aim),fw,1.)*step(.0,cos(a-aim));
  float onLine=step(.001,focus)*step(r,focus)*soft;
  float signal=max(ray*.87,fan*.18*step(.0,cos(a-aim)))*onLine;
  float band=pen(q-cut,dw,1.75)*step(.001,cut);
  float glow=(1.-smoothstep(.0,dw*8.,abs(q-cut)))*step(.001,cut);
  vec3 amber=vec3(1.,.56,.13);
  vec3 teal=vec3(.09,.94,.74);
  vec3 tint=service>.5?teal:amber;
  ink=mix(ink,amber,signal);
  ink=mix(ink,vec3(.18,.88,1.),track);
  ink=mix(ink,tint,max(band,.28*glow));
  alpha=max(alpha,max(.95*track,max(.91*band,signal)));
  gl_FragColor=vec4(ink,alpha*fade);
  #include <colorspace_fragment>
}`
export function rangeMesh(scene) {
  const vars = Object.fromEntries(
    ['fade', 'stepKM', 'outer', 'sensor', 'aim', 'focus', 'cut', 'service', 'fire', 'fall'].map((k) => [
      k,
      { value: 0 },
    ]),
  )
  vars.foot = { value: new T.Vector2() }
  const inks = fireColors.map((color) => new T.Color(color))
  vars.charge = { value: inks[0] }
  const material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: vars,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  })
  material.forceSinglePass = true
  const object = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  object.frustumCulled = false
  object.visible = false
  object.renderOrder = 18
  scene.add(object)
  const eye = new T.Vector3(),
    point = new T.Vector3()
  return {
    apply(cam, center, state, w, h, cx, cy) {
      const { yaw, pitch, radius, ease, alpha, lines, sample } = state
      const { contact: c, sensor, fire } = sample
      const portrait = w < 900
      const fov = portrait ? 56 : 46
      const f = (h * 0.5) / Math.tan((fov * Math.PI) / 360)
      const short = portrait && h <= 540
      const low = portrait && h <= 780
      const mini = portrait && !short && h <= 610
      const extent = Math.min(
        w * (portrait ? 0.404 : 0.291),
        h * (short ? 0.261 : mini ? 0.163 : portrait ? 0.296 : w <= 1199 ? 0.382 : 0.418),
      )
      const distance = radius * Math.hypot(f / extent, Math.cos(pitch))
      const anchorX = w * (portrait ? 0.5 : 0.423)
      const anchorY = h * (short ? 0.48 : mini ? 0.48 : portrait ? (low ? 0.447 : 0.453) : 0.422)
      // Slerp direction, interpolate the aim separately. A linear eye
      // interpolation can cross the hull when looking upwards.
      const bearing = cam.getWorldDirection(eye)
      const phi = -Math.asin(T.MathUtils.clamp(bearing.y, -1, 1))
      const old = Math.atan2(bearing.x, -bearing.z)
      const roll = old + Math.atan2(Math.sin(yaw - old), Math.cos(yaw - old)) * ease
      const slope = phi + (pitch - phi) * ease
      const origin = Math.max(0.025, center.distanceTo(cam.position))
      const len = origin * Math.pow(distance / origin, ease)
      point.copy(cam.position).addScaledVector(bearing, origin).lerp(center, ease)
      eye.set(Math.sin(roll) * Math.cos(slope), -Math.sin(slope), -Math.cos(roll) * Math.cos(slope))
      cam.position.copy(point).addScaledVector(eye, -len)
      cam.up.set(0, 1, 0)
      cam.lookAt(point)
      cam.fov += (fov - cam.fov) * ease
      cam.far = Math.max(cam.far, len + radius + 40)
      cam.near = Math.max(cam.near, 0.003 + 0.00015 * distance * ease)
      const x = cam.view?.offsetX ?? w * 0.5 - cx,
        y = cam.view?.offsetY ?? h * 0.5 - cy
      cam.setViewOffset(
        w,
        h,
        x + (w * 0.5 - anchorX - x) * ease,
        y + (h * 0.5 - anchorY - y) * ease,
        w,
        h,
      )
      if (alpha <= 0) return
      object.position.copy(center)
      object.scale.setScalar(radius)
      object.visible = true
      vars.fade.value = alpha
      vars.stepKM.value = lines
      vars.outer.value = radius
      vars.sensor.value = sensor
      vars.fire.value = fire?.radius || 0
      vars.fall.value = fire?.outer || 0
      vars.charge.value = inks[fire?.shade || 0]
      vars.aim.value = c?.aim ?? 0
      vars.focus.value = c?.run ?? 0
      vars.cut.value = c?.footprint ?? 0
      vars.foot.value.set(c?.x || 0, c?.y || 0)
      vars.service.value = c?.volume && c.workRange <= c.volume.radius ? 1 : 0
    },
    hide() {
      object.visible = false
    },
  }
}
