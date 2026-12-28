import * as T from 'three'

// One local light volume per workshop design, shared by all copies. Red
// stores solid coverage, the other channels store cold lamps, amber lamps
// and the hearths. No point lights, no readback and no bake on each tick.
const volumes = new WeakMap()
export function workshopLight(material, lights, fire) {
  const feed = {
    shopGrid: { value: null },
    shopSize: { value: new T.Vector3() },
    shopLights: { value: lights?.color ?? new T.Color() },
    shopKiln: { value: fire?.color ?? new T.Color(0) },
  }
  volumes.set(material, feed)
  material.addEventListener('dispose', () => {
    feed.shopGrid.value?.dispose()
    feed.shopGrid.value = null
    volumes.delete(material)
  })
  return feed
}

export function exposeShop(group, steel, lights, fire) {
  const feed = volumes.get(steel)
  if (!feed || feed.shopGrid.value) return
  const [w, h, d] = fire ? [208, 80, 72] : [96, 96, 80]
  const offset = new T.Vector3(w / 2, 8, d / 2)
  const data = new Uint8Array(w * h * d * 4)
  const part = new T.Matrix4(),
    inv = new T.Matrix4(),
    color = new T.Color()
  const lo = (v) => Math.max(0, Math.floor(v - 0.5))
  const hi = (v, n) => Math.min(n - 1, Math.ceil(v - 0.5))

  function addSource(x, y, z, r, index) {
    const left = lo(x - r),
      right = hi(x + r, w)
    const bottom = lo(y - r),
      top = hi(y + r, h)
    const near = lo(z - r),
      far = hi(z + r, d)
    const decay = 1 / (r * r)
    for (let k = near; k <= far; k++)
      for (let j = bottom; j <= top; j++) {
        const d2 = (j + 0.5 - y) ** 2 + (k + 0.5 - z) ** 2
        if (d2 >= r * r) continue
        let id = ((k * h + j) * w + left) * 4 + index
        for (let i = left; i <= right; i++, id += 4) {
          const s = (d2 + (i + 0.5 - x) ** 2) * decay
          if (s > 1) continue
          const attenuation = ((1 - s) * (1 - s)) / (1 + 12 * s)
          data[id] = Math.min(255, data[id] + 246 * attenuation + 0.5)
        }
      }
  }

  function capture(mesh) {
    const mat = mesh.material
    if (
      !mesh.isInstancedMesh ||
      mesh.instanceMatrix.usage === T.DynamicDrawUsage ||
      !(mat === steel || mat === lights || mat === fire)
    )
      return
    const tube = mesh.geometry.type === 'CylinderGeometry'
    const round = mesh.geometry.type === 'SphereGeometry'
    const crown = mesh.geometry.parameters?.radiusTop ?? 1
    const cx = tube || round ? 1 : 0.5,
      cy = round ? 1 : 0.5
    for (let n = 0; n < mesh.count; n++) {
      mesh.getMatrixAt(n, part)
      const m = part.elements
      const x = m[12] * 4 + offset.x,
        y = m[13] * 4 + offset.y,
        z = m[14] * 4 + offset.z
      const a = Math.hypot(m[0], m[1], m[2])
      const b = Math.hypot(m[4], m[5], m[6])
      const c = Math.hypot(m[8], m[9], m[10])
      if (mat !== steel) {
        mesh.getColorAt(n, color)
        const index = mat === fire ? 3 : color.b > color.r ? 1 : 2
        addSource(x, y, z, (index === 3 ? 9 : 5.4) + Math.min(5, Math.max(a, b, c) * 2.45), index)
        continue
      }
      // Keep common floor coverage identical between a bank and a pontoon.
      if (y < 5 || Math.min(a * cx, b * cy, c * cx) < 0.032) continue
      const bound = (q) => Math.abs(m[q]) * cx + Math.abs(m[4 + q]) * cy + Math.abs(m[8 + q]) * cx
      const l = bound(0) * 4,
        u = bound(1) * 4,
        r = bound(2) * 4
      const left = lo(x - l),
        right = hi(x + l, w),
        bottom = lo(y - u),
        top = hi(y + u, h)
      const near = lo(z - r),
        far = hi(z + r, d)
      const v = inv.copy(part).invert().elements
      for (let k = near; k <= far; k++)
        for (let j = bottom; j <= top; j++) {
          let id = ((k * h + j) * w + left) * 4
          const dy = (j + 0.5 - y) * 0.25,
            dz = (k + 0.5 - z) * 0.25
          const sx = v[4] * dy + v[8] * dz,
            sy = v[5] * dy + v[9] * dz,
            sz = v[6] * dy + v[10] * dz
          for (let i = left; i <= right; i++, id += 4) {
            const dx = (i + 0.5 - x) * 0.25
            const px = v[0] * dx + sx,
              py = v[1] * dx + sy,
              pz = v[2] * dx + sz
            const depth = (cy - Math.abs(py)) * b
            if (depth < -0.125) continue
            const edge = tube
              ? Math.min(depth, (1 + (crown - 1) * (py + 0.5) - Math.sqrt(px * px + pz * pz)) * a)
              : round
                ? (1 - Math.sqrt(px * px + py * py + pz * pz)) * a
                : Math.min(depth, (0.5 - Math.abs(px)) * a, (0.5 - Math.abs(pz)) * c)
            data[id] = Math.min(255, Math.max(data[id], 128 + 1020 * edge))
          }
        }
    }
  }
  group.traverse(capture)
  const grid = new T.Data3DTexture(data, w, h, d)
  grid.minFilter = T.LinearMipmapLinearFilter
  grid.magFilter = T.LinearFilter
  grid.generateMipmaps = true
  grid.needsUpdate = true
  feed.shopGrid.value = grid
  feed.shopSize.value.set(w, h, d)
}

export const shopPrint = `
  uniform highp sampler3D shopGrid;
  uniform vec3 shopSize,shopLights,shopKiln;
  vec3 shopLight(vec3 at,vec3 n,vec3 base,vec3 color){
    if(shopSize.x<1.)return color;
    vec3 texel=1./shopSize;
    vec3 p=(at*4.+vec3(.5*shopSize.x,8.,.5*shopSize.z))*texel;
    vec3 dir=normalize(n)*texel;
    vec4 c=textureLod(shopGrid,p+dir*.88,.23);
    float close=textureLod(shopGrid,p+dir*1.62,1.23).r;
    float mid=textureLod(shopGrid,p+dir*3.23,2.23).r;
    vec4 broad=textureLod(shopGrid,p+dir*5.87,3.29);
    float coverage=max(0.,close*.405+mid*.39+broad.r*.36-.038);
    float open=exp(-coverage*3.2);
    vec3 lamps=(vec3(.29,.65,.91)*c.g+vec3(1.,.49,.168)*c.b)*shopLights;
    vec3 kiln=vec3(1.,.316,.068)*(c.a+.55*broad.a)*shopKiln;
    vec3 reflected=(base+.045)*(lamps*1.02+kiln*.694);
    return color*mix(vec3(.078,.113,.146),vec3(1.),open)+reflected*(.7+.3*open);
  }
`
