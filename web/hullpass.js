// The same proxy can shade a rigid plate on one frame and a set of bay
// doors on the next. Keep a value snapshot so the depth cache sees movement
// even when the source updates an array in place. Never edit shared geometry.
export function syncPlating(proxy, source) {
  const pose = source.morphTargetInfluences
  let changed = proxy.geometry !== source.geometry
  proxy.geometry = source.geometry
  if (!pose) {
    if (proxy.morphTargetInfluences) {
      proxy.morphTargetInfluences = undefined
      changed = true
    }
    return changed
  }
  let saved = proxy.morphTargetInfluences
  if (saved?.length !== pose.length || saved === pose) {
    proxy.morphTargetInfluences = pose.slice()
    return true
  }
  for (let i = 0; i < pose.length; i++) {
    if (saved[i] === pose[i]) continue
    saved[i] = pose[i]
    changed = true
  }
  return changed
}

// Doors translate without rotating. Their surface normals are unchanged.
export const platingPosition = `
  #include <begin_vertex>
  #include <morphtarget_vertex>
`
