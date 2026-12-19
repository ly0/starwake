import { pilotingPod } from './capspec.js'
// Read only the local pilot's private snapshot. A route is a sequence of
// arrivals, not a set of unique systems. Returning to a system counts twice.
import { escapeHTML } from './icons.js'
import { outlawLimit, pursuitLimit, mineralRisk, sampleSeconds } from './mandate.js'

const score = (n) => (n / 100).toFixed(2).replace('-', '−')
const legName = (i) => (i === 0 ? '起点' : '第 ' + i + ' 跳')

export function passageStatus(s) {
  if (!s?.features?.safety || !s.self || !Number.isFinite(s.scene?.sampled)) return null
  const law = s.self.law || {}
  const now = sampleSeconds(s)
  const standing = law.standing ?? 0
  const felony = law.criminal > now
  const outlaw = standing <= outlawLimit(s)
  return {
    standing,
    outlaw,
    ...(pilotingPod(s)?{capsule:true}:{}),
    pending: felony || law.intercept > 0,
    cooldown: law.weapons > now,
    publicName: felony ? '刑事' : law.suspect > now ? '嫌疑' : outlaw ? '通缉' : '',
  }
}

// Do not infer whether an active timer will last the entire trip. Only the
// current rules and the station actually requested are considered here.
export function passageReport(state, systems, dock) {
  if (!state || !systems.length) return null
  const { standing, publicName, outlaw, pending, cooldown } = state
  const route = systems.map((a, i) => {
    const limit = pursuitLimit(a.security)
    const high = limit !== null
    const response = !high || state.capsule ? '' : pending ? '执法' : standing <= limit ? '巡缉' : ''
    return {
      id: a.id,
      name: a.name,
      security: a.security,
      limit,
      response,
      belt: mineralRisk(a.security),
      denied: !state.capsule && dock && i === systems.length - 1 && high && (pending || outlaw),
    }
  })
  const first = route.findIndex((r) => r.response)
  const watched = route.filter((r) => r.response).length
  const dockDenied = route.at(-1).denied
  const held = cooldown && (route.length > 1 || dock)
  let warning = ''
  if (route[0].response === '执法') warning = '起点有刑事追缉'
  else if (held) warning = '交战计时未结束'
  else if (dockDenied) warning = '终点站拒绝本舰停靠'
  else if (first >= 0) warning = legName(first) + '会触发' + route[first].response
  const notes = []
  if (publicName) notes.push('其他飞行员可依据' + publicName + '标记与你交战。')
  if (first >= 0) {
    if (pending) notes.push('刑事追缉期间，高安区限制折航、过门和停靠。')
    else if (!publicName) notes.push('当地巡缉舰会追踪你。旁观者不会因此获得交战许可。')
  }
  if (dockDenied && outlaw) notes.push('个人安等已达通缉线，无法在高安站停靠。')
  if (held) notes.push('交战计时结束前，不能过门或停靠。')
  if (!notes.length) notes.push('本舰未触及沿途巡缉线。')
  if (route.some((r) => r.limit === null)) notes.push('低安港区和星门的哨卫会响应违法交战。')
  return { route, first, watched, warning, notes, held, dockDenied, publicName, standing }
}

function passageRow(r, i) {
  const grade = r.security.toFixed(1)
  const term = r.limit === null ? '低安' : '巡缉线 ' + score(r.limit)
  const tag = r.response ? '<b>' + r.response + '</b>' : ''
  const dock = r.denied ? '<b>拒停</b>' : ''
  const index = i === 0 ? '起' : String(i).padStart(2, '0')
  const tip = legName(i) + ' · 在星图上定位' + r.name + '。' + r.belt.text
  return `<li><button type="button" data-nav="locate" data-id="${r.id}" data-watch-hop="${i}" title="${escapeHTML(tip)}">
    <span class="rw-index">${index}</span>
    <span class="rw-place"><span>${escapeHTML(r.name)} <i>${grade}</i></span>
    <small>${term}　·　矿带${r.belt.label}</small></span>
    <span class="rw-status">${tag}${dock}</span>
  </button></li>`
}

// The native disclosure stays mounted across recalculations. No order, bookmark,
// saved preference, or network request is created by opening it.
export function passageWatch(root, telemetry) {
  const panel = root.querySelector('.route-watch')
  const toggle = panel.querySelector('summary')
  const status = toggle.querySelector('span')
  const description = panel.querySelector('.rw-copy')
  const list = panel.querySelector('ol')
  const alert = root.querySelector('.route-alert')
  const label = alert.querySelector('span')
  let previous = ''
  let course
  const reveal = () => {
    if (panel.hidden) return
    panel.open = true
    toggle.focus({ preventScroll: true })
    toggle.scrollIntoView({ block: 'start', inline: 'nearest' })
  }
  alert.addEventListener('click', reveal)
  function refresh() {
    const state = course && passageStatus(telemetry?.())
    const fingerprint = state
      ? [state.standing, state.publicName, +state.pending, +state.cooldown].join('/')
      : ''
    if (fingerprint === previous) return
    previous = fingerprint
    const result = state && passageReport(state, course.systems, course.dock)
    panel.hidden = !result
    alert.hidden = !result?.warning
    label.textContent = result?.warning || ''
    if (!result) {
      status.textContent = description.textContent = list.textContent = ''
      return
    }
    const { route, first, watched, notes, publicName, standing } = result
    panel.dataset.priority = result.warning ? 'notice' : 'ordinary'
    status.textContent = watched ? watched + ' 处' + route[first].response : '未触发巡缉'
    description.innerHTML =
      '<strong>个人安等 ' +
      score(standing) +
      '　·　' +
      (publicName || '无公开标记') +
      '</strong><p>' +
      notes.join('') +
      '</p><small>按当前状态预览，抵达时重新判定。</small>'
    const active = list.contains(document.activeElement) ? document.activeElement.dataset.watchHop : null
    list.innerHTML = route.map(passageRow).join('')
    if (active != null) list.querySelectorAll('button')[Number(active)]?.focus({ preventScroll: true })
  }
  return {
    refresh,
    set(systems, dock) {
      // Live range and charge changes can refresh the planner every tick.
      // Preserve the open list and keyboard focus while the stops are unchanged.
      if (
        course &&
        systems?.length === course.systems.length &&
        course.dock === dock &&
        systems.every((a, i) => a === course.systems[i])
      )
        return refresh()
      course = systems?.length ? { systems, dock } : null
      previous = null
      refresh()
    },
  }
}

