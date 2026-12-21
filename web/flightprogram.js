// Command semantics follow groundOrder and flyLeg. A countdown is for
// the current server leg only. The next leg may not yet have a duration.
export function flightProgram(s) {
  if (!s?.legs) return null
  const left = Math.max(0, Math.min(s.legs, s.legs - (s.leg || 0)))
  function segment(name, goal, note, abort = '', effect = '', rise = false) {
    return {
      name,
      goal,
      note,
      abort,
      effect,
      rise,
      seconds: (left / 5).toFixed(1),
      fraction: 1 - left / s.legs,
    }
  }
  const orbitSignal = s.target >= 3 && s.target < 8
  // The server tests altitude at command receipt. Keep both outcomes visible
  // even when the last snapshot is close to the threshold.
  const crossing = '海拔高于 8.1 km 回轨，否则悬停'
  switch (s.phase) {
    case 'depart':
      return segment(
        '脱离母舰',
        '停泊轨道',
        s.auto
          ? orbitSignal
            ? '抵达轨道后自动前往信号源'
            : '抵达轨道后自动飞向进近点'
          : '抵达轨道后接管驾驶',
      )
    case 'coast':
      if (s.recall)
        return segment('回程转场', '母舰交接', '会合后自动交接考察成果', '中止返舰', '留在停泊轨道')
      if (orbitSignal)
        return segment('轨道转场', '信号源', '抵达扫描范围后按 C 采集', '中止转场', '留在停泊轨道')
      return segment('轨道转场', '进近点', '到达进近点后自动下降', '中止转场', '留在停泊轨道')
    case 'entry':
      return segment(
        s.auto ? '引导进近' : '星下点下降',
        '低空悬停',
        s.auto ? '悬停后等净空确认，按 F 着陆' : '降至正下方，净空确认后按 F 着陆',
        '中止进近',
        crossing,
        true,
      )
    case 'climb':
      return segment(
        '升轨',
        '停泊轨道',
        s.recall ? '到达轨道后自动与母舰会合' : s.auto ? '沿已选航线继续飞行' : '到达轨道后接管驾驶',
        s.recall ? '中止返舰' : s.auto ? '解除引导' : s.height > 8100 ? '重启升轨' : '中止升轨',
        crossing,
      )
    case 'lift':
      return segment(
        '垂直起飞',
        '离地',
        s.recall ? '起飞后自动升轨并返舰' : s.auto ? '离地后沿航线飞行' : '正在收起起落架',
        '中止起飞',
        '转为低空悬停',
        true,
      )
    case 'settle':
      return segment(
        '垂直着陆',
        '地表停驻',
        '停稳后按 C 扫描，按 F 再次起飞',
        '中止着陆',
        '转为低空悬停',
        true,
      )
    case 'board':
      return segment('接近母舰', '返舰交接', '考察成果将在交接完成后入舱')
    default:
      return null
  }
}

export function acceptsControls(state, axis) {
  if (!state || state.legs || axis < 0 || axis > 12 || !Number.isInteger(axis)) return false
  if (state.phase === 'ground') return axis === 0 || axis === 6
  return state.phase === 'air' || state.phase === 'orbit'
}

export function flightHold(state, key) {
  const p = flightProgram(state)
  if (!p) return ''
  if (key === 'brake' && p.abort) return ''
  if (key === 'orbit' && (p.rise || state.phase === 'coast' || state.phase === 'climb')) return ''
  if (!p.abort) return p.name + '中 · 请等待交接完成'
  return (
    p.name +
    '中 · ' +
    (key === 'gear' && state.phase === 'entry' ? p.note : 'X ' + p.abort + ' · ' + p.effect)
  )
}
