// A private colour is a reading aid only. No input from this module can
// classify a legal target, change an NPC order or grant an engagement.
export const opinions = [
  { score: -2, label: '避让', tone: '#ff898a' },
  { score: -1, label: '留意', tone: '#ffbc81' },
  { score: 0, label: '中立', tone: '#b9cedd' },
  { score: 1, label: '友好', tone: '#76e0d5' },
  { score: 2, label: '信赖', tone: '#92caff' },
]

export function personalMark(s, id) {
  if (!s.features?.privateMarks || !id || id === s.id) return
  const score = s.social?.book?.marks?.[id]
  if (Number.isInteger(score) && score && Math.abs(score) <= 2) return opinions[2 + score]
}

export function personalLabel(s, id) {
  const m = personalMark(s, id)
  if (!m) return ''
  return (
    '<em class="private-seal" style="--ink:' +
    m.tone +
    '" title="仅自己可见的私人标记，不改变交战许可">私·' +
    m.label +
    '</em>'
  )
}
