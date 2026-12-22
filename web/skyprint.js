// Sunlight travels along a fixed line through the cloud field. Integrate
// that column once for every receiver on it. Four cumulative optical
// depths let a climbing ship emerge from the underside of a cloud.
import * as T from 'three'
import { cloudDensity } from './weather.js'

const pixels = 512
const step = 56
const width = step * pixels
const span = width * 0.5

// A single shadow texel spans an integer number of terrain shadow texels.
// Move the centre by whole cloud texels in planet space. The remainder is
// measured in double precision before it can reach the GPU.
export function cloudFrame(frame, half, distance, radius, height, uv, u, across, up) {
  const m = frame.elements
  across.set(m[0], m[4], m[8]).multiplyScalar(half)
  up.set(m[1], m[5], m[9]).multiplyScalar(half)
  const phase = (x) => x - Math.round(x / step) * step
  const x = m[12] * half - height * across.y
  const y = m[13] * half - height * up.y
  uv.set(x, y, phase(radius * across.y), phase(radius * up.y))
  u.set(across.y, up.y, -distance * m[6], 0.5 / radius)
}

const column = `
  uniform float worldR,groundAir,kind,heightEye;
  uniform vec3 daylight,mist;
  uniform mat3 globalFrame;
  uniform sampler2D grain;
  uniform vec3 beamX,beamY;
  uniform vec4 beamPhase;
  varying vec2 cloudCoord;
${cloudDensity}

  // q starts in a plane through the surface fix, perpendicular to
  // starlight. The positive root is the sun-facing crossing, even for
  // texels whose starting point lies above this altitude at low sun.
  float sheet(vec3 q,float b,float gap,float altitude){
    float d=altitude*(2.*worldR+altitude)-gap;
    float discriminant=b*b+d;
    if(discriminant<=0.)return 0.;
    float t=d/max(1.,sqrt(discriminant)+b);
    vec3 hit=q+daylight*t;
    float rain=ceiling(hit);
    hit.y+=worldR;
    float h=(altitude-2770.)/4690.;
    return skyShade(weatherPoint(hit),h,rain,1.07);
  }
  void main(){
    vec2 p=cloudCoord*${span}. - beamPhase.zw;
    vec3 q=beamX*p.x+beamY*p.y;
    float b=worldR*daylight.y+dot(daylight,q);
    float gap=q.y*(2.*worldR+q.y)+dot(q.xz,q.xz);
    float incidence=smoothstep(.03,.22,daylight.y);
    float mass=abundance()*incidence;
    if(hasCells<.5){
      float d=4870.*(2.*worldR+4870.)-gap;
      float t=d/max(1.,sqrt(max(0.,b*b+d))+b);
      vec3 r=q+daylight*t;
      float rain=ceiling(r);
      r.y+=worldR;
      float bank=banks(weatherPoint(r));
      bank=mix(bank,max(.66,bank+.22),rain*.9);
      gl_FragColor=vec4(1.,1.,.54,0.)*mass*smoothstep(.47,.68,bank);
      return;
    }
    // Integrate each slab at its midpoints, in metres. The oblique path
    // is longer near the horizon. Keep diffuse illumination on overcast days.
    float cap=(sheet(q,b,gap,6050.)+sheet(q,b,gap,6650.))*600.;
    float high=cap+(sheet(q,b,gap,5000.)+sheet(q,b,gap,5500.))*500.;
    float mid=high+(sheet(q,b,gap,4000.)+sheet(q,b,gap,4500.))*500.;
    float low=mid+(sheet(q,b,gap,3125.)+sheet(q,b,gap,3375.)+sheet(q,b,gap,3625.))*250.;
    float extinction=.000966/max(.36,sqrt(max(0.,daylight.y)));
    vec4 transfer=1.-exp(-extinction*vec4(low,mid,high,cap));
    gl_FragColor=transfer*mass*(1.-.87*storm.y);
  }
`

export const solarMask = `
 uniform vec2 beamSize;
 uniform vec4 beamPhase,beamNormal;
 uniform sampler2D cloudLoss;
 uniform float beamAmount;
 float throughCloud(){
   if(beamAmount==0.)return 1.;
   vec3 r=hillUV*vec3(beamSize.x,beamSize.x,-beamSize.y);
   r.xy-=beamPhase.xy;
   vec2 center=(r.xy+beamPhase.zw)/${width}.;
   float fade=1.-smoothstep(.39,.495,max(abs(center.x),abs(center.y)));
   // Recover altitude from metres about the surface fix, not by
   // subtracting two planet-sized floats. This includes curvature.
   float chord=dot(r,beamNormal.xyz)+dot(r,r)*beamNormal.w;
   float h=2.*chord/(1.+sqrt(max(0.,1.+4.*chord*beamNormal.w)));
   vec4 loss=textureLod(cloudLoss,center+.5,0.);
   float shadow=mix(loss.r,loss.g,clamp((h-3000.)/750.,0.,1.));
   shadow=mix(shadow,loss.b,clamp((h-3750.)/1000.,0.,1.));
   shadow=mix(shadow,loss.a,clamp((h-4750.)/1000.,0.,1.));
   shadow*=1.-smoothstep(5750.,6950.,h);
   return 1.-shadow*fade*beamAmount;
 }
`

export function cloudMask(shared, half, distance) {
  const target = new T.WebGLRenderTarget(pixels, pixels, {
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    depthBuffer: false,
  })
  const sky = {
    cloudLoss: { value: target.texture },
    beamAmount: { value: 0 },
    beamSize: { value: new T.Vector2(half, distance) },
    beamPhase: { value: new T.Vector4() },
    beamNormal: { value: new T.Vector4() },
  }
  const x = new T.Vector3(),
    y = new T.Vector3()
  const camera = new T.Camera()
  const plate = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { ...shared, beamX: { value: x }, beamY: { value: y }, beamPhase: sky.beamPhase },
      vertexShader:
        'varying vec2 cloudCoord;void main(){cloudCoord=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: column,
      depthWrite: false,
      depthTest: false,
      blending: T.NoBlending,
    }),
  )
  plate.frustumCulled = false
  function update(gl, frame, h, day) {
    sky.beamAmount.value = 0
    if (!day || shared.groundAir.value < 0.03 || shared.daylight.value.y <= 0.03 || h > 8500) {
      // Samplers still need complete textures on a night-side first draw.
      gl.initRenderTarget(target)
      return
    }
    cloudFrame(frame, half, distance, shared.worldR.value, h, sky.beamPhase.value, sky.beamNormal.value, x, y)
    const previous = gl.getRenderTarget(),
      face = gl.getActiveCubeFace(),
      mip = gl.getActiveMipmapLevel()
    try {
      gl.setRenderTarget(target)
      gl.render(plate, camera)
      sky.beamAmount.value = 0.924
    } finally {
      gl.setRenderTarget(previous, face, mip)
    }
  }
  return {
    sky,
    update,
    prepare(gl) {
      gl.initRenderTarget(target)
      return gl.compileAsync(plate, camera)
    },
    dispose() {
      target.dispose()
      plate.material.dispose()
      plate.geometry.dispose()
    },
  }
}
