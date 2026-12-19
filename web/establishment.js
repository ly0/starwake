import { escapeHTML as esc, icon, num } from './icons.js'
import { button, go, section } from './controls.js'

const subjects = [
  [80, '组织管理', 20],
  [276, '多部制管理', 100],
  [277, '跨域统筹', 400],
  [278, '星域治理', 2000],
]
const grade = ['—', 'I', 'II', 'III', 'IV', 'V']
const lesson = (i, label, cls = 'small text') =>
  go('skills', label, { tab: 'specialty', course: i }, cls)
export function enroll(roll) {
  const n = roll?.levels[0] || 0
  return `<div class="cert-intro">${lesson(80, '组织管理 I　' + icon('right', 13), 'small ' + (n ? 'text' : 'primary'))}<span>${n ? '可登记 ' + num(roll.available) + ' 人编制' : '注册前请先购买并注入技能书，完成第一级训练。'}</span></div>`
}
export function staffing(roll, chief) {
  const limit = roll.limit
  const can = chief && roll.available > limit
  const rows = subjects
    .map(([i, title, n], j) => {
      const level = roll.levels[j]
      const titleLine = lesson(i, title + icon('right', 12))
      const units = [1, 2, 3, 4, 5].map((l) => `<i class="${l <= level ? 'learned' : ''}"></i>`).join('')
      return `<div>${titleLine}<strong>${grade[level]}</strong><span class="cert-level" aria-label="已学 ${level} 级">${units}</span><small>+${num(n)} / 级</small></div>`
    })
    .join('')
  const submit = chief
    ? button(
        'expandRanks',
        '更新编制',
        { target: roll.available, limit },
        'primary small',
        can ? '' : '团长技能尚未超过现有编制',
      )
    : ''
  return `<section class="cert">
  <div class="cert-strength">
   <small>军团编制</small>
   <div>${num(roll.total)}<span> / ${num(limit)}</span></div>
   <div class="cert-ruler"><i style="width:${(100 * roll.total) / limit}%"></i></div>
   <small>在线 ${num(roll.online)}　空缺 ${num(limit - roll.total)}</small>
  </div>
  <div class="cert-grades">${rows}</div>
  <div class="cert-apply"><small>我的管理技能</small><b>${num(roll.available)} 人</b>
  ${submit}<small>${!chief ? '由团长登记扩编' : can ? '可增加 ' + num(roll.available - limit) + ' 个名额' : '现有名额保留'}</small></div>
 </section>`
}
function select(name, label, items, selected) {
  const options = items
    .map((item, i) => `<option value="${i}" ${i === selected ? 'selected' : ''}>${item}</option>`)
    .join('')
  return `<select name="${name}" aria-label="${label}">${options}</select>`
}
export function rosterTools(v, roll) {
  return (
    section('成员名册', num(roll.matched) + ' 人') +
    `<form class="member-search" data-form="roll">
 <input type="search" name="call" autocomplete="off" aria-label="查找成员" maxlength="30" placeholder="呼号或驾驶员编号" value="${esc(v.query || '')}">
 ${select('rank', '成员职务', ['全部职务', '成员', '执行官', '团长'], v.rolerank || 0)}
 ${select('presence', '在线状态', ['全部状态', '在线', '离线'], v.presence || 0)}
 <button class="btn small primary">筛选</button>${button('allRanks', '重置', {}, 'small text')}</form>` +
    pages(roll.matched, roll.offset)
  )
}
export function pages(n, offset) {
  if (n <= 48) return ''
  const page = Math.floor(offset / 48)
  const count = Math.ceil(n / 48)
  const step = (label, index) =>
    button(
      'rollPage',
      label,
      { index },
      'small',
      index < 0 || index >= count || index === page ? '已到边界' : '',
    )
  return `<div class="cert-pager"><small>${num(offset + 1)}–${num(Math.min(n, offset + 48))} / ${num(n)}</small>
 ${step('首页', 0)}${step('上页', page - 1)}<span>${page + 1} / ${count}</span>${step('下页', page + 1)}${step('末页', count - 1)}</div>`
}
