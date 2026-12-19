import {
  esc,
  num,
  go,
  stat,
  pair,
  option,
  quote,
  jump,
  title,
  pads,
  tab,
  empty,
  note,
  field,
  portName,
} from './chartkit.js'
import { emblem, portrait } from './origins.js'
export function render(s, v, b) {
  const d = s.schools
  if (!d) return empty('正在读取学院资料')
  const reg = b.pages.academic.registry
  if (!reg) return choose(s, v, d)
  const i = reg.culture - 1,
    g = d.cultures[i]
  const standing = (k, x) =>
    reg.seen & (1 << k)
      ? `<b class="${x < 0 ? 'ct-bad' : 'ct-good'}">${(x / 100).toFixed(2)}</b>`
      : '<span>无往来</span>'
  const profile = `<div class="ct-card ct-photo"><img src="${portrait(i)}" alt=""><div>${emblem(i, 44)}
    <small>${g.tag}　·　${esc(g.lineages[reg.lineage - 1])}</small><h2>${esc(g.name)}</h2>
    <p>${esc(g.story)}</p></div></div>`
  const point = (label, id) =>
    pair(label, go('map', esc(portName(id)) + '　↗', { item: id, berth: true }, 'small text'))
  return `<div class="ct-dual ct-document"><div>${profile}
    <div class="ct-card">${title(esc(g.schools[reg.academy - 1]), reg.legacy ? '补登档案' : '初次登记')}
    ${point('故乡', reg.home)}${point('学院驻地', reg.campus)}${point(reg.legacy ? '登记时所在星系' : '首次停靠', reg.landing)}
    ${pair('登记时间', new Date(reg.since * 1000).toLocaleString('zh-CN'))}</div></div>
    <div><div class="ct-card">${title('声望记录', num(reg.visits) + ' 次往来')}
      <div class="ct-stats">${d.cultures.map((c, j) => stat(emblem(j, 23) + ' ' + esc(c.name), standing(j, reg.affinity[j]))).join('')}</div>
      <div class="ct-scroll"><table class="ct-table"><thead><tr><th>学院</th><th>类别</th><th>机构声望</th><th>联络人声望</th></tr></thead><tbody>
      ${d.cultures
        .map((c, r) =>
          c.schools
            .map((school, k) => {
              const j = 3 * r + k
              return `<tr class="${r === i && k === reg.academy - 1 ? 'current' : ''}"><td>${esc(school)}</td><td>${d.studies[k]}</td><td>${standing(4 + j, reg.graduate[j])}</td><td>${standing(16 + j, reg.adviser[j])}</td></tr>`
            })
            .join(''),
        )
        .join('')}</tbody></table></div>
      ${note('学院与联络人各有记录。任务和清理深空警戒区会影响声望，每 16 次往来更新势力声望。')}</div>
      ${pads(go('skills', '基础技能', { tab: 'ranks' }), jump('course', '专业技能'), jump('survey', '深空探测', {}, 'primary'))}
    </div></div>`
}
function choose(s, v, d) {
  const i = +field(v, 'nc', 0),
    g = d.cultures[i]
  const lineage = +field(v, 'nl', 0),
    academy = +field(v, 'na', 0)
  return `<div class="ct-pad">${title('补登出身', '已有飞行员 · 一次性登记')}
    <div class="ct-lineage">${d.cultures.map((q, j) => tab('lineage', `<img src="${portrait(j)}" alt=""><span>${emblem(j, 25)}${esc(q.name)}</span>`, { j }, j === i ? 'selected' : '')).join('')}</div>
    <div class="ct-card">${title(esc(g.name), esc(g.trait))}
    <p>${esc(g.story)}</p>
    ${pads('家系', option(v, 'nl', Object.entries(g.lineages), 0, '家系'), '学院', option(v, 'na', Object.entries(g.schools), 0, '学院'))}
    ${pair('故乡', esc(portName(g.home)))}${pair('学院', esc(portName(g.ports[academy])))}
    ${note('登记后不可更改。保留当前资产、技能、停靠位置和已有共同体声望。', 'caution')}
    ${pads(quote('核对档案', 'register', { birth: { culture: i + 1, lineage: lineage + 1, academy: academy + 1 } }, 0, 'primary'))}</div></div>`
}
export function action(cmd, x, c) {
  if (cmd === 'lineage') {
    c.v.fields = { nc: x.j }
    c.refresh()
  }
}
