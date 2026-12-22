import { refineCell } from './escarpment.js'

// The parent uses 4 m squares. Each square can insert a centre,
// then up to four edge midpoints shared with its neighbours. One bit
// marks the centre. Send one row of bits outside each side of the cell
// so that a grass clump never has to wait for a neighbouring upload.
export function parentMask(size, post, edge) {
  const count = size / 4
  const flags = new Uint32Array(count + 2)
  const side = count + 5
  const rim = new Float32Array(side * side).fill(NaN)
  function bed(i, j) {
    if (i >= 0 && j >= 0 && i <= count && j <= count) return Math.fround(post(i, j))
    const n = (j + 2) * side + i + 2
    if (Number.isNaN(rim[n])) rim[n] = edge(i, j)
    return rim[n]
  }
  for (let j = -1; j <= count; j++) {
    let row = 0
    for (let i = -1; i <= count; i++) if (refineCell(bed, i, j, 4)) row |= 1 << (i + 1)
    flags[j + 1] = row
  }
  return flags
}

// Positions measured in parent squares. A neighbouring split changes
// only the two wedges on the common edge. Evaluate the intersection of
// the ray from the centre with that edge using barycentric weights.
export function parentHeight(post, bits, x, z) {
  const i = Math.floor(x),
    j = Math.floor(z)
  const u = x - i,
    v = z - j
  if (!bits || !(bits[j + 1] & (1 << (i + 1)))) {
    const a = post(i, j),
      d = post(i + 1, j + 1)
    return u < v
      ? a + (d - a) * u + (post(i, j + 1) - a) * (v - u)
      : a + (d - a) * v + (post(i + 1, j) - a) * (u - v)
  }
  const dx = u - 0.5,
    dz = v - 0.5
  const vertical = Math.abs(dx) >= Math.abs(dz)
  const sx = vertical ? Math.sign(dx) : 0,
    sz = vertical ? 0 : Math.sign(dz)
  const startX = i + Number(sx > 0),
    startZ = j + Number(sz > 0)
  const vx = Number(!vertical),
    vz = Number(vertical)
  const extent = Math.max(Math.abs(dx), Math.abs(dz))
  const along = vertical ? dz : dx
  const base = (1 - 2 * extent) * post(i + 0.5, j + 0.5)
  const a = post(startX, startZ),
    b = post(startX + vx, startZ + vz)
  if (!(bits[j + 1 + sz] & (1 << (i + 1 + sx)))) return base + (extent - along) * a + (extent + along) * b
  const midpoint = post(startX + 0.5 * vx, startZ + 0.5 * vz)
  return base + 2 * ((extent - Math.abs(along)) * midpoint + Math.abs(along) * (along < 0 ? a : b))
}

// The aircraft can arrive before a neighbouring cell, and a chart
// handoff can supply a cached cell with only the original 2 m posts.
export function pastureGrid(tile, R, span) {
  const grid = tile.loose
  if (!grid) return () => 0
  const side = span / 2 + 3
  function post(x, z) {
    return grid[(1 + 2 * z) * side + 1 + 2 * x]
  }
  const coordinate = (a, b, project) =>
    Math.max(0, Math.min(span / 4 - 1e-9, ((a + b) * project - a + span * 0.5) * 0.25))
  return (matrices, i) => {
    const m = i * 16
    const h = matrices[m + 13]
    const project = R / (R + h)
    // Clamp only the rounding error of a float on the far boundary.
    const x = coordinate(tile.x, matrices[m + 12], project),
      z = coordinate(tile.z, matrices[m + 14], project)
    return parentHeight(post, tile.splits, x, z) - h
  }
}

// The terrain darkens the forest litter with the world-aligned canopy
// map. Keep the same origin, projection flag and fade through a chart
// handover. Grass shares that sampler; it never owns a second copy.
export function pastureShade(s, uniforms, radius, contactLand, near = false) {
  if (!uniforms?.canopy) return
  Object.assign(s.uniforms, uniforms)
  const varying = 'varying vec2 turfUv;\n'
  s.vertexShader =
    varying +
    (near ? 'attribute vec3 pasture;\n' : '') +
    `
   uniform vec2 contactOrigin;
   uniform bool projectedContact;
 ` +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `
   #include <begin_vertex>
   float turfScale=projectedContact?1./(1.+instanceMatrix[3].y/${radius.toFixed(2)}):1.;
   turfUv=((instanceMatrix[3].xz+pasture.yz)*turfScale-contactOrigin)/${contactLand.toFixed(1)}+.5;
 `,
    )
  s.fragmentShader =
    varying +
    `
   uniform sampler2D canopy;
   uniform float shadeStrength;
 ` +
    s.fragmentShader.replace(
      '#include <color_fragment>',
      `
   #include <color_fragment>
   float underCrown=texture2D(canopy,turfUv).r*shadeStrength;
   diffuseColor.rgb*=max(.33,1.-underCrown*1.13);
 `,
    )
}
