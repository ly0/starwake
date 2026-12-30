// Local exhibition time in seconds. No server, profile or weapon orders.
import { Vector3, Quaternion, Euler, MathUtils } from 'three'

export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export const port = V(24, 1, 5)
export const tower = V(286, -13, -42)
export const ringAngle = new Quaternion().setFromEuler(new Euler(-0.96, -0.72, 0.31, 'YXZ'))
export const wallAngle = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, -1.23, 0, 'YXZ'))
export const polar = (a, r, h = 0) =>
  V(Math.cos(a) * r, Math.sin(a) * r, h)
    .applyQuaternion(ringAngle)
    .add(port)
export const fortress = (x, y, z) => V(x, -z, y).applyQuaternion(wallAngle).add(tower)
export const altar = fortress(0, -29, 35)
export const portBreak = 68.4
export const towerBreak = 111.8
export const coreFlight = 1.56
export const ringFailure = (i) => 1.32 + 0.81 * Math.sin((i * Math.PI) / 12 + 0.67) + 0.38 * dice(439 + i)
export const span = 132
export const smooth = MathUtils.smoothstep
export function dice(n) {
  let x = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}
export const reels = [
  [0, 'line', '穿越火线', '舰队接战', '轨道炮与自动加农炮交替开火，突击舰从泰坦舷侧穿过。'],
  [11, 'salvo', '鱼雷风暴', '四种弹头', '跟着鱼雷冲进护航线，看电磁、热能、动能和爆炸弹头依次命中。'],
  [25, 'spool', '相变增幅', '持续照射', '增幅炮咬住同一艘重舰，聚束的能量随每次射击增强。'],
  [37, 'arc', '天弧放电', '连锁打击', '空间站向舰列放电。第一道闪光越过舰首，余下各跳沿护航线传递。'],
  [49, 'lance', '泰坦长矛', '贯穿火力', '泰坦沿固定轴线投射长矛，四艘重舰依次被贯穿。'],
  [62, 'station', '环港断裂', '扫掠武器', '扫掠光束横切外环，泊位、辐条和中央主轴相继分离。'],
  [77, 'pulse', '电磁脉冲', '区域压制', '球形波面扫过前锋，拦截舰的尾焰随之消退。'],
  [89, 'cone', '锥形投射', '扇面火力', '重型投射器向外展开，扫过驶向天堡的拦截舰群。'],
  [101, 'citadel', '天堡陷落', '定向末日', '泰坦射出暗核，击穿星髓天垒的连桥。两侧舰库接连殉爆。'],
]
// J stops at a representative point within the selected chapter.
export const moments = [3.31, 14.9, 32.87, 44.03, 56.59, 69.47, 84.12, 96.84, 115.44]
export function chapter(t) {
  return reels.findLastIndex(([start]) => t >= start)
}
