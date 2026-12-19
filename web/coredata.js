export const foundation = [
  ['均衡配置', '初始通用配置，适合短程航行。', 0, {}],
  ['星砂精炼阵列', '每轮采矿 +5　货舱 +60 m³', 2, { mine: 5, hold: 60 }],
  ['凝光护盾阵列', '护盾 +40　脉冲强度 +6', 4, { shield: 40, damage: 6 }],
  ['远航推进阵列', '巡航 +700 m/s　货舱 +20 m³', 3, { speed: 700, hold: 20 }],
]

// Portable hull / array / socket numbers. The last two digits only catch
// transcription errors. They never grant access to a device or pilot.
const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
function checksum(s) {
  let x = 0
  for (const letter of s) {
    x ^= letter.charCodeAt(0) << 2
    for (let i = 0; i < 8; i++) {
      x <<= 1
      if (x & 1024) x ^= 0x633
    }
  }
  return alphabet[x >> 5] + alphabet[x & 31]
}

export function codeOf({ hull, core, slots }) {
  const s =
    'SW1-' +
    alphabet[hull & 31] +
    alphabet[(hull >> 5) * 4 + core] +
    '-' +
    slots.map((id) => alphabet[id]).join('')
  return s + '-' + checksum(s)
}
export function decode(s, value) {
  const code = String(value).trim().toUpperCase()
  if (!/^SW1-\w{2}-\w{6}-\w{2}$/.test(code) || code.length !== 16) return null
  const n = (i) => alphabet.indexOf(code[i]),
    hull = n(4) + ((n(5) >> 2) << 5),
    core = n(5) & 3
  const type = s.catalog.hulls[hull]
  if (!type || !foundation[core]) return null
  const slots = Array.from({ length: 6 }, (_, i) => n(i + 7))
  if (slots.some((id, i) => !s.catalog.modules[id] || (id && (i >= type.sockets || slots.indexOf(id) !== i))))
    return null
  const data = { hull, core, slots }
  return code === codeOf(data) ? data : null
}
export function installed(s, hull = s.brief.career.active) {
  return { hull, core: s.self.fit, slots: [...s.brief.career.installed[hull]] }
}
