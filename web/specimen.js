// Only this camera uses negative observer IDs. Network selection, travel,
// collision and collection always use the server's original survey slot.
import { offsetPoint, rangeBearing } from './geodesy.js'
const { min, max, sin, cos, hypot, asin } = Math
export const coreTarget = (k) => Number.isInteger(k) && k >= 8 && k < 13
// Each valley district has fourteen radio identities. Its first
// and fourth grazers carry the two long racks. The HUD and pose
// must identify the same animal, regardless of arrival order.
export function combScale(id, small) {
  const place = (id - 1) % 14
  return small ? 0.06 : place === 0 ? 1 : place === 3 ? 0.838 : 0.111
}
export function fieldSubject(chart, state, id) {
  if (id > 0) return state.life?.find((q) => q.id === id)
  const k = -id
  if (!coreTarget(k) || state.target !== k || state.legs || state.recall) return
  if (state.phase !== 'air' && state.phase !== 'ground') return
  if (state.candidate === k && state.err?.startsWith('山脊遮挡')) return
  const sample = chart.samples?.[k - 8]
  if (!sample || !Number.isFinite(sample.h)) return
  const ground = rangeBearing(state.at, sample.at, chart.radius).range
  const distance = hypot(ground, state.height - sample.h - 21)
  if (!(distance <= 1000)) return
  return { id, sample: k, at: sample.at, height: sample.h + 10.5, distance }
}

export const fieldNotes = {
  6934: '找最外侧卷起的蓝绿叶片。叶缘的金色囊泡一直排到叶尖。',
  6935: '暗色矿带斜穿过赭红色的母岩。看断面朝向，几层铁脉几乎平行。',
  6936: '沿着亮白色的盐壳往下看。每层都兜着一小片水，池心的蓝色最深。',
  6937: '绕到光源一侧。薄片竖着嵌在黑色岩层里，转过窄边时会突然变亮。',
  6938: '金色细缝沿天然拱门的内壁分叉。降低视角，可以穿过拱洞看见另一边。',
  6939: '跟着一根悬丝往上看，囊体外有一层较浅的纵纹。基部还藏着一圈小囊泡。',
  6940: '从菌盖边缘往下看。浅色的菌褶向柄部收拢，下面还有几株刚撑开的小伞。',
  6941: '沿晶柱的折角转动镜头。黑色断面之间露出薄薄的琥珀色夹层。',
  6942: '浅绿色的孢囊长在细茎顶端。绕到侧面看，苔丛的长枝向外弯成半圈。',
  6943: '晶尖很浅，靠近基部却呈蓝紫色。换个方向，就能分出交错的几排晶柱。',
  6944: '在暗色的柱状岩壳之间找橙红色熔沟。最高的几根岩柱在顶部断开。',
  6945: '顺着分叉看向末端。蓝白色的亮点集中在最细的枝杈上。',
  6947: '从高处往下看。烟囱状矿壳的开口大小不一，内壁泛着蓝紫色。',
}

// Starting bearings are relative to the local rotation of the model.
// The salt pans read best from up high, the gills from just above level.
const bearings = {
  6934: -0.38,
  6935: 2.34,
  6936: 0.78,
  6937: -0.37,
  6938: -0.02,
  6939: 0.39,
  6940: -0.37,
  6941: 2.34,
  6942: 0.39,
  6943: -0.37,
  6944: -1.81,
  6945: 0.39,
  6947: -0.55,
}
const elevations = { 6936: 0.59, 6938: 0.12, 6940: 0.087, 6942: 0.22, 6944: 0.395, 6947: 0.56 }

// The geometry fits a cylinder 13 m in radius and 21 m high. Keep the
// camera outside its bounding sphere and inside the 52 m tree exclusion
// zone even when zooming on a tall viewport. Optical zoom covers the rest.
export function specimenPose(c, q, product, spin, aspect, look, tilt, scale) {
  const angle = spin + (bearings[product] ?? 0.5) - look
  const request = 35 * scale
  const r = max(20, min(37.5, request))
  const slope = min(1.51, max(asin(-8.16 / r), (elevations[product] ?? 0.301) + tilt))
  const run = r * cos(slope)
  const x = run * sin(angle),
    z = run * cos(angle)
  const ground = c.level(offsetPoint(q.at, x, -z, c.R))
  const y = max(ground + 2.24 - q.height, r * sin(slope))
  return {
    x,
    y,
    z,
    zoom: (r / request) * min(1, max(0.195, aspect / 1.08)),
  }
}
