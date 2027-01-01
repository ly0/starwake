// Local exhibition time in seconds. No server, profile or weapon orders.
import { Vector3, Quaternion, Euler, MathUtils } from 'three'
import { revealAt } from '../portflash.js'

export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export const sunBearing = V(0.771, 0.205, -0.61).normalize()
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
export const cutStart = 64.61
export const portBreak = 68.4
export const towerBreak = 111.8
// One intact pose through contact, one settled wreck after exposure.
// A backwards seek reconstructs exactly the same image as normal playback.
export function structureTime(t, impact) {
  if (t < impact + revealAt) return Math.min(t, impact)
  return impact + (impact === portBreak ? 8.6 : 18.75)
}
export const cruiseFlight = 9.34
export const cruiseInterval = 0.39
export const span = 132
export const smooth = MathUtils.smoothstep
export function dice(n) {
  let x = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}
export const reels = [
  [0, 'line', '穿越火线', '舰队接战', '轨道炮与自动加农炮交替开火，突击舰从泰坦舷侧穿过。'],
  [10, 'salvo', '鱼雷风暴', '四种弹头', '五号舱开门，鱼雷沿导轨弹出，离舰后点火。跟随四种弹头穿过护航线。'],
  [25, 'spool', '相变增幅', '持续照射', '增幅炮咬住同一艘重舰，聚束的能量随每次射击增强。'],
  [37, 'arc', '天弧放电', '连锁打击', '空间站向舰列放电。第一道闪光越过舰首，余下各跳沿护航线传递。'],
  [49, 'lance', '泰坦长矛', '贯穿火力', '泰坦沿固定轴线投射长矛，四艘重舰依次被贯穿。'],
  [
    62,
    'station',
    '环港断裂',
    '扫掠武器',
    '光束沿十四号泊位切入主轴。白光退去，环港熄灯，断开的泊位悬在轨道上。',
  ],
  [77, 'pulse', '电磁脉冲', '区域压制', '球形波面扫过前锋，拦截舰的尾焰随之消退。'],
  [89, 'cone', '锥形投射', '扇面火力', '重型投射器向外展开，扫过驶向天堡的拦截舰群。'],
  [
    101,
    'citadel',
    '天堡陷落',
    '超大型巡航导弹',
    '泰坦从三座弹舱依次发射巡航导弹。最后一枚击中连桥，白光退去后留下天垒废墟。',
  ],
]
// J stops at a representative point within the selected chapter.
export const moments = [3.31, 14.9, 32.87, 44.03, 56.59, 69.47, 84.12, 96.84, 115.44]
export function chapter(t) {
  return reels.findLastIndex(([start]) => t >= start)
}
