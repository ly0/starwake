// Public hull fields have no start time, duration, loadout or fuel.
// Never reconstruct another pilot's countdown from a local timer.
const modes = new Map([
  ['fortify', ['会战', '推进锁定，仍会惯性滑行，无法接受远程维修与供电']],
  ['triage', ['分诊', '推进锁定，仍会惯性滑行，强化维修，无法接受远程维修与供电']],
  ['core', ['工业', '工业核心运行中，推进锁定，仍会惯性滑行']],
  ['shelter', ['应急', '应急核心运行中，舰体固定并受到保护']],
  ['cloneLine', ['克隆', '克隆设施运行中，舰体固定']],
  ['bridge', ['跳桥', '舰船跳桥运行中，舰体固定']],
  ['industryBridge', ['工桥', '工业跳桥运行中，舰体固定']],
])

export function publicMode(s, entity) {
  if (!entity?.id || entity.kind !== 'player' || entity.docked || s.self?.docked) return
  const f = s.scene?.fields?.find((field) => field.ship === entity.id && modes.has(field.kind))
  return f && modes.get(f.kind)
}

export function privateMode(s) {
  const m = s.self
  if (!m?.systems || m.docked || m.systems.hull !== m.class) return
  let next
  for (const run of m.systems.runs || []) {
    if (run.cold || !(run.left > 0) || run.reloading) continue
    const kind = s.products?.articles?.[run.id - 5000]?.role
    const mode = modes.get(kind)
    if (!mode || (next && next.left >= run.left)) continue
    const seconds = Math.ceil(run.left / 5)
    const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
    next = {
      left: run.left,
      label: mode[0] + ' ' + time,
      title:
        mode[1] +
        '。当前周期剩余 ' +
        time +
        (run.repeat ? '，已开启连续运行' : '，本轮后停机') +
        (m.helm?.ballast ? '。按 Alt+A 查看质量和滑行停点' : '') +
        '。按 Shift+F 查看设备',
    }
  }
  return next
}
