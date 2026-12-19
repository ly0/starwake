// Orthographic coverage for both the solar depth atlas and the
// software plan view. Samples are taken at integer pixel centres.
export function surfacePass(p, idx, n, depth, shader = null) {
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3,
      b = idx[i + 1] * 3,
      c = idx[i + 2] * 3
    const ax = p[a],
      ay = p[a + 1],
      bx = p[b],
      by = p[b + 1],
      cx = p[c],
      cy = p[c + 1]
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    if (area * (shader ? -1 : 1) < 0.05) continue
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
      x1 = Math.min(n - 1, Math.floor(Math.max(ax, bx, cx)))
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))),
      y1 = Math.min(n - 1, Math.floor(Math.max(ay, by, cy)))
    if (x1 < x0 || y1 < y0) continue
    if (shader) shader.face(a, b, c, area)
    for (let j = y0; j <= y1; j++)
      for (let k = x0; k <= x1; k++) {
        const u = ((k - ax) * (cy - ay) - (j - ay) * (cx - ax)) / area
        const w = ((j - ay) * (bx - ax) - (k - ax) * (by - ay)) / area
        if (u < 0 || w < 0 || u + w > 1) continue
        const h = (1 - u - w) * p[a + 2] + u * p[b + 2] + w * p[c + 2]
        const pixel = j * n + k
        if (h < depth[pixel]) continue
        depth[pixel] = h
        if (shader) shader.write(pixel, a, b, c, u, w)
      }
  }
}
