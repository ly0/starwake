// The only socket for this window is the isolated practice session.
// The tag can reopen the actual briefing. It cannot order or move any ship.
import { icon } from './icons.js'
import { wingShapes } from './wingpatterns.js'

const prompt = (m, reason) => {
  if (m.phase === 'retry') return '编队未能完整抵达，重新进入演练'
  if (m.phase === 'complete') return '往返演练完成 · 可自由试飞'
  if (m.phase === 'cross') return '折航中 · 抵达后观察滑行'
  if (reason) return reason
  return m.completed === 1 ? '返航 · 保持相对位置' : '去程 · 选择阵型并邀请僚舰'
}
export function drillHint(s, q, opt) {
  if (!s.wingLesson || q.trip || q.ref) return ''
  const m = s.wingLesson
  if (m.completed === 0 && (opt.preset.shape < 1 || opt.preset.shape > 4))
    return '去程请试用球阵、平阵、幕墙或箭阵'
  if (m.completed === 1 && (opt.preset.shape !== 5 || q.to !== 0)) return '返航请选起点空间站和「相对」'
  return ''
}

export function wingCoach(s, connect, open) {
  const tag = document.createElement('section')
  document.documentElement.classList.add('in-clinic', 'in-wing-school')
  tag.id = 'clinicTag'
  tag.innerHTML = `<button type="button" aria-keyshortcuts="F">${icon('fleet', 19)}<span><strong>编队试航</strong><small>准备中</small></span><time>F</time></button><a aria-label="退出演练" title="退出临时演练" href="./clinic.html">${icon('close', 14)}</a>`
  document.body.appendChild(tag)
  const action = tag.querySelector('button')
  const title = action.querySelector('strong')
  const note = action.querySelector('small')
  action.disabled = true
  let started = false,
    lost = false
  action.onclick = () => (s.wingLesson?.phase === 'retry' ? location.reload() : open())
  function refresh() {
    const m = s.wingLesson
    if (lost || !m || !s.fleet?.code || !s.self || !s.scene || !s.brief) return
    if (!started) {
      started = true
      action.disabled = false
      // The flight briefing is safe to open only after the first scene.
      queueMicrotask(() => {
        if (!lost) open()
      })
    }
    const group = s.fleet.wing
    const ready = group?.members.filter((x) => x.ready).length
    const info = m.convoy
    const label = group
      ? group.countdown
        ? '倒计时 ' + group.countdown + ' s'
        : ready + ' / ' + m.crew.length + ' 就绪'
      : m.phase === 'cross'
        ? '编队试航 · ' + wingShapes[s.self.wing?.formation?.shape || 0]
        : '编队试航 · ' + (m.completed === 2 ? '完成' : m.round + ' / 2')
    const text = group
      ? group.countdown
        ? '空格取消出发'
        : ready === m.crew.length
          ? '全员已定向，可以开始倒计时'
          : '等待僚舰定向'
      : prompt(m)
    if (title.textContent !== label) title.textContent = label
    if (note.textContent !== text) note.textContent = text
    action.title = info.arrived
      ? `上次到达 ${info.arrived} 艘 · 最近 ${info.nearest} m · 跨度 ${info.width} m`
      : '打开编队折航 [F]'
  }
  return {
    begin() {
      connect()
    },
    hello: () => ({ op: 'practice', mode: 's2', note: 'wing' }),
    receive(m) {
      if (m.convoy) {
        s.wingLesson = m
        refresh()
      }
    },
    refresh,
    lost(message) {
      if (lost) return
      lost = true
      const overlay = document.getElementById('disconnected')
      overlay.hidden = false
      overlay.innerHTML =
        '<p></p><a class="btn" href="/?practice=wing">重新试航</a><a class="btn" href="./clinic.html">返回演练机库</a>'
      overlay.querySelector('p').textContent = message || '编队试航已结束，临时舰队已释放。'
    },
  }
}

export function wingProgress(s) {
  const m = s.wingLesson
  if (!m) return ''
  const group = s.fleet.wing
  const reason = group
    ? '已确认 ' + group.members.length + ' / ' + m.crew.length + ' 艘 · 全员就绪后开始倒计时'
    : ''
  const result = m.convoy
  const message = result.arrived
    ? `抵达 ${result.arrived} 艘　·　最近 ${(result.nearest / 1000).toFixed(2)} km　·　跨度 ${(result.width / 1000).toFixed(2)} km`
    : '独立演练　·　11 艘僚舰　·　限时 12 分钟'
  return `<div class="wp-progress"><span>${icon('fleet', 15)}${prompt(m, reason)}</span><small>${message}</small></div>`
}
