// Reflect the camera and its off-axis projection in the true landing
// apron. The original sensor still determines the final pixel footprint.
import * as T from 'three'
import { fieldPrograms } from './fieldprograms.js'
export function apronLens({ radius = 124, distance = 316, ceiling = 191, offset = 4.4, overscan = 1 } = {}) {
  const n = new T.Vector3(),
    base = new T.Vector3(),
    up = new T.Vector3()
  const plane = new T.Plane(),
    target = new T.Vector3(),
    clip = new T.Vector4(),
    corner = new T.Vector4()
  const mirror = new T.PerspectiveCamera()
  const screen = new T.Matrix4()
  // A conservative disc covers the full paved apron in the tangent
  // plane. The camera may have a film offset, roll or a narrow crop.
  const volume = new T.Frustum()
  const worldToClip = new T.Matrix4()
  function inFrame(camera) {
    worldToClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    volume.setFromProjectionMatrix(worldToClip)
    for (const side of volume.planes) {
      const tilt = n.dot(side.normal)
      const extent = radius * Math.sqrt(Math.max(0, 1 - tilt * tilt)) + 2
      if (side.distanceToPoint(base) < -extent) return false
    }
    return true
  }
  function aim(camera, deck, axes) {
    n.setFromMatrixColumn(axes, 1).normalize()
    base.copy(deck).addScaledVector(n, -offset)
    plane.setFromNormalAndCoplanarPoint(n, base)
    const height = plane.distanceToPoint(camera.position)
    if (!(
      height > 0.09 &&
      height < ceiling &&
      base.distanceToSquared(camera.position) < distance * distance &&
      inFrame(camera)
    ))
      return false
    const toward = camera.getWorldDirection(target).reflect(n)
    up.setFromMatrixColumn(camera.matrixWorld, 1).reflect(n)
    mirror.position.copy(camera.position).addScaledVector(n, -2 * height)
    mirror.up.copy(up)
    mirror.lookAt(toward.add(mirror.position))
    mirror.near = camera.near
    mirror.far = camera.far
    mirror.layers.mask = camera.layers.mask
    mirror.updateMatrixWorld()
    const p = mirror.projectionMatrix.copy(camera.projectionMatrix)
    const e = p.elements
    // Reflecting the forward and up axes reverses screen-right.
    // Extra film around a water reflection supplies rays displaced
    // past the real viewport by the wave normals, even during a roll.
    e[0] /= overscan
    e[5] /= overscan
    e[8] /= -overscan
    e[9] /= overscan
    // Clip the half-space below the tarmac, including tower foundations.
    // z+w defines the near plane. Keep the opposed far corner at z=w.
    plane.constant -= 0.008
    plane.applyMatrix4(mirror.matrixWorldInverse)
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    corner
      .set(Math.sign(clip.x), Math.sign(clip.y), 1, 1)
      .applyMatrix4(mirror.projectionMatrixInverse.copy(p).invert())
    const reach = corner.dot(clip)
    if (!(reach > 0.0001)) return false
    clip.multiplyScalar(2 / reach)
    e[2] = clip.x
    e[6] = clip.y
    e[10] = clip.z + 1
    e[14] = clip.w
    mirror.projectionMatrixInverse.copy(p).invert()
    screen.multiplyMatrices(p, mirror.matrixWorldInverse)
    return true
  }
  return { mirror, screen, aim }
}
// Draw the live port into a shallow, filtered image. It uses the
// ordinary station frame, so window boards, doors and wheels move in
// the very same step as their reflections. The pass never sees the
// ground, nor the material sampling this texture.
export function wetApron(renderer, station, u, film, ships) {
  if (!station || !film) return
  const { mirror, aim, screen } = apronLens()
  film.trackSpan.value = station.trackSpan
  const clearColor = new T.Color(),
    hidden = []
  let target
  function prepare(scene, camera) {
    // Puddles render into linear colour. Compiling the port for the
    // display alone leaves a second set of links for the first wet frame.
    const prior = renderer.getRenderTarget(),
      face = renderer.getActiveCubeFace(),
      mip = renderer.getActiveMipmapLevel()
    const sample = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
    try {
      renderer.setRenderTarget(sample)
      return Promise.all(
        scene.children
          .filter((node) => node === station.root || ships(node))
          .map((node) => fieldPrograms(renderer, node, camera, scene)),
      )
    } finally {
      renderer.setRenderTarget(prior, face, mip)
      sample.dispose()
    }
  }
  function reflect(scene, camera) {
    const { root, wash } = station
    const range = film.puddleScale.value
    range.z = 0
    if (!root.visible || u.storm.value.z < 0.015 || !aim(camera, wash.deck.value, root.matrix)) return
    const canvas = renderer.domElement
    const factor = Math.min(0.75, Math.sqrt(457000 / Math.max(1, canvas.width * canvas.height)))
    const w = Math.max(16, Math.round(canvas.width * factor)),
      h = Math.max(16, Math.round(canvas.height * factor))
    if (!target || target.width !== w || target.height !== h) {
      if (target) target.setSize(w, h)
      else
        target = new T.WebGLRenderTarget(w, h, {
          type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
          minFilter: T.LinearMipmapLinearFilter,
          magFilter: T.LinearFilter,
          generateMipmaps: true,
        })
      film.puddleScreen.value = target.texture
      target.texture.name = 'Apron reflection'
    }
    const prior = renderer.getRenderTarget()
    const opacity = renderer.getClearAlpha()
    renderer.getClearColor(clearColor)
    const shadow = renderer.shadowMap
    const was = shadow.autoUpdate,
      need = shadow.needsUpdate
    try {
      shadow.autoUpdate = false
      shadow.needsUpdate = false
      for (const child of scene.children) {
        if (!child.visible || child === root || child.isLight || ships(child)) continue
        child.visible = false
        hidden.push(child)
      }
      renderer.setRenderTarget(target)
      renderer.setClearColor(0, 0)
      renderer.clear()
      renderer.render(scene, mirror)
    } finally {
      for (const obj of hidden) obj.visible = true
      hidden.length = 0
      shadow.autoUpdate = was
      shadow.needsUpdate = need
      renderer.setRenderTarget(prior)
      renderer.setClearColor(clearColor, opacity)
    }
    film.puddleMatrix.value.copy(screen)
    range.set(1 / w, 1 / h, 1)
  }
  function dispose() {
    target?.dispose()
    target = undefined
    film.puddleScreen.value = null
    film.puddleScale.value.z = 0
  }
  return { prepare, reflect, dispose }
}
export const apronOptics = `
#ifdef APRON_REFLECTIONS
uniform sampler2D puddleScreen;
uniform vec3 puddleScale;
uniform mat4 puddleMatrix;
uniform vec4 trackSpan[2];
// Distance to both wheel circles. The coach and the freight vehicle
// travel in opposite directions, with unequal front and rear contacts.
vec2 wheelTrail(vec2 p,float r,float axle,vec4 span,float width){
   if(span.w<.02||abs(p.x)>6.8||abs(p.y)>21.||p.y>axle+.31)return vec2(0.);
   float corner=sign(r)*(r+p.x);
   float side=sign(length(vec2(corner,p.y))-abs(r))*sign(r);
   float wheel=abs(r+.935*side);
   float path=length(vec2(wheel,axle));
   float lateral=abs(length(vec2(corner,p.y))-path);
   float angle=atan(p.y,corner);
   float along=-abs(r)*angle;
   float reach=abs(r)*atan(axle,wheel);
   float d=along>=reach-.026?along-reach:along+reach;
   if(d<-.026||lateral>.88)return vec2(0.);
   // Abraded water film fills back in while the wheels stand still.
   vec4 elapsed=1.-smoothstep(span-.044,span+.044,vec4(d));
   float fresh=dot(elapsed,vec4(.24,.31,.276,.174))*smoothstep(.02,.096,span.w);
   float track=(1.-smoothstep(.084,.148+min(.12,width),lateral))*fresh;
   float edge=lateral-.121-(1.-fresh)*.372;
   float fringe=exp2(-648.*edge*edge)*fresh*elapsed.w;
   return vec2(track,fringe);
}
vec3 wetReflection(vec3 scene,vec3 hit,float road,float film,float puddle,float sheen,float width,float ring){
   float reach=road*puddleScale.z*(1.-smoothstep(89.,188.,length(hit-cameraPosition)));
   if(reach<.001||film<.01)return scene;
   vec4 place=puddleMatrix*vec4(hit,1.);
   if(place.w<.02)return scene;
   vec2 center=.5+.5*place.xy/place.w;
   vec2 fade=smoothstep(vec2(.0),vec2(.036),min(center,1.-center));
   if(min(fade.x,fade.y)<=0.)return scene;
   // Aggregate, shallow wheel ruts and individual impacts break up the
   // outline on different scales. Use local metres to anchor each ripple.
   vec2 st=pathXZ*.51;
   float fold=ridge(st*.184);
   vec2 fleck=vec2(ridge(st*1.38),ridge(st.yx*1.13+57.));
   vec2 gravel=vec2(ridge(st*15.+fleck),ridge(st.yx*19.+43.));
   vec2 line=max(wheelTrail(carSpace(pathXZ,crew[0]),47.55,2.429,trackSpan[0],width),wheelTrail(carSpace(pathXZ,crew[1]),-44.45,1.914,trackSpan[1],width));
   float coat=(.42*fold+.45*fleck.x+.13*gravel.y);
   float wet=smoothstep(.12,.84,film);
   float pool=smoothstep(.302,.675,coat+.21*wet-.096)*wet;
   float gloss=clamp(.74*pool+.54*puddle,0.,1.);
   gloss*=1.-.72*line.x;
   scene*=1.-.155*line.x;
   float grit=(1.-smoothstep(.012,.092,width))*(1.-gloss);
   vec2 delta=((fleck-.5)*vec2(.95,2.1)+(gravel-.5)*vec2(1.84,5.7)*grit+
      ring*vec2(-3.29,7.16)+(gravel-.5)*vec2(4.6,10.9)*line.y)*puddleScale.xy;
   vec2 uv=clamp(center+delta,.001,.999);
   float blur=clamp(1.62-1.36*gloss+.55*gravel.x*grit,.0,2.3);
   vec2 offset=puddleScale.xy*vec2(.18,1.42)*exp2(blur);
   vec4 coatLight=textureLod(puddleScreen,uv,blur)*.48
     +.26*(textureLod(puddleScreen,uv+offset,blur)+textureLod(puddleScreen,uv-offset,blur));
   float alpha=clamp(coatLight.a,0.,1.);
   vec3 color=max(coatLight.rgb,vec3(0.))/max(.025,alpha);
   vec3 surface=linearToOutputTexel(vec4(color,1.)).rgb;
   float gain=clamp(.064+.23*gloss+.76*sheen,.0,.82);
   float weight=reach*wet*fade.x*fade.y;
   vec3 wetLane=mix(scene,surface*vec3(.91,.966,1.),alpha*weight*gain);
   return wetLane+vec3(.061,.084,.109)*line.y*weight*(.07+.94*gravel.y);
}
#endif
`

