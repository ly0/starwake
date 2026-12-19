// Both entry points open the same two-run bench. The miniature plot uses
// the analytic speed primitive, while the replay integrates at the server
// cadence. A plateau indicates a speed cap, not an instantaneous launch.
import { icon } from './icons.js'
import { thresholdTime, speedAt, glide, rangeLabel } from './propulsion.js'

export function previewDrive(current, proposal, boost = false, compact = false) {
  const pulse = boost ? 6 : 0
  const event = (d) => (boost ? 6 : thresholdTime(d))
  const limit = Math.max(boost ? 12 : 6, event(current) * 1.55, event(proposal) * 1.55)
  const ceiling = Math.max(
    ...[current, proposal].map((d) =>
      Math.max(d.cruise, speedAt(d, limit, pulse), speedAt(d, event(d), pulse)),
    ),
  )
  const px = (t) => 2 + (152 * t) / limit
  const py = (v) => 57 - (51 * v) / ceiling
  const point = (d, t) => [px(t), py(speedAt(d, t, pulse))].map((n) => n.toFixed(2))
  const path = (d) =>
    Array.from({ length: 49 }, (_, i) => (i ? 'L' : 'M') + point(d, (i * limit) / 48)).join('')
  const mark = (d, ink) => {
    const [x, y] = point(d, event(d))
    return `<path d="M${x} ${y}V57" stroke="${ink}" stroke-dasharray="2,2" opacity=".68"/><circle cx="${x}" cy="${y}" r="2.7" fill="${ink}" stroke="#0a2029"/>`
  }
  const value = (d) => (boost ? Math.round(speedAt(d, 6, 6)) + ' m/s' : thresholdTime(d).toFixed(1) + ' s')
  const before = value(current)
  const after = value(proposal)
  const key = boost ? '增压第 6 秒' : '起步至 75%'
  const detail = boost
    ? '工作时质量 ' + (proposal.hotMass / 1000).toLocaleString('zh-CN', { maximumFractionDigits: 1 }) + ' t'
    : '断推滑行 ' + rangeLabel(glide(proposal).metres)
  const mode = boost ? 'surge' : 'start'
  return `<button type="button" class="ft-motionplot ${compact ? 'ft-compact' : ''}" data-do="${compact ? 'ftTrial' : 'pmTrial'}" data-scenario="${mode}" aria-haspopup="dialog" aria-label="动力试航，${key}，本舰 ${before}，试装 ${after}">
   <svg viewBox="0 0 156 60" aria-hidden="true"><path d="M2 6H154M2 18.75H154M2 31.5H154M2 44.25H154M2 57H154M2 6V57M40 6V57M78 6V57M116 6V57M154 6V57" fill="none" stroke="#88b8cb2b"/>
    <path d="${path(proposal)}L154 57H2Z" fill="#78d6e311"/>
    <path d="${path(current)}" stroke="#e0b986" stroke-width="1.6" fill="none" stroke-dasharray="4,3"/>
    <path d="${path(proposal)}" stroke="#83ddea" stroke-width="1.8" fill="none"/>
    ${mark(current, '#e0b986') + mark(proposal, '#83ddea')}
   </svg>
   <span><span>${key}</span><b><em>${before}</em>　→　${after}</b>${compact ? '' : '<small>' + detail + '</small>'}</span>
   <strong>${icon('boost', 15)} 动力试航 ${icon('right', 13)}</strong>
 </button>`
}

export function openTrial(s, plan, stats, caption, scenario) {
  const issue = stats.issues?.[0]?.text
  return s.trialDesk.show({
    trialHull: plan.hull,
    trial: JSON.stringify(stats.drive),
    caption,
    scenario,
    warning: issue ? issue + '，仅供模拟。' : '',
  })
}
