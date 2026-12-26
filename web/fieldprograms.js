// Finish just the program handles queued for this pass. Waiting until
// the first visible tile can put program reflection behind unrelated
// in-flight links. A camera cut can release an object in the meantime.
export function fieldPrograms(gl, root, camera, scene) {
  const submitted = gl.compileAsync(root, camera, scene)
  if (!gl.extensions.has('KHR_parallel_shader_compile')) return submitted
  const programs = new Set()
  root.traverse(({ material }) => {
    if (!material || !gl.properties.has(material)) return
    // A material can be used by both single and instanced meshes, or
    // require two culling modes. Keep all of its linked variants.
    const { currentProgram, programs: variants } = gl.properties.get(material)
    if (variants) for (const program of variants.values()) programs.add(program)
    else if (currentProgram) programs.add(currentProgram)
  })
  return submitted.then(() => {
    for (const program of programs) {
      if (program.program && program.isReady?.()) program.getUniforms?.()
    }
  })
}
