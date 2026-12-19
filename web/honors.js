import { icon, num } from './icons.js'
import { bar } from './ui.js'
import { actions, cmd, go, pick } from './controls.js'

export const medal = (n, dim = false) =>
  `<i class="insignia${dim ? ' undiscovered' : ''}" aria-hidden="true" style="background-position:${((n % 4) * 100) / 3}% ${(Math.floor(n / 4) * 100) / 3}%"></i>`
const ending = (n) => n >= 10 && n <= 12
export function honorWall(s, v) {
  const { brief: b, catalog: c } = s,
    id = v.item,
    feats = b.feats
  const earned = (i) => !!(b.ribbons & (1 << i))
  const excluded = (i) => ending(i) && b.mandate?.index === 9 && !earned(i)
  const owned = b.titles.filter((_, i) => earned(i)).length,
    max = b.titles.length - 2
  const rank = b.career.title,
    goal = c.honors[id],
    won = earned(id),
    n = feats[id]
  const award = c.paints.findIndex((p) => p.need === id && p.pattern > 0),
    name = b.titles[id]
  const cells = b.titles
    .map((caption, j) => {
      let title = excluded(j) ? '其他终幕' : num(feats[j]) + ' / ' + num(c.honors[j].goal)
      return pick(
        `${medal(j, !earned(j))}<b>${caption}</b>${earned(j) ? `<small>${j === rank ? icon('check', 11) + ' 正在佩戴' : '已获授'}</small>` : `<small>${title}</small>`}`,
        { item: j },
        'medal-case' + (j === id ? ' selected' : '') + (earned(j) ? ' earned' : ''),
      )
    })
    .join('')
  const state = excluded(id) ? '其他终幕' : won ? '已获授' : '待解锁'
  const cta = won
    ? cmd(
        id === rank ? '正在佩戴' : '佩戴称号',
        { op: 'identity', item: b.career.emblem, value: id },
        'primary',
        id === rank ? '正在佩戴' : '',
      )
    : go(goal.page, goal.action, { tab: goal.tab }, 'primary')
  const work = ending(id)
    ? '三个公约结局仅能取得一枚勋章。' + (excluded(id) ? '本角色已获得另一结局。' : '')
    : `${num(n)} / ${num(goal.goal)}`
  return `<div class="award-room"><div class="cabinet"><div><b>${icon('flag', 17)}　飞行员授勋</b><span>已获得　<strong>${owned}</strong> / ${max}</span></div>
 <div class="trays">${cells}</div></div>
 <section class="decoration" data-key="medal-${id}">
   <div class="medal-crown"><div>${medal(id)}</div></div>
   <div class="caption-medal"><small>${goal.tag}　/　${state}</small><h2>${name}</h2><p>${goal.note}</p></div>
   <div class="target-medal"><b>${goal.task}</b>${bar(n, goal.goal, won ? 'success' : 'accent')}<small>${work}</small></div>
   <div class="gift-medal">${award !== -1 ? go('ship', `<i style="--primer:${c.paints[award].base};--tone:${c.paints[award].band};--fine:${c.paints[award].light}"></i>涂装 · ${c.paints[award].name} ${icon('right', 14)}`, { tab: 'paint', item: b.career.active, paint: award }, 'text') : ''}</div>
   ${actions(cta)}
 </section></div>`
}

// The signed, private brief is authoritative. A reconnect has no earlier
// brief to compare and will not replay the pilot's historical awards.
export function congratulations(previous, next, s, audio, log) {
  if (!previous || !next || !s.catalog || !s.id) return
  const added = next.ribbons & ~previous.ribbons
  if (!added) return
  const n = 31 - Math.clz32(added)
  const paint = s.catalog.paints.find((p) => p.need === n)
  log(
    'log',
    '授勋处',
    '解锁称号「' + next.titles[n] + '」' + (paint ? ' · 获得涂装「' + paint.name + '」' : ''),
  )
  audio.cue('medal')
  const box = document.querySelector('#accolade')
  const item = document.createElement('button')
  item.dataset.page = 'profile'
  item.dataset.tab = 'medals'
  item.dataset.item = n
  item.innerHTML = `${medal(n)}<span><small>新勋章　/　${s.catalog.honors[n].tag}</small><b>${next.titles[n]}</b></span>${icon('right', 15)}`
  item.addEventListener('click', () => setTimeout(() => item.remove(), 0))
  box.replaceChildren(item)
  setTimeout(() => item.remove(), 7200)
}
