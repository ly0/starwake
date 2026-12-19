import * as T from 'three'

// Private optical guidance. This is a pilot's projection, never solid
// geometry, a new actor, or a substitute for a gate. Position the pairs
// in km on a local basis at the server-supplied end of the current leg.
// Equal spacing in world space gives natural depth and speed cues.
const shared = {
  transparent: true,
  depthWrite: false,
  depthTest: true,
  blending: T.AdditiveBlending,
  toneMapped: false,
}

function fixtures() {
  const lamps = [],
    metal = [],
    lightIndex = [],
    panelIndex = []
  for (let i = 0; i < 35; i++) {
    const z = i === 0 ? 0 : 0.14 + 0.36 * (i - 1)
    for (const sign of [-1, 1]) {
      const x = sign * (1 + 0.025 * Math.min(10, z))
      lamps.push(x, -0.34, z)
      lightIndex.push(i)
      // Short illuminated fins point along the path. A longer double
      // mark identifies the last pair at the actual transponder.
      const depth = i === 0 ? 0.085 : 0.065
      function fin(y) {
        // A pair of swept strakes with a dark centre. The first set
        // gleams head-on while a second edge stays legible in profile.
        function bar(a, b, c, d) {
          metal.push(...a, ...b, ...c, ...a, ...c, ...d)
          for (let k = 0; k < 6; k++) panelIndex.push(i)
        }
        const h = sign * 0.098,
          out = sign * 0.027
        bar(
          [x, y, z],
          [x - out, y, z + 0.004],
          [x - h, y, z + depth * 0.68],
          [x - h + out * 0.65, y, z + depth * 0.65],
        )
        bar([x, y, z], [x, y + 0.036, z + 0.004], [x, y + 0.02, z + depth], [x, y, z + depth])
        if (i === 0 || i % 3 === 0) {
          bar(
            [x, y, z + depth],
            [x - out, y, z + depth],
            [x - h, y, z + depth * 0.32 + depth],
            [x - h + out * 0.86, y, z + depth * 1.32],
          )
        }
        if (i < 34) {
          // Short, isolated pool of light. No continuous line across
          // space, and no scaling of the gap with the zoom control.
          bar(
            [x, y, z + 0.12],
            [x - out * 0.23, y, z + 0.12],
            [x - out * 0.09, y, z + 0.21],
            [x, y, z + 0.21],
          )
        }
      }
      fin(-0.34)
      if (i === 0) {
        fin(0.33)
        lamps.push(x, 0.33, z)
        lightIndex.push(i)
      }
    }
  }
  const geometry = (pos, lane) => {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('pair', new T.Float32BufferAttribute(lane, 1))
    return g
  }
  const uniforms = {
    tint: { value: new T.Color() },
    clock: { value: 0 },
    level: { value: 0 },
    travel: { value: 0 },
    pulse: { value: 1 },
    resolution: { value: 1 },
  }
  const vertexShader = `
    uniform float clock,level,travel,pulse,resolution;
    uniform vec3 tint;
    attribute float pair;
    varying float intensity;
    varying vec3 colour;
    void main() {
      vec4 v = modelViewMatrix * vec4(position,1.0);
      float nearFade = smoothstep(.10,.39,-v.z);
      float ahead = position.z-travel;
      float footprint=1.-smoothstep(.06,.34,ahead);
      float distant=1.-smoothstep(10.,18.,-v.z);
      float beam=pow(max(0.,cos((pair+clock*2.2)*1.1)),6.);
      float flash=pair<.5?1.38:.69+pulse*beam*.69;
      intensity=flash*nearFade*footprint*distant*level;
      colour=pair<.5 ? mix(tint,vec3(1.),.44) : tint;
      gl_Position=projectionMatrix*v;
      gl_PointSize=resolution*clamp(12.+26./max(.2,-v.z),12.,81.);
    }
  `
  const lampsMaterial = new T.ShaderMaterial({
    ...shared,
    uniforms,
    vertexShader,
    fragmentShader: `
      varying vec3 colour;
      varying float intensity;
      void main(){
        vec2 a=gl_PointCoord*2.-1.;
        float r=length(a);
        float centre=1.-smoothstep(.055,.133,r);
        float ray=exp(-abs(a.y)*48.-abs(a.x)*3.7);
        float glow=exp(-5.2*r)*(1.-smoothstep(.62,1.,r));
        vec3 value=colour*(glow*1.09+ray*.68)+mix(colour,vec3(1.),.83)*centre;
        gl_FragColor=vec4(value*intensity,1.);
      }
    `,
  })
  const metalMaterial = new T.ShaderMaterial({
    ...shared,
    uniforms,
    vertexShader,
    side: T.DoubleSide,
    forceSinglePass: true,
    fragmentShader: `
      varying vec3 colour;
      varying float intensity;
      void main(){gl_FragColor=vec4(colour*intensity*.77,1.);}
    `,
  })
  const path = new T.Group()
  const lampSet = new T.Points(geometry(lamps, lightIndex), lampsMaterial)
  const fins = new T.Mesh(geometry(metal, panelIndex), metalMaterial)
  path.add(lampSet, fins)
  return { path, uniforms }
}

