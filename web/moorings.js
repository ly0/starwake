// Distances in this scene are relative to the assigned cradle. The final
// few metres of tug travel are entirely inside the occupied slip. The
// authoritative ship is already docked. No timer here controls services.
const limit = (x) => Math.max(0, Math.min(1, x))
function smooth(x) {
  x = limit(x)
  return x * x * x * (10 + x * (-15 + x * 6))
}

export function mooringDuration(length) {
  return 2.45 + 4.15 * limit(Math.log(Math.max(4, length) / 4) / Math.log(13680 / 4))
}

export function mooringMotion(slip, elapsed, out = {}) {
  const duration = mooringDuration(slip.length)
  const u = limit(elapsed / duration)
  const brake = duration * 0.82
  const k = limit(elapsed / brake)
  // Smoothly cut the cradle drive from v0 to zero. Integrate the
  // velocity curve exactly. No discontinuities in velocity or thrust.
  const run = Math.min(0.48 * slip.scale, (brake * 6) / slip.metres)
  const speed = 1 - k * k * (3 - 2 * k)
  const remaining = Math.max(0, 1 - 2 * k + k * k * k * (2 - k))
  out.u = u
  out.remaining = run * remaining
  out.v = (2 * run * slip.metres * speed) / brake
  out.power = speed
  out.lift = Math.min(0.23, 13 / slip.metres) * (1 - smooth((u - 0.18) / 0.73))
  out.lens = 1 - smooth(u)
  out.arm = smooth((u - 0.04) / 0.52) * (1 - smooth((u - 0.66) / 0.34))
  out.stage = u >= 1 ? '' : u < 0.38 ? 'guide' : u < 0.82 ? 'brake' : 'seat'
  return out
}

// The eight existing inspection lamps at the roots of the articulated
// service arms respond in pairs, aft to bow. They never cross the hull.
export function guidePulse(u, x) {
  const offset = (0.5 + x * 0.5) * 0.45
  return (
    smooth((u - offset) / 0.145) * (1 - smooth((u - offset - 0.165) / 0.23)) +
    0.54 * smooth((u - 0.745) / 0.145) * (1 - smooth((u - 0.89) / 0.11))
  )
}

export function moorings(scene, lamp, glow, lamps, struts) {
  const sweep = []
  let live = false
  for (let k = 1; k < 16; k += 2) {
    const angle = (k * Math.PI) / 8
    const x = Math.cos(angle)
    const z = Math.sin(angle)
    const beam = struts[(k - 1) / 2]
    const halo = glow(scene, x * 3.82, -1.47, z * 3.82, 0x83f2ff, 2.12, 1.01, 0)
    const bar = glow(scene, x * 3.82, -1.466, z * 3.82, 0xe2fdff, 3.38, 0.071, 0)
    halo.visible = bar.visible = false
    sweep.push({ x, beam, halo, bar })
  }
  const gold = 0xff9237
  function set(pose, saver) {
    if (!pose && !live) return
    const u = pose?.u ?? 1
    live = !!pose
    for (const item of sweep) {
      const light = guidePulse(u, item.x)
      item.beam.material.uniforms.gain.value = 0.18 + light * 0.39
      item.halo.visible = item.bar.visible = light > 0.006 && !saver
      item.halo.material.opacity = light * 0.84
      item.bar.material.opacity = light * 0.64
    }
    for (const [i, point] of lamps.entries()) {
      const rise = guidePulse(u, i ? 1 : -1)
      point.color.setHex(gold).lerp(lamp, rise)
      point.intensity = 17 + rise * 67
    }
  }
  return set
}