// Each seed belongs to one tyre. Quantise the repetition rate (not
// the trajectory) so the clock wraps without resetting drops in flight.
export function tyreSeeds(axles, g, per = 144) {
  const random = (() => {
    let s = 17439
    return () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0
      return s / 4294967296
    }
  })()
  const n = axles.length * 2 * per
  const wheel = new Float32Array(n * 2),
    seeds = new Float32Array(n * 4)
  let k = 0
  for (const z of axles)
    for (const side of [-1, 1])
      for (let i = 0; i < per; i++, k++) {
        const high = 0.006 + 0.31 * Math.pow(random(), 3.35)
        const period = Math.sqrt((8 * high) / g)
        const rate = Math.ceil(64 / period)
        wheel.set([side * 0.935, z], 2 * k)
        seeds.set([random(), random(), random(), rate], 4 * k)
      }
  return { wheel, seeds, n }
}

const fanVertex = `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 seed;
attribute vec2 axle;
uniform float radius,gravity,velocity,starTime,raster,baseLight;
uniform vec4 storm;
varying vec2 along;
varying vec4 glint;
vec2 turn(vec2 p,float a){
  return mat2(cos(a),-sin(a),sin(a),cos(a))*p;
}
void main(){
  along=position.xy;
  float wet=smoothstep(.13,.89,storm.z);
  float period=64./seed.w;
  float vy=gravity*.5*period;
  float launch=smoothstep(.21,.81,velocity*.67-vy)*wet;
  float alpha=launch*smoothstep(seed.z*.69,.28+seed.z*.69,wet);
  if(alpha<=.001){gl_Position=vec4(-2.,0.,0.,1.);glint=vec4(0.);return;}
  float phase=fract(mod(starTime,64.)*(seed.w/64.)+seed.x);
  float age=period*phase;
  float omega=velocity/radius;
  vec2 wheel=vec2(axle.x+radius,axle.y);
  vec2 outward=sign(radius*axle.x)*normalize(wheel);
  // Go back to the contact patch at launch. Wheel velocity has
  // a different tangent and speed for all four contact patches.
  vec2 push=omega*vec2(wheel.y,-wheel.x)*(.04+.31*seed.y)+
        outward*velocity*(.042+.227*seed.z);
  vec2 p=turn(wheel+vec2(0.,.107)+outward*(.087+.052*seed.y)+push*age,-age*omega);
  vec3 local=vec3(p.x-radius,.012+.5*gravity*age*(period-age),p.y);
  vec4 eye=modelViewMatrix*vec4(local,1.);
  vec2 side=turn(push,-age*omega);
  vec3 motion=mat3(modelViewMatrix)*vec3(side.x,vy-gravity*age,side.y);
  float m=max(.00001,-eye.z*raster/projectionMatrix[1][1]);
  vec2 streak=motion.xy-motion.z*eye.xy/min(-.01,eye.z);
  float speed=length(streak);
  vec2 axis=speed>.0001?streak/speed:vec2(0.,1.);
  float width=max(.84*m,.0022+.0024*seed.y);
  float aperture=width+.0046*speed;
  eye.xy+=axis*(aperture*position.y)+width*position.x*vec2(axis.y,-axis.x);
  float size=min(1.,.011/m)*(1.-smoothstep(.023,.096,m));
  float life=smoothstep(0.,.066,phase)*(1.-smoothstep(.79,1.,phase));
  float shine=.47+.53*seed.z;
  vec3 mist=mix(vec3(.35,.57,.72),vec3(.88,.96,1.),baseLight);
  glint=vec4(mist,.53*alpha*life*size*shine);
  gl_Position=projectionMatrix*eye;
  #include <logdepthbuf_vertex>
}`

