// The public outcome only describes the encounter. An offer or the
// contribution estimate must never be used to infer a player's award.
import { escapeHTML as esc, num } from './icons.js'

const pending = () => ({ type: 'pending', label: '正在核对个人记录…' })
export function resultFor(s, q) {
  const status = s.operationStatus
  if (!q?.outcome || !status?.settled || status.id !== q.id) return pending()
  const r = status.receipt
  if (!r) return { type: 'absent', label: status.pending || '未参与本次结算' }
  if (r.id !== q.id || r.plan !== q.plan) return pending()
  const office = s.operations?.rows?.find((row) => row.id === q.plan)?.office
  const pledged = q.family === 'front'
  const income = r.income > 0 ? '+' + num(r.income) + ' CR' : ''
  const lp = r.lp > 0 ? (pledged ? '战役暂存 ' : '+') + num(r.lp) + ' LP' : ''
  return {
    type: income || lp ? 'paid' : r.status === '等待返港交付' ? 'deliver' : 'record',
    label: r.status,
    income,
    lp,
    network: (r.lp && !pledged && office) || '',
    points: r.points || 0,
    duties: status.personal?.duties || 0,
    logistics: status.personal?.logistics || 0,
    receipt: r,
  }
}

// Only suppress announcements that are also displayed on this exact
// operation. The central notice remains the fallback for an obscured card.
export function represented(q, summary, text) {
  if (!q?.outcome) return
  if (text === q.outcome) return '.debrief-result'
  const r = summary.receipt
  if (!r) return
  if (text === summary.label) return '.op-personal'
  const lead = summary.label + ' · +' + r.income + ' CR'
  if (text === lead && !r.lp) return '.op-personal'
  if (!text.startsWith(lead + ' · ')) return
  const suffix = text.slice(lead.length + 3)
  if (q.family === 'front') return suffix === '战役暂存 ' + r.lp + ' LP' ? '.op-personal' : undefined
  const tail = ' +' + r.lp + ' LP'
  if (
    suffix.endsWith(tail) &&
    (summary.network
      ? suffix === summary.network + tail
      : /^[\p{Script=Han}A-Za-z0-9]{2,25}$/u.test(suffix.slice(0, -tail.length)))
  )
    return '.op-personal'
}
export const isResultNotice = (text) =>
  /^(行动失败|行动完成|现场完成|母舰覆灭) · |^(行动结算|增援加酬|舰队协助|星座战役) · \+\d+ CR(?:$| · )/.test(
    text,
  )

export function reportLine(s, q) {
  const r = resultFor(s, q)
  if (!r.receipt) return '<span class="op-personal">' + esc(r.label) + '</span>'
  const amounts = [r.income, r.lp].filter(Boolean).join('　')
  const total = amounts || (r.points && '贡献 ' + num(r.points))
  return (
    '<span class="op-personal"><b>' +
    esc(r.label) +
    '</b>' +
    (total ? '　' + esc(total) : '') +
    '</span>'
  )
}

function insignia(lost) {
  return (
    '<svg class="debrief-seal" viewBox="0 0 48 48" fill="none" stroke="currentColor" aria-hidden="true">' +
    '<path opacity=".38" d="M24 1 44 12v24L24 47 4 36V12z"/>' +
    '<circle cx="24" cy="24" r="17.5" stroke-dasharray="16 4 1 4" pathLength="100" stroke-width="2.5"/>' +
    '<path stroke-width="1.7" d="M24 2v5m0 34v5M2 24h5m34 0h5"/>' +
    (lost
      ? '<path stroke-width="2" d="M17 17l14 14m0-14L17 31"/>'
      : '<path fill="currentColor" stroke="none" d="M10 19l10 3 4-10 4 10 10-3-14 14zm10 13 4 3 4-3-4 5z"/>') +
    '</svg>'
  )
}

export function outcomeCard(s, q, seconds, head, actions) {
  const r = resultFor(s, q)
  const failure = q.outcome.startsWith('行动失败')
  const [event, ...tail] = q.outcome.split(' · ')
  const detail =
    r.type === 'deliver'
      ? '返港后按 Shift + Y，点「交付委托」'
      : q.family === 'front' && event === '母舰覆灭'
        ? '按 Shift + Y，在「星座入侵」查看可领 LP'
        : tail.join(' · ')
  const activity = r.receipt
    ? [
        ['贡献', r.points],
        ['后勤', r.logistics],
        ['作业', r.duties],
      ]
        .filter(([, value]) => value > 0)
        .map(([name, value]) => '<span>' + name + ' <em>' + num(value) + '</em></span>')
        .join('')
    : ''
  const award = [r.income, r.lp]
    .filter(Boolean)
    .map((value) => '<strong>' + esc(value) + '</strong>')
    .join('')
  const status = r.label === q.outcome ? '个人记录' : r.label
  const left = Math.min(100, (Math.max(0, Number.isFinite(seconds) ? seconds : 0) * 100) / 60)
  return (
    '<div class="echo-bridge op-hud complete" data-key="result-' +
    q.id +
    '" data-result="' +
    (failure ? 'failed' : 'finished') +
    '">' +
    head +
    '<div class="debrief-clock" aria-hidden="true"><i style="width:' +
    left.toFixed(2) +
    '%"></i></div>' +
    '<div class="debrief-result" role="status">' +
    insignia(failure) +
    '<div><b>' +
    esc(event) +
    '</b><span>' +
    esc(detail) +
    '</span></div></div>' +
    '<div class="op-personal" data-record="' +
    r.type +
    '" role="status"><div class="debrief-account"><b>' +
    esc(status) +
    '</b>' +
    (r.network ? '<small>' + esc(r.network) + '</small>' : '') +
    '</div>' +
    (award ? '<div class="debrief-award">' + award + '</div>' : '') +
    (activity ? '<div class="debrief-activity">' + activity + '</div>' : '') +
    '</div><div class="op-done">' +
    actions +
    '</div></div>'
  )
}
