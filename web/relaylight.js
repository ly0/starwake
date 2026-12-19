import * as T from 'three'
import { surfaceLibrary, parameters, writeSphere, panorama, setSurveySky } from './telescope.js'
import { receivingOptic } from './receiver.js'
import { skyExposure } from './firmament.js'
import { alignClouds, dropLight, sightLight, backdrop } from './dustlight.js'

// A remote optical projection on the inner face of the actual gate mesh.
// It has no collidable objects, hit proxy or access to other players.
const vertex = `
varying vec2 xy;
varying vec3 eye;
void main(){
 vec4 local=modelViewMatrix*vec4(position,1.);
 // All parents of this disk have uniform scale.
 eye=normalize(-local.xyz*mat3(modelViewMatrix));
 xy=uv*2.-1.;
 gl_Position=projectionMatrix*local;
}
`
const fragment =
  surfaceLibrary +
  panorama +
  `
uniform vec3 rimTone;
uniform sampler2D chart;
uniform float time,level,charge;
varying vec3 eye;
void main(){
 float r=length(xy);
 if(r>1.)discard;
 vec2 p=xy;
 // Mild edge dispersion of the projection glass. The ray origin follows
 // the eye through a small exit pupil, independent of camera field of view.
 float a=atan(p.y,p.x);
 float swirl=sin(a*3.+time*1.05+14.*r)+.43*sin(a*8.-time*1.7+32.*r);
 float rim=smoothstep(.51,.99,r);
 p+=swirl*vec2(p.y,-p.x)*(.017+.014*charge)*rim;
 p+=normalize(eye).xy*.125;
 p+=kind<0.?vec2(.076,-.047):vec2(.092,-.105);
 vec3 ray=normalize(vec3(p*slope,1.));
 vec3 dir=toWorld*ray;
 vec3 glow=skyAt(dir);
 vec2 starUV=lonlat(dir)/vec2(2.*PI,PI)+.5;
 if(kind>=0.)glow+=texture2D(chart,starUV).rgb*.92;
 vec3 contact=cross(ray,cross(ray,center))/radius;
 float distanceFromCenter=length(contact);
 float coverage=fwidth(distanceFromCenter)*.63;
 vec3 normal=toWorld*normalize(contact-ray*sqrt(max(0.,1.-distanceFromCenter*distanceFromCenter)));
 vec4 disk=kind<0.?star(distanceFromCenter,normal,contact):planet(distanceFromCenter,normal,dir);
 float m=disk.a;
 if(kind>=0.){
    float limb=exp(-abs(distanceFromCenter-1.)*28.);
    float phase=clamp(.5-.5*dot(dir,toSun),0.,1.);
    float twilight=1.-smoothstep(.035,.295,phase);
    disk.rgb*=.916+twilight*.72;
    disk.rgb=disk.rgb/(1.+.095*disk.rgb);
    disk.rgb+=vec3(.042,.11,.195)*(1.-phase)+ink*limb*.33;
    m=mix(m,1.-smoothstep(1.-coverage,1.+coverage,distanceFromCenter),.43);
    glow+=ink*(.04*exp(-abs(distanceFromCenter-1.)*4.7)+.18*limb);
 }else{
    // Solar prominences and accretion use their own tangent camera.
    disk.rgb*=.92;
 }
 vec3 col=mix(glow,disk.rgb,m);
 float lens=pow(r,5.);
 vec3 edge=rimTone*(.034+.21*lens+.33*pow(r,16.));
 col=col*(1.-rim*.36)*(1.-.46*smoothstep(.32,.97,charge))+edge;
 if(linearOutput>.5)col=sRGBTransferEOTF(vec4(clamp(col,0.,1.),1.)).rgb;
 float reveal=1.-smoothstep(level*1.24-.22,level*1.24,r);
 gl_FragColor=vec4(col,level*reveal*(.986-.19*rim));
}
`

