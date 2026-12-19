export const effects = [
  '无特殊天象',
  '潮鸣脉冲星 · 护盾、回充和信号半径增大',
  '引潮黑洞 · 航速和感知距离提高，惯性增大',
  '弦环磁星 · 输出提高，锁定距离和跟踪能力下降',
  '合相双星 · 援护与电容量提高，自修和回充效率降低',
  '熔冠巨星 · 超载增益与过热损耗同时提高',
  '风旋星 · 船体强化，信号半径减小，轻型舰输出提升',
]
export function skyCaption(q) {
  const title = effects[q.effect] || effects[0]
  return q.magnitude ? title + '　·　强度 ' + q.magnitude + '%' : title
}
