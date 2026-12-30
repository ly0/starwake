// Original instrumental recordings for Starwake, created with ACE Music.
// Order is shared by album playback and the audio preferences panel.
export const recordings = [
  ['sail', '群星启航', '启航', '星港初见', 180.88],
  ['lights', '万家灯港', '停靠', '空间站与母港', 173.06],
  ['drift', '静水航线', '深空', '长途巡航', 236.75],
  ['thread', '引力潮汐', '跃迁', '加速与跃迁', 166.02],
  ['forge', '昼夜轮班', '工业', '采矿与生产', 187.54],
  ['signal', '第七码头以外', '勘探', '测绘与扫描', 178.41],
  ['night', '静默航区', '警戒', '低安全区', 176.04],
  ['war', '千舰入夜', '交战', '接敌与追击', 153.08],
  ['corona', '日冕深处', '会战', '舰队会战', 140.88],
  ['wake', '归航名册', '战后', '战后与救生舱', 119.7],
  ['entry', '越过云底', '入轨', '高空进近', 118.82],
  ['sea', '蓝色等深线', '海洋', '海洋行星', 215.58],
  ['cloud', '云海之上', '气态', '气态巨行星', 183.9],
  ['ash', '熔幔下的钟', '熔岩', '熔岩行星', 189.64],
  ['frost', '白昼的背面', '冰封', '冰封行星', 194.04],
  ['stone', '陨石雨以后', '岩质', '岩质行星', 204.9],
  ['dune', '无水之海', '荒漠', '荒漠行星', 204.51],
  ['haze', '巨人的呼吸', '氨云', '氨云巨行星', 185.02],
  ['canopy', '林间风道', '绿洲', '绿洲行星', 181.72],
  ['ruin', '沉星遗址', '遗址', '古代工业遗迹', 188.6],
  ['sail-alt', '群星启航 · 远帆', '启航', '弦乐变奏', 181.54],
  ['lights-alt', '万家灯港 · 夜泊', '停靠', '钢琴变奏', 170.9],
  ['drift-alt', '静水航线 · 无风', '深空', '深空变奏', 235.2],
  ['thread-alt', '引力潮汐 · 回流', '跃迁', '节奏变奏', 166.36],
  ['forge-alt', '昼夜轮班 · 夜班', '工业', '低音变奏', 190.38],
  ['night-alt', '静默航区 · 暗涌', '警戒', '警戒变奏', 176.04],
  ['war-alt', '千舰入夜 · 追击', '交战', '交战变奏', 153.8],
  ['corona-alt', '日冕深处 · 脉冲', '会战', '会战变奏', 140.48],
].map(([key, title, group, scene, seconds]) => ({ key, title, group, scene, seconds }))
const pool = new Map(recordings.map((track) => [track.key, track]))
export const recording = (key) => pool.get(key)
const companions = {
  signal: 'drift-alt',
  wake: 'lights-alt',
  entry: 'cloud',
  sea: 'signal',
  cloud: 'sail',
  ash: 'haze',
  frost: 'stone',
  stone: 'signal',
  dune: 'forge-alt',
  haze: 'ash',
  canopy: 'sea',
  ruin: 'stone',
}
export function alternate(theme, previous) {
  const second = pool.has(theme + '-alt') ? theme + '-alt' : companions[theme]
  return previous === theme && second ? second : theme
}
export function neighbour(key, step = 1) {
  const index = recordings.findIndex((t) => t.key === key)
  return recordings[(Math.max(0, index) + recordings.length + step) % recordings.length].key
}
