// All dimensions in metres in the parent pier's frame. The pin axis
// is normal to the mounting face. Keep its section round even when a
// small dock cannot take the same size casting as a sea wall.
// The eight radial piers have different heights. Their pin axes share
// one horizontal plane, 320 m below the lower edge of the crosshead.
export const crossheadLevel = 4610
export const anchorLevel = crossheadLevel - 320

export function pinSeat(kind, w, d) {
  const brace = kind === 'shore' || kind === 'fin' || kind === 'rail'
  const scale = brace ? Math.min(1.12, w / (kind === 'rail' ? 234 : 213), d / 284) : Math.min(1, d / 355)
  const thick = brace ? scale : Math.min(0.824, scale)
  // The foremost lip is 25.5 m from the Blender datum before scaling.
  // Keep the work lights within the same surveyed box as the carrier.
  const recess = 25.5 * thick + 0.743
  const drop = kind === 'silo' ? 193 : kind === 'gantry' ? 424 : kind === 'abutment' ? 217 : 154
  const pitch = kind === 'fin' ? [-0.257, 0.191] : kind === 'shore' ? [-0.188, 0.002] : [-0.327, 0.327]
  const duct = kind === 'anchor' || kind === 'foot' ? 0.234 : 0.334
  // Offset the two small rail seats away from the central spire and
  // leave the ends of the catwalks outboard of its flared foot.
  const shift = kind === 'rail' ? 0.087 * w : 0
  return { scale, thick, recess, drop, pitch, duct, shift }
}
