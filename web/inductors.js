// Local service decks carried by the existing yokes. Numbers here use the
// original fabrication frame in metres, before the gate tier transform.
// Keep the axial approach and the gaps of the split torus open.
const tau = 2 * Math.PI
const polar = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r]
const alloy = 0xafbcc2,
  basalt = 0x19212e,
  dark = 0x343940,
  snow = 0xf5ebd9,
  copper = 0xb16037,
  ferrite = 0x666764
export function cableTrays({ metal: m, light: l }, tier, tone) {
  const depth = [0, 0, -38][tier]
  const unit = tier === 0 ? 16 : tier === 1 ? 24 : 28
  const pitch = tier === 0 ? 2.588 / unit : tau / unit
  const phase = tier === 0 ? -1.294 + pitch * 0.5 : tier === 1 ? -0.28 : -0.087
  const start = tier === 0 ? 660 : 641
  const y = tier === 0 ? -106 : depth - 79
  const n = tier === 0 ? unit * 2 : unit
  for (let i = 0; i < n; i++) {
    const u = tier === 0 ? i % unit : i
    const a = u * pitch + phase + (i !== u ? Math.PI : 0)
    const r = start
    const span = pitch * 0.436
    // Recessed service road, two high current rails, insulated return.
    const track = (mesh, lo, hi, z, h, w, paint, p = 5) =>
      mesh.arc(r + lo, r + hi, y + z, h, a - w * span, a + w * span, paint, false, p)
    track(m, -1, 26, 1, 8, 0.98, basalt)
    track(m, 26, 29, -1, 11, 0.995, ferrite)
    track(m, 2, 6, -5, 6, 1, copper)
    track(m, 19, 23, -5, 6, 1, copper)
    track(l, 11.5, 13, -3, 2, 0.87, tone)
    for (const dir of [-1, 1]) {
      const b = a + dir * span * 0.71
      // Saddle clamps and a ceramic spacer between the copper rails.
      m.radial(b, r + 13, y - 7, 29, 5, 5, alloy)
      m.radial(b, r + 13, y - 10.1, 15, 3, 4, dark)
      m.radial(b, r + 12, y - 12.1, 8, 1.9, 2.6, snow)
      l.radial(b, r + 24, y - 10.2, 3, 1.4, 2.3, tone)
      const tail = polar(a + span * 0.9 * dir, r + 58, y - 8)
      const joint = polar(b, r + 19, y - 9)
      m.beam(joint, tail, 1.82, ferrite)
      m.beam(polar(b + dir * 0.01, r + 20, y - 10.5), tail, 0.74, snow)
    }
    m.radial(a, r + 13, y - 6, 16, 9, 19, alloy)
    m.radial(a, r + 13, y - 11.5, 15, 3.1, 14, dark)
    for (let j = -2; j <= 2; j++) {
      const t = a + j * 0.0037
      m.radial(t, r + 13, y - 14, 10, 2.6, 1.36, j === 0 ? copper : alloy)
    }
    for (const dir of [-1, 1])
      l.radial(a + dir * 0.012, r + 13, y - 11, 8, 1.45, 1.65, i % 3 ? tone : 0xffbf74)
    // A separate shallow inspection gangway on the receiver side.
    const z = tier ? depth + 79 : 88
    const offset = tier ? 662 : 695
    const bow = (mesh, rad, h, k, tint) =>
      mesh.arc(rad, rad + 3, z + h, k, a - span, a + span, tint, false, 4)
    bow(m, offset, 0, 5, alloy)
    bow(m, offset + 14, 0, 5, alloy)
    for (const step of [-0.83, 0, 0.83]) {
      const t = a + span * step
      m.radial(t, offset + 8, z - 8, 24, 23, 4, dark)
      m.radial(t, offset + 8, z + 4, 18, 3.4, 4, copper)
      l.radial(t, offset + 8, z + 6, 7, 1.5, 2, tone)
    }
    for (const k of [-1, 1]) {
      m.beam(polar(a + span * 0.82 * k, offset, z), polar(a, offset + 14, z), 1.6, snow)
    }
  }
}