function makeLens(texture) {
  const width = 1024
  const sensor = new T.DataTexture(
    new Uint8Array(width * width * 2),
    width,
    width / 2,
    T.RGBAFormat,
  )
  sensor.minFilter = sensor.magFilter = T.LinearFilter
  sensor.wrapS = T.RepeatWrapping
  const initial = {
    ...parameters(),
    chart: sensor,
    pano: null,
    cloud: null,
    exposure: 1.1,
    ...backdrop(texture),
    axes: new T.Matrix3(),
    slope: new T.Vector2(),
    toWorld: new T.Matrix3(),
    time: 0,
    level: 0,
    rimTone: new T.Color(),
    charge: 0,
  }
  const u = Object.fromEntries(Object.entries(initial).map(([k, value]) => [k, { value }]))
  const material = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  })
  // Draw after the opaque gate and foreground ship, before the original
  // additive edge, with the same plane, scale, depth test and orientation.
  const film = new T.Mesh(new T.PlaneGeometry(1260, 1260), material)
  film.renderOrder = -16
  film.raycast = () => {}
  return { film, u, sensor, width }
}
export function pairedLight(drawable, sky) {
  const texture = sky.texture
  let glass,
    parent,
    plan,
    level = 0
  function unbind() {
    if (!parent) return
    parent.material.uniforms.projection.value = 0
    parent.remove(glass.film)
    parent = null
    plan = null
    level = 0
    const u = glass.u
    dropLight(u)
    for (const tex of [u.pano, u.cloud, u.relief]) sky.retained.delete(tex.value)
    u.pano.value = u.cloud.value = u.relief.value = null
    delete drawable.dataset.projection
    delete drawable.dataset.receiver
  }
  function bind(home, way, disk) {
    unbind()
    plan = receivingOptic(home, way)
    if (!plan) return
    glass ??= makeLens(texture)
    const { id, subject: q, view, field, cone } = plan
    const { film, u, sensor, width } = glass
    parent = disk
    disk.add(film)
    const c = Math.tan(0.5 * cone)
    u.slope.value.set(c, c)
    u.toWorld.value.set(...view.r, ...view.u, ...view.f).transpose()
    u.rimTone.value.copy(disk.material.uniforms.tone.value)
    skyExposure(id, sensor.image.data, width, field.origin)
    sensor.needsUpdate = true
    u.pano.value = texture('meridian', true)
    setSurveySky(u, id, texture)
    alignClouds(u, id, field.origin)
    writeSphere(u, field, q, view.local(q.n), texture, 188)
    // Keep the sensor alive while the sky preloads the receiving grid.
    for (const tex of [u.pano, u.cloud, u.relief]) sky.retained.add(tex.value)
    drawable.dataset.receiver = id + '/' + plan.back
  }
  function frame(home, way, model, power, time, dt, linear) {
    const disk = model?.userData.aperture
    if (!disk) return unbind()
    if (!power && !parent) return
    if (!plan || home !== plan.from || way !== plan.way || parent !== disk) bind(home, way, disk)
    if (!parent) return
    const { u } = glass
    sightLight(u, plan.id)
    const ready =
      u.relief.value.image?.width && u.cloud.value.image?.width && u.pano.value.image?.width
    const to = ready && power ? 1 : 0
    level = T.MathUtils.damp(level, to, 7.5, dt)
    if (!power && level < 0.005) return unbind()
    if (!ready) {
      glass.film.visible = false
      return
    }
    glass.film.visible = true
    u.level.value = level
    u.time.value = u.stellarTime.value = time
    u.linearOutput.value = Number(linear)
    u.charge.value = Math.min(1, disk.material.uniforms.flux.value * 0.6)
    disk.material.uniforms.projection.value = level
    if (level > 0.91 && drawable.dataset.projection !== plan.subject.key)
      drawable.dataset.projection = plan.subject.key
    return level > 0.24 && power ? plan : null
  }
  return { frame, unbind }
}
