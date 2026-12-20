import { icon, esc, item, num } from './chartkit.js'
import { control } from './battery.js'
import { metres } from './dropdata.js'
import { matching } from './tubeselection.js'

const two = (i) => String(i + 1).padStart(2, '0')
export function tubeChoices(s, h, u) {
  const team = u.team
  const choices = h.tubes.filter((x) => matching(u, x))
  if (choices.length < 2) return ''
  const all = choices.length === team.length
  const hot = team.length > 1
  const numbered = h.tubes
    .map((x) => {
      const name = x.model ? item(s, x.model).name : '空管'
      const title = two(x.slot) + ' 管 · ' + name + (x.slot === u.slot ? ' · 主视角' : '')
      const active = team.some((n) => n.slot === x.slot)
      const why = matching(u, x) ? '' : u.live ? '需要已放飞且尚未返航的中队' : '需要已整备的待命中队'
      return control(
        'fwPick',
        two(x.slot),
        why,
        x.slot === u.slot ? 'lead' : '',
        `data-tube="${x.slot}" data-model="${x.model || 0}" data-run="${x.flight || 0}" aria-pressed="${active}" aria-label="${esc(title)}" ${why ? '' : `title="${esc(title)}"`}`,
      )
    })
    .join('')
  const count = team.reduce((n, x) => n + x.count, 0)
  return `<div class="fw-group" data-count="${team.length}">
   <div class="fw-choose" role="group" aria-label="联动的发射管">${numbered}
    ${control(all ? 'fwSingle' : 'fwEvery', all ? '单管' : u.live ? '选在外' : '选待命')}
   </div>
   <div class="fw-summary"><b>${hot ? team.length + ' 队 · ' + count + ' 架' : two(u.slot) + ' 管'}</b>
    ${all ? '<span>主视角 ' + two(u.slot) + ' 管</span>' : hot ? control('fwSingle', '取消多选') : '<span>点管号多选 · Shift + F1–F' + h.tubes.length + '</span>'}
   </div>
  </div>`
}

export function wingScores(h) {
  if (!h.scores) return ''
  const sum = h.scores.reduce((n, x) => n + x, 0)
  if (!sum) return ''
  const rows = h.tubes
    .map((u) => {
      const n = h.scores[u.slot] || 0
      return `<span title="${two(u.slot)} 号管 · ${num(n)} 分" style="--fw-share:${Math.round((100 * n) / sum)}%">${two(u.slot)}<b>${num(n)}</b></span>`
    })
    .join('')
  return `<section class="fw-ledger"><h3>本航班中队贡献<small>${num(sum)} 分</small></h3>
  <div class="fw-scores">${rows}</div><small>实际命中 · 已计入个人贡献</small></section>`
}

export function pierGuard(s, v, u, cmd) {
  const c = s.scene?.convoy
  const ongoing = c?.arrival?.host === v.host && !['safe', 'lost'].includes(c.phase)
  if (!v.sail?.slots?.length || !s.catalog?.convoys) return ''
  const arms = u.team.filter((x) => x.screen)
  const levels = new Set(arms.map((x) => x.screen))
  const fixed = arms.length === u.team.length && levels.size === 1
  let line = ''
  if (fixed) {
    const far = Math.max(...arms.map((a) => a.shift || 0))
    const label = ongoing ? '伴飞' : far > 2000 ? '集结中' : '已就位'
    line = `<div class="fw-line fw-stand"><span>${esc(s.catalog.convoys[u.screen - 1].call)} · ${two(u.berth - 1)} 号港</span><b>${label} · ${metres(far)}</b></div>`
  }
  if (!ongoing && v.sail.reason) return line
  const calls = v.sail.slots
    .map((entry, i) => {
      if (ongoing && i + 1 !== c.level) return ''
      const id = ongoing ? c.id : ''
      const positioned = fixed && u.screen === i + 1 && u.team.every((x) => x.mode === 'screen')
      const note = positioned
        ? '正在执行'
        : !ongoing && entry.need
          ? '还需 ' + entry.need + ' 次护航'
          : ''
      const name = (ongoing ? icon('trader', 14) + ' 伴飞 ' : '') + esc(s.catalog.convoys[i].call)
      return cmd(
        'Screen',
        name,
        note,
        positioned ? 'bp-blue' : '',
        `data-level="${i + 1}" data-ship="${esc(id)}"`,
        i + 1,
      )
    })
    .join('')
  return `<div class="fw-screen">
  <h3>${ongoing ? '接应运输舰' : '航道集结'}<small>${u.team.length} 队 · ${fixed ? '最远偏差' : '手动接战'}</small></h3>
  ${line}<div class="fw-joint">${calls}</div>
  ${!ongoing ? '<small>先在航道集合，再点「接应入港」。</small>' + control('wingManifest', icon('trader', 14) + '接应入港', '', 'fw-hail bp-blue') : '<small class="fw-hail">收起指令可查看运输舰与敌舰。</small>'}
 </div>`
}

// Count down the last busy tube. Each craft still has its own
// engine and secondary weapon. The server validates every member.
export function groupClock(u) {
  if (u.team.length < 2 || !u.live) return ''
  const timers = u.team
    .map(
      (m) =>
        `<span title="${two(m.slot)} 号管 · 推进 / 副指令"><i>${two(m.slot)}</i><b class="${m.drive ? 'busy' : ''}">${m.drive || '·'}</b><b class="${m.reload ? 'busy' : ''}">${m.reload || '·'}</b></span>`,
    )
    .join('')
  return `<div class="fw-clock" aria-label="各管冷却剩余秒数"><span><i>冷却 s</i><b>推进</b><b>副指令</b></span>${timers}</div>`
}
export function groupBlock(s, u, mode) {
  if (u.team.length <= 1) return ''
  for (const x of u.team) {
    const k = item(s, x.model).stats
    if (mode === 'Burst') {
      if (x.drive) return two(x.slot) + ' 号管仍需冷却 ' + x.drive + ' s'
      if (k.strideMs && !x.mark) return two(x.slot) + ' 号管短跳前需先接战'
      if (!k.strideMs && !k.evade && !k.rushMs) return two(x.slot) + ' 号管没有推进指令'
    }
    if (mode === 'Special') {
      if (x.mark !== u.mark) return '请先对同一目标接战'
      if (x.note) return two(x.slot) + ' 号管 · ' + x.note
    }
  }
  return ''
}
