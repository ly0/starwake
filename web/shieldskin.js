// Distances are in fractions of ship length, in the same X-forward
// frame as the hull, turrets and plating. This is a visual surface only.
// A server damage report decides whether a shield intercepted the shot.
import * as T from 'three'
import { gasField } from './astralfog.js'
import { hullAxes } from './hullaxes.js'

const unitBall = new T.SphereGeometry(0.5, 48, 32)
const shells = new Map()
const local = new T.Vector3(),
  inverse = new T.Quaternion()

// Intersect the hull's measured support planes with a smooth convex
// profile. The positive part handles the two sides independently. The
// degree-twelve mean gives a differentiable join between adjacent planes.
// The gradient is the shading normal, including at both poles and seam.
function gauge(planes, x, y, z, normal) {
  let sum = 0,
    nx = 0,
    ny = 0,
    nz = 0
  for (let i = 0; i < planes.length; i += 3) {
    const a = planes[i],
      b = planes[i + 1],
      c = planes[i + 2]
    const d = x * a + y * b + z * c
    if (d <= 0) continue
    const d2 = d * d,
      d4 = d2 * d2,
      d8 = d4 * d4
    sum += d8 * d4
    if (normal) {
      const weight = d8 * d2 * d
      nx += a * weight
      ny += b * weight
      nz += c * weight
    }
  }
  if (normal) normal.set(nx, ny, nz).normalize()
  return sum
}

function envelope(vertices) {
  const xyz = Float64Array.from(vertices, (n) => n * 1e-8)
  const extents = [0, 0, 0]
  for (let i = 0; i < xyz.length; i++) {
    extents[i % 3] = Math.max(extents[i % 3], Math.abs(xyz[i]))
  }
  const [length, height, beam] = extents.map((w) => w + 0.034)
  const planes = new Float64Array(26 * 3)
  let index = 0
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        if (!(i || j || k)) continue
        const x = i / length,
          y = j / height,
          z = k / beam
        let top = 0
        for (let q = 0; q < xyz.length; q += 3)
          top = Math.max(top, x * xyz[q] + y * xyz[q + 1] + z * xyz[q + 2])
        // Keep a gap even in way of a thin fin, aerial or off-axis turret.
        const scale = 1 / (top + 0.038 * Math.hypot(x, y, z))
        planes[index++] = x * scale
        planes[index++] = y * scale
        planes[index++] = z * scale
      }
  // A convex gauge attains its maximum on at least one hull vertex.
  // Leave room for linear interpolation between the shell's samples.
  let max = 0
  for (let i = 0; i < xyz.length; i += 3)
    max = Math.max(max, gauge(planes, xyz[i], xyz[i + 1], xyz[i + 2]))
  const dilation = Math.max(1, max ** (1 / 12)) * 1.052
  const profile = (x, y, z, n) => dilation / gauge(planes, x, y, z, n) ** (1 / 12)
  const geometry = unitBall.clone()
  const normal = new T.Vector3()
  const { position: p, normal: ns } = geometry.attributes
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * length,
      y = p.getY(i) * height,
      z = p.getZ(i) * beam
    const k = profile(x, y, z, normal)
    p.setXYZ(i, x * k, y * k, z * k)
    ns.setXYZ(i, normal.x, normal.y, normal.z)
  }
  geometry.computeBoundingSphere()
  return { geometry, profile }
}
// The fallback is for drones, missiles and small field installations
// without a registered hull. Their callers supply a diameter in km.
const device = { geometry: unitBall, profile: () => 0.5 }
export function shieldSkin(model) {
  if (!hullAxes[model]) return device
  if (!shells.has(model)) shells.set(model, envelope(hullAxes[model]))
  return shells.get(model)
}

