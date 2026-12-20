export const receiverNames = ['未知', '引力', '激光', '磁力', '雷达']
const founding = [1, 3, 4, 2, 1, 2, 3, 4]
export function shipSensor(s, h) {
  const row = s.products?.sensors?.[h - 8]
  const name = receiverNames[row?.[0] || founding[h]]
  return name ? { name, base: row?.[1] } : null
}
