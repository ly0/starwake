// The terminal submits one snapshot of its load-bearing instances. Draw
// culling and the moving machines can continue on the main thread.
self.onmessage = ({ data: { w, h, d, step, shift, meshes } }) => {
  const voxels = new Uint8Array(w * h * d)
  const lo = (x) => Math.max(0, Math.floor(x))
  const hi = (x, size) => Math.min(size - 1, Math.floor(x))
  for (const mesh of meshes) {
    const { matrix, code, round, oct, top, bottom, count } = mesh
    for (let n = 0; n < count; n++) {
      const band = code[2 * n] % 10
      if (band > 1 && band < 5) continue
      const m = matrix.subarray(n * 16, n * 16 + 16)
      const x = m[12] / step + shift[0],
        y = m[13] / step + shift[1],
        z = m[14] / step + shift[2]
      const ax = m[0] * m[0] + m[1] * m[1] + m[2] * m[2]
      const ay = m[4] * m[4] + m[5] * m[5] + m[6] * m[6]
      const az = m[8] * m[8] + m[9] * m[9] + m[10] * m[10]
      if (Math.min(ax, ay, az) < (step * 0.27) ** 2 || Math.max(ax, ay, az) < (step * 1.11) ** 2) continue
      const bound = (q) => (Math.abs(m[q]) + Math.abs(m[q + 4]) + Math.abs(m[q + 8])) / (2 * step)
      const l = bound(0),
        u = bound(1),
        r = bound(2)
      const left = lo(x - l),
        right = hi(x + l, w),
        low = lo(y - u),
        high = hi(y + u, h),
        near = lo(z - r),
        far = hi(z + r, d)
      if (left > right || low > high || near > far) continue
      // Beams have orthogonal bases. Project cell centres directly onto
      // their axes instead of inverting thousands of affine transforms.
      const a = Math.sqrt(ax),
        b = Math.sqrt(ay),
        c = Math.sqrt(az)
      const u0 = m[0] / ax,
        u1 = m[1] / ax,
        u2 = m[2] / ax
      const v0 = m[4] / ay,
        v1 = m[5] / ay,
        v2 = m[6] / ay
      const w0 = m[8] / az,
        w1 = m[9] / az,
        w2 = m[10] / az
      for (let k = near; k <= far; k++)
        for (let j = low; j <= high; j++) {
          let id = (k * h + j) * w + left
          const dy = (j + 0.5 - y) * step,
            dz = (k + 0.5 - z) * step
          const px = u1 * dy + u2 * dz,
            py = v1 * dy + v2 * dz,
            pz = w1 * dy + w2 * dz
          for (let i = left; i <= right; i++, id++) {
            if (voxels[id] === 255) continue
            const dx = (i + 0.5 - x) * step
            const sy = py + v0 * dx
            const edge = (0.5 - Math.abs(sy)) * b
            if (edge < -step * 0.5) continue
            const sx = Math.abs(px + u0 * dx),
              sz = Math.abs(pz + w0 * dx)
            let cover
            if (round) {
              const radius = bottom + (top - bottom) * (sy + 0.5)
              cover = Math.min(edge, (radius - Math.sqrt(sx * sx + sz * sz)) * Math.min(a, c))
            } else {
              cover = Math.min(edge, (0.5 - sx) * a, (0.5 - sz) * c)
              if (oct) cover = Math.min(cover, (0.86 - sx - sz) * Math.min(a, c) * 0.7071)
            }
            voxels[id] = Math.min(255, Math.max(voxels[id], 128 + cover * (255 / step)))
          }
        }
    }
  }

  self.postMessage(voxels, [voxels.buffer])
}
