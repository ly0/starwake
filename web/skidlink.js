// All points are in the model frame. The front pair folds aft, the
// other pair forward. Each shoe follows two equal arms whose upper and
// lower hinge spacings match. No subassembly changes scale.
export function skidLinkage(groups, joints) {
  const links = []
  for (const [name, spec] of Object.entries(groups)) {
    const part = joints[name]
    if (spec.motion === 'link') {
      links.push((t) => {
        part.rotation.x = spec.swing * t
      })
    } else if (spec.motion === 'shoe') {
      const { pivot, arm, swing } = spec
      links.push((t) => {
        const a = swing * t
        part.position.y = pivot[1] + arm[1] * (Math.cos(a) - 1)
        part.position.z = pivot[2] + arm[1] * Math.sin(a)
      })
    } else if (spec.motion === 'ram') {
      // Rotate both halves about their own pins. The moving pin is
      // part-way down the outer link and the sleeve is fixed to the keel.
      const { pivot, axle, tip, swing } = groups[spec.mate]
      const sleeve = joints[spec.mate]
      const radius = tip[1] - axle[1]
      const start = Math.atan2(tip[2] - pivot[2], pivot[1] - tip[1])
      links.push((t) => {
        const a = swing * t
        const y = axle[1] + radius * Math.cos(a)
        const z = axle[2] + radius * Math.sin(a)
        part.position.set(tip[0], y, z)
        const angle = start - Math.atan2(z - pivot[2], pivot[1] - y)
        sleeve.rotation.x = part.rotation.x = angle
      })
    }
  }
  return (position) => {
    const t = 1 - Math.max(0, Math.min(1, position))
    const smooth = t * t * (3 - 2 * t)
    for (const drive of links) drive(smooth)
  }
}