const fanFragment = `
#include <logdepthbuf_pars_fragment>
varying vec2 along;
varying vec4 glint;
void main(){
  #include <logdepthbuf_fragment>
  gl_FragColor=vec4(glint.rgb,glint.a*(1.-smoothstep(.05,1.,dot(along,along))));
  #include <colorspace_fragment>
}`
export function tyreWater(root, axles, radius, g, sky) {
  const { wheel, seeds, n } = tyreSeeds(axles, g)
  const geo = new T.InstancedBufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 1, 3, 2])
  geo.setAttribute('axle', new T.InstancedBufferAttribute(wheel, 2))
  geo.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4))
  geo.instanceCount = n
  const uniforms = {
    starTime: sky.starTime,
    storm: sky.storm,
    baseLight: sky.baseLight,
    radius: { value: radius },
    gravity: { value: g },
    velocity: { value: 0 },
    raster: { value: 0 },
  }
  const mat = new T.ShaderMaterial({
    uniforms,
    vertexShader: fanVertex,
    fragmentShader: fanFragment,
    transparent: true,
    depthWrite: false,
  })
  const drops = new T.Mesh(geo, mat)
  drops.name = 'Tyre spray'
  drops.frustumCulled = false
  drops.renderOrder = 4
  drops.visible = false
  drops.onBeforeRender = (renderer) => {
    uniforms.raster.value = 2 / (renderer.getRenderTarget()?.height || renderer.domElement.height)
  }
  root.add(drops)
  return {
    run(q, distance) {
      uniforms.velocity.value = q.speed
      drops.visible = q.speed > 0.41 && distance < 169 && sky.storm.value.z > 0.13
    },
    dispose() {
      root.remove(drops)
      geo.dispose()
      mat.dispose()
    },
  }
}
// Distance travelled in four recent time intervals. Measure real
// wheel travel instead of assuming constant speed through a stop.
// Only the last three seconds matter. Keep history independent of FPS.
export function wheelHistory() {
  const times = new Float64Array(90),
    dist = new Float64Array(times.length)
  const offsets = [0.18, 0.58, 1.31, 2.86]
  const span = new T.Vector4()
  let count = 0,
    last = -Infinity,
    prior = 0,
    entry = 0,
    route
  function clear() {
    count = 0
    last = -Infinity
    span.set(0, 0, 0, 0)
  }
  function add(t, travel) {
    const n = count++ % times.length
    times[n] = t
    dist[n] = travel
  }
  function mark(now, vehicle) {
    if (!vehicle || !Number.isFinite(now) || !Number.isFinite(vehicle.travel)) {
      clear()
      return
    }
    const travel = vehicle.travel
    const dt = now - last
    if (route !== vehicle.id || dt < 0 || dt > 0.56 || travel < prior - 0.001 || travel - prior > dt * 12 + 2)
      clear()
    // The first pose may already be moving. Keep its measured entry
    // speed fixed until enough real positions have replaced that tail.
    if (!count) {
      route = vehicle.id
      entry = Math.max(0, Math.min(7, vehicle.speed || 0))
    }
    if (!count || now - times[(count - 1) % times.length] >= 0.036) add(now, travel)
    let stop = now,
      current = travel,
      k = 0
    for (let j = 0; j < 4; j++) {
      const at = now - offsets[j]
      let start = current
      while (k < Math.min(count, times.length)) {
        const index = (count - 1 - k) % times.length
        const time = times[index],
          d = dist[index]
        if (time <= at) {
          start = d + ((current - d) * (at - time)) / Math.max(0.000001, stop - time)
          break
        }
        stop = time
        start = current = d
        k++
      }
      if (k === count) start -= entry * (stop - at)
      span.setComponent(j, Math.max(0, travel - start))
    }
    last = now
    prior = travel
  }
  return { span, mark, clear }
}