const ice = new T.Color(0x4ad5f9),
  gold = new T.Color(0xffa539),
  blue = new T.Color(0x989dff)
export function approachLights(scene, canvas) {
  let kit, leg, first
  const x = new T.Vector3(),
    y = new T.Vector3(),
    z = new T.Vector3(),
    delta = new T.Vector3()
  const matrix = new T.Matrix4()
  const above = new T.Vector3(0, 1, 0),
    aside = new T.Vector3(1, 0, 0)
  function clear() {
    if (kit) kit.path.visible = false
    if (leg) delete canvas.dataset.apron
    leg = null
  }
  function draw(m, hull, length, t, dt, hidden, staticLights, resolution) {
    const berth = m.helm?.berth
    if (hidden || !berth || m.action !== 'dock' || berth.phase === 'clear') return clear()
    const fix = berth.via || berth.point
    if (!kit) {
      kit = fixtures()
      scene.add(kit.path)
    }
    const { path, uniforms } = kit
    path.position.set(fix[0] * 1e-6, fix[2] * 1e-6, -fix[1] * 1e-6)
    delta.subVectors(hull.position, path.position)
    const distance = delta.length()
    if (distance > 21) return clear()
    const changed = !leg || leg[0] !== fix[0] || leg[1] !== fix[1] || leg[2] !== fix[2]
    if (changed) {
      if (distance < 0.06) return clear()
      leg = fix
      first = t
      z.copy(delta).normalize()
      x.crossVectors(Math.abs(z.y) > 0.94 ? aside : above, z).normalize()
    } else if (distance > 0.62) {
      // Preserve roll across the poles. Hold the final bearing instead
      // of spinning the markers as the relative vector approaches zero.
      z.lerp(delta.normalize(), 1 - Math.exp(-dt * 3.5)).normalize()
      x.addScaledVector(z, -x.dot(z)).normalize()
    }
    y.crossVectors(z, x)
    path.quaternion.setFromRotationMatrix(matrix.makeBasis(x, y, z))
    // The width belongs to this hull, including large transports.
    const width = 0.116 + length * 0.46
    path.scale.set(width, width, 1)
    path.visible = true
    const tone = berth.phase === 'via' ? blue : berth.phase === 'brake' ? gold : ice
    uniforms.tint.value.lerp(tone, changed || staticLights ? 1 : 1 - Math.exp(-dt * 7))
    uniforms.travel.value = distance
    uniforms.level.value =
      (staticLights ? 1 : T.MathUtils.smoothstep(t - first, 0, 0.48)) *
      (1 - T.MathUtils.smoothstep(distance, 13, 21))
    uniforms.resolution.value = resolution
    uniforms.clock.value = t
    uniforms.pulse.value = staticLights ? 0 : 1
    if (canvas.dataset.apron !== berth.phase) canvas.dataset.apron = berth.phase
  }
  return { draw, clear }
}
