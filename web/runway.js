// Carrier lights are part of the same rigid mesh as the numbered
// galleries. The compact marking attribute is shared between hulls.
// Each pilot's signal values live on their own material.
import * as T from 'three'

const quiet = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')

export function markDecks(geometry, locks) {
  if (geometry.attributes.swDeck) return geometry.attributes.swDeck
  const positions = geometry.attributes.position
  const rows = new T.BufferAttribute(new Float32Array(positions.count * 2), 2)
  const w = new T.Vector3(),
    p = new T.Vector3(),
    f = new T.Vector3(),
    b = new T.Vector3(),
    u = new T.Vector3()
  for (const [tube, lock] of locks.entries()) {
    p.fromArray(lock)
    f.fromArray(lock, 3).normalize()
    b.set(0, 1, 0).cross(f).normalize()
    u.crossVectors(f, b)
    for (let i = 0; i < positions.count; i++) {
      w.fromBufferAttribute(positions, i)
        .sub(p)
        .multiplyScalar(1 / lock[6])
      const x = w.dot(f)
      if (x < -0.41 || x > 0.45) continue
      const y = w.dot(u),
        z = Math.abs(w.dot(b))
      // Index strips in the recess, edge and centreline lights, and
      // the chevrons on each side of the illuminated deck number.
      const interior = x < -0.11 && x > -0.407 && Math.abs(y + 0.113 + 0.125 * (x + 0.398)) < 0.009 && z < 0.195
      const apron =
        x > -0.026 &&
        x < 0.434 &&
        y < -0.124 &&
        y > -0.28 &&
        (Math.abs(z - 0.241) < 0.011 || Math.abs(z - 0.383) < 0.017 || Math.abs(z - 0.108) < 0.006)
      const high = Math.abs(x - 0.052) < 0.001 && Math.abs(y - 0.26) < 0.021 && z > 0.064 && z < 0.17
      if (interior || apron || high) rows.setXY(i, tube + 1, high ? -0.5 : x + 0.41)
    }
  }
  geometry.setAttribute('swDeck', rows)
  return rows
}

export function localDeck(s) {
  const q = s.wingStatus,
    m = s.self,
    system = s.scene?.sector
  if (
    !q?.crew ||
    !m ||
    !system ||
    m.docked ||
    q.ship !== m.class ||
    q.system !== system.id ||
    q.way !== (system.orbit || 0) ||
    ['slip', 'spool', 'cross'].includes(m.action) ||
    Math.abs(s.now() - q.at) > 10
  )
    return null
  return q.crew
}

export function flightSignals(state, crew, owner) {
  state.fill(0)
  if (!crew || !owner) return
  for (const u of crew) {
    // The same operator may have a second set of numbered tubes on a
    // station. A remote assignment must never illuminate this ship.
    if (!u.vessel || u.platform !== owner || !(u.tube >= 1 && u.tube <= state.length)) continue
    state[u.tube - 1] = u.returnStage ? -1 : u.launchTicks ? 1 : 0.25
  }
}

export function guideDecks(material, geometry, locks) {
  markDecks(geometry, locks)
  const lanes = { value: new Float32Array(5) },
    clock = { value: 0 }
  const init = material.onBeforeCompile
  material.customProgramCacheKey = () => 'sw-flow-carrier'
  material.onBeforeCompile = (shader, ...args) => {
    init(shader, ...args)
    shader.uniforms.swStatus = lanes
    shader.uniforms.swRunTime = clock
    shader.vertexShader =
      `
      attribute vec2 swDeck;
      uniform float swStatus[5], swRunTime;
      varying vec2 swGuide;
      ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      swGuide=vec2(0.);
      if(swDeck.x>.5){
        float sig=swStatus[int(swDeck.x)-1];
        float motion=step(0.,swRunTime)*step(.6,abs(sig))*step(0.,swDeck.y);
        float k=fract(.95*swDeck.y-sign(sig)*swRunTime);
        float wave=1.-smoothstep(.015,.235,abs(k-.5));
        swGuide=vec2(sig,mix(.96,.24+1.18*wave,motion));
      }`,
      )
    shader.fragmentShader =
      'varying vec2 swGuide;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if(abs(swGuide.x)>.01){
        vec3 color=swGuide.x<0.?vec3(1.,.37,.052):vec3(.16,.89,1.);
        if(abs(swGuide.x)<.6) color=vec3(.1,.62,.8);
        outgoingLight=mix(outgoingLight,color*swGuide.y,abs(swGuide.x)>.6?.965:.62);
      }
      #include <opaque_fragment>`,
      )
  }
  material.userData.signals = lanes.value
  material.userData.guide = (t, crew, owner) => {
    clock.value = quiet?.matches ? -1 : (t * 0.87) % 1
    flightSignals(lanes.value, crew, owner)
  }
}
