import { escapeHTML as esc } from './icons.js'
import { districtSignal } from './fieldbook.signal.js'
import { siloIndicator } from './silo.js'
import { carriedAt, hotkey } from './fitdata.js'

// The client never advances capture on its own. In particular, the local
// module clock can continue while the owner changes or a lock is lost.
function span(ticks) {
  const seconds = Math.max(0, Math.ceil((ticks || 0) / 5))
  return (Math.floor(seconds / 60) + '').padStart(2, '0') + '∶' + String(seconds % 60).padStart(2, '0')
}
function own(s) {
  const hull = s.self?.class || 0
  for (let i = 0; i < 8; i++) {
    const a = carriedAt(s, hull, i)
    if (a?.role === 'mandate') return { product: a.id, sysSlot: i }
  }
  return { product: 8112 }
}
export function claimCourse(s) {
  return { tab: 'shipSystems', sysTab: 'rack', ...own(s) }
}
const sign = `<svg width="23" height="23" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M5 17V8l9-5 9 5v9m-18 2 9 6 9-6M9 17l5-9 5 9-5 3z"/><path d="M14 8V2m-5 15-8 4m18-4 8 4"/><circle cx="14" cy="15" r="1.3" fill="currentColor"/></svg>`

function seal(c) {
  if (c.war?.node) return sign
  const info = districtSignal(c)
  const title = esc('辖区信标 · ' + info.key + '　' + info.hint)
  const x = info.amount || 0
  const palette = info.frozen ? 'halt' : info.warm ? 'tune' : info.reverse ? 'back' : info.mode
  const blue = '#67daed',
    amber = '#f6a06a',
    white = '#deecf7'
  let ink = ''
  for (let i = 0; i < 8; i++) {
    const v = (i + 0.5) / 8
    let fill =
      palette === 'halt'
        ? i % 2
          ? blue
          : amber
        : palette === 'tune'
          ? i % 2
            ? white
            : '#629bb2'
          : palette === 'safe'
            ? i % 4 === 1
              ? white
              : '#318090'
            : palette === 'building'
              ? i % 2
                ? '#84502b'
                : amber
              : palette === 'fortified'
                ? i % 4 < 2
                  ? '#c4a7ff'
                  : '#644b91'
                : palette === 'score'
                  ? v < 1 - x
                    ? amber
                    : blue
                  : palette === 'contest'
                    ? x > 0 && v < 0.5 && v >= 0.5 - x / 2
                      ? amber
                      : x < 0 && v > 0.5 && v < 0.5 - x / 2
                        ? blue
                        : i === 3 || i === 4
                          ? white
                          : '#435c6e'
                    : v < x
                      ? info.reverse
                        ? amber
                        : blue
                      : !x && i % 2 === 0
                        ? white
                        : '#385e76'
    ink += `<path fill="${fill}" d="M${2 + i * 3} 12h2v5h-2z"/>`
  }
  return `<svg class="mt-district" role="img" aria-label="${title}" data-beacon="${palette}" viewBox="0 0 28 28" fill="none" width="23" height="23"><title>${title}</title><path d="M2 10V5l7-2 17 3v4M2 19v6l15-1 9-4v-1M6 7l4-1 11 2" stroke="currentColor" stroke-width="1.6"/>${ink}</svg>`
}

