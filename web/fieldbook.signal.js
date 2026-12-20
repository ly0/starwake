// The frieze and the instruments share the server's sign convention.
// A positive battle bias is an attacker gaining control, drawn to the left.
// The constellation score, on the other hand, belongs to the defenders.
export const bands = 96
const unit = (x) => Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0))
export function districtSignal(c, running = false) {
  if (!c)
    return running
      ? { mode: 'registry', label: '常驻值守', key: '稀疏白灯', hint: '中枢运转中，当前没有接管读数。' }
      : { mode: 'dark', label: '未供电', key: '灯带熄灭', hint: '以设施详情为准。' }
  const w = c.war
  if (!w && c.until)
    return { mode: 'building', label: '锚定中', key: '短黄灯', hint: '锚定结束后才可接管。' }
  if (w?.phase === 'battle') {
    const held = unit((w.score || 0) / 100)
    return {
      mode: 'score',
      label: '星座争夺',
      key: '左攻右守',
      hint: '橙色代表攻方，蓝色代表守方。守方控制 ' + Number((100 * held).toFixed(1)) + '%。',
      amount: held,
    }
  }
  if (w?.phase === 'hardened')
    return {
      mode: 'fortified',
      label: '中枢强化',
      key: '双列紫灯',
      hint: '中枢已强化，等待星座战役开始。',
    }
  if (w?.phase === 'closed' || w?.phase === 'secure')
    return {
      mode: 'safe',
      label: w.phase === 'secure' ? '守方胜出' : '窗口关闭',
      key: '蓝白间灯',
      hint: '接管窗口关闭，查看战役时间表。',
    }
  const frozen = c.factions > 1
  const warm = c.tuning > 0 && !c.active
  if (!w) {
    const amount = unit((c.done || 0) / c.need)
    const reverse = c.status === '清除对方进度'
    const key = frozen
      ? '橙蓝交替'
      : warm
        ? '校准白灯'
        : reverse
          ? '琥珀回撤'
          : amount || c.active
            ? '青灯向右'
            : '四点白灯'
    const hint = frozen
      ? '多方同时接入，接管进度冻结。'
      : warm
        ? '接管链正在校准。'
        : reverse
          ? '对方的接管进度正在清除。'
          : c.active
            ? '从左至右显示接管进度。'
            : amount
              ? '保留已有接管进度，等待再次接入。'
              : '中枢由中立方托管。'
    return {
      mode: 'claim',
      label: c.status,
      key,
      hint,
      amount,
      reverse,
      frozen,
      warm,
      working: c.active > 0 && !frozen,
    }
  }
  const bias = (w.bias || 0) / 10000
  const amount = Math.sign(bias) * unit(Math.abs(bias))
  const key = frozen
    ? '橙蓝交替'
    : warm
      ? '校准白灯'
      : amount > 0
        ? '中线向左'
        : amount < 0
          ? '中线向右'
          : '中线白灯'
  const hint = frozen
    ? '攻守同时接入，控制进度冻结。'
    : warm
      ? '接管链正在校准。'
      : amount > 0
        ? '左半段为攻方控制进度。'
        : amount < 0
          ? '右半段为守方控制进度。'
          : '窗口已开放，双方均无控制进度。'
  return {
    mode: 'contest',
    label: c.status,
    key,
    hint,
    amount,
    frozen,
    warm,
    working: c.active > 0 && !frozen,
  }
}