// The beam terminates where the pressure wave starts. Freeze the point
// in the ship's frame on contact so that subsequent banking, motion of
// the shooter and LOD changes cannot drag the flash through the plating.
const strikes = new WeakMap()
export function intercept(skin, body, length, approach, point, world, receipt = null, reach = Infinity) {
  const memo = receipt && strikes.get(receipt)
  if (memo && memo.skin === skin && memo.body === body) point.copy(memo.point)
  else {
    local.copy(approach).applyQuaternion(inverse.copy(body.quaternion).invert())
    if (local.lengthSq() < 1e-12) local.set(0, 1, 0)
    local.normalize()
    point.copy(local).multiplyScalar(skin.profile(local.x, local.y, local.z))
    if (receipt) strikes.set(receipt, { skin, body, point: point.clone() })
  }
  world.copy(point).multiplyScalar(length).applyQuaternion(body.quaternion)
  if (world.lengthSq() > reach * reach) world.setLength(reach)
  return world.add(body.position)
}

// Both sides of a thin, translucent shell can be visible beyond a wing.
// A pressure front has finite reach. The far side must stay dark even
// when the last hits of several weapon groups arrive together.
export function shieldField() {
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    forceSinglePass: true,
    uniforms: {
      tint: { value: new T.Color() },
      age: { value: 0 },
      level: { value: 0 },
      spot: { value: new T.Vector3() },
      continuous: { value: 0 },
      impulse: { value: 0 },
      strata: { value: gasField() },
      hush: { value: 0 },
      flux: { value: 1 },
    },
    vertexShader: `varying vec3 viewPoint,skinNormal,at;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        skinNormal=normalMatrix*normal;
        at=position;
        viewPoint=view.xyz;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `uniform vec3 tint,spot;
      uniform highp sampler3D strata;
      uniform float age,level,continuous,hush,flux,impulse;
      varying vec3 viewPoint,skinNormal,at;
      float gaussian(float x) {return exp2(-1.442695*x*x);}
      void main() {
        float grazing=1.-min(1.,abs(dot(normalize(skinNormal),normalize(viewPoint))));
        float rim=grazing*grazing;
        float distanceToHit=length(at-spot);
        float pixel=max(.00034,fwidth(distanceToHit));
        float width=.006+.83*pixel;
        float side=gl_FrontFacing ? 1. : .38;
        vec3 emission=tint;
        float alpha;
        if(continuous>.5) {
          // The continuous barrier reads as edge light and a slow
          // longitudinal sweep, leaving the view of the hull unobstructed.
          float travel=fract(.19*(1.-hush)*age+.68*at.x+.51);
          float scan=gaussian((travel-.5)*26.);
          float fringe=.12+.1*sin(17.*at.x+19.*at.y+6.*at.z);
          alpha=.013+.31*rim*rim+fringe*rim+scan*(.026+.087*rim);
        } else if(impulse>0.) {
          // The current flows on the struck side of the measured envelope.
          // Only a narrow caustic and its breaking filaments remain bright
          // behind contact. The clear centre still reveals the ship inside.
          float t=max(0.,age), d=distanceToHit;
          float radius=.014+(.165+.198*impulse)*(1.-exp(-7.4*t));
          float angle=dot(normalize(at),normalize(spot));
          float facing=smoothstep(-.36,.76,angle);
          float life=exp2(-4.8*t)*(1.-smoothstep(.42,.648,t));
          float detail=1.-smoothstep(.004,.024,pixel);
          float fine=1.-smoothstep(.001,.007,pixel);
          vec3 q=at*vec3(.35,.47,.58)+spot.yzx*.33;
          vec3 flow=vec3(.13,-.09,.14)*t;
          float cell=texture(strata,q+flow).r-.5;
          float fold=texture(strata,q*2.85+cell*.031-flow).r-.5;
          float grain=texture(strata,q*8.1+fold*.028+.5*flow).r-.5;
          float wave=d-radius+smoothstep(.01,.14,d)*(.051*cell+.024*fold*detail+.009*grain*fine);
          float w=.0027+.84*pixel;
          float surge=gaussian(wave/w)*min(1.,.005/w);
          float echo=gaussian((wave+.045+.016*fold)/(w*1.5))*min(1.,.006/w);
          float smear=gaussian(wave/(.026+pixel));
          float contact=gaussian(d/(.037+pixel))*exp(-13.*t);
          float wake=gaussian((wave+.054)/(.084+pixel));
          float lane=cell+.34*fold+.092*grain*fine;
          float current=gaussian(lane/(.025+pixel*8.));
          float split=gaussian((lane+.12+.13*fold)/(.018+pixel*7.));
          float arcs=detail*wake*(.78*current+.39*split);
          float charge=max(.12,.73+1.1*cell+fold*detail+grain*fine*.55);
          float pulse=(1.15*surge+.47*echo)*charge+smear*(.16+.18*charge);
          float grazing=rim*(.2+.91*smear+.32*charge*detail)*gaussian(d/.243);
          float veil=(.047*wake+.11*exp2(-11.*d))*(1.+fold*detail);
          float surface=(.16+.84*facing)*(1.-smoothstep(.215,.45,d));
          float radiance=(pulse+grazing+veil+arcs)*life*(.42+.51*impulse);
          alpha=surface*(radiance+1.32*contact);
          emission=mix(tint,vec3(.91,.97,1.),min(.84,.65*contact+.22*surge+.25*arcs));
          emission+=tint*(.69*surge+.74*arcs);
        } else {
          float t=max(0.,age);
          float d=distanceToHit;
          float delay=mix(t,.108,hush);
          float spread=.018+.372*(1.-exp(-5.45*delay));
          float limit=1.-smoothstep(.26,.48,d);
          float glow=exp2(-12.6*d-6.8*t);
          float touch=gaussian(d/(.042+pixel))*exp(-10.5*t);
          float facing=smoothstep(-.49,.93,dot(normalize(at),normalize(spot)));
          // A wide pulse, a separated caustic and thin ripples. Warp all
          // three in local metres. There are no longitude seams on the bow.
          vec3 field=at*vec3(32.,42.,48.);
          float detail=sin(field.z-field.x*.5+sin(field.y-4.*delay))
                  *cos(field.x+field.y+sin(field.z+6.*delay));
          float path=d+.009*detail*smoothstep(0.,.15,d);
          float wave=(path-spread);
          float narrow=gaussian(wave/width)*min(1.,.008/width);
          float echo=gaussian((wave+spread*.23)/(width*1.3))*min(1.,.009/width);
          float edge=gaussian((wave+.016)/(.047+pixel));
          float film=.5+.5*sin(438.*wave+detail*7.);
          float pulse=narrow*.84+.3*echo+.36*edge+edge*film*.26*(1.-smoothstep(.002,.013,pixel));
          float falloff=exp2(-4.1*t)*(1.-smoothstep(.36,.65,t));
          float zone=(.24+.76*facing)*limit;
          float rimLight=rim*(.42+rim*.34)*gaussian(d/.28)*falloff;
          alpha=zone*(1.77*touch+glow*.8+pulse*falloff+rimLight);
          emission=mix(tint,vec3(.91,.98,1.),min(1.,touch+.46*narrow+.15*glow));
          emission+=vec3(.12,.23,.38)*echo*falloff;
          // Local filaments race along an existing shield. Sample the
          // analytic folds only where the projected period is resolved.
          float detailGain=(1.-hush)*(1.-smoothstep(.006,.026,pixel));
          if(detailGain>.001 && zone>.001) {
            vec3 q=field*1.2+delay*vec3(-1.4,3.6,-2.9);
            float fold=sin(q.x+q.y*.77+sin(q.z+detail))+cos(q.z-q.y+sin(q.x));
            float lane=sin(3.1*q.z+q.y+fold*3.7+.6*cos(q.x*2.9));
            float arc=gaussian((wave+.023*fold+.005*lane)/(.0028+pixel));
            float lace=gaussian((fold+.13*lane)/(.068+pixel*16.));
            float pocket=gaussian((wave+.043)/(.08+pixel));
            float arcs=arc*.94+pocket*lace*.79;
            float flame=arcs*falloff*detailGain;
            alpha=alpha*(1.-.21*detailGain)+zone*(flame+.14*pocket*falloff*(1.+lane)*detailGain);
            emission=mix(emission,vec3(.84,.97,1.23),min(1.,flame*.85));
            emission+=tint*(.69*flame);
          }
        }
        gl_FragColor=vec4(emission,clamp(alpha*level*side*flux,0.,1.));
      }`,
  })
  const mesh = new T.Mesh(unitBall, material)
  mesh.name = 'Deflection front'
  mesh.renderOrder = 6
  return mesh
}