export function relayPlate(s, chain, run) {
  if (!chain?.need) return ''
  if (chain.war) return campaignPlate(s, chain, run)
  const done = chain.done || 0
  const pct = Math.floor((done * 1000) / chain.need) / 10
  const stalled = chain.factions > 1
  const reverse = chain.status === '清除对方进度'
  const waiting = chain.until > s.now()
  const tuned = run && !run.cold && run.tuned
  const lost = !!run?.cold
  const timing = waiting ? span((chain.until - s.now()) * 5) : span(reverse ? done : chain.need - done)
  const eta = waiting
    ? '锚定剩余'
    : stalled
      ? '进度冻结'
      : reverse
        ? '清除剩余'
        : chain.factions
          ? '完成剩余'
          : '接管所需'
  const tag = chain.holding ? '[' + esc(chain.holding) + ']' : ''
  const status = esc(chain.status)
  const desc = run
    ? (lost ? '本舰已断开' : tuned ? '本舰已接入' : '本舰校准') + '　' + span(run.left)
    : '校准 ' + (chain.tuning || 0) + '　接入 ' + (chain.active || 0)
  const detail = stalled
    ? chain.factions + ' 方对峙'
    : run && !lost
      ? run.repeat
        ? '自动续燃'
        : '本轮停机'
      : tag || '无人控制'
  return `<div class="mt-signal" data-tone="${stalled || reverse || lost ? 'alert' : chain.factions ? 'live' : 'hold'}" data-done="${done}">
 <div class="mt-caption">${seal(chain)}<strong>${status}</strong><span>${eta}</span><b>${stalled ? '—' : timing}</b></div>
 <div class="mt-segments" role="progressbar" aria-label="${tag}接管进度" aria-valuemin="0" aria-valuemax="${chain.need}" aria-valuenow="${done}"><i style="width:${pct}%"></i></div>
 <div class="mt-facts"><span>${desc}</span><span>${detail}</span><b>${pct.toFixed(1)}%</b></div></div>`
}
export function claimIndicator(s, selected) {
  const hud = document.querySelector('#claim-readout')
  const glance = document.querySelector('#claim-glance')
  if (siloIndicator(s, selected, hud, glance)) return
  const run = s.self?.systems?.runs?.find((r) => r.id >= 8111 && r.id <= 8116 && r.left)
  const current = selected?.chain ? selected : run && s.entities.find((e) => e.id === run.target)
  if (!current?.chain || s.self?.docked) {
    if (!hud.hidden) hud.hidden = true
    if (!glance.hidden) glance.hidden = true
    return
  }
  const detail = relayPlate(s, current.chain, run?.target === current.id ? run : null)
  const copy = hud.firstElementChild
  if (copy.lastSignal !== detail) {
    copy.innerHTML = detail
    copy.lastSignal = detail
  }
  const { sysSlot } = own(s)
  const war = current.chain.war
  const campaign = war && ['battle', 'secure', 'closed', 'hardened'].includes(war.phase)
  const label = campaign ? '战役' : sysSlot == null ? '装配' : hotkey(sysSlot)
  const button = hud.lastElementChild
  if (button.textContent !== label) button.textContent = label
  button.dataset.id = campaign ? war.site : current.id
  button.title = current.name + (campaign ? ' · 打开星座战役' : ' · 打开主权接管链')
  button.dataset.act = campaign ? 'campaign' : 'claimCourse'
  button.setAttribute('aria-label', button.title)
  if (hud.hidden) hud.hidden = false
  const c = current.chain
  const link = run?.target === current.id && !run.cold && !run.tuned
  const pct = Math.floor(((c.done || 0) * 1000) / c.need) / 10
  const brief =
    c.status +
    '　' +
    (link
      ? span(run.left)
      : c.until > s.now()
        ? span(5 * (c.until - s.now()))
        : c.war?.score
          ? '守 ' + c.war.score + '%'
          : pct.toFixed(1) + '%')
  if (glance.textContent !== brief) glance.textContent = brief
  glance.style.setProperty('--claim-pct', pct + '%')
  glance.dataset.act = button.dataset.act
  glance.dataset.id = button.dataset.id
  const badge = c.war?.node ? null : districtSignal(c)
  glance.title = button.title + (badge ? '　辖区信标 · ' + badge.key + '　' + badge.hint : '')
  glance.setAttribute('aria-label', glance.title)
  if (glance.hidden) glance.hidden = false
}

function campaignPlate(s, c, run) {
  const w = c.war,
    clash = c.factions === 2
  const locked = ['hardened', 'secure', 'closed'].includes(w.phase)
  const live = w.attack || w.guard
  const value = Math.abs(w.bias || 0)
  const read =
    w.phase === 'battle' ? '守 ' + w.score + '%' : locked ? '' : (value / 100).toFixed(1) + '%'
  const stall = run && !run.cold && !run.tuned
  const t = stall
    ? run.left
    : locked
      ? 5 * (c.until - s.now())
      : clash
        ? 0
        : w.guard
          ? w.defensive
          : w.attack
            ? w.unopposed
            : w.recovery || w.unopposed
  const subject = stall
    ? '校准'
    : w.phase === 'hardened'
      ? '开战'
      : w.phase === 'closed'
        ? '开窗'
        : w.phase === 'secure'
          ? '保护'
          : clash
            ? '冻结'
            : live
              ? '剩余'
              : w.recovery
                ? '回稳'
                : w.phase === 'battle'
                  ? '节点'
                  : '攻方'
  const hint = w.node ? '守 ' + w.score + '%' : '×' + (w.factor / 10).toFixed(1)
  const data = run
    ? (run.cold ? '断开 ' : run.tuned ? '接入 ' : '校准 ') + span(run.left)
    : locked
      ? '[' + esc(c.holding) + ']'
      : w.phase === 'battle'
        ? esc(c.holding)
        : '攻 ' + (w.attack || 0) + ' / 守 ' + (w.guard || 0)
  return `<div class="mt-signal wc-signal" data-tone="${w.attack || clash ? 'alert' : w.guard ? 'live' : 'hold'}" data-done="${c.done || 0}" data-phase="${w.phase}">
 <div class="mt-caption">${seal(c)}<strong>${esc(c.status)}</strong><span>${subject}</span><b>${clash ? '—' : t > 0 ? span(t) : hint}</b></div>
 ${w.phase === 'battle' ? `<div class="wc-score"><i style="width:${w.score}%"></i></div>` : locked ? '' : `<div class="wc-bend" data-side="${w.bias > 0 ? 'push' : 'guard'}" role="meter" aria-label="指挥权" aria-valuemin="-100" aria-valuemax="100" aria-valuenow="${(w.bias || 0) / 100}"><i style="width:${value / 200}%"></i></div>`}
 <div class="mt-facts"><span>${data}</span><span>${hint}</span><b>${read}</b></div></div>`
}
